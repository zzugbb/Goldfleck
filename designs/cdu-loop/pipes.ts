import {
  ConeGeometry, CubicBezierCurve3, CurvePath, Group, LineCurve3, Mesh,
  MeshBasicMaterial, TubeGeometry, Vector3, type Curve, type MeshStandardMaterial, type Object3D,
} from 'three'
import { flowColors, type Flow, type RouteId } from './data'
import { cduFaceOffsets } from './port-faces'
import { mountFieldIsolation } from './field-isolation'
import {
  closeHeaderEnd, hoseRadius, mountCduFlange, mountFacilityEnd, mountHoseEnd,
  mountReducer, mountTakeoff, pipeRadius, rubberHose, steelPipe,
} from './pipe-fittings'

export type Ports = Record<Flow, Vector3>

export interface Pipe {
  routes: readonly RouteId[]
  samples: Vector3[]
  targets: Mesh[]
  select(route: RouteId): void
}

const rackRoutes = ['rack-a', 'rack-b'] as const
const facilityRoute = ['facility'] as const
const up = new Vector3(0, 1, 0)
const across = new Vector3(1, 0, 0)
const forward = new Vector3(0, 0, 1)
const atHeight = (p: Vector3, y: number, z = p.z) => new Vector3(p.x, y, z)

function pipeBends(points: Vector3[]) {
  const path = new CurvePath<Vector3>()
  let start = points[0]
  for (let i = 1; i < points.length - 1; i++) {
    const corner = points[i]
    const next = points[i + 1]
    const incoming = corner.clone().sub(start).normalize()
    const outgoing = next.clone().sub(corner).normalize()
    const length = Math.min(.166, corner.distanceTo(start) * .96, next.distanceTo(corner) * (i === points.length - 2 ? .96 : .49))
    const begin = corner.clone().addScaledVector(incoming, -length)
    const end = corner.clone().addScaledVector(outgoing, length)
    const control = length * .55228475 // Circular quarter-turn Bézier handle.
    path.add(new LineCurve3(start, begin))
    path.add(new CubicBezierCurve3(begin, begin.clone().addScaledVector(incoming, control),
      end.clone().addScaledVector(outgoing, -control), end))
    start = end
  }
  path.add(new LineCurve3(start, points[points.length - 1]))
  return path
}

function flexHose(start: Vector3, end: Vector3) {
  const stretch = (start.y - end.y) * .38
  return new CubicBezierCurve3(start, start.clone().addScaledVector(up, -stretch),
    end.clone().addScaledVector(up, stretch), end)
}

const colors = {
  supply: new MeshBasicMaterial({ color: flowColors.supply, toneMapped: false }),
  return: new MeshBasicMaterial({ color: flowColors.return, toneMapped: false }),
}
const mainArrow = new ConeGeometry(.038, .106, 14)
const hoseArrow = new ConeGeometry(.027, .074, 14)

function directionMarkers(path: Curve<Vector3>, radius: number, flow: Flow, reverse: boolean) {
  return (path.getLength() > 1.1 ? [.36, .78] : [.62]).map(fraction => {
    const tangent = path.getTangentAt(fraction).normalize()
    const outward = (Math.abs(tangent.z) < .91 ? forward : up).clone()
    outward.addScaledVector(tangent, -outward.dot(tangent)).normalize()
    const marker = new Mesh(radius === hoseRadius ? hoseArrow : mainArrow, colors[flow])
    marker.position.copy(path.getPointAt(fraction)).addScaledVector(outward, radius + .026)
    marker.quaternion.setFromUnitVectors(up, tangent.multiplyScalar(reverse ? -1 : 1))
    return marker
  })
}

function addPipe(group: Group, directions: Group, path: Curve<Vector3>, radius: number, material: MeshStandardMaterial,
  flow: Flow, routes: readonly RouteId[], reverse: boolean, isolation?: { group: Group; name: string }) {
  let sections: readonly Curve<Vector3>[] = [path]
  if (isolation && path instanceof CurvePath) {
    const straight = path.curves.at(-1)!
    sections = mountFieldIsolation(isolation.group, path, isolation.name,
      straight.getPoint(.5), straight.getTangent(.5), radius, up)
  }
  const meshes = sections.map(section => new Mesh(new TubeGeometry(section, 80, radius, 28), material))
  const markers = directionMarkers(path, radius, flow, reverse)
  group.add(...meshes)
  directions.add(...markers)
  return {
    routes,
    samples: path.getSpacedPoints(56),
    targets: [...meshes, ...markers],
    select(route: RouteId) {
      for (const marker of markers) marker.visible = routes.includes(route)
    },
  }
}

export function buildPipes(fws: Ports, tcs: Ports, rackA: Ports, rackB: Ports) {
  const group = new Group()
  const directions = new Group()
  group.add(directions)
  const piping: Pipe[] = []
  const routesByPart = new Map<Object3D, readonly RouteId[]>()
  const fittings = (routes: readonly RouteId[]) => {
    const assembly = new Group()
    routesByPart.set(assembly, routes)
    group.add(assembly)
    return assembly
  }
  const facilityFittings = fittings(facilityRoute)
  const sharedFittings = fittings(rackRoutes)
  const branchFittings = { 'rack-a': fittings(['rack-a']), 'rack-b': fittings(['rack-b']) }
  const facility = new Vector3(fws.supply.x - 1.54, 3.50, .42)
  const rackConnections = {
    'rack-a': { supply: rackA.supply.clone(), return: rackA.return.clone() },
    'rack-b': { supply: rackB.supply.clone(), return: rackB.return.clone() },
  }
  for (const flow of ['supply', 'return'] as const) {
    const supply = flow === 'supply'
    const primary = fws[flow].clone().add(new Vector3(...cduFaceOffsets.facility[flow]))
    const secondary = tcs[flow].clone().add(new Vector3(...cduFaceOffsets.technology[flow]))
    const plantY = supply ? 3.48 : 3.588
    const plantZ = supply ? .408 : -1.01
    // The return header passes over the lower FWS elbow. Leave both circuits
    // room for their full pipe envelopes where they cross in the front view.
    const headerY = supply ? 3.84 : 3.70
    const headerZ = supply ? -.790 : .295
    const headA = new Vector3(rackA[flow].x, headerY, headerZ)
    const headB = new Vector3(rackB[flow].x, headerY, headerZ)
    const outer = new Vector3(facility.x, plantY, plantZ)
    const plantPipe = mountCduFlange(facilityFittings, primary)
    const techPipe = mountCduFlange(sharedFittings, secondary)
    const plantEnd = mountFacilityEnd(facilityFittings, outer, across)
    const headerEnd = headB.clone().addScaledVector(across, .13)
    closeHeaderEnd(branchFittings['rack-b'], headerEnd, across)

    piping.push(addPipe(group, directions, pipeBends([plantPipe, atHeight(plantPipe, plantY), atHeight(plantPipe, plantY, plantZ), plantEnd]),
      pipeRadius, steelPipe, flow, facilityRoute, supply, {group: facilityFittings, name: 'FWS_' + flow + '_isolation_valve'}))
    piping.push(addPipe(group, directions, pipeBends([techPipe, atHeight(techPipe, headerY), atHeight(techPipe, headerY, headerZ), headA]),
      pipeRadius, steelPipe, flow, rackRoutes, !supply, {group: sharedFittings, name: 'TCS_' + flow + '_isolation_valve'}))
    piping.push(addPipe(group, directions, new LineCurve3(headA, headerEnd), pipeRadius, steelPipe, flow, ['rack-b'], !supply))

    for (const [point, tap, route] of [[rackA[flow], headA, 'rack-a'], [rackB[flow], headB, 'rack-b']] as const) {
      const face = point.clone().addScaledVector(up, -.0008)
      const branch = branchFittings[route]
      mountTakeoff(branch, tap)
      const hoseTop = mountReducer(branch, atHeight(tap, tap.y - .132))
      const hoseBottom = mountHoseEnd(branch, face)
      const hose = addPipe(group, directions, flexHose(hoseTop, hoseBottom), hoseRadius, rubberHose, flow, [route], !supply)
      hose.samples.unshift(tap)
      hose.samples.push(point)
      piping.push(hose)
      rackConnections[route][flow].addScaledVector(up, .060)
    }
  }
  for (const pipe of piping) {
    for (const target of pipe.targets) routesByPart.set(target, pipe.routes)
  }
  return {
    group,
    directions,
    piping,
    facility,
    rackConnections,
    routesAt(object: Object3D) {
      for (let part: Object3D | null = object; part; part = part.parent) {
        const routes = routesByPart.get(part)
        if (routes) return routes
      }
    },
    select(route: RouteId) {
      for (const pipe of piping) pipe.select(route)
    },
  }
}

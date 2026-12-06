import {
  ConeGeometry, CylinderGeometry, Group, LineCurve3, Mesh, MeshStandardMaterial,
  QuadraticBezierCurve3, CurvePath, TubeGeometry, Vector3,
} from 'three'
import { flowColors, type Flow, type RouteId } from './data'

export type Ports = Record<Flow, Vector3>

export interface Pipe {
  routes: readonly RouteId[]
  samples: Vector3[]
  select(route: RouteId): void
}

const rackRoutes = ['rack-a', 'rack-b'] as const
const facilityRoute = ['facility'] as const
const steel = new MeshStandardMaterial({ color: '#aab3b8', metalness: .77, roughness: .36 })
const gasket = new MeshStandardMaterial({ color: '#333d44', roughness: .68 })
const bolt = new CylinderGeometry(.006, .006, .014, 6)
const up = new Vector3(0, 1, 0)
const across = new Vector3(1, 0, 0)

function fitting(scene: Group, point: Vector3, axis: Vector3, diameter: number, bolted = false) {
  const length = bolted ? .028 : .025
  const flange = new Mesh(new CylinderGeometry(diameter / 2, diameter / 2, length, 36), steel)
  flange.position.copy(point)
  flange.quaternion.setFromUnitVectors(up, axis)
  scene.add(flange)
  if (!bolted) return
  const seal = new Mesh(new CylinderGeometry(diameter * .48, diameter * .48, .006, 32), gasket)
  seal.position.copy(point).addScaledVector(axis, length / 2)
  seal.quaternion.copy(flange.quaternion)
  scene.add(seal)
  for (let i = 0; i < 8; i++) {
    const angle = i * Math.PI / 4
    const offset = new Vector3(Math.cos(angle) * diameter * .42, .018, Math.sin(angle) * diameter * .42)
    const head = new Mesh(bolt, steel)
    head.position.copy(point).add(offset.applyQuaternion(flange.quaternion))
    head.quaternion.copy(flange.quaternion)
    scene.add(head)
  }
}

function smoothPath(points: Vector3[], radius: number) {
  const path = new CurvePath<Vector3>()
  let start = points[0]
  for (let i = 1; i < points.length - 1; i++) {
    const corner = points[i]
    const next = points[i + 1]
    const length = Math.min(radius, corner.distanceTo(start) * .45, corner.distanceTo(next) * .45)
    const begin = corner.clone().addScaledVector(start.clone().sub(corner).normalize(), length)
    const end = corner.clone().addScaledVector(next.clone().sub(corner).normalize(), length)
    path.add(new LineCurve3(start, begin))
    path.add(new QuadraticBezierCurve3(begin, corner, end))
    start = end
  }
  path.add(new LineCurve3(start, points[points.length - 1]))
  return path
}

function addPipe(group: Group, points: Vector3[], radius: number, flow: Flow,
  routes: readonly RouteId[], reverse = false): Pipe {
  const path = smoothPath(points, radius * 2.15)
  const material = new MeshStandardMaterial({ metalness: .43, roughness: .38, color: flowColors[flow] })
  const pipe = new Mesh(new TubeGeometry(path, 64, radius, 16), material)
  const arrow = new Mesh(new ConeGeometry(radius * .41 + .008, radius * 1.31 + .02, 12),
    new MeshStandardMaterial({ color: '#e7f2fa', emissive: flowColors[flow], emissiveIntensity: .29, roughness: .42 }))
  const tangent = path.getTangentAt(.64).normalize()
  arrow.position.copy(path.getPointAt(.64))
  // Give each direction marker clearance even on a vertical drop.
  arrow.position.addScaledVector(Math.abs(tangent.y) < .8 ? up : across, radius + .015)
  arrow.quaternion.setFromUnitVectors(up, tangent.multiplyScalar(reverse ? -1 : 1))
  group.add(pipe, arrow)
  return {
    routes,
    samples: path.getSpacedPoints(56),
    select(route) {
      const active = routes.includes(route)
      material.color.set(active ? flowColors[flow] : flow === 'supply' ? '#485d6b' : '#63564e')
      material.emissive.set(flowColors[flow])
      material.emissiveIntensity = active ? .11 : 0
      arrow.visible = active
    },
  }
}

const at = (p: Vector3, y: number, z = p.z) => new Vector3(p.x, y, z)

export function buildPipes(fws: Ports, tcs: Ports, rackA: Ports, rackB: Ports) {
  const group = new Group()
  const piping: Pipe[] = []
  const facility = new Vector3(fws.supply.x - 1.54, 3.504, .42)
  for (const flow of ['supply', 'return'] as const) {
    const cold = flow === 'supply'
    const primary = fws[flow]
    const secondary = tcs[flow]
    const a = rackA[flow]
    const b = rackB[flow]
    const plantY = cold ? 3.48 : 3.588
    const plantZ = cold ? .408 : -1.01
    const headerY = cold ? 3.84 : 3.55
    const headerZ = cold ? -.790 : -.218
    const headA = new Vector3(a.x, headerY, headerZ)
    const headB = new Vector3(b.x, headerY, headerZ)
    const outer = new Vector3(facility.x, plantY, plantZ)

    piping.push(addPipe(group, [primary, at(primary, plantY), at(primary, plantY, plantZ), outer], .073,
      flow, facilityRoute, cold))
    piping.push(addPipe(group, [secondary, at(secondary, headerY), at(secondary, headerY, headerZ), headA],
      .076, flow, rackRoutes, !cold))
    piping.push(addPipe(group, [headA, headB], .076, flow, ['rack-b'], !cold))
    fitting(group, outer, across, .211, true)
    fitting(group, at(primary, primary.y + .014), up, .2794, true)
    fitting(group, at(secondary, secondary.y + .014), up, .2794, true)

    for (const [point, tap, route] of [[a, headA, 'rack-a'], [b, headB, 'rack-b']] as const) {
      const reducer = at(tap, tap.y - .157)
      const bend = at(point, point.y + .315, tap.z)
      piping.push(addPipe(group, [tap, reducer], .044, flow, [route], !cold))
      piping.push(addPipe(group, [reducer, bend, at(point, point.y + .158), point], .029,
        flow, [route], !cold))
      fitting(group, tap, across, .174)
      fitting(group, reducer, up, .097)
      fitting(group, at(point, point.y + .022), up, .083)
    }
  }
  return {
    group,
    piping,
    facility,
    select(route: RouteId) {
      for (const pipe of piping) pipe.select(route)
    },
  }
}

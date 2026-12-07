import {
  CubicBezierCurve3, CurvePath, CylinderGeometry, Group, LineCurve3, Mesh,
  MeshStandardMaterial, QuadraticBezierCurve3, TubeGeometry, Vector3, type Curve, type Object3D,
} from 'three'
import { closeHeaderEnd, hoseRadius, mountCduFlange, mountHoseEnd, mountTakeoff,
  pipeRadius, rubberHose, steelPipe } from '../cdu-loop/pipe-fittings'
import { buildValve, valveDimensions } from './valve-model'

export type Rack = 'a' | 'b'
export type Flow = 'supply' | 'return'
export type Position = 'open' | 'closed' | 'unknown'
export const rackIds = ['a', 'b'] as const
export const flows = ['supply', 'return'] as const

const up = new Vector3(0, 1, 0)
const right = new Vector3(1, 0, 0)
const union = new MeshStandardMaterial({ color: '#b2b5ac', roughness: .30, metalness: .80 })
const band = {
  supply: new MeshStandardMaterial({ color: '#44747b', roughness: .50, metalness: .24 }),
  return: new MeshStandardMaterial({ color: '#966543', roughness: .50, metalness: .24 }),
}

function anchor(model: Object3D, name: string) {
  const point = model.getObjectByName(name)
  if (!point) throw new Error('设备模型缺少供回液接口 ' + name)
  return point.getWorldPosition(new Vector3())
}

function bentPath(points: Vector3[], radius: number) {
  const path = new CurvePath<Vector3>()
  let start = points[0]
  for (let i = 1; i < points.length - 1; i++) {
    const corner = points[i], next = points[i + 1]
    const before = start.clone().sub(corner)
    const after = next.clone().sub(corner)
    if (before.lengthSq() < 1e-8 || after.lengthSq() < 1e-8) continue
    const trim = Math.min(radius, before.length() * .48, after.length() * .48)
    const a = corner.clone().addScaledVector(before.normalize(), trim)
    const b = corner.clone().addScaledVector(after.normalize(), trim)
    path.add(new LineCurve3(start, a))
    path.add(new QuadraticBezierCurve3(a, corner, b))
    start = b
  }
  path.add(new LineCurve3(start, points[points.length - 1]))
  return path
}

function supplyHeaderPath(start: Vector3, end: Vector3) {
  // Offset the supply toward the racks before turning across the return riser.
  // The three quarter-turns use 229 mm centerline sweeps and straight tangents.
  const offsetX = start.x + .53
  const radius = .2286
  const handle = 4 / 3 * Math.tan(Math.PI / 8) * radius
  const points = [start, new Vector3(start.x, end.y, start.z),
    new Vector3(offsetX, end.y, start.z), new Vector3(offsetX, end.y, end.z), end]
  const path = new CurvePath<Vector3>()
  let entry = start
  for (let i = 1; i < points.length - 1; i++) {
    const corner = points[i]
    const incoming = corner.clone().sub(points[i - 1]).normalize()
    const outgoing = points[i + 1].clone().sub(corner).normalize()
    const a = corner.clone().addScaledVector(incoming, -radius)
    const b = corner.clone().addScaledVector(outgoing, radius)
    path.add(new LineCurve3(entry, a))
    path.add(new CubicBezierCurve3(a, a.clone().addScaledVector(incoming, handle),
      b.clone().addScaledVector(outgoing, -handle), b))
    entry = b
  }
  path.add(new LineCurve3(entry, end))
  return path
}

function tube(group: Group, path: Curve<Vector3>, radius: number, material = steelPipe, segments = 56) {
  const mesh = new Mesh(new TubeGeometry(path, segments, radius, 20, false), material)
  group.add(mesh)
  return mesh
}

function collar(group: Group, point: Vector3, axis: Vector3, top: number, bottom: number,
  length: number, material = union, sides = 32) {
  const mesh = new Mesh(new CylinderGeometry(top, bottom, length, sides), material)
  mesh.position.copy(point)
  mesh.quaternion.setFromUnitVectors(up, axis)
  group.add(mesh)
}

export function buildDistribution(cdu: Object3D, racks: Record<Rack, Object3D>) {
  const group = new Group()
  const headers = new Group()
  group.add(headers)
  const units: { rack: Rack; flow: Flow; branch: Group; valve: ReturnType<typeof buildValve>; center: Vector3; detail(active: boolean): void }[] = []
  const outlet = valveDimensions.pipeEndX
  const r = valveDimensions.tubeRadius
  for (const flow of flows) {
    const supply = flow === 'supply'
    // Raised-face offsets measured on the same Vertiv CAD used by 供回.
    const face = anchor(cdu, 'tcs_' + flow).add(supply ?
      new Vector3(.007069, -.002495, .000303) : new Vector3(.004271, -.002536, .000811))
    const start = mountCduFlange(headers, face)
    const y = supply ? 3.62 : 3.84
    const z = supply ? .73 : -.26
    const end = new Vector3(racks.b.position.x + .14, y, z)
    const header = supply ? supplyHeaderPath(start, end)
      : bentPath([start, new Vector3(start.x, y, start.z), new Vector3(start.x, y, z), end], .15)
    tube(headers, header, pipeRadius, steelPipe, supply ? 128 : 56)
    closeHeaderEnd(headers, end, right)
    for (const rack of rackIds) {
      const branch = new Group()
      group.add(branch)
      const port = anchor(racks[rack], 'spt_liq_' + flow)
      const tap = new Vector3(racks[rack].position.x - .34, y, z)
      mountTakeoff(branch, tap)
      // Site-side tee, reduced branch, horizontal sample valve and crimped
      // drop hose; the device-side mating halves remain part of the source CAD.
      collar(branch, tap.clone().addScaledVector(up, -.183), up, .051, r, .102)
      const center = tap.clone().add(new Vector3(.35, -.54, 0))
      const inlet = center.clone().addScaledVector(right, -outlet)
      tube(branch, bentPath([tap.clone().addScaledVector(up, -.234),
        new Vector3(tap.x, center.y, z), inlet], .069), r)
      const valve = buildValve('open')
      valve.group.position.copy(center)
      valve.group.userData.valveKey = { rack, flow }
      branch.add(valve.group)
      const exit = center.clone().addScaledVector(right, outlet)
      const drop = center.clone().add(new Vector3(outlet + .13, -.15, 0))
      tube(branch, bentPath([exit, new Vector3(drop.x, exit.y, z), drop], .057), r)
      collar(branch, exit.clone().addScaledVector(right, .056), right, r + .0008, r + .0008, .019, band[flow])
      collar(branch, drop.clone().addScaledVector(up, -.012), up, .015, .023, .024, union, 6)
      const sleeve = drop.clone().addScaledVector(up, -.044)
      collar(branch, sleeve, up, .023, .023, .040)
      for (const offset of [-.011, 0, .011]) {
        collar(branch, sleeve.clone().addScaledVector(up, offset), up, .0238, .0238, .003)
      }
      const hose = drop.clone().addScaledVector(up, -.064)
      const rackFitting = new Group()
      branch.add(rackFitting)
      const joint = mountHoseEnd(rackFitting, port)
      const sag = Math.min(.42, (hose.y - joint.y) * .6)
      const hoseMesh = tube(branch, new CubicBezierCurve3(hose, hose.clone().addScaledVector(up, -sag),
        joint.clone().addScaledVector(up, sag), joint), hoseRadius, rubberHose)
      units.push({ rack, flow, branch, valve, center, detail(active) {
        rackFitting.visible = !active
        // Keep the installed hose inside the sleeve. Crop its distant return
        // toward the rack when isolating the valve assembly for inspection.
        const { radialSegments } = hoseMesh.geometry.parameters
        hoseMesh.geometry.setDrawRange(0, active ? 12 * radialSegments * 6 : Infinity)
      } })
    }
  }
  return { group, headers, units }
}

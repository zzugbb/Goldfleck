import { Box3, Mesh, Vector3, type Object3D } from 'three'
import { convexHull, type Point } from '../perimeter-fence/clearance.ts'
// Millimetres. The parked cabinet envelope includes the handle.
export const pitch = 851,
  face = 320,
  hinge = { x: 401, z: 287 },
  spacing = 25
export const shelfTop = 825,
  thickness = 30,
  boxLift = 25,
  reach = 540,
  slide = 500
export const levels = [1050, 1075, 1100, 1125, 1150, 1175]
export const rad = (v: number) => (v * Math.PI) / 180
export const mm = (v: number) => v / 1000
export const sides = ['L', 'R']
export const axis = (i: number) => (i - 1) * pitch
export const opening = (i: number, degrees: number) => (i ? 1 : -1) * rad(degrees)
export function pickUp(headroom: number, progress: number) {
  const lift = Math.min(progress, headroom, boxLift)
  return {
    lift,
    travel: lift < boxLift ? 0 : progress - lift,
    blocked: progress > headroom && headroom < boxLift,
  }
}
// Capture the actual closed door outlines relative to the two hinges.
// Mirror X for the opposing door. Both then sweep in the same local direction.
export function outlines(doors: Object3D[]) {
  return doors.map((door, i) => {
    const points: Point[] = [],
      v = new Vector3()
    door.updateWorldMatrix(true, true)
    const inv = door.matrixWorld.clone().invert()
    door.traverse((o) => {
      if (!(o instanceof Mesh)) return
      const m = inv.clone().multiply(o.matrixWorld),
        p = o.geometry.attributes.position
      for (let k = 0; k < p.count; k++) {
        v.fromBufferAttribute(p, k).applyMatrix4(m)
        points.push([(i ? -1 : 1) * v.x * 1000, v.z * 1000])
      }
    })
    return convexHull(points)
  })
}
export function front(shapes: Point[][], degrees: number) {
  const s = Math.sin(rad(degrees)),
    c = Math.cos(rad(degrees))
  return (
    Math.round(
      1e5 * (hinge.z + Math.max(...shapes.map((path) => Math.max(...path.map(([x, z]) => x * s + z * c))))),
    ) / 1e5
  )
}
export function clearance(shapes: Point[][], distance: number, goal: number) {
  // The handle controls the first portion of the sweep. The free edges
  // then take over. The joint envelope grows monotonically to 90°.
  const stop = face + distance
  let angle = goal
  if (front(shapes, goal) > stop) {
    let lo = 0,
      hi = goal
    for (let k = 0; k < 30; k++) {
      const m = (lo + hi) / 2
      if (front(shapes, m) > stop) hi = m
      else lo = m
    }
    angle = Math.floor(lo * 10) / 10
  }
  return { angle, space: stop - front(shapes, angle), blocked: angle < goal }
}
export function footprint(cart: Object3D, bench: Object3D) {
  const car = new Box3().setFromObject(cart, true),
    desk = new Box3().setFromObject(bench, true)
  const gap = Math.round(1000 * (desk.min.z - face / 1000)),
    depth = Math.round(1000 * (car.max.z - car.min.z))
  return { gap, depth, offset: -1000 * car.min.z, max: gap - depth }
}

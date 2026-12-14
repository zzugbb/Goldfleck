import { Box3, Raycaster, Vector3, type Object3D } from 'three'
export const cases = [
  { width: 940, height: 475, seam: 360, x: -556 },
  { width: 730, height: 365, seam: 250, x: 546 },
]
export const deck = 780,
  depth = 770,
  pivotZ = -393,
  trayY = 206,
  seat = 38
export const pocket = { width: 656, depth: 468 },
  liner = { width: 760, depth: 580, height: 146 }
export const mm = (n: number) => n / 1000
export const rad = (n: number) => (n * Math.PI) / 180
const phase = (v: number, a: number, b: number) => Math.min(1, Math.max(0, (v - a) / (b - a)))
// Y/Z coordinates about the rear hinge. Two equal links unfold towards the front.
export const lidLimit = 102
export const stayBase = { y: -55, z: 95 }
export const stayTop = { y: 46, z: 185 }
function stayVector(angle: number) {
  const c = Math.cos(rad(angle)),
    s = Math.sin(rad(angle))
  return {
    y: stayTop.y * c + stayTop.z * s - stayBase.y,
    z: stayTop.z * c - stayTop.y * s - stayBase.z,
  }
}
const limit = stayVector(lidLimit)
export const armLength = Math.hypot(limit.y, limit.z) / 2
export function stayAngles(angle: number) {
  const { y, z } = stayVector(angle)
  const axis = Math.atan2(z, y)
  const bend = Math.acos(Math.min(1, Math.hypot(y, z) / (2 * armLength)))
  return { lower: axis + bend, upper: axis - bend + Math.PI + rad(angle) }
}
export function pose(percent: number) {
  return {
    turn: rad(90) * phase(percent, 0, 9),
    rise: 12 * phase(percent, 9, 14),
    swing: rad(54) * phase(percent, 14, 24),
    angle: lidLimit * phase(percent, 24, 100),
  }
}
export function envelope(obj: Object3D) {
  const size = new Box3().setFromObject(obj, true).getSize(new Vector3())
  const round = (n: number) => Math.round(n * 1e5) / 100
  return { width: round(size.x), depth: round(size.z), height: round(size.y) }
}
export type Size = { width: number; depth: number }
export function fit(opening: Size, load: Size, shift = 0) {
  const half = (opening.width - load.width) / 2
  const front = (opening.depth - load.depth) / 2
  const left = half + shift,
    right = half - shift
  return { left, right, front, ok: Math.min(left, right, front) >= 0 }
}
export function packing(load: Size, shift: number, percent: number) {
  const gap = fit(pocket, load, shift)
  const desired = 240 * (1 - percent / 100)
  const stop = liner.height - seat
  return { ...gap, lift: gap.ok ? desired : Math.max(stop, desired), blocked: !gap.ok && desired <= stop }
}
// Measure the inside of the rolled hem, excluding corner mitres and the external clamps.
export function pan(cart: Object3D) {
  const tray = cart.getObjectByName('UPPER_TRAY')!
  const sheet = tray.children.find((n) => n.name.startsWith('Pressed_tray'))!
  tray.updateWorldMatrix(true, true)
  const center = tray.getWorldPosition(new Vector3())
  const top = new Box3().setFromObject(sheet, true).max.y
  const origin = center.clone()
  origin.y = top - 0.004
  const span = (axis: Vector3) => new Raycaster(origin, axis).intersectObject(sheet, true)[0]?.distance
  const x = span(new Vector3(1, 0, 0)),
    z = span(new Vector3(0, 0, 1))
  if (!Number.isFinite(x + z)) throw Error('Missing rim')
  return {
    width: Math.round(x * 20000) / 10,
    depth: Math.round(z * 20000) / 10,
    center,
    lip: Math.round((top - center.y) * 1000),
  }
}
export function loading(opening: Size & { lip: number }, load: Size, quarter: boolean, percent: number) {
  const size = quarter ? { width: load.depth, depth: load.width } : load
  const gap = fit(opening, size)
  const desired = 180 * (1 - percent / 100)
  return {
    ...gap,
    size,
    lift: gap.ok ? desired : Math.max(desired, opening.lip + 1),
    blocked: !gap.ok && desired <= opening.lip + 1,
  }
}

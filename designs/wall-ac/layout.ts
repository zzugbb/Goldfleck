// Millimetres. The component sample and the two building envelopes are independent.
export const unit = { width: 1160, height: 330, depth: 285, panel: [0, 149, 262], vane: [-30, -158, 126] }
export const lines = [
  { name: 'GAS', y: 54, x: -765, r: 6.35, outer: 21 },
  { name: 'LIQUID', y: -14, x: -834, r: 3.175, outer: 17 },
]
export const rad = (a: number) => (a * Math.PI) / 180
// Extract only after raising the lid. Clear the lower guide before descending.
// The outlet stays parked during service, independent of the access panel.
export function pose(lift: number, left: number, right: number, tilt = 0) {
  const filter = (t: number) => [0, -211 * Math.max(0, (t - 0.25) / 0.75), 60 * Math.min(1, t * 4) + 37 * t]
  return {
    lid: -rad(Math.max(lift, left > 0 || right > 0 ? 72 : 0)),
    left: filter(left),
    right: filter(right),
    vane: rad(tilt - 28),
  }
}

// A drive close-up can temporarily switch from service to the inside controls.
// Only an explicit return should undo that switch.
export type Overview = { view: number; cut: boolean }
export function exitInspection(view: number, origin: Overview | undefined, action: 'return' | 'adjust') {
  if (origin && (action === 'return' || origin.view === view)) {
    return { ...origin, restoreCamera: true }
  }
  return { view, cut: false, restoreCamera: false }
}

export const floors = [
  { x: 5250, y: 2270, z: -8405, w: 1160, h: 330, d: 285 },
  { x: 3400, y: 7270, z: -7405, w: 1750, h: 580, d: 410 },
]
export const roof = 9855
export const edgeX = floors[1].x + floors[1].w / 2
export function risers(level: number, move: number) {
  const f = floors[level],
    exit = f.x - f.w / 2
  return [52, 38].map((r, i) => {
    const side = i ? -85 : 85
    const x = exit - 350 + side + (level === 0 ? move : 0)
    const z = floors[1].z + 185,
      y = f.y + side * 0.62,
      turn = roof - 830 + side
    return {
      x,
      r,
      z,
      gap: x - r - edgeX,
      path: [
        [exit, y, f.z + 185],
        [x, y, f.z + 185],
        ...(level ? [] : [[x, y, z]]),
        [x, turn, z],
        [x, turn, -10510],
        [x, roof, -10510],
      ],
    }
  })
}

// A sloping inlet tangent to a circular bend. Both the GLB and the overlay
// follow this centreline, including the short straight socket at the tray.
const radius = 44
const turnX = 634
const startX = 524
const slope = 6.25 / (turnX - startX)
const alpha = Math.atan(slope)
const cy = -66 - slope * (turnX - startX) - radius * Math.hypot(1, slope)
export const drainProfile = {
  startX,
  turnX,
  radius,
  cy,
  alpha,
  slope,
  wallY: -66 - slope * (571 - startX),
  tangentX: turnX + radius * Math.sin(alpha),
  arc: Array.from({ length: 33 }, (_, i) => {
    const a = alpha + ((Math.PI / 2 - alpha) * i) / 32
    return [turnX + radius * Math.sin(a), cy + radius * Math.cos(a), a]
  }),
}
export function drainRoute() {
  const arc = drainProfile.arc.map(([x, y]) => [x, y, 196])
  return [[-505, -57, 196], [489, -66, 196], [startX, -66, 196], ...arc, [678, -299, 196]]
}

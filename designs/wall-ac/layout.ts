// Millimetres. The component sample and the two building envelopes are independent.
export const unit = { width: 1160, height: 330, depth: 285, panel: [0, 149, 262], vane: [-30, -158, 126] }
export const lines = [
  { name: 'GAS', y: 54, x: -765, r: 6.35, outer: 21 },
  { name: 'LIQUID', y: -14, x: -834, r: 3.175, outer: 17 },
]
export const rad = (a: number) => (a * Math.PI) / 180
// Extract only after raising the lid. Clear the lower guide before descending.
export function pose(lift: number, left: number, right: number, tilt: number) {
  const filter = (t: number) => [0, -211 * Math.max(0, (t - 0.25) / 0.75), 60 * Math.min(1, t * 4) + 37 * t]
  return {
    lid: -rad(Math.max(lift, left > 0 || right > 0 ? 72 : 0)),
    left: filter(left),
    right: filter(right),
    vane: rad(tilt - 28),
  }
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

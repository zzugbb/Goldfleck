// Millimetres from the fan centre. The air travels from +Z to −Z.
export const fan = {
  port: [500, 250],
  pitch: [522, 272],
  rim: [543, 293],
  half: 266,
  joint: 4,
  flex: 120,
  transition: 180,
  pivot: [0, -136, 210],
  rotor: [0, -94, -58],
  wallEnd: 1440,
  roomFace: [3405, 4405],
  axis: 2510,
  trayDrop: 360,
} as const
export const flexCenter = fan.half + fan.joint + fan.flex / 2
export const reducerStart = flexCenter + fan.flex / 2 + fan.joint
export const end = reducerStart + fan.transition
export function fitRun(level: number, offset: number) {
  const center = fan.roomFace[level] - offset
  return { center, upstream: center - end - fan.wallEnd, gap: offset - end }
}
export const radians = (deg: number) => (deg * Math.PI) / 180
// A point on the swinging assembly is represented by (height, depth) from its hinge.
// On 0–90° both sine and cosine are nonnegative. Discard a point if another is below and behind it.
export function sweep(raw: number[][]) {
  const points: number[][] = []
  let lowest = Infinity
  for (const p of raw.sort((a, b) => a[1] - b[1] || a[0] - b[0])) {
    if (p[0] < lowest) {
      points.push(p)
      lowest = p[0]
    }
  }
  function contact(angle: number) {
    const c = Math.cos(radians(angle)),
      s = Math.sin(radians(angle))
    let drop = -Infinity,
      z = 0
    for (const [y0, z0] of points) {
      const depth = -fan.pivot[1] - y0 * c - z0 * s
      if (depth > drop) {
        drop = depth
        z = fan.pivot[2] - y0 * s + z0 * c
      }
    }
    return { drop, z }
  }
  // Each vertex can enter the horizontal obstruction twice in one swing.
  let limit = 90
  for (const [y, z] of points) {
    const r = Math.hypot(y, z),
      h = fan.trayDrop + fan.pivot[1]
    if (r < h || z >= 0) continue
    const first = Math.atan2(-z, -y) - Math.acos(h / r)
    if (first >= 0) limit = Math.min(limit, (first * 180) / Math.PI)
  }
  return { contact, limit }
}

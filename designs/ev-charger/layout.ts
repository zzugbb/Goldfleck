import { Vector3, CubicBezierCurve3 } from 'three'

// Millimetres. The base is the origin and +Z runs down the length of the bay.
export const v = (x: number, y: number, z: number) => new Vector3(x, y, z)
export const bay = { left: -400, right: 2400, start: 500, end: 5600 }
export const vehicle = { width: 1730, length: 4400, front: 660, portZ: 4670, portY: 905 }
export const dock = v(87, 1275, 286)
export const gland = v(-140, 1020, 162)
export const tipDepth = 34.5
export const tail = v(0, -94.2, 207)
export const cableLength = 5000,
  cableRadius = 8.5
export function socket(offset: number) {
  return v(1000 + offset - vehicle.width / 2 - 14, vehicle.portY, vehicle.portZ)
}
// Coordinates on the connector are measured from the tip. In both poses
// the cable leaves along the diagonal strain relief.
export function pose(offset: number | null) {
  const yaw = offset === null ? 0 : -Math.PI / 2
  const root = (offset === null ? dock.clone() : socket(offset)).add(
    offset === null ? v(0, 0, -tipDepth) : v(tipDepth, 0, 0),
  )
  const end = tail
    .clone()
    .applyAxisAngle(v(0, 1, 0), yaw)
    .add(root)
  return { root, yaw, end }
}
export function length(points: Vector3[]) {
  let total = 0
  for (let i = 1; i < points.length; i++) total += points[i - 1].distanceTo(points[i])
  return total
}
function solve(curve: (value: number) => Vector3[], low: number, high: number) {
  for (let i = 0; i < 27; i++) {
    const mid = (low + high) / 2
    if (length(curve(mid)) < cableLength) low = mid
    else high = mid
  }
  const points = curve((low + high) / 2)
  if (Math.abs(length(points) - cableLength) > 0.01) throw Error('线长超出样板范围')
  return points
}
export function connected(offset: number) {
  const { end } = pose(offset)
  // Limit chord-length error to 0.005 mm across the 41 parking positions.
  return solve(
    (sag) =>
      new CubicBezierCurve3(
        gland,
        gland.clone().add(v(0, -sag, 0)),
        end.clone().add(v(-sag * 0.63, -sag * 0.63, 0)),
        end,
      ).getPoints(720),
    0,
    1750,
  )
}
export function parked() {
  const { end } = pose(null)
  return solve(
    (drop) => {
      const top = 875,
        bottom = top - drop,
        r = 140
      const points = [gland]
      for (let i = 0; i < 5; i++) {
        const lower = i % 2 === 0,
          c = lower ? bottom : top
        const z = 162 + 20 * i
        // The turns advance in depth only on their straight drops.
        const p = points.at(-1)!
        for (let j = 1; j <= 10; j++) {
          const t = j / 10
          points.push(v(lower ? -r : r, p.y + (c - p.y) * t, p.z + (z - p.z) * t * t * (3 - 2 * t)))
        }
        for (let j = 1; j <= 48; j++) {
          const a = (lower ? Math.PI : 0) + (Math.PI * j) / 48
          points.push(v(r * Math.cos(a), c + r * Math.sin(a), z))
        }
      }
      const p = points.at(-1)!
      points.push(
        ...new CubicBezierCurve3(p, p.clone().add(v(0, 290, 0)), end.clone().add(v(0, -212, 212)), end)
          .getPoints(80)
          .slice(1),
      )
      return points
    },
    210,
    670,
  )
}
export function readings(offset: number) {
  const points = connected(offset)
  const edge = points.reduce((p, t) => (p.x < t.x ? p : t))
  const low = points.reduce((p, t) => (p.y < t.y ? p : t))
  return {
    points,
    edge,
    low,
    margin: edge.x - cableRadius - bay.left,
    height: low.y - cableRadius,
    straight: gland.distanceTo(points.at(-1)!),
    gap: vehicle.front - bay.start,
    spacing: vehicle.front - dock.z,
  }
}

export const contacts = [
  [-8.5, 12, 4.5],
  [8.5, 12, 4.5],
  [-16.5, 0, 6.5],
  [0, 0, 6.5],
  [16.5, 0, 6.5],
  [-8.5, -14, 6.5],
  [8.5, -14, 6.5],
] as const

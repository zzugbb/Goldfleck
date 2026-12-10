export type Point = readonly [x: number, z: number]

const tau = Math.PI * 2
const epsilon = 1e-9
const cross = (a: Point, b: Point) => a[0] * b[1] - a[1] * b[0]
const subtract = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1]]
const dot = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1]

export function convexHull(points: readonly Point[]): Point[] {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const half = (ordered: Point[]) => {
    const chain: Point[] = []
    for (const point of ordered) {
      while (chain.length > 1 &&
        cross(subtract(chain.at(-1)!, chain.at(-2)!), subtract(point, chain.at(-1)!)) <= epsilon) {
        chain.pop()
      }
      chain.push(point)
    }
    return chain.slice(0, -1)
  }
  return [...half(sorted), ...half(sorted.reverse())]
}

export function steeringAngle(radius: number, wheelbase: number) {
  return Math.atan2(wheelbase, radius)
}

export function rotate([x, z]: Point, angle: number): Point {
  return [x * Math.cos(angle) - z * Math.sin(angle), x * Math.sin(angle) + z * Math.cos(angle)]
}

// The load roller midpoint rolls tangent to the circle. The steering axle
// trails behind it along the truck's forward axis.
export function turnStart(points: readonly Point[], radius: number, wheelbase: number): Point[] {
  return points.map(([x, z]) => [radius - z, x - wheelbase])
}

function closestOnEdge(a: Point, b: Point): Point {
  const edge = subtract(b, a)
  const t = Math.min(1, Math.max(0, -dot(a, edge) / dot(edge, edge)))
  return [a[0] + t * edge[0], a[1] + t * edge[1]]
}

function rayRadii(polygon: readonly Point[], angle: number) {
  const direction: Point = [Math.cos(angle), Math.sin(angle)]
  const hits: number[] = []
  for (let index = 0; index < polygon.length; index++) {
    const point = polygon[index]
    const edge = subtract(polygon[(index + 1) % polygon.length], point)
    const denominator = cross(direction, edge)
    if (Math.abs(denominator) < epsilon) continue
    const where = cross(point, direction) / denominator
    const radius = cross(point, edge) / denominator
    if (where >= -epsilon && where <= 1 + epsilon && radius >= 0) hits.push(radius)
  }
  return hits
}

// Polygons in this sample sit entirely to the right of the turn centre.
// During rotation an edge can contribute its endpoints, its perpendicular
// foot, or its intersections with the first or last ray of the angle interval.
export function makeSweep(polygon: readonly Point[]) {
  const vertexAngles = polygon.map(([x, z]) => Math.atan2(z, x))
  const start = Math.min(...vertexAngles)
  const end = Math.max(...vertexAngles)
  const extrema = polygon.flatMap((point, index) => [point, closestOnEdge(point, polygon[(index + 1) % polygon.length])])
    .map(point => ({ point, angle: Math.atan2(point[1], point[0]), radius: Math.hypot(...point) }))
  const nearest = extrema.reduce((best, item) => item.radius < best.radius ? item : best)
  const farthest = extrema.reduce((best, item) => item.radius > best.radius ? item : best)

  return {
    inner: nearest.radius,
    outer: farthest.radius,
    innerPoint: nearest.point,
    outerPoint: farthest.point,
    start,
    end,
    boundary(turn: number): { inner: Point[]; outer: Point[] } {
      const inner: Point[] = []
      const outer: Point[] = []
      const steps = Math.ceil((end + turn - start) / (tau / 720))
      // Include exact angular events in addition to drawing samples.
      const angles = new Set(Array.from({ length: steps + 1 }, (_, i) => start + (end + turn - start) * i / steps))
      for (const point of extrema) {
        angles.add(point.angle)
        angles.add(point.angle + turn)
      }
      for (const angle of [...angles].sort((a, b) => a - b)) {
        const from = angle - turn
        const hits = [...rayRadii(polygon, from), ...rayRadii(polygon, angle)]
        for (const point of extrema) {
          if (point.angle >= from - epsilon && point.angle <= angle + epsilon) hits.push(point.radius)
        }
        if (hits.length) {
          inner.push(rotate([Math.min(...hits), 0], angle))
          outer.push(rotate([Math.max(...hits), 0], angle))
        }
      }
      return { inner, outer }
    },
  }
}

export function clearance(sweep: { inner: number; outer: number }, innerWall: number, outerWall: number) {
  return { inner: sweep.inner - innerWall, outer: outerWall - sweep.outer }
}

export function atRadius(point: Point, radius: number): Point {
  const scale = radius / Math.hypot(...point)
  return [point[0] * scale, point[1] * scale]
}

export function gapMillimetres(distance: number) {
  return Math.floor(distance * 1000 + 1e-7)
}

export function formatGap(distance: number) {
  const mm = gapMillimetres(distance)
  return `${mm < 0 ? '−' : '+'}${Math.abs(mm)} mm`
}

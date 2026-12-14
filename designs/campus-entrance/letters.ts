import { ExtrudeGeometry, Path, Shape, Vector2 } from 'three'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'

// Walk the oriented boundaries of the filled pixels, including counters such as the inside of 园.
export function contours(pixels: Uint8Array, width: number) {
  const edges = new Map<number, number[]>(),
    stride = width + 1
  function edge(a: number, b: number) {
    const outgoing = edges.get(a)
    if (outgoing) outgoing.push(b)
    else edges.set(a, [b])
  }
  for (let i = 0; i < pixels.length; i++) {
    if (pixels[i] < 128) continue
    const x = i % width,
      a = i + Math.floor(i / width),
      b = a + 1,
      c = b + stride,
      d = a + stride
    if (!(pixels[i - width] >= 128)) edge(a, b)
    if (x === width - 1 || pixels[i + 1] < 128) edge(b, c)
    if (!(pixels[i + width] >= 128)) edge(c, d)
    if (x === 0 || pixels[i - 1] < 128) edge(d, a)
  }
  const loops: Vector2[][] = []
  for (const start of edges.keys()) {
    while (edges.has(start)) {
      const loop: Vector2[] = []
      let p = start,
        last = 0
      do {
        const out = edges.get(p)!
        const right = Math.abs(last) === 1 ? last * stride : -last / stride
        const next = out.splice(Math.max(0, out.indexOf(p + right)), 1)[0]
        if (!out.length) edges.delete(p)
        if (last !== next - p) loop.push(new Vector2(p % stride, -Math.floor(p / stride)))
        last = next - p
        p = next
      } while (p !== start)
      if (loop.length >= 4) loops.push(loop)
    }
  }
  return loops
}
function simplify(path: Vector2[], first: number, end: number, points: Vector2[]) {
  const a = path[first],
    delta = path[end].clone().sub(a)
  let far = 1.2,
    index = -1
  for (let i = first + 1; i < end; i++) {
    const p = path[i].clone().sub(a)
    const dist = p
      .addScaledVector(delta, -Math.max(0, Math.min(1, p.dot(delta) / (delta.lengthSq() || 1))))
      .lengthSq()
    if (dist > far) {
      far = dist
      index = i
    }
  }
  if (index < 0) points.push(a)
  else {
    simplify(path, first, index, points)
    simplify(path, index, end, points)
  }
}
export function relief(pixels: Uint8Array, width: number) {
  const paths = contours(pixels, width)
    .map((loop) => {
      const points: Vector2[] = []
      simplify([...loop, loop[0]], 0, loop.length, points)
      return points
    })
    .filter((l) => l.length > 2)
  const shapes: Shape[] = []
  const inside = (p: Vector2, loop: Vector2[]) => {
    let hits = 0
    for (let i = 0; i < loop.length; i++) {
      const a = loop[i],
        b = loop[(i + 1) % loop.length]
      if (a.y > p.y !== b.y > p.y && p.x < a.x + ((p.y - a.y) * (b.x - a.x)) / (b.y - a.y)) hits++
    }
    return hits % 2 === 1
  }
  // The outer contour of a component is encountered before any of its holes.
  for (const loop of paths) {
    const area = loop.reduce((s, p, i) => s + p.cross(loop[(i + 1) % loop.length]), 0)
    if (area < 0) shapes.push(new Shape(loop))
    else
      [...shapes]
        .reverse()
        .find((s) => inside(loop[0], s.getPoints()))
        ?.holes.push(new Path(loop))
  }
  if (!shapes.length) throw Error('名称中没有可显示的字符')
  const geo = new ExtrudeGeometry(shapes, { depth: 1, bevelEnabled: false })
  geo.computeBoundingBox()
  const { min, max } = geo.boundingBox!
  const scale = Math.min(3.5 / (max.x - min.x), 0.645 / (max.y - min.y))
  geo.deleteAttribute('uv')
  geo.translate(-(min.x + max.x) / 2, -(min.y + max.y) / 2, 0)
  geo.scale(scale, scale, 0.072)
  geo.clearGroups()
  const result = mergeVertices(geo, 1e-6)
  geo.dispose()
  return result
}

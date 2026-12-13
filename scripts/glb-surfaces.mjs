import { BufferAttribute } from 'three'
import { crc32, deflateSync } from 'node:zlib'

function chunk(type, data) {
  const bytes = Buffer.concat([Buffer.from(type), data])
  const a = Buffer.alloc(4),
    b = Buffer.alloc(4)
  a.writeUInt32BE(data.length)
  b.writeUInt32BE(crc32(bytes))
  return Buffer.concat([a, bytes, b])
}
export function png(w, h, channels, sample) {
  const header = Buffer.alloc(13)
  header.writeUInt32BE(w)
  header.writeUInt32BE(h, 4)
  header[8] = 8
  header[9] = channels === 3 ? 2 : 0
  const stride = w * channels + 1
  const pixels = Buffer.alloc(stride * h)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) pixels.set(sample(x, y), y * stride + x * channels + 1)
  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(pixels)),
    chunk('IEND', Buffer.alloc(0)),
  ])
}
// Periodic relief at a physical grain scale. Asphalt has flat, irregular
// aggregate faces separated by binder. Slabs have tiny air voids in a brushed
// cement paste. Height and albedo are sampled from the same inclusions.
export function surface(asphalt) {
  let seed = asphalt ? 3051 : 2007
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  const size = 512,
    count = size * size
  const at = (x, y) => (x & 511) + (y & 511) * size
  const field = Float32Array.from({ length: count }, () => random() - 0.5)
  const color = new Float32Array(count),
    height = new Float32Array(count)
  function noise(x, y, step) {
    const u = (x % step) / step,
      v = (y % step) / step
    const a = x - (x % step),
      b = y - (y % step)
    const row = (t) => field[at(a, t)] * (1 - u) + field[at(a + step, t)] * u
    return row(b) * (1 - v) + row(b + step) * v
  }
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = at(x, y)
      const dust = field[i] * 22 + noise(x, y, 2) * 17 + noise(x, y, 8) * 12
      const paste = noise(x, y, 64) * 21 + noise(x, y, 32) * 10
      const sweep = asphalt ? 0 : field[at(Math.floor(x / 64), y)] * 4 + field[at(0, y)] * 6
      color[i] = (asphalt ? 188 : 217) + dust + paste + sweep
      height[i] = dust * 0.65 + sweep
    }
  for (let j = 0; j < (asphalt ? 16200 : 7400); j++) {
    const x = random() * size,
      y = random() * size
    const r = asphalt ? 1 + random() ** 2 * 5.9 : 0.45 + random() ** 4 * 2.45
    const stretch = 1 + random() * 0.9,
      angle = random() * Math.PI
    const cos = Math.cos(angle),
      sin = Math.sin(angle)
    const pit = !asphalt && random() < 0.43
    const tone = asphalt ? random() * 82 - 8 : pit ? -42 - random() * 56 : random() * 55 - 35
    const relief = asphalt ? 24 + random() * 33 : pit ? -45 : 6
    for (let b = Math.floor(y - r); b <= y + r; b++)
      for (let a = Math.floor(x - r); a <= x + r; a++) {
        const i = at(a, b)
        const u = (a - x) * cos + (b - y) * sin,
          v = ((b - y) * cos - (a - x) * sin) * stretch
        const distance = asphalt
          ? Math.max(Math.abs(u), Math.abs(v), 0.68 * Math.abs(u + v), 0.79 * Math.abs(u - v))
          : Math.hypot(u, v)
        const coverage = Math.max(0, Math.min(1, (r - distance) * 1.6 + 0.2 * field[i]))
        if (!coverage) continue
        const value = (asphalt ? 194 : 215) + tone + field[i] * 20
        color[i] += (value - color[i]) * coverage
        height[i] += (relief + field[i] * 8 - height[i]) * coverage
      }
  }
  const base = png(size, size, 1, (x, y) => [Math.max(0, Math.min(255, Math.round(color[at(x, y)])))])
  const normal = png(size, size, 3, (x, y) => {
    const dx = height[at(x - 1, y)] - height[at(x + 1, y)]
    const dy = height[at(x, y - 1)] - height[at(x, y + 1)]
    const s = 127 / Math.hypot(127, dx, dy)
    return [Math.round(128 + s * dx), Math.round(128 + s * dy), Math.round(128 + s * 127)]
  })
  return [base, normal]
}
// Re-index only byte-identical vertices, including UVs and hard edge normals.
// No tolerance welding: the expanded streams must exactly match the originals.
export function indexExact(g) {
  if (g.index || g.attributes.position.count < 48) return
  const attrs = Object.entries(g.attributes)
  const data = attrs.map(([, a]) => Buffer.from(a.array.buffer, a.array.byteOffset, a.array.byteLength))
  const seen = new Map(),
    source = [],
    indices = []
  for (let i = 0; i < g.attributes.position.count; i++) {
    const key = data
      .map((bytes, k) => {
        const stride = attrs[k][1].itemSize * attrs[k][1].array.BYTES_PER_ELEMENT
        return bytes.toString('latin1', i * stride, (i + 1) * stride)
      })
      .join('')
    if (!seen.has(key)) {
      seen.set(key, source.length)
      source.push(i)
    }
    indices.push(seen.get(key))
  }
  if (source.length >= indices.length * 0.9) return
  for (const [name, a] of attrs) {
    const packed = new a.array.constructor(source.length * a.itemSize)
    source.forEach((i, j) =>
      packed.set(a.array.subarray(i * a.itemSize, (i + 1) * a.itemSize), j * a.itemSize),
    )
    g.setAttribute(name, new BufferAttribute(packed, a.itemSize, a.normalized))
  }
  g.setIndex(indices)
  const check = g.toNonIndexed()
  for (const [k, [name]] of attrs.entries()) {
    if (!Buffer.from(check.attributes[name].array.buffer).equals(data[k]))
      throw Error('顶点展开比对失败 ' + name)
  }
}

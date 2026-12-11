import { crc32, deflateSync } from 'node:zlib'

// These small, periodic maps are original. They describe changes in finish at close range,
// with the model's existing base colors providing the color of the underlying material.
export const finishMapSize = 256
const side = finishMapSize

function noise(x, y, columns, rows, seed) {
  const u = x * columns / side, v = y * rows / side
  const i = Math.floor(u), j = Math.floor(v)
  const smooth = t => t * t * (3 - 2 * t)
  const fx = smooth(u - i), fy = smooth(v - j)
  const hash = (a, b) => {
    const word = Math.imul((a + columns) % columns ^ seed, 374761393) + Math.imul((b + rows) % rows, 668265263)
    return ((Math.imul(word ^ (word >>> 13), 1274126177) >>> 0) / 4294967295) * 2 - 1
  }
  const low = hash(i, j) * (1 - fx) + hash(i + 1, j) * fx
  const high = hash(i, j + 1) * (1 - fx) + hash(i + 1, j + 1) * fx
  return low * (1 - fy) + high * fy
}

function chunk(type, bytes) {
  const payload = Buffer.concat([Buffer.from(type), bytes])
  const length = Buffer.alloc(4), checksum = Buffer.alloc(4)
  length.writeUInt32BE(bytes.length)
  checksum.writeUInt32BE(crc32(payload))
  return Buffer.concat([length, payload, checksum])
}

function png(values) {
  const header = Buffer.alloc(13)
  header.writeUInt32BE(side)
  header.writeUInt32BE(side, 4)
  header[8] = 8
  header[9] = 2
  const stride = side * 3
  const rows = Buffer.alloc((stride + 1) * side)
  for (let y = 0; y < side; y++) values.copy(rows, y * (stride + 1) + 1, y * stride, (y + 1) * stride)
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', header),
    chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))])
}

const profiles = {
  powder: { seed: 121, bands: [76, 76], modulation: .028, relief: .41, variation: .10 },
  zinc: { seed: 359, bands: [11, 67], modulation: .071, relief: .57, variation: .20 },
  iron: { seed: 273, bands: [37, 43], modulation: .063, relief: .69, variation: .17 },
}

export function finishMaps(profile) {
  const { seed, bands, modulation, relief, variation } = profiles[profile]
  const normal = Buffer.alloc(side * side * 3)
  const color = Buffer.alloc(normal.length)
  const roughness = Buffer.alloc(normal.length)
  const height = (x, y) => noise(x, y, bands[0], bands[1], seed) * .73 + noise(x, y, 129, 131, seed + 185) * .27
  const byte = value => Math.round(255 * Math.max(0, Math.min(1, value)))
  for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) {
    const offset = (y * side + x) * 3
    const broad = noise(x, y, 7, 9, seed + 61)
    const grain = height(x, y)
    const shade = byte(1 - modulation * (.66 + .34 * broad + .3 * grain))
    color.fill(shade, offset, offset + 3)
    roughness[offset] = 255
    roughness[offset + 1] = byte(1 - variation * (.64 + .28 * broad - .26 * grain))
    roughness[offset + 2] = 255
    const dx = (height(x - 1, y) - height(x + 1, y)) * relief
    const dy = (height(x, y + 1) - height(x, y - 1)) * relief
    const inverse = 1 / Math.hypot(dx, dy, 1)
    normal[offset] = byte(.5 + dx * inverse / 2)
    normal[offset + 1] = byte(.5 + dy * inverse / 2)
    normal[offset + 2] = byte(.5 + inverse / 2)
  }
  return { color: png(color), normal: png(normal), roughness: png(roughness) }
}

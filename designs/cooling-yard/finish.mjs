import { fileURLToPath } from 'node:url'
import { BufferAttribute } from 'three'
import { crc32, deflateSync } from 'node:zlib'
import { readGlb, writeGlb, packGlb, writeAtomic } from '../../scripts/pack-glb.mjs'
import { compressGeometry, unpackGeometry } from '../../scripts/meshopt-glb.mjs'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'

function chunk(type, data) {
  const bytes = Buffer.concat([Buffer.from(type), data])
  const a = Buffer.alloc(4),
    b = Buffer.alloc(4)
  a.writeUInt32BE(data.length)
  b.writeUInt32BE(crc32(bytes))
  return Buffer.concat([a, bytes, b])
}
function png(w, h, channels, sample) {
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
// Periodic granular aggregate, fine cement pores and clouding at three scales.
function surface(asphalt) {
  let seed = asphalt ? 571 : 929
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const size = asphalt ? 256 : 512
  const at = (x, y) => (x & (size - 1)) + (y & (size - 1)) * size
  const field = Float32Array.from({ length: size * size }, () => random() - 0.5)
  function noise(x, y, step) {
    const a = x - (x % step),
      b = y - (y % step),
      u = (x - a) / step,
      v = (y - b) / step
    const row = (t) => field[at(a, t)] * (1 - u) + field[at(a + step, t)] * u
    return row(b) * (1 - v) + row(b + step) * v
  }
  const height = Float32Array.from(field, (n, i) => {
    const x = i % size,
      y = Math.floor(i / size)
    return (
      n * (asphalt ? 53 : 24) +
      noise(x, y, 2) * 17 +
      noise(x, y, 4) * 10 -
      (random() < (asphalt ? 0.05 : 0.016) ? random() * 77 : 0)
    )
  })
  const color = png(size, size, 1, (x, y) => {
    const macro = noise(x, y, 128) * 20 + noise(x, y, 32) * 11 + noise(x, y, 8) * 9
    return [Math.max(0, Math.min(255, 222 + height[at(x, y)] + macro))]
  })
  const normal = png(size, size, 3, (x, y) => {
    const dx = (height[at(x - 1, y)] - height[at(x + 1, y)]) * 0.65
    const dy = (height[at(x, y - 1)] - height[at(x, y + 1)]) * 0.65
    const s = 127 / Math.hypot(127, dx, dy)
    return [Math.round(128 + s * dx), Math.round(128 + s * dy), Math.round(128 + s * 127)]
  })
  return [color, normal]
}

// Re-index only byte-identical vertices, including UVs and hard edge normals.
// No tolerance welding: the expanded streams must exactly match the originals.
function indexExact(g) {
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

export async function save(root) {
  // Encode offline so the downloadable object and the viewer use identical maps.
  let brushed
  root.traverse((n) => {
    if (n.isMesh) indexExact(n.geometry)
    if (n.material?.map?.isDataTexture) {
      brushed = n.material.map
      n.material.name = 'Rolled sheet ' + n.material.color.getHexString()
      n.material.map = null
    }
  })
  globalThis.FileReader = class {
    async readAsArrayBuffer(blob) {
      this.result = await blob.arrayBuffer()
      this.onloadend()
    }
  }
  const data = await new GLTFExporter().parseAsync(root, { binary: true })
  const { gltf, binary } = readGlb(Buffer.from(data))
  const chunks = [binary]
  let length = binary.length
  gltf.images = []
  gltf.textures = []
  function embed(bytes, name) {
    const pad = Buffer.alloc((4 - (bytes.length % 4)) % 4)
    const bufferView = gltf.bufferViews.push({ buffer: 0, byteOffset: length, byteLength: bytes.length }) - 1
    chunks.push(bytes, pad)
    length += bytes.length + pad.length
    const source = gltf.images.push({ bufferView, mimeType: 'image/png', name }) - 1
    return gltf.textures.push({ source }) - 1
  }
  const [base, relief] = surface(false).map((buf, i) => embed(buf, 'Concrete ' + i))
  const [road, stone] = surface(true).map((buf, i) => embed(buf, 'Asphalt ' + i))
  const { data: pixels, width, height } = brushed.image
  const grain = embed(
    png(width, height, 1, (x, y) => [pixels[(y * width + x) * 4]]),
    'Rolled grain',
  )
  for (const mat of gltf.materials) {
    const p = mat.pbrMetallicRoughness
    if (mat.name?.startsWith('Rolled sheet')) {
      p.baseColorTexture = {
        index: grain,
        extensions: { KHR_texture_transform: { scale: brushed.repeat.toArray() } },
      }
    } else if (/^(Cast|Paint|Asphalt)/.test(mat.name)) {
      const dark = mat.name === 'Asphalt'
      p.baseColorTexture = { index: dark ? road : base }
      mat.normalTexture = { index: dark ? stone : relief, scale: dark ? 0.95 : 0.7 }
    }
  }
  gltf.extensionsUsed = [...new Set([...(gltf.extensionsUsed ?? []), 'KHR_texture_transform'])]
  gltf.buffers[0].byteLength = length
  const raw = writeGlb(gltf, chunks, length)
  const packed = packGlb(raw),
    output = await compressGeometry(packed)
  if (!(await unpackGeometry(output)).equals(packed)) throw Error('GLB 解包比对失败')
  writeAtomic(fileURLToPath(new URL('./cooling-yard.glb', import.meta.url)), output)
  console.log(raw.length, packed.length, output.length)
}

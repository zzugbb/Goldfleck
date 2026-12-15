import { fileURLToPath } from 'node:url'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { readGlb, writeGlb, packGlb, writeAtomic } from './pack-glb.mjs'
import { compressGeometry, unpackGeometry } from './meshopt-glb.mjs'
import { png, surface, indexExact } from './glb-surfaces.mjs'

let seed = 53
const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
const flakes = Array.from({ length: 4096 }, () => [random(), random(), random()])
function zincFacet(x, y) {
  let best = Infinity,
    value = 0
  for (let i = (x >> 2) - 1; i <= (x >> 2) + 1; i++)
    for (let j = (y >> 2) - 1; j <= (y >> 2) + 1; j++) {
      const [a, b, c] = flakes[(i & 63) + (j & 63) * 64]
      const dx = i + a - x / 4,
        dy = j + b - y / 4
      const distance = dx * dx + dy * dy
      if (distance < best) {
        best = distance
        value = c * 0.68 + 0.16 + 0.13 * (dx * Math.cos(6 * c) + dy * Math.sin(6 * c))
      }
    }
  return value
}
const zinc = png(256, 256, 1, (x, y) => [212 + zincFacet(x, y) * 33 + random() * 7])
// Match the metallic-roughness channels to the same facets as the base colour.
const sheen = png(256, 256, 3, (x, y) => [255, Math.round(247 - 83 * zincFacet(x, y)), 255])
const [cast, normal] = surface(false)
globalThis.FileReader = class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer()
    this.onloadend()
  }
}

export async function saveMetalwork(root, name, directory, maps = {}, animations = []) {
  root.traverse((n) => {
    if (n.isMesh) indexExact(n.geometry)
  })
  const data = await new GLTFExporter().parseAsync(root, { binary: true, animations })
  const { gltf, binary } = readGlb(Buffer.from(data))
  const chunks = [binary]
  let size = binary.length
  gltf.images = []
  gltf.textures = []
  function embed(bytes, name) {
    const bufferView = gltf.bufferViews.push({ buffer: 0, byteOffset: size, byteLength: bytes.length }) - 1
    const pad = Buffer.alloc((4 - (bytes.length % 4)) % 4)
    chunks.push(bytes, pad)
    size += bytes.length + pad.length
    const source = gltf.images.push({ bufferView, mimeType: 'image/png', name }) - 1
    return { index: gltf.textures.push({ source }) - 1 }
  }
  let colorMap, finishMap
  for (const mat of gltf.materials) {
    const p = mat.pbrMetallicRoughness
    if (Object.hasOwn(maps, mat.name)) p.baseColorTexture = embed(...maps[mat.name])
    if (mat.name === 'Galvanized' || mat.name === 'Steel web') {
      p.baseColorTexture = colorMap ??= embed(zinc, 'Zinc')
      p.metallicRoughnessTexture = finishMap ??= embed(sheen, 'Zinc facets')
      p.roughnessFactor = 0.59
    }
    if (mat.name === 'Pier') {
      p.baseColorTexture = embed(cast, 'Cast')
      mat.normalTexture = { ...embed(normal, 'Aggregate'), scale: 0.65 }
    }
  }
  gltf.buffers[0].byteLength = size
  const raw = writeGlb(gltf, chunks, size)
  const packed = packGlb(raw)
  const out = await compressGeometry(packed)
  if (!(await unpackGeometry(out)).equals(packed)) throw Error('模型解压后不一致')
  writeAtomic(fileURLToPath(new URL(name + '.glb', directory)), out)
  console.log(name, raw.length, packed.length, out.length)
}

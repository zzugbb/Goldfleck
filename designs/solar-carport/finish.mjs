import { fileURLToPath } from 'node:url'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { readGlb, writeGlb, packGlb, writeAtomic } from '../../scripts/pack-glb.mjs'
import { compressGeometry, unpackGeometry } from '../../scripts/meshopt-glb.mjs'
import { png, surface, indexExact } from '../../scripts/glb-surfaces.mjs'

// Half cells, ribbon contacts and a wider insulating band between the two halves.
// Encode the pattern into the laminate instead of exporting thousands of hairlines.
const cells = png(1152, 1800, 3, (x, y) => {
  const u = x % 192,
    v = y % 75
  const margin = Math.abs(y - 899.5)
  if (margin < 5 || u < 2 || v < 2) return [164, 175, 185]
  if (Math.min(u, 193 - u) + Math.min(v, 76 - v) < 9) return [127, 139, 150]
  // Narrow tinned ribbons, small contact pads and much finer cross fingers.
  const ribbon = u % 12 === 7
  const pad = Math.abs((u % 12) - 7) <= 1 && (v === 9 || v === 37 || v === 65)
  const b = (Math.floor(x / 192) * 11 + Math.floor(y / 75) * 7) % 8
  const tone = b + (v % 3 === 1 ? 7 : 0)
  if (pad) return [149, 166, 180]
  return ribbon ? [64, 86, 108] : [9 + tone, 25 + tone, 47 + tone * 1.45]
})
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

export async function save(root, name) {
  root.traverse((n) => {
    if (n.isMesh) indexExact(n.geometry)
  })
  const data = await new GLTFExporter().parseAsync(root, { binary: true })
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
    if (mat.name === 'Cells') p.baseColorTexture = embed(cells, 'Half cut')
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
  writeAtomic(fileURLToPath(new URL(name + '.glb', import.meta.url)), out)
  console.log(name, raw.length, packed.length, out.length)
}

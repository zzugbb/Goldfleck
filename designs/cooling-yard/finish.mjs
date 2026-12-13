import { fileURLToPath } from 'node:url'
import { png, surface, indexExact } from '../../scripts/glb-surfaces.mjs'
import { readGlb, writeGlb, packGlb, writeAtomic } from '../../scripts/pack-glb.mjs'
import { compressGeometry, unpackGeometry } from '../../scripts/meshopt-glb.mjs'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'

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
  // The source rolling grain spans 236–256. Its Uint8Array stored the
  // brightest samples as zero. Saturate those peaks in this copy only.
  const grain = embed(
    png(width, height, 1, (x, y) => [pixels[(y * width + x) * 4] || 255]),
    'Rolled grain',
  )
  for (const mat of gltf.materials) {
    const p = mat.pbrMetallicRoughness
    if (mat.name?.startsWith('Rolled sheet') || mat.name?.startsWith('Zinc ')) {
      p.baseColorTexture = {
        index: grain,
        extensions: { KHR_texture_transform: { scale: brushed.repeat.toArray() } },
      }
    } else if (/^(Cast|Paint|Asphalt)/.test(mat.name)) {
      const dark = mat.name === 'Asphalt' || mat.name.endsWith(' road')
      p.baseColorTexture = { index: dark ? road : base }
      mat.normalTexture = {
        index: dark ? stone : relief,
        scale: mat.name.startsWith('Paint') ? 0.36 : dark ? 0.86 : 0.89,
      }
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

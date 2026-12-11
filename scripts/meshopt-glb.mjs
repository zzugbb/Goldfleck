import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'
import { readGlb, writeAtomic, writeGlb } from './pack-glb.mjs'

const codec = 'EXT_meshopt_compression'
const align = size => Math.ceil(size / 4) * 4
const scalarBytes = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }
const lanes = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }

function viewBytes(binary, view) {
  const offset = view.byteOffset ?? 0
  assert.equal(view.buffer, 0, 'Expected an embedded buffer view')
  assert.ok(offset >= 0 && offset + view.byteLength <= binary.length, 'Buffer view outside the GLB payload')
  return binary.subarray(offset, offset + view.byteLength)
}

function setExtension(gltf, enabled) {
  for (const field of ['extensionsUsed', 'extensionsRequired']) {
    const entries = (gltf[field] ?? []).filter(name => name !== codec)
    if (enabled) entries.push(codec)
    if (entries.length) gltf[field] = entries
    else delete gltf[field]
  }
}

function assemble(gltf, payloads) {
  const chunks = []
  let offset = 0
  let fallbackLength = 0
  for (const [index, view] of gltf.bufferViews.entries()) {
    const bytes = payloads[index]
    const encoded = view.extensions?.[codec]
    if (encoded) {
      encoded.byteOffset = offset
      view.byteOffset = fallbackLength
      view.buffer = 1
      fallbackLength += align(view.byteLength)
    } else {
      view.byteOffset = offset
      view.buffer = 0
    }
    chunks.push(bytes, Buffer.alloc(align(bytes.length) - bytes.length))
    offset += align(bytes.length)
  }
  gltf.buffers[0].byteLength = offset
  gltf.buffers.length = 1
  if (fallbackLength) gltf.buffers.push({ byteLength: fallbackLength, extensions: { [codec]: { fallback: true } } })
  setExtension(gltf, fallbackLength > 0)
  return writeGlb(gltf, chunks, offset)
}

function encoding(view, refs = []) {
  if (refs.length !== 1 || view.extensions) return
  const [accessor] = refs
  if (accessor.sparse || accessor.byteOffset) return
  const count = accessor.count
  const stride = view.byteStride ?? scalarBytes[accessor.componentType] * lanes[accessor.type]
  if (!count || count * stride !== view.byteLength) return
  if (view.target === 34963 && accessor.type === 'SCALAR' && [5123, 5125].includes(accessor.componentType)) {
    // Sequence encoding preserves even the original order of a triangle's indices.
    return { count, stride, mode: 'INDICES' }
  }
  if (view.target === 34962 && stride % 4 === 0 && stride <= 252) return { count, stride, mode: 'ATTRIBUTES' }
}

export async function compressGeometry(source) {
  const { gltf, binary } = readGlb(source)
  if (gltf.extensionsUsed?.includes(codec)) return source
  assert.equal(gltf.buffers.length, 1)
  assert.ok(!gltf.buffers[0].uri, 'Expected a single embedded buffer')
  await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready])

  const accessorsForView = new Map()
  for (const accessor of gltf.accessors) {
    const peers = accessorsForView.get(accessor.bufferView)
    if (peers) peers.push(accessor)
    else accessorsForView.set(accessor.bufferView, [accessor])
  }
  const imageViews = new Set((gltf.images ?? []).map(image => image.bufferView))
  const payloads = gltf.bufferViews.map((view, index) => {
    const raw = viewBytes(binary, view)
    if (imageViews.has(index)) return raw
    const config = encoding(view, accessorsForView.get(index))
    if (!config) return raw
    const { count, stride, mode } = config
    const bytes = MeshoptEncoder.encodeGltfBuffer(raw, count, stride, mode)
    const encoded = { buffer: 0, byteOffset: 0, byteLength: bytes.length, byteStride: stride, count, mode }
    const extensions = { [codec]: encoded }
    if (align(bytes.length) + JSON.stringify(extensions).length + 20 >= align(raw.length)) return raw
    const decoded = Buffer.allocUnsafe(raw.length)
    MeshoptDecoder.decodeGltfBuffer(decoded, count, stride, bytes, mode)
    assert.ok(decoded.equals(raw), `Geometry did not round-trip at buffer view ${index}`)
    view.extensions = extensions
    return bytes
  })

  const result = assemble(gltf, payloads)
  return result.length < source.length ? result : source
}

export async function unpackGeometry(source) {
  const { gltf, binary } = readGlb(source)
  if (!gltf.extensionsUsed?.includes(codec)) return source
  assert.equal(gltf.buffers.length, 2)
  assert.ok(gltf.buffers[1].extensions?.[codec]?.fallback)
  await MeshoptDecoder.ready
  const payloads = gltf.bufferViews.map(view => {
    const encoded = view.extensions?.[codec]
    if (!encoded) return viewBytes(binary, view)
    const { count, byteStride, mode, filter } = encoded
    assert.equal(view.byteLength, count * byteStride)
    const decoded = Buffer.allocUnsafe(view.byteLength)
    MeshoptDecoder.decodeGltfBuffer(decoded, count, byteStride, viewBytes(binary, encoded), mode, filter)
    delete view.extensions[codec]
    if (!Object.keys(view.extensions).length) delete view.extensions
    return decoded
  })
  return assemble(gltf, payloads)
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [mode, input, output = input] = process.argv.slice(2)
  if (!input || !['compress', 'unpack'].includes(mode)) {
    throw new Error('Usage: node scripts/meshopt-glb.mjs <compress|unpack> <input.glb> [output.glb]')
  }
  const source = readFileSync(input)
  const result = await (mode === 'compress' ? compressGeometry(source) : unpackGeometry(source))
  if (resolve(input) !== resolve(output) || result !== source) writeAtomic(output, result)
  console.log(`${input} · ${source.length} → ${result.length} bytes`)
}

import assert from 'node:assert/strict'
import { createHash, randomUUID } from 'node:crypto'
import { readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const meshopt = 'EXT_meshopt_compression'
const instancing = 'EXT_mesh_gpu_instancing'
const supportedExtensions = new Set([
  meshopt, instancing, 'KHR_materials_clearcoat', 'KHR_materials_emissive_strength', 'KHR_materials_specular',
  'KHR_texture_transform',
])
const align = length => Math.ceil(length / 4) * 4

export function readGlb(source) {
  assert.equal(source.toString('ascii', 0, 4), 'glTF')
  assert.equal(source.readUInt32LE(4), 2)
  assert.equal(source.readUInt32LE(8), source.length)
  assert.equal(source.toString('ascii', 16, 20), 'JSON')
  const metadataEnd = 20 + source.readUInt32LE(12)
  const gltf = JSON.parse(source.toString('utf8', 20, metadataEnd))
  assert.equal(source.toString('ascii', metadataEnd + 4, metadataEnd + 8), 'BIN\0')
  const binary = source.subarray(metadataEnd + 8)
  assert.equal(source.readUInt32LE(metadataEnd), binary.length)
  return { gltf, binary }
}

export function writeGlb(gltf, chunks, packedSize) {
  const json = Buffer.from(JSON.stringify(gltf))
  const header = Buffer.alloc(20)
  header.write('glTF')
  header.writeUInt32LE(2, 4)
  header.writeUInt32LE(28 + align(json.length) + packedSize, 8)
  header.writeUInt32LE(align(json.length), 12)
  header.write('JSON', 16)
  const binHeader = Buffer.alloc(8)
  binHeader.writeUInt32LE(packedSize)
  binHeader.write('BIN\0', 4)
  return Buffer.concat([header, json, Buffer.alloc(align(json.length) - json.length, 32), binHeader, ...chunks])
}

function reference(map, index) {
  assert.ok(Number.isInteger(map[index]), 'Invalid glTF reference')
  return map[index]
}

function updateAttributes(attributes, map) {
  for (const attribute of Object.keys(attributes)) {
    attributes[attribute] = reference(map, attributes[attribute])
  }
}

export function packGlb(source) {
  const { gltf, binary } = readGlb(source)
  for (const name of [...(gltf.extensionsUsed ?? []), ...(gltf.extensionsRequired ?? [])]) {
    assert.ok(supportedExtensions.has(name), 'Unsupported glTF extension: ' + name)
  }
  // Buffer 0 holds the embedded bytes. Blender and the rack builders put
  // Meshopt's uncompressed placeholders in a separate, empty fallback buffer.
  assert.ok(gltf.buffers.length === 1 || gltf.buffers.length === 2)
  assert.ok(gltf.buffers.every(buffer => !buffer.uri), 'External buffers are not supported')
  if (gltf.buffers.length === 2) assert.equal(gltf.buffers[1].extensions?.[meshopt]?.fallback, true)

  const bufferViews = []
  const chunks = []
  const seenViews = new Map()
  let packedSize = 0
  let decodedSize = 0
  const viewMap = gltf.bufferViews.map(view => {
    const encoded = view.extensions?.[meshopt]
    assert.equal(view.buffer, encoded ? 1 : 0)
    assert.ok(gltf.buffers[view.buffer], 'Missing glTF buffer')
    if (encoded) assert.equal(encoded.buffer, 0)
    const stored = encoded ?? view
    const offset = stored.byteOffset ?? 0
    assert.ok(offset >= 0 && offset + stored.byteLength <= gltf.buffers[0].byteLength, 'Invalid embedded buffer range')
    const bytes = binary.subarray(offset, offset + stored.byteLength)
    assert.equal(bytes.length, stored.byteLength)
    const descriptor = { ...view, byteOffset: 0 }
    if (encoded) descriptor.extensions = { ...view.extensions, [meshopt]: { ...encoded, byteOffset: 0 } }
    // The layout and decoder parameters are part of the identity of a stream.
    const key = createHash('sha256').update(JSON.stringify(descriptor)).update(bytes).digest('hex')
    if (seenViews.has(key)) return seenViews.get(key)

    descriptor.byteOffset = encoded ? decodedSize : packedSize
    if (encoded) {
      descriptor.extensions[meshopt].byteOffset = packedSize
      decodedSize += align(view.byteLength)
    }
    const index = bufferViews.push(descriptor) - 1
    seenViews.set(key, index)
    chunks.push(bytes, Buffer.alloc(align(bytes.length) - bytes.length))
    packedSize += align(bytes.length)
    return index
  })

  const accessors = []
  const seenAccessors = new Map()
  const accessorMap = gltf.accessors.map(accessor => {
    if (accessor.bufferView !== undefined) accessor.bufferView = reference(viewMap, accessor.bufferView)
    if (accessor.sparse) {
      for (const item of [accessor.sparse.indices, accessor.sparse.values]) {
        item.bufferView = reference(viewMap, item.bufferView)
      }
    }
    const key = JSON.stringify(accessor)
    if (seenAccessors.has(key)) return seenAccessors.get(key)
    const index = accessors.push(accessor) - 1
    seenAccessors.set(key, index)
    return index
  })

  for (const image of gltf.images ?? []) {
    if (image.bufferView !== undefined) image.bufferView = reference(viewMap, image.bufferView)
  }
  for (const mesh of gltf.meshes ?? []) {
    for (const primitive of mesh.primitives) {
      assert.ok(!primitive.extensions)
      if (primitive.indices !== undefined) primitive.indices = reference(accessorMap, primitive.indices)
      updateAttributes(primitive.attributes, accessorMap)
      for (const target of primitive.targets ?? []) updateAttributes(target, accessorMap)
    }
  }
  for (const node of gltf.nodes ?? []) {
    const attributes = node.extensions?.[instancing]?.attributes
    if (attributes) updateAttributes(attributes, accessorMap)
  }
  for (const skin of gltf.skins ?? []) {
    if (skin.inverseBindMatrices !== undefined) skin.inverseBindMatrices = reference(accessorMap, skin.inverseBindMatrices)
  }
  for (const animation of gltf.animations ?? []) {
    for (const sampler of animation.samplers) {
      sampler.input = reference(accessorMap, sampler.input)
      sampler.output = reference(accessorMap, sampler.output)
    }
  }

  gltf.bufferViews = bufferViews
  gltf.accessors = accessors
  gltf.buffers[0].byteLength = packedSize
  if (gltf.buffers[1]) gltf.buffers[1].byteLength = decodedSize
  return writeGlb(gltf, chunks, packedSize)
}

export function writeAtomic(output, bytes) {
  const temporary = output + '.' + randomUUID() + '.tmp'
  try {
    writeFileSync(temporary, bytes, { flag: 'wx' })
    renameSync(temporary, output)
  } finally {
    rmSync(temporary, { force: true })
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [input, output = input] = process.argv.slice(2)
  if (!input) throw new Error('Usage: node scripts/pack-glb.mjs <input.glb> [output.glb]')
  const source = readFileSync(input)
  const packed = packGlb(source)
  const result = packed.length < source.length ? packed : source
  if (resolve(input) !== resolve(output) || result !== source) writeAtomic(output, result)
  console.log(`${input} · ${source.length} → ${result.length} bytes`)
}

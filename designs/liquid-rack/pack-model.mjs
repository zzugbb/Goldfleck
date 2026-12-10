import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'

const [input, output] = process.argv.slice(2)
if (!input || !output) throw new Error('Usage: node pack-model.mjs <input.glb> <output.glb>')

const source = readFileSync(input)
assert.equal(source.toString('ascii', 0, 4), 'glTF')
assert.equal(source.readUInt32LE(4), 2)
assert.equal(source.readUInt32LE(8), source.length)
assert.equal(source.toString('ascii', 16, 20), 'JSON')
const metadataEnd = 20 + source.readUInt32LE(12)
const gltf = JSON.parse(source.toString('utf8', 20, metadataEnd))
assert.equal(source.toString('ascii', metadataEnd + 4, metadataEnd + 8), 'BIN\0')
const binary = source.subarray(metadataEnd + 8)
assert.equal(source.readUInt32LE(metadataEnd), binary.length)

// This packer handles the static, Meshopt-compressed export from convert_model.py.
const extension = 'EXT_meshopt_compression'
assert.deepEqual(gltf.extensionsRequired, [extension])
assert.deepEqual(gltf.extensionsUsed, [extension])
assert.equal(gltf.buffers.length, 2)
assert.equal(gltf.buffers[1].extensions[extension].fallback, true)
assert.ok(!gltf.images && !gltf.skins && !gltf.animations)

const align = length => Math.ceil(length / 4) * 4
const bufferViews = []
const chunks = []
const seenViews = new Map()
let packedSize = 0
let decodedSize = 0

const viewMap = gltf.bufferViews.map(view => {
  const encoded = view.extensions[extension]
  assert.equal(view.buffer, 1)
  assert.equal(encoded.buffer, 0)
  const bytes = binary.subarray(encoded.byteOffset, encoded.byteOffset + encoded.byteLength)
  assert.equal(bytes.length, encoded.byteLength)
  const descriptor = {
    ...view,
    byteOffset: 0,
    extensions: { [extension]: { ...encoded, byteOffset: 0 } },
  }
  // Include decoding metadata. Identical encoded bytes can represent different streams.
  const key = createHash('sha256').update(JSON.stringify(descriptor)).update(bytes).digest('hex')
  if (seenViews.has(key)) return seenViews.get(key)

  descriptor.byteOffset = decodedSize
  descriptor.extensions[extension].byteOffset = packedSize
  const index = bufferViews.push(descriptor) - 1
  seenViews.set(key, index)
  chunks.push(bytes, Buffer.alloc(align(bytes.length) - bytes.length))
  packedSize += align(bytes.length)
  decodedSize += align(view.byteLength)
  return index
})

const accessors = []
const seenAccessors = new Map()
const accessorMap = gltf.accessors.map(accessor => {
  assert.ok(!accessor.sparse)
  const shared = { ...accessor, bufferView: viewMap[accessor.bufferView] }
  assert.notEqual(shared.bufferView, undefined)
  const key = JSON.stringify(shared)
  if (seenAccessors.has(key)) return seenAccessors.get(key)
  const index = accessors.push(shared) - 1
  seenAccessors.set(key, index)
  return index
})

for (const mesh of gltf.meshes) {
  for (const primitive of mesh.primitives) {
    assert.ok(!primitive.targets && !primitive.extensions)
    if (primitive.indices !== undefined) primitive.indices = accessorMap[primitive.indices]
    for (const attribute of Object.keys(primitive.attributes)) {
      primitive.attributes[attribute] = accessorMap[primitive.attributes[attribute]]
    }
  }
}

gltf.bufferViews = bufferViews
gltf.accessors = accessors
gltf.buffers[0].byteLength = packedSize
gltf.buffers[1].byteLength = decodedSize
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
const packed = Buffer.concat([header, json, Buffer.alloc(align(json.length) - json.length, 32), binHeader, ...chunks])
writeFileSync(output, packed)
console.log(`${source.length} → ${packed.length} bytes · ${bufferViews.length} unique buffer views`)

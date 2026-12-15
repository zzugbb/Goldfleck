import assert from 'node:assert/strict'
import test from 'node:test'
import { checkModel } from './check-models.mjs'
import { packGlb, readGlb } from './pack-glb.mjs'
import { compressGeometry, unpackGeometry } from './meshopt-glb.mjs'

function fixture(gltf, binary) {
  const json = Buffer.from(JSON.stringify(gltf))
  const metadata = Buffer.concat([json, Buffer.alloc((4 - json.length % 4) % 4, 32)])
  const header = Buffer.alloc(20)
  header.write('glTF')
  header.writeUInt32LE(2, 4)
  header.writeUInt32LE(28 + metadata.length + binary.length, 8)
  header.writeUInt32LE(metadata.length, 12)
  header.write('JSON', 16)
  const binHeader = Buffer.alloc(8)
  binHeader.writeUInt32LE(binary.length)
  binHeader.write('BIN\0', 4)
  return Buffer.concat([header, metadata, binHeader, binary])
}

test('合并重复几何时保留动画、实例和内嵌图像的引用', () => {
  const position = Buffer.alloc(12)
  position.writeFloatLE(1)
  const time = Buffer.alloc(4)
  const image = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg==', 'base64')
  const binary = Buffer.concat([position, position, time, image, Buffer.alloc((4 - image.length % 4) % 4)])
  const source = fixture({
    asset: { version: '2.0' },
    extensionsUsed: ['EXT_mesh_gpu_instancing'],
    buffers: [{ byteLength: binary.length }],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: 12 },
      { buffer: 0, byteOffset: 12, byteLength: 12 },
      { buffer: 0, byteOffset: 24, byteLength: 4 },
      { buffer: 0, byteOffset: 28, byteLength: image.length },
    ],
    accessors: [
      { bufferView: 0, componentType: 5126, count: 1, type: 'VEC3', min: [1, 0, 0], max: [1, 0, 0] },
      { bufferView: 1, componentType: 5126, count: 1, type: 'VEC3', min: [1, 0, 0], max: [1, 0, 0] },
      { bufferView: 2, componentType: 5126, count: 1, type: 'SCALAR', min: [0], max: [0] },
    ],
    scene: 0,
    scenes: [{ nodes: [0, 1] }],
    nodes: [
      { mesh: 0, extensions: { EXT_mesh_gpu_instancing: { attributes: { TRANSLATION: 1 } } } },
      {},
    ],
    meshes: [{ primitives: [{ mode: 0, attributes: { POSITION: 1 } }] }],
    animations: [{
      channels: [{ sampler: 0, target: { node: 1, path: 'translation' } }],
      samplers: [{ input: 2, output: 1 }],
    }],
    images: [{ mimeType: 'image/png', bufferView: 3 }],
  }, binary)

  const packed = packGlb(source)
  const { gltf, binary: payload } = readGlb(packed)
  assert.equal(gltf.bufferViews.length, 3)
  assert.equal(gltf.accessors.length, 2)
  assert.equal(gltf.meshes[0].primitives[0].attributes.POSITION, 0)
  assert.equal(gltf.nodes[0].extensions.EXT_mesh_gpu_instancing.attributes.TRANSLATION, 0)
  assert.deepEqual(gltf.animations[0].samplers[0], { input: 1, output: 0 })
  assert.deepEqual(gltf.animations[0].channels[0].target, { node: 1, path: 'translation' })
  const view = gltf.bufferViews[gltf.images[0].bufferView]
  assert.deepEqual(payload.subarray(view.byteOffset, view.byteOffset + view.byteLength), image)
  assert.deepEqual(packGlb(packed), packed)
})

test('去重与 Meshopt 压缩保留纹理变换，解包后逐字节恢复几何和内嵌图片', async () => {
  const count = 128
  const positions = Buffer.alloc(count * 12)
  const indices = Buffer.alloc(count * 6)
  for (let i = 0; i < count; i++) {
    positions.writeFloatLE(i % 4 * 1.5, i * 12)
    positions.writeFloatLE(i % 8 / 3, i * 12 + 4)
    positions.writeFloatLE(i % 2 ? -0 : .13, i * 12 + 8)
    indices.writeUInt16LE(i, i * 6)
    indices.writeUInt16LE((i + 4) % count, i * 6 + 2)
    indices.writeUInt16LE((i + 1) % count, i * 6 + 4)
  }
  const image = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg==', 'base64')
  const binary = Buffer.concat([positions, indices, image, Buffer.alloc((4 - image.length % 4) % 4)])
  const transform = 'KHR_texture_transform'
  const material = {
    pbrMetallicRoughness: {
      baseColorTexture: { index: 0, extensions: { [transform]: { scale: [.5, .25], offset: [.1, .2] } } },
    },
    normalTexture: { index: 0, scale: .3, extensions: { [transform]: { scale: [8, 4], offset: [0, .5] } } },
  }
  const source = fixture({
    asset: { version: '2.0' },
    extensionsUsed: [transform],
    extensionsRequired: [transform],
    buffers: [{ byteLength: binary.length }],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: positions.length, target: 34962 },
      { buffer: 0, byteOffset: positions.length, byteLength: indices.length, target: 34963 },
      { buffer: 0, byteOffset: positions.length + indices.length, byteLength: image.length },
    ],
    accessors: [
      { bufferView: 0, componentType: 5126, count, type: 'VEC3' },
      { bufferView: 1, componentType: 5123, count: count * 3, type: 'SCALAR' },
    ],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1, material: 0 }] }],
    nodes: [{ name: 'Mounting point', mesh: 0, extras: { anchor: true } }],
    materials: [material],
    textures: [{ source: 0 }],
    images: [{ mimeType: 'image/png', bufferView: 2 }],
  }, binary)
  const original = packGlb(source)
  const packed = await compressGeometry(original)
  assert.ok(packed.length < original.length)
  const { gltf, binary: compressed } = readGlb(packed)
  assert.deepEqual(gltf.extensionsRequired, [transform, 'EXT_meshopt_compression'])
  assert.deepEqual(gltf.materials, [material])
  assert.equal(gltf.bufferViews[1].extensions.EXT_meshopt_compression.mode, 'INDICES')
  const texture = gltf.bufferViews[2]
  assert.equal(texture.buffer, 0)
  assert.deepEqual(compressed.subarray(texture.byteOffset, texture.byteOffset + texture.byteLength), image)
  assert.deepEqual(await unpackGeometry(packed), original)
  assert.equal(await compressGeometry(packed), packed)
})

test('模型巡检能在解码后发现无效坐标、索引和材质', async () => {
  const gltf = {
    asset: { version: '2.0' },
    buffers: [{ byteLength: 44 }],
    bufferViews: [
      { buffer: 0, byteLength: 36 },
      { buffer: 0, byteOffset: 36, byteLength: 6 },
    ],
    accessors: [
      { bufferView: 0, componentType: 5126, count: 3, type: 'VEC3' },
      { bufferView: 1, componentType: 5123, count: 3, type: 'SCALAR' },
    ],
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1, material: 0 }] }],
    materials: [{}],
  }
  const data = Buffer.alloc(44)
  data.writeFloatLE(1, 12)
  data.writeFloatLE(1, 28)
  data.writeUInt16LE(1, 38)
  data.writeUInt16LE(2, 40)
  const check = () => checkModel(fixture(gltf, data))
  assert.equal(await check(), 1)
  data.writeFloatLE(NaN)
  await assert.rejects(check(), /非有限/)
  data.writeFloatLE(0)
  data.writeUInt16LE(3, 40)
  await assert.rejects(check(), /顶点索引/)
  data.writeUInt16LE(1, 40)
  await assert.rejects(check(), /面积为零/)
  data.writeUInt16LE(2, 40)
  gltf.materials = []
  await assert.rejects(check(), /材质索引/)
})

import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { Triangle } from 'three'
import { unpackGeometry } from './meshopt-glb.mjs'
import { triangleCount } from './model-index.mjs'
import { readGlb } from './pack-glb.mjs'

const components = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }
const widths = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }

// Repeated vertices are common on seams. Reject only wholly collapsed geometry.
function hasSurface(positions, indices) {
  const triangle = new Triangle()
  const offset = i => positions.stride * (indices ? indices.values[i * indices.stride] : i)
  for (let i = 0; i < (indices ?? positions).count; i += 3) {
    triangle.a.fromArray(positions.values, offset(i))
    triangle.b.fromArray(positions.values, offset(i + 1))
    triangle.c.fromArray(positions.values, offset(i + 2))
    if (triangle.getArea() > 0) return true
  }
  return false
}

export async function checkModel(source) {
  const { gltf, binary } = readGlb(await unpackGeometry(source))
  assert.equal(gltf.asset.version, '2.0')
  const size = gltf.buffers[0].byteLength
  assert.ok(size <= binary.length && binary.length - size < 4, '二进制块长度异常')
  for (const view of gltf.bufferViews) {
    const offset = view.byteOffset ?? 0
    assert.ok(view.buffer === 0 && offset >= 0 && view.byteLength > 0 && offset + view.byteLength <= size, '缓冲区越界')
  }

  const attributes = gltf.accessors.map((a, id) => {
    const view = gltf.bufferViews[a.bufferView]
    const Type = components[a.componentType]
    const width = widths[a.type]
    assert.ok(view && Type && width && !a.sparse, '不支持的访问器 ' + id)
    const stride = view.byteStride ? view.byteStride / Type.BYTES_PER_ELEMENT : width
    const length = (a.count - 1) * stride + width
    const start = a.byteOffset ?? 0
    assert.ok(Number.isInteger(stride) && stride >= width && Number.isInteger(a.count) && a.count > 0 &&
      start >= 0 && start + length * Type.BYTES_PER_ELEMENT <= view.byteLength, '访问器越界 ' + id)
    const values = new Type(binary.buffer, binary.byteOffset + (view.byteOffset ?? 0) + start, length)
    if (Type === Float32Array) {
      for (let i = 0; i < length; i += stride) {
        for (let j = 0; j < width; j++) {
          if (!Number.isFinite(values[i + j])) throw new Error('访问器含非有限数值 ' + id)
        }
      }
    }
    return { ...a, stride, values }
  })

  for (const image of gltf.images ?? []) assert.ok(gltf.bufferViews[image.bufferView], '缺少内嵌贴图')
  for (const texture of gltf.textures ?? []) assert.ok(gltf.images?.[texture.source], '纹理引用无效')
  for (const material of gltf.materials ?? []) {
    for (const group of [material, material.pbrMetallicRoughness, ...Object.values(material.extensions ?? {})]) {
      for (const [key, value] of Object.entries(group ?? {})) {
        if (key.endsWith('Texture')) assert.ok(gltf.textures?.[value.index], '材质引用无效 ' + key)
      }
    }
  }
  for (const mesh of gltf.meshes) {
    for (const p of mesh.primitives) {
      const positions = attributes[p.attributes.POSITION]
      assert.ok(positions?.type === 'VEC3' && positions.componentType === 5126, '缺少顶点坐标')
      for (const id of Object.values(p.attributes)) assert.equal(attributes[id]?.count, positions.count, '顶点属性数量不符')
      if (p.material !== undefined) assert.ok(gltf.materials?.[p.material], '材质索引越界')
      const indices = attributes[p.indices]
      if (p.indices !== undefined) {
        assert.ok(indices?.type === 'SCALAR' && [5121, 5123, 5125].includes(indices.componentType), '索引类型无效')
        for (let i = 0; i < indices.values.length; i += indices.stride) {
          if (indices.values[i] >= positions.count) throw new Error('顶点索引越界')
        }
      }
      if ((p.mode ?? 4) === 4) {
        assert.equal((indices ?? positions).count % 3, 0, '三角形不完整')
        assert.ok(hasSurface(positions, indices), '所有三角形面积为零')
      }
    }
  }
  const triangles = triangleCount(gltf)
  assert.ok(triangles > 0, '默认场景没有三角形')
  return triangles
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const files = readdirSync('designs', { recursive: true }).filter(file => file.endsWith('.glb'))
  assert.ok(files.length, '未找到模型')
  let triangles = 0
  for (const file of files) {
    try {
      triangles += await checkModel(readFileSync('designs/' + file))
    } catch (error) {
      throw new Error(file + ' · ' + error.message, { cause: error })
    }
  }
  console.log(files.length + ' 个 GLB 解码与几何、材质检查通过，默认场景共 ' + triangles + ' 个三角形（含实例）')
}

import type { BufferGeometry } from 'three'

// Keep embedded images, instancing, named nodes and compressed streams byte-for-byte intact.
// Only the three accessors belonging to the relief change.
export function personalize(source: ArrayBuffer, geometry: BufferGeometry) {
  const view = new DataView(source),
    length = view.getUint32(12, true)
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(source, 20, length)))
  const node = json.nodes.find((n: { name: string }) => n.name === 'LETTERING')
  const prim = json.meshes[node.mesh].primitives[0]
  const chunks = [new Uint8Array(source, 28 + length)]
  let bytes = chunks[0].length
  function store(index: number, attr: typeof geometry.index, bounds = false) {
    if (!attr) throw Error('缺少字形数据')
    const a = attr.array
    const chunk = new Uint8Array(Math.ceil(a.byteLength / 4) * 4)
    chunk.set(new Uint8Array(a.buffer, a.byteOffset, a.byteLength))
    const bufferView = json.bufferViews.push({ buffer: 0, byteOffset: bytes, byteLength: a.byteLength }) - 1
    json.accessors[index] = {
      bufferView,
      count: attr.count,
      type: attr.itemSize === 1 ? 'SCALAR' : 'VEC3',
      componentType: a instanceof Float32Array ? 5126 : a instanceof Uint32Array ? 5125 : 5123,
      ...(bounds
        ? { min: geometry.boundingBox!.min.toArray(), max: geometry.boundingBox!.max.toArray() }
        : {}),
    }
    bytes += chunk.length
    chunks.push(chunk)
  }
  geometry.computeBoundingBox()
  store(prim.attributes.POSITION, geometry.attributes.position as typeof geometry.index, true)
  store(prim.attributes.NORMAL, geometry.attributes.normal as typeof geometry.index)
  store(prim.indices, geometry.index)
  json.buffers[0].byteLength = bytes
  const data = new TextEncoder().encode(JSON.stringify(json)),
    size = Math.ceil(data.length / 4) * 4
  const header = new Uint8Array(28 + size).fill(32)
  new Uint32Array(header.buffer, 0, 5).set([0x46546c67, 2, header.length + bytes, size, 0x4e4f534a])
  header.set(data, 20)
  new Uint32Array(header.buffer, size + 20, 2).set([bytes, 0x004e4942])
  return new Blob([header, ...chunks], { type: 'model/gltf-binary' })
}

// Run with Node after npm ci. Optionally pass an output path to compare variants.
// Pass --inspection to retain the detailed original geometry around the roof.
// The source is the full NVIDIA SimReady rack derivative next to this work.
import fs from 'node:fs'
import { createHash } from 'node:crypto'
import { Box3, Matrix3, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'

const input = new URL('../liquid-rack/rack.glb', import.meta.url)
const args = process.argv.slice(2)
const frontWiring = args.includes('--front-wiring')
const inspection = frontWiring || args.includes('--inspection')
const output = args.find(arg => !arg.startsWith('--'))
  ?? new URL(frontWiring ? '../hybrid-room/rack-wiring-inspection.glb' : inspection ? './rack-inspection.glb' : './rack-overview.glb', import.meta.url)
const bytes = fs.readFileSync(input)
const original = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)))
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
const { scene } = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '')
await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready])
MeshoptSimplifier.useExperimentalFeatures = true
scene.updateMatrixWorld(true)

const materials = original.materials
const exterior = scene.getObjectByName('external')
const size = new Vector3()
const point = new Vector3()
const normal = new Vector3()
const normalMatrix = new Matrix3()
const box = new Box3()
const frontFocus = { minY:1.59, maxY:2.167, minZ:.507 }
const buckets = new Map()
const exactMeshes = new Map()
let faces = 0

function repeatedKey(mesh, budget) {
  if (mesh.geometry.attributes.position.count < 2600) return null
  // Vertically stacked CAD assemblies share geometry and export transforms.
  // Keep the linear transform and depth in the key to reuse the exact front crop.
  const matrix = mesh.matrixWorld.elements
  const pose = [0, 1, 2, 4, 5, 6, 8, 9, 10, 12, 14].map(axis => matrix[axis].toFixed(4))
  return [mesh.geometry.uuid, mesh.material.name, budget.cell, ...pose].join(':')
}

const repeats = new Map()
for (const part of exterior.children) {
  part.traverseVisible(mesh => {
    if (!mesh.isMesh) return
    const budget = plan(mesh, part.name)
    const key = budget && !inspectionZone(mesh, part.name) && repeatedKey(mesh, budget)
    if (key) repeats.set(key, (repeats.get(key) ?? 0) + 1)
  })
}

function inspectionZone(mesh, part) {
  if (!inspection) return null
  box.copy(mesh.geometry.boundingBox).applyMatrix4(mesh.matrixWorld)
  // The complete two quick-disconnect assemblies are visible through the guard.
  if (part.startsWith('tn__LC0600') || box.min.y >= 2.18) return 'whole'
  // The original base fittings and seismic hardware set the floor and depth bounds.
  if (/SEISMICKIT(?:ASSY|COVER)|HOSE1_2INID_LIQUIDEVAC/.test(mesh.parent.name)) return 'whole'
  // The cast rear supports remain visible below the guard at the widest overhead angle.
  if (box.max.y >= 1.28 && /CASTREARSUPPORT|SMASSYDGXCBLROUTEMIDMOUNT/.test(mesh.parent.name)) return 'whole'
  const front = frontWiring && box.max.z > frontFocus.minZ && box.min.y <= frontFocus.maxY && box.max.y >= frontFocus.minY
  if (front && box.min.z >= frontFocus.minZ && box.min.y >= frontFocus.minY && box.max.y <= frontFocus.maxY) return 'whole'
  // Retain original triangles through the upper rear guard and chassis rails.
  const rear = /CABINETASSY|REAR_BEZEL/.test(part) && box.max.y >= 1.74 && box.min.z < -.36
  if (box.max.y >= 2.18 || front || rear) return rear ? 'rear' : 'exterior'
  return null
}

function keepExact(mesh, indices, sourceCount) {
  if (!indices.length) return
  const full = indices.length === sourceCount
  let key = full ? `${mesh.geometry.uuid}:${mesh.material.name}` : mesh.uuid
  if (frontWiring && !full) {
    const cut = Buffer.from(indices.buffer, indices.byteOffset, indices.byteLength)
    key = `${mesh.geometry.uuid}:${mesh.material.name}:${createHash('sha256').update(cut).digest('hex')}`
  }
  let group = exactMeshes.get(key)
  if (!group) {
    const material = materials.findIndex(candidate => candidate.name === mesh.material.name)
    if (material < 0) throw new Error(`Unknown source material for ${mesh.name}`)
    group = { indices, geometry: mesh.geometry, material, instances: [] }
    exactMeshes.set(key, group)
  }
  group.instances.push({ name: mesh.name, matrix: mesh.matrixWorld.toArray() })
  faces += indices.length / 3
}

function plan(mesh, part) {
  mesh.geometry.computeBoundingBox()
  box.copy(mesh.geometry.boundingBox).applyMatrix4(mesh.matrixWorld).getSize(size)
  const area = Math.max(size.x * size.y, size.y * size.z, size.x * size.z)
  const roof = box.max.y > 2.20 && box.min.y > 2.18
  const shell = /CABINETASSY|REAR_BEZEL|void_mesh|^tn__01_GB200NVLTRAY/.test(part)
  const facade = box.max.z > .475
  if (!roof && (!shell && !facade || area < .00015)) return null
  const error = roof ? .0011 : shell ? .0045 : .0055
  const cell = roof ? .0022 : shell ? .0062 : .0075
  const limit = roof ? Math.max(95, Math.round(area * 19000)) : Math.max(16, Math.min(3200, Math.round(area * 27000)))
  return { error, limit, cell, frontOnly: !roof && !shell, roof }
}

function cluster(indices, positions, normals, cell) {
  const vertices = new Map()
  const remap = new Int32Array(positions.length / 3).fill(-1)
  const points = []
  const kept = []
  const triangles = new Set()
  const result = new Uint32Array(indices.length)
  let size = 0
  for (let i = 0; i < indices.length; i+=3) {
    for (let corner = i; corner < i+3; corner++) {
      const vertex = indices[corner]
      if (remap[vertex] >= 0) continue
      const offset = vertex * 3
      normal.fromBufferAttribute(normals, vertex)
      const axes = Math.abs(normal.x) > Math.abs(normal.y)
        ? (Math.abs(normal.x) > Math.abs(normal.z) ? 0 : 2)
        : (Math.abs(normal.y) > Math.abs(normal.z) ? 1 : 2)
      const orientation = axes * 2 + Number(normal.getComponent(axes) > 0)
      const key = `${Math.round(positions[offset] / cell)},${Math.round(positions[offset+1] / cell)},${Math.round(positions[offset+2] / cell)},${orientation}`
      let mapped = vertices.get(key)
      if (mapped === undefined) {
        mapped = points.length / 3
        points.push(positions[offset], positions[offset+1], positions[offset+2])
        kept.push(vertex)
        vertices.set(key, mapped)
      }
      remap[vertex] = mapped
    }
    const a = remap[indices[i]], b = remap[indices[i+1]], c = remap[indices[i+2]]
    if (a === b || b === c || a === c) continue
    const key = [a,b,c].sort((left,right) => left-right).join(',')
    if (triangles.has(key)) continue
    triangles.add(key)
    result[size++] = a
    result[size++] = b
    result[size++] = c
  }
  return { triangles: result.subarray(0, size), positions: new Float32Array(points), kept }
}

function record(mesh, part) {
  const budget = plan(mesh, part)
  const zone = inspectionZone(mesh, part)
  if (!budget && !zone) return
  const key = !zone && repeatedKey(mesh, budget)
  const repeated = repeats.get(key) > 1
  const cached = repeated && buckets.get(key)
  if (cached) {
    cached.instances.push(mesh.matrixWorld.clone().multiply(cached.inverse).toArray())
    faces += cached.indices.length / 3
    return
  }
  const { position, normal: vertexNormals } = mesh.geometry.attributes
  const sourceIndices = mesh.geometry.index?.array ?? Uint32Array.from({ length: position.count }, (_, index) => index)
  if (zone === 'whole') {
    keepExact(mesh, Uint32Array.from(sourceIndices), sourceIndices.length)
    return
  }
  let positions = new Float32Array(position.count * 3)
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld).toArray(positions, i * 3)
  }
  let selected = Uint32Array.from(sourceIndices)
  if (zone) {
    const exact = new Uint32Array(selected.length)
    let detailCount = 0
    let overviewCount = 0
    for (let i = 0; i < sourceIndices.length; i += 3) {
      const a = sourceIndices[i], b = sourceIndices[i + 1], c = sourceIndices[i + 2]
      const maxY = Math.max(positions[a * 3 + 1], positions[b * 3 + 1], positions[c * 3 + 1])
      const minY = Math.min(positions[a * 3 + 1], positions[b * 3 + 1], positions[c * 3 + 1])
      const az = positions[a * 3 + 2], bz = positions[b * 3 + 2], cz = positions[c * 3 + 2]
      const front = frontWiring && Math.max(az,bz,cz) > frontFocus.minZ && minY <= frontFocus.maxY && maxY >= frontFocus.minY
      const detailed = maxY >= 2.18 || front || (zone === 'rear' && maxY >= 1.74 && Math.min(az,bz,cz) < -.36)
      if (detailed) {
        exact[detailCount++] = a
        exact[detailCount++] = b
        exact[detailCount++] = c
      } else {
        selected[overviewCount++] = a
        selected[overviewCount++] = b
        selected[overviewCount++] = c
      }
    }
    // Keep small connected CAD pieces whole when they touch the detailed area.
    if (detailCount && sourceIndices.length <= 9000) {
      keepExact(mesh, Uint32Array.from(sourceIndices), sourceIndices.length)
      return
    }
    keepExact(mesh, exact.subarray(0, detailCount), sourceIndices.length)
    selected = selected.subarray(0, overviewCount)
  }
  if (!budget || !selected.length) return
  if (budget.frontOnly) {
    let offset = 0
    for (let i = 0; i < selected.length; i += 3) {
      if (Math.max(positions[selected[i] * 3 + 2], positions[selected[i + 1] * 3 + 2], positions[selected[i + 2] * 3 + 2]) > .446) {
        selected[offset++] = selected[i]
        selected[offset++] = selected[i + 1]
        selected[offset++] = selected[i + 2]
      }
    }
    selected = selected.subarray(0, offset)
  }
  let sourceVertices
  if (selected.length > budget.limit * 3) {
    const simplified = cluster(selected, positions, vertexNormals, budget.cell)
    if (simplified.triangles.length) {
      positions = simplified.positions
      selected = simplified.triangles
      sourceVertices = simplified.kept
    }
  }
  if (selected.length > budget.limit * 3) {
    const flags = budget.roof ? ['ErrorAbsolute'] : ['ErrorAbsolute', 'Prune']
    const [reduced] = MeshoptSimplifier.simplify(selected, positions, 3, budget.limit * 3, budget.error, flags)
    if (reduced.length) selected = reduced
  }
  if (!selected.length) return
  const mat = materials.findIndex(m => m.name === mesh.material.name)
  if (mat < 0) throw new Error(`Unknown source material for ${mesh.name}`)
  const group = repeated ? key : mat
  const bucket = buckets.get(group) ?? { material: mat, positions: [], normals: [], indices: [] }
  if (repeated) {
    bucket.inverse = mesh.matrixWorld.clone().invert()
    bucket.instances = [[]]
  }
  buckets.set(group, bucket)
  const start = bucket.positions.length / 3
  const [remap, count] = MeshoptSimplifier.compactMesh(selected)
  bucket.positions.length += count * 3
  bucket.normals.length += count * 3
  normalMatrix.getNormalMatrix(mesh.matrixWorld)
  for (let i = 0; i < remap.length; i++) {
    if (remap[i] >= count) continue
    const dest = (start + remap[i]) * 3
    point.fromArray(positions, i * 3).toArray(bucket.positions, dest)
    normal.fromBufferAttribute(vertexNormals, sourceVertices ? sourceVertices[i] : i).applyNormalMatrix(normalMatrix).toArray(bucket.normals, dest)
  }
  const flipped = mesh.matrixWorld.determinant() < 0
  const b = flipped ? 2 : 1
  const c = flipped ? 1 : 2
  for (let i = 0; i < selected.length; i += 3) {
    bucket.indices.push(start + selected[i], start + selected[i + b], start + selected[i + c])
  }
  faces += selected.length / 3
}

for (const part of exterior.children) {
  part.traverseVisible(mesh => { if (mesh.isMesh) record(mesh, part.name) })
}

const extension = 'EXT_meshopt_compression'
const gltf = {
  asset: { version: '2.0', generator: inspection ? 'Goldfleck GB300 inspection conversion' : 'Goldfleck GB300 overview conversion', copyright: original.asset.copyright },
  extras: { source: 'https://huggingface.co/datasets/nvidia/simready-dsx/tree/02ea814c6e0cdf47e277569b4b5d0bb66bf9be9d/GB300',
    adaptation: inspection
      ? `Original precision around the roof and upper rear cabinet${frontWiring?', and on the wired front panel':''}. Reduced detail elsewhere. Original PBR materials and coolant anchors.`
      : 'Reduced exterior for overview. Original PBR materials, cabinet extent and coolant anchors.',
    license: 'https://creativecommons.org/licenses/by/4.0/' },
  extensionsUsed: [extension], extensionsRequired: [extension], scene: 0, scenes: [{ nodes: [] }],
  nodes: [], meshes: [], bufferViews: [], accessors: [], materials,
}
const chunks = []
let binaryOffset = 0
let rawOffset = 0
const pad = (n) => (4 - n % 4) % 4

function accessor(array, stride, componentType, type, mode, bits = 0, includeBounds = false) {
  const count = array.byteLength / stride
  const data = bits
    ? MeshoptEncoder.encodeFilterExp(array, count, stride, bits, 'SharedVector')
    : new Uint8Array(array.buffer, array.byteOffset, array.byteLength)
  const coded = MeshoptEncoder.encodeGltfBuffer(data, count, stride, mode)
  const info = { buffer: 0, byteOffset: binaryOffset, byteLength: coded.byteLength, byteStride: stride, count, mode }
  if (bits) info.filter = 'EXPONENTIAL'
  chunks.push(coded, Buffer.alloc(pad(coded.byteLength)))
  binaryOffset += coded.byteLength + pad(coded.byteLength)
  const bufferView = gltf.bufferViews.push({ buffer: 1, byteOffset: rawOffset, byteLength: data.byteLength,
    ...(mode === 'ATTRIBUTES' ? { byteStride: stride } : {}), extensions: { [extension]: info } }) - 1
  rawOffset += data.byteLength + pad(data.byteLength)
  const bounds = {}
  if (includeBounds) {
    // POSITION bounds describe the actual decoded values after quantization.
    const decoded = new Float32Array(array.length)
    MeshoptDecoder.decodeGltfBuffer(new Uint8Array(decoded.buffer), count, stride, coded, mode, info.filter)
    const extent = new Box3()
    for (let i = 0; i < decoded.length; i += 3) extent.expandByPoint(point.fromArray(decoded, i))
    bounds.min = extent.min.toArray()
    bounds.max = extent.max.toArray()
  }
  return gltf.accessors.push({ bufferView, componentType, count, type, ...bounds }) - 1
}

function addNode(node) {
  gltf.scenes[0].nodes.push(gltf.nodes.push(node) - 1)
}

for (const data of buckets.values()) {
  const { material } = data
  const indices = new Uint32Array(data.indices)
  const [remap, count] = MeshoptEncoder.reorderMesh(indices, true, true)
  const p = new Float32Array(count * 3)
  const n = new Float32Array(count * 3)
  for (let i = 0; i < remap.length; i++) {
    point.fromArray(data.positions, i * 3).toArray(p, remap[i] * 3)
    normal.fromArray(data.normals, i * 3).toArray(n, remap[i] * 3)
  }
  const idx = count < 65536 ? new Uint16Array(indices) : indices
  const attributes = {
    POSITION: accessor(p, 12, 5126, 'VEC3', 'ATTRIBUTES', 18, true),
    NORMAL: accessor(n, 12, 5126, 'VEC3', 'ATTRIBUTES', 11),
  }
  const primitive = { indices: accessor(idx, idx.BYTES_PER_ELEMENT, count < 65536 ? 5123 : 5125, 'SCALAR', 'TRIANGLES'),
    attributes, material }
  const mesh = gltf.meshes.push({ primitives: [primitive] }) - 1
  for (const matrix of data.instances ?? [[]]) {
    addNode({ name: materials[material].name, mesh, ...(matrix.length ? { matrix } : {}) })
  }
}

for (const { geometry, indices, material, instances } of exactMeshes.values()) {
  const [remap, count] = MeshoptEncoder.reorderMesh(indices, true, true)
  const positions = new Float32Array(count * 3)
  const normals = new Float32Array(count * 3)
  for (let i = 0; i < remap.length; i++) {
    if (remap[i] >= count) continue
    point.fromBufferAttribute(geometry.attributes.position, i).toArray(positions, remap[i] * 3)
    normal.fromBufferAttribute(geometry.attributes.normal, i).toArray(normals, remap[i] * 3)
  }
  // Preserve the source topology and use the same packing as the overview on the wiring variant.
  const idx = count < 65536 ? new Uint16Array(indices) : indices
  const attributes = {
    POSITION: accessor(positions, 12, 5126, 'VEC3', 'ATTRIBUTES', frontWiring ? 18 : 0, true),
    NORMAL: accessor(normals, 12, 5126, 'VEC3', 'ATTRIBUTES', frontWiring ? 13 : 0),
  }
  const primitive = { indices: accessor(idx, idx.BYTES_PER_ELEMENT, count < 65536 ? 5123 : 5125, 'SCALAR', 'TRIANGLES'),
    attributes, material }
  const mesh = gltf.meshes.push({ primitives: [primitive] }) - 1
  for (const node of instances) addNode({ ...node, mesh })
}

for (const connection of ['spt_liq_supply', 'spt_liq_return']) {
  const marker = scene.getObjectByName(connection)
  addNode({ name: connection, matrix: marker.matrixWorld.toArray(), extras: marker.userData })
}

gltf.buffers = [{ byteLength: binaryOffset }, { byteLength: rawOffset, extensions: { [extension]: { fallback: true } } }]
const json = Buffer.from(JSON.stringify(gltf))
const metadata = Buffer.concat([json, Buffer.alloc(pad(json.length), 32)])
const header = Buffer.alloc(20)
header.write('glTF')
header.writeUInt32LE(2, 4)
header.writeUInt32LE(28 + metadata.length + binaryOffset, 8)
header.writeUInt32LE(metadata.length, 12)
header.write('JSON', 16)
const binHeader = Buffer.alloc(8)
binHeader.writeUInt32LE(binaryOffset)
binHeader.write('BIN\0', 4)
fs.writeFileSync(output, Buffer.concat([header, metadata, binHeader, ...chunks]))
console.log(`${faces.toLocaleString('en-US')} triangles, ${fs.statSync(output).size.toLocaleString('en-US')} bytes`)

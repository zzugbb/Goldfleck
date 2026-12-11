import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { Box3, Matrix4, Quaternion, Ray, Vector3 } from 'three'
import { readGlb } from '../../scripts/pack-glb.mjs'
import { unpackGeometry } from '../../scripts/meshopt-glb.mjs'

const load = async name => readGlb(await unpackGeometry(readFileSync(new URL(`./${name}.glb`, import.meta.url))))
const node = (gltf, name) => {
  const match = gltf.nodes.find(entry => entry.name === name || entry.name?.startsWith(name + '.'))
  assert.ok(match, name)
  return match
}
const vec = tuple => new Vector3(...tuple)
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < .001, `${actual} ≈ ${expected}`)

function bounds(gltf, entry, parent = new Matrix4()) {
  const transform = new Matrix4()
  if (entry.matrix) transform.fromArray(entry.matrix)
  else transform.compose(vec(entry.translation ?? [0, 0, 0]),
    new Quaternion(...(entry.rotation ?? [0, 0, 0, 1])), vec(entry.scale ?? [1, 1, 1]))
  transform.premultiply(parent)
  const result = new Box3()
  for (const primitive of gltf.meshes[entry.mesh]?.primitives ?? []) {
    const positions = gltf.accessors[primitive.attributes.POSITION]
    result.union(new Box3(vec(positions.min), vec(positions.max)).applyMatrix4(transform))
  }
  for (const child of entry.children ?? []) result.union(bounds(gltf, gltf.nodes[child], transform))
  return result
}

test('roadside: individual pieces keep their installation origins and dimensions', async () => {
  const models = [
    ['sidewalk', 'Sidewalk', [2.4, .064, 1.8], 0, 'top'],
    ['curb-straight', 'Curb-straight', [.78, .255, .125], -.105, 'bottom'],
    ['curb-corner', 'Curb-corner', [1.2, .255, 1.2], -.105, 'bottom'],
    ['lamp', 'Lamp', [null, 4.10, null], 0, 'bottom'],
    ['bollard', 'Bollard', [.19, 1, .19], 0, 'bottom'],
  ]
  for (const [file, name, dimensions, grade, side] of models) {
    const { gltf } = await load(file)
    const box = bounds(gltf, node(gltf, name))
    const size = box.getSize(new Vector3()).toArray()
    dimensions.forEach((expected, i) => { if (expected !== null) close(size[i], expected) })
    close(side === 'top' ? box.max.y : box.min.y, grade)
  }
})

test('roadside: the field model keeps locator parts and plant alternatives', async () => {
  const { gltf } = await load('roadside')
  for (const name of ['Sidewalk-main', 'Parking curb block 05', 'Corner curb', 'Tree-main', 'Shrub-main', 'Lamp-main', 'Bollard-main']) {
    assert.ok(!bounds(gltf, node(gltf, name)).isEmpty())
  }
  assert.ok(gltf.images.length >= 8)
  assert.ok(gltf.images.every(image => image.bufferView !== undefined && !image.uri))
  const { gltf: detailed } = await load('tree')
  const { gltf: light } = await load('tree-lite')
  const membership = data => data.meshes[node(data, 'Individual leaves').mesh].primitives[0]
  assert.ok(light.accessors[membership(light).attributes.POSITION].count < detailed.accessors[membership(detailed).attributes.POSITION].count / 2)
  const trunk = data => bounds(data, node(data, 'Trunk and branches')).getSize(new Vector3()).toArray()
  assert.deepEqual(trunk(light), trunk(detailed))
})

function accessor({ gltf, binary }, index) {
  const { bufferView, byteOffset = 0, count, componentType, type } = gltf.accessors[index]
  const view = gltf.bufferViews[bufferView]
  const dimensions = type === 'VEC3' ? 3 : 1
  const readers = { 5123: ['readUInt16LE', 2], 5125: ['readUInt32LE', 4], 5126: ['readFloatLE', 4] }
  const [read, bytes] = readers[componentType]
  const stride = view.byteStride ?? bytes * dimensions
  return Array.from({ length: count }, (_, i) => {
    const offset = (view.byteOffset ?? 0) + byteOffset + i * stride
    if (dimensions === 1) return binary[read](offset)
    return new Vector3(binary[read](offset), binary[read](offset + 4), binary[read](offset + 8))
  })
}

function crosses(asset, name, x, z) {
  const ray = new Ray(new Vector3(x, -.08, z), new Vector3(0, 1, 0))
  for (const primitive of asset.gltf.meshes[node(asset.gltf, name).mesh].primitives) {
    const positions = accessor(asset, primitive.attributes.POSITION)
    const indices = accessor(asset, primitive.indices)
    for (let i = 0; i < indices.length; i += 3) {
      if (ray.intersectTriangle(positions[indices[i]], positions[indices[i + 1]],
        positions[indices[i + 2]], false, new Vector3())) return true
    }
  }
  return false
}

test('roadside: anchor plates have open bores and the lamp shaft is hollow', async () => {
  const lamp = await load('lamp')
  const bollard = await load('bollard')
  for (const [asset, name, bolt, middle] of [
    [lamp, 'Anchor plate with four bores and cable opening', .10, false],
    [bollard, 'Base plate with four bores', .068, true],
  ]) {
    for (const x of [-bolt, bolt]) for (const z of [-bolt, bolt]) assert.equal(crosses(asset, name, x, z), false)
    assert.equal(crosses(asset, name, 0, 0), middle)
    assert.equal(crosses(asset, name, bolt, 0), true)
  }
  assert.equal(crosses(lamp, 'Pole root weld', 0, 0), false)
  assert.equal(crosses(lamp, 'Tapered steel shaft', 0, 0), false)
  assert.equal(crosses(lamp, 'Tapered steel shaft', .076, 0), true)
})

function surfaceHeight(asset, name, x, z) {
  const ray = new Ray(new Vector3(x, .32, z), new Vector3(0, -1, 0))
  let top = -Infinity
  for (const primitive of asset.gltf.meshes[node(asset.gltf, name).mesh].primitives) {
    const positions = accessor(asset, primitive.attributes.POSITION)
    const indices = accessor(asset, primitive.indices)
    const intersection = new Vector3()
    for (let i = 0; i < indices.length; i += 3) {
      if (ray.intersectTriangle(positions[indices[i]], positions[indices[i + 1]],
        positions[indices[i + 2]], false, intersection)) top = Math.max(top, intersection.y)
    }
  }
  return top
}

test('roadside: ramp and side flares share the same gradient along both seams', async () => {
  const site = await load('roadside')
  const run = bounds(site.gltf, node(site.gltf, 'Continuous ramp surface'))
  run.union(bounds(site.gltf, node(site.gltf, 'Ramp supporting slab under warning panel')))
  const dimensions = run.getSize(new Vector3())
  close(dimensions.x, 1.44)
  close(dimensions.z, 1.68)
  for (const z of [.343, 0, -.45, -.80]) {
    const height = .012 + (.875 - z) * (.15 - .012) / 1.68
    close(surfaceHeight(site, 'Continuous ramp surface', 2.54, z), height)
    close(surfaceHeight(site, 'Left sloped flare', 1.82 - .00006, z), height)
    close(surfaceHeight(site, 'Right sloped flare', 3.26 + .00006, z), height)
  }
  const panel = node(site.gltf, 'Tinted tactile panel')
  const panelBounds = bounds(site.gltf, panel)
  const { x, z } = panelBounds.getCenter(new Vector3())
  const height = .012 + (.875 - z) * (.15 - .012) / 1.68
  close(surfaceHeight(site, 'Tinted tactile panel', x, z), height)
  assert.ok(bounds(site.gltf, node(site.gltf, 'Raised tactile studs')).max.y > panelBounds.max.y)
})

test('roadside: display geometry retains a roof edge, glazing and recessed lamp optics', async () => {
  const { gltf } = await load('roadside')
  for (const name of ['Rear panel lower flashing', 'Canopy front drip edge', 'Recessed entrance back wall',
    'Loam finish inside rounded edge', 'Compacted planting layer']) {
    assert.ok(!bounds(gltf, node(gltf, name)).isEmpty())
  }
  const glazing = gltf.materials.find(mat => mat.name === 'Entrance · tinted glazing')
  assert.equal(glazing.alphaMode, 'BLEND')
  close(glazing.pbrMetallicRoughness.baseColorFactor[3], .66)
  const { gltf: lamp } = await load('lamp')
  assert.equal(node(lamp, 'Luminaire-head').children
    .filter(index => lamp.nodes[index].name.startsWith('Prismatic optic cell')).length, 15)
})

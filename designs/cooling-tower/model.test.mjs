import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { Box3, Raycaster, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

// Decode the embedded PNG header so Three can load the geometry headlessly.
globalThis.self = globalThis
globalThis.createImageBitmap = async blob => {
  const header = new DataView(await blob.slice(0, 24).arrayBuffer())
  assert.equal(header.getUint32(0), 0x89504e47)
  return { width: header.getUint32(16), height: header.getUint32(20), close() {} }
}

const file = await readFile(new URL('./bac-fxv-0806.glb', import.meta.url))
const model = await new GLTFLoader().parseAsync(
  file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength), '',
)
const root = model.scene.getObjectByName('BAC_FXV_0806A_16D_H')
root.updateWorldMatrix(true, true)
const bounds = object => new Box3().setFromObject(object, true)
const millimetres = metres => Math.round(metres * 1000) || 0
const point = item => item.getWorldPosition(new Vector3())

test('可用普通 GLB 加载，米制、集水盘支承原点和含泵外廓与交付说明一致', () => {
  assert.equal(root.userData.unit, 'm')
  const body = bounds(root.getObjectByName('COLLECTION_BASIN'))
  assert.deepEqual(body.min.toArray().map(millimetres), [-1295, 0, -914])
  assert.equal(millimetres(body.max.x), 1295)
  assert.equal(millimetres(body.max.z), 914)
  const extent = bounds(root)
  assert.deepEqual(extent.getSize(new Vector3()).toArray().map(millimetres), [2591, 3835, 2286])
  assert.equal(millimetres(extent.max.z - body.max.z), 457)
  assert.ok(model.parser.json.images.every(image => image.bufferView !== undefined))
  assert.ok(model.parser.json.buffers.every(buffer => buffer.uri === undefined))
})

test('工艺水出口在上、入口在下，两只焊接短管均有内凹的管口', () => {
  const inlet = root.getObjectByName('PROCESS_INLET')
  const outlet = root.getObjectByName('PROCESS_OUTLET')
  assert.equal(inlet.userData.port_role, 'process fluid in')
  assert.equal(outlet.userData.port_role, 'process fluid out')
  assert.ok(point(outlet).y - point(inlet).y > 1)
  for (const port of [inlet, outlet]) {
    const origin = point(port).add(new Vector3(0, 0, .5))
    const sample = dx => new Raycaster(origin.clone().add(new Vector3(dx, 0, 0)), new Vector3(0, 0, -1))
      .intersectObject(port, true)[0]?.point.z
    assert.ok(sample(.055) - sample(0) > .10)
  }
})

test('单进风格栅有实际开孔，风机、喷淋泵和检修门是独立部件', () => {
  const intake = root.getObjectByName('SINGLE_AIR_INTAKE')
  assert.equal(root.userData.air_intake, '+X')
  assert.ok(point(intake).x > 1.25)
  const depth = []
  for (let i = 0; i < 40; i++) {
    const ray = new Raycaster(new Vector3(2, 1.11, .37 + i*.004), new Vector3(-1, 0, 0))
    depth.push(ray.intersectObject(intake, true)[0]?.point.x)
  }
  assert.ok(depth.some(x => x > 1.24), '可命中格栅壁')
  assert.ok(depth.some(x => x < 1.20), '开孔后可命中填料')
  assert.ok(bounds(root.getObjectByName('INDUCED_DRAFT_FAN')).max.y > 3.83)
  assert.ok(bounds(root.getObjectByName('EXTERNAL_SPRAY_PUMP')).max.y < .33)
  assert.ok(bounds(root.getObjectByName('EXTERNAL_SPRAY_RISER')).max.y > 3.5)
  assert.ok(point(root.getObjectByName('BASIN_ACCESS_DOOR')).z > .91)
})


test('背面钣金拼缝有内衬，沿拼缝能命中外壳', () => {
  const shell = root.getObjectByName('GALVANIZED_CASING')
  for (const height of [1, 2.4, 3.48]) {
    const ray = new Raycaster(new Vector3(0, height, -2), new Vector3(0, 0, 1))
    const firstHit = ray.intersectObject(shell, true)[0]
    assert.ok(firstHit && firstHit.point.z < -.80)
  }
})

test('塔顶模块交界处有防雨收边，沿缝向下能命中顶盖', () => {
  const shell = root.getObjectByName('GALVANIZED_CASING')
  for (const z of [-.65, -.3, 0, .3, .65]) {
    const ray = new Raycaster(new Vector3(.320, 4, z), new Vector3(0, -1, 0))
    const hit = ray.intersectObject(shell, true)[0]
    assert.ok(hit && hit.point.y > 3.64)
  }
})

test('补水、溢流与排污口穿过盖板并保留实际孔深', () => {
  const locate = (x, y) => new Raycaster(new Vector3(x, y, 2), new Vector3(0, 0, -1))
    .intersectObject(root, true)[0].point.z
  for (const [x, y, edge] of [[-.874,.313,.023],[-.726,.253,.044],[-1.102,.079,.030]]) {
    assert.ok(locate(x + edge, y) - locate(x, y) > .09)
  }
})

import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { AnimationMixer, Box3, Raycaster, Texture, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { unpackGeometry } from '../../scripts/meshopt-glb.mjs'
import { bay, gate, level, pad, road, stations, parking, route, eastGap, westGap } from './layout.ts'

globalThis.self = globalThis
const loader = new GLTFLoader()
loader.register(() => ({ name: 'NoImages', loadTexture: () => Promise.resolve(new Texture()) }))
async function load(file) {
  const b = await unpackGeometry(readFileSync(new URL(file, import.meta.url)))
  return loader.parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), '')
}
const { scene } = await load('./cooling-yard.glb')
const { scene: truck, animations } = await load('../tail-lift/van-with-tail-lift.glb')
const mixer = new AnimationMixer(truck)
mixer.clipAction(animations[0]).play()
mixer.setTime(0)
scene.updateMatrixWorld(true)
const size = new Box3().setFromObject(truck, true).getSize(new Vector3())
const van = { length: size.x, width: size.z }
const near = (a, b, tol = 0.00001) => assert.ok(Math.abs(a - b) < tol, a + ' vs ' + b)
const node = (id) => {
  const n = scene.getObjectByName(id)
  assert.ok(n, id)
  return n
}
const bounds = (n) => new Box3().setFromObject(n, true)
const point = (n) => n.getWorldPosition(new Vector3())
const down = (n, x, z, y = 2) =>
  new Raycaster(new Vector3(x, y, z), new Vector3(0, -1, 0)).intersectObject(n, true)
test('散热场坪 · 下载件铺装、路缘内边、接坡及主路标高', () => {
  const yard = bounds(node('PAVEMENT'))
  near(yard.min.x, -5.25)
  near(yard.max.x, 5.25)
  near(yard.max.z, 7.05)
  near(yard.min.z, -7.05)
  near(yard.max.y, 0)
  const entry = node('ENTRY')
  for (const x of [-4.6, -2.5, -0.4, 1.4]) {
    for (let i = 0; i <= 10; i++) {
      const z = gate.start + 0.01 + i * 0.138
      near(down(entry, x, z)[0].point.y, level(z))
    }
    near(down(node('MAIN_ROAD'), x, 8.49)[0].point.y, -0.028)
  }
  const edges = entry.children.filter((n) => n.name.startsWith('Course')).map(bounds)
  near(edges[0].max.x, -5.2)
  near(edges[1].min.x, 1.6)
  near(edges[1].min.x - edges[0].max.x, 6.8)
})
test('散热场坪 · 两台机组落座，卸下紧固件测 12 个安装孔与轴心', () => {
  for (const [i, id] of ['01', '02'].entries()) {
    const unit = node('UNIT_' + id),
      foundation = node('FOUNDATION_' + id),
      pins = node('ANCHORS_' + id)
    const base = bounds(foundation)
    near(base.max.x - base.min.x, 3.9)
    near(base.max.z - base.min.z, 2.9)
    near(base.getCenter(new Vector3()).x, pad.x)
    near(base.getCenter(new Vector3()).z, stations[i])
    near(bounds(unit).min.y, 0.18)
    const studs = pins.children.filter((n) => n.name.startsWith('Stud'))
    const fasteners = node('FASTENERS_' + id).children
    assert.equal(studs.length, i === 0 ? 4 : 8)
    assert.equal(fasteners.length, studs.length * 2)
    for (const stud of studs) {
      const { x, z } = point(stud)
      for (const [dx, dz] of [
        [0, 0],
        [0.005, 0],
        [-0.005, 0],
        [0, 0.005],
        [0, -0.005],
      ]) {
        assert.equal(down(unit, x + dx, z + dz, 0.21).length, 0)
      }
      near(down(unit, x, z + 0.008, 0.21)[0].point.y, i === 0 ? 0.184 : 0.185)
      const pair = fasteners.filter((n) => Math.hypot(point(n).x - x, point(n).z - z) < 0.00001)
      assert.equal(pair.length, 2)
      near(bounds(pair[0]).min.y, i === 0 ? 0.184 : 0.185)
      near(bounds(pair[0]).max.y, bounds(pair[1]).min.y)
    }
  }
})
test('散热场坪 · 收起尾板整车含后视镜，按白线中心量四侧余量', () => {
  const marks = node('SERVICE_BAY')
  const lines = marks.children.filter((n) => bounds(n).getSize(new Vector3()).z > 5.8)
  assert.equal(lines.length, 2)
  const [left, right] = lines.map(point)
  near(right.x - left.x, 3.2)
  near((right.x + left.x) / 2, bay.x)
  near(left.z, bay.z)
  near(van.width, 2.206)
  near(van.length, 5.05627)
  const result = parking(bay.z, van)
  near(result.side, 0.497)
  near(result.front, 0.371865)
  near(result.rear, result.front)
  assert.ok(parking(road.z, van).front < 0)
})
test('散热场坪 · 两条路径每毫米核对停车碰点、另一座基础及道口净空', () => {
  const vehicleBox = bounds(truck),
    half = vehicleBox.getSize(new Vector3()).multiplyScalar(0.5)
  const parked = { right: bay.x + half.z, back: bay.z - half.x, front: bay.z + half.x }
  const roadBox = bounds(node('MAIN_ROAD'))
  for (const i of [0, 1]) {
    const r = route(i, van, false),
      blocked = route(i, van, true)
    const other = bounds(node('FOUNDATION_0' + (2 - i)))
    const footprint = bounds(node('FOUNDATION_0' + (i + 1)))
      .getSize(new Vector3())
      .multiplyScalar(0.5)
    const gap = ({ x, z }) =>
      Math.max(x - footprint.x - parked.right, parked.back - z - footprint.z, z - footprint.z - parked.front)
    near(blocked.limit, i === 0 ? 1.697 : 5.021865)
    near(gap(blocked.point(r.total)), 0)
    assert.ok(gap(r.point(blocked.limit + 0.001)) < 0)
    const end = r.point(r.total)
    near(end.z, road.z)
    assert.ok(end.z + footprint.z < roadBox.max.z && end.z - footprint.z > roadBox.min.z)
    for (let j = 0; j <= Math.round(r.total * 1000); j++) {
      const p = r.point(j / 1000)
      if (j / 1000 < blocked.limit - 0.00001) assert.ok(gap(p) > 0)
      assert.ok(
        p.x + footprint.x < other.min.x || p.z + footprint.z < other.min.z || p.z - footprint.z > other.max.z,
      )
      if (p.z + footprint.z > gate.start && p.z - footprint.z < gate.end) {
        near(p.x - footprint.x + 5.2, westGap)
        near(1.6 - p.x - footprint.x, eastGap)
      }
    }
  }
  near(westGap, 0.7)
  near(eastGap, 2.2)
})

import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { AnimationMixer, Box3, Raycaster, Texture, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { unpackGeometry } from '../../scripts/meshopt-glb.mjs'
import {
  bay,
  gate,
  gateGaps,
  level,
  vanPose,
  reverseDistance,
  pad,
  road,
  stations,
  parking,
  route,
  eastGap,
  westGap,
} from './layout.ts'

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
    const base = bounds(foundation.children.find((n) => n.name.startsWith('Concrete_plinth')))
    near(base.max.y, 0.18)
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
      near(bounds(stud).min.y, base.max.y - 0.106)
      near(bounds(stud).max.y, base.max.y + 0.026)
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
    const hit = blocked.point(r.total)
    near(gap(hit), 0)
    assert.equal(r.touch, null)
    const { x, z } = blocked.touch
    if (i === 0) {
      near(x, hit.x - footprint.x)
      near(x, parked.right)
      near(z, (hit.z - footprint.z + parked.front) / 2)
    } else {
      near(x, hit.x)
      near(z, parked.back)
      near(z, hit.z + footprint.z)
    }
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

test('散热场坪 · 车位标线在板缝处断开，接坡两侧反光块贴合坡面', () => {
  const paint = node('SERVICE_BAY')
  const painted = (x, z) => down(paint, x, z).length > 0
  for (const x of [-4.15, -0.95, -0.87])
    for (const z of [-1.41, 1.41]) {
      assert.ok(painted(x, z - 0.02) && painted(x, z + 0.02))
      assert.equal(painted(x, z), false)
    }
  for (const z of [-1.98, 4.5]) {
    assert.equal(painted(-2.625, z), false)
    assert.ok(painted(-2.645, z) && painted(-2.605, z))
  }
  const entry = node('ENTRY')
  const reflectors = entry.children.filter((n) => n.name.startsWith('Reflector'))
  const courses = entry.children.filter((n) => n.name.startsWith('Course'))
  assert.equal(reflectors.length, 8)
  for (const reflector of reflectors) {
    const { x, y, z } = point(reflector)
    const course = courses[x < gate.x ? 0 : 1]
    near(down(course, x, z)[0].point.y, y)
    const cradle = bounds(reflector.children[0])
    assert.ok(cradle.min.x > bounds(course).min.x && cradle.max.x < bounds(course).max.x)
  }
})
test('散热场坪 · 倒车全程按车轮轴心独立采样轮胎下缘和道口余量', () => {
  const wheels = truck
    .getObjectByName('VAN_BODY')
    .children.filter((n) => n.name.startsWith('Commercial_road_wheel'))
    .map(point)
    .sort((a, b) => a.x - b.x)
  assert.equal(wheels.length, 4)
  const center = bounds(truck).getCenter(new Vector3()).x
  const front = center - wheels[0].x,
    base = wheels[3].x - wheels[0].x
  const courses = node('ENTRY')
    .children.filter((n) => n.name.startsWith('Course'))
    .map(bounds)
  const { west, east } = gateGaps(van.width)
  near(west, bay.x - van.width / 2 - courses[0].max.x)
  near(east, courses[1].min.x - bay.x - van.width / 2)
  near(west, 1.547)
  near(east, 3.047)
  const radius = wheels[0].y
  // Sample a circular tyre against the three nominal planes. The 2% ramp
  // moves the contact by less than 7 mm from the vertical through its axle.
  const offsets = Array.from({ length: 241 }, (_, i) => (i - 120) * 0.0001)
  for (let j = 0; j <= reverseDistance * 100; j++) {
    const distance = j / 100
    const pose = vanPose(distance, front, base, radius)
    near(pose.z, road.z - distance)
    near((pose.roll + pose.pitch) * radius, -distance)
    for (const wheel of wheels) {
      const z = pose.z - (wheel.x - center) * Math.cos(pose.pitch)
      const y = pose.y + (wheel.x - center) * Math.sin(pose.pitch)
      let gap = Infinity
      for (const t of offsets) gap = Math.min(gap, y - Math.sqrt(wheel.y ** 2 - t * t) - level(z + t))
      near(gap, 0, 0.000002)
    }
  }
})

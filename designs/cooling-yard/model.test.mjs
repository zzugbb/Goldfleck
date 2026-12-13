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

test('散热场坪 · 两台机组逐件筛查孤立件，复核机脚、风机和检修盖贴合', () => {
  // A connected bounding-box graph is a broad check only. Verify the
  // bearing faces and fixing axes separately below.
  for (const id of ['01', '02']) {
    const meshes = []
    const unit = node('UNIT_' + id)
    unit.traverse((n) => {
      if (n.isMesh) meshes.push(n)
    })
    const boxes = new Map(meshes.map((m) => [m, bounds(m)]))
    const connected = new Set([meshes[0]])
    for (const m of connected) {
      const b = boxes.get(m).clone().expandByScalar(0.00001)
      for (const other of meshes)
        if (!connected.has(other) && b.intersectsBox(boxes.get(other))) connected.add(other)
    }
    assert.deepEqual(
      meshes.filter((m) => !connected.has(m)).map((m) => m.name),
      [],
    )
  }
  const parts = (id, name) => node('UNIT_' + id).children.filter((n) => n.name.startsWith(name))
  const seats = parts('01', 'Leg_seat_web')
  assert.equal(seats.length, 4)
  for (const seat of seats) {
    const pos = point(seat)
    const dir = new Vector3(0, 0, Math.sign(pos.z - stations[0]))
    const ray = new Raycaster(pos.clone().addScaledVector(dir, -0.02), dir)
    const panel = ray.intersectObjects(parts('01', 'Slotted_folded_leg_upright'))
    near(panel[0].distance, 0.022)
  }
  const fans = parts('01', 'Direct-drive_EC_fan')
  assert.equal(fans.length, 2)
  for (const fan of fans) {
    const part = (name) => fan.children.find((n) => n.name.startsWith(name))
    const saddle = bounds(part('Motor_saddle'))
    assert.ok(saddle.intersectsBox(bounds(part('EC_motor'))))
    assert.ok(saddle.intersectsBox(bounds(part('Motor_support_rail'))))
  }
  for (const [id, fixing, panel, axis, count] of [
    ['01', 'Service_latch', 'Service_panel_face', 'z', 8],
    ['02', 'Apron_fixing', '', 'x', 2],
  ]) {
    const fixings = parts(id, fixing)
    assert.equal(fixings.length, count)
    for (const item of fixings) {
      const pos = point(item)
      const outward = new Vector3()
      outward[axis] = Math.sign(pos[axis] - (axis === 'z' ? stations[0] : pad.x))
      const ray = new Raycaster(pos.clone().addScaledVector(outward, 0.02), outward.negate())
      const faces = parts(id, panel).filter((n) => n !== item && !n.name.startsWith('Latch_slot'))
      const depth = ray.intersectObjects(faces)[0].distance - 0.02
      const radius = bounds(item).getSize(new Vector3())[axis] / 2
      assert.ok(depth > 0 && depth <= radius + 0.00001, item.name + ' 与检修盖脱离')
    }
  }
})

test('散热场坪 · 冷凝器两管内外壁同轴，端口留空并接至背板', () => {
  const unit = node('UNIT_01')
  const lips = unit.children.filter((n) => n.name.startsWith('Copper_lip'))
  assert.equal(lips.length, 2)
  for (const [i, [name, x, y, z, diameter]] of [
    ['hot-gas-in', 1.262, 0.458, 0.388, 0.028575],
    ['liquid-out', 1.291, 0.503, 0.489, 0.022225],
  ].entries()) {
    const pipe = node(name),
      lip = lips[i]
    const mouth = new Vector3(pad.x + x, pad.height + y, stations[0] + z)
    near(point(lip).distanceTo(mouth), 0)
    const bore = new Raycaster(mouth.clone().add(new Vector3(0, -0.005, 0)), new Vector3(0, 1, 0), 0, 0.075)
    assert.equal(bore.intersectObject(unit, true).length, 0)
    for (const h of [0.005, 0.035, 0.069]) {
      const center = mouth.clone().add(new Vector3(0, h, 0))
      for (const d of [
        new Vector3(1, 0, 0),
        new Vector3(-1, 0, 0),
        new Vector3(0, 0, 1),
        new Vector3(0, 0, -1),
      ]) {
        const inner = new Raycaster(center, d).intersectObject(lip)[0]
        const outer = new Raycaster(
          center.clone().addScaledVector(d, 0.04),
          d.clone().negate(),
        ).intersectObject(pipe)[0]
        near(inner.distance, diameter / 2 - 0.0012)
        near(0.04 - outer.distance, diameter / 2)
      }
    }
    assert.ok(bounds(pipe).intersectsBox(bounds(node('Service_end_backing'))))
  }
})

test('散热场坪 · 四只单槽机脚的折弯厚度、落座与切线接缝', () => {
  const feet = node('UNIT_01').children
  const bends = feet.filter((n) => n.name.startsWith('Foot_bend'))
  assert.equal(bends.length, 4)
  for (const bend of bends) {
    const { x, z } = point(bend)
    const s = Math.sign(z - stations[0])
    const foot = feet.find(
      (n) => n.name.startsWith('Obround_anchor_slot') && point(n).distanceTo(point(bend)) < 0.00001,
    )
    const upright = feet.find(
      (n) =>
        n.name.startsWith('Slotted_folded_leg_upright') &&
        Math.abs(point(n).x - x) < 0.00001 &&
        Math.sign(point(n).z - stations[0]) === s,
    )
    const curve = bounds(bend)
    near(curve.min.y, pad.height)
    near(curve.max.y, bounds(upright).min.y)
    near(curve.min.x, bounds(foot).min.x)
    near(curve.max.x, bounds(foot).max.x)
    near(s > 0 ? curve.min.z : curve.max.z, s > 0 ? bounds(foot).max.z : bounds(foot).min.z)
    const center = new Vector3(x, pad.height + 0.007, z + s * 0.027)
    // Probe both sides of the corner at three angles, away from end caps.
    for (const angle of [15, 45, 75]) {
      const a = (angle * Math.PI) / 180
      const normal = new Vector3(0, -Math.cos(a), s * Math.sin(a))
      const inner = new Raycaster(center, normal).intersectObject(bend)[0]
      const outer = new Raycaster(
        center.clone().addScaledVector(normal, 0.01),
        normal.clone().negate(),
      ).intersectObject(bend)[0]
      near(inner.distance, 0.003)
      near(0.01 - outer.distance - inner.distance, 0.004)
    }
  }
})

test('散热场坪 · 周边和接坡路缘的砂浆均退进石材侧面，坡层端面错开', () => {
  for (const id of ['EDGE_STONES', 'ENTRY']) {
    const courses = node(id).children.filter((n) => n.name.startsWith('Course'))
    assert.equal(courses.length, id === 'ENTRY' ? 4 : 3)
    for (const course of courses) {
      const bed = bounds(course.children.find((n) => n.name.startsWith('Mortar')))
      const axis = bed.max.x - bed.min.x < 0.2 ? 'x' : 'z'
      const kerbs = course.children.filter((n) => n.name.startsWith('Chamfered_kerb'))
      assert.ok(kerbs.length)
      for (const kerb of kerbs) {
        const stone = bounds(kerb)
        near(bed.min[axis] - stone.min[axis], 0.003)
        near(stone.max[axis] - bed.max[axis], 0.003)
        assert.ok(bed.max.y >= stone.min.y)
      }
    }
  }
  const entry = node('ENTRY')
  const seal = bounds(entry.children.find((n) => n.name.startsWith('Backing')))
  const ramp = entry.children.filter((n) => /^Ramp_\d/.test(n.name)).map(bounds)
  assert.equal(ramp.length, 4)
  assert.ok(seal.min.x > ramp[0].min.x && seal.max.x < ramp[3].max.x)
  assert.ok(seal.min.z > gate.start && seal.max.z < gate.end)
})

test('散热场坪 · 干冷器四个折角连续落座，八处吊孔保留原中心和孔径', () => {
  const parts = node('UNIT_02').children
  const bends = parts.filter((n) => n.name.startsWith('Leg_heel_bend'))
  const wings = parts.filter((n) => n.name.includes('wing_of_folded_leg'))
  assert.equal(bends.length, 4)
  assert.equal(wings.length, 8)
  for (const bend of bends) {
    const center = point(bend)
    const sx = Math.sign(center.x - pad.x),
      sz = Math.sign(center.z - stations[1])
    const heelX = pad.x + sx * 1.0855,
      heelZ = stations[1] + sz * 0.5225
    near(center.x, heelX - sx * 0.006)
    near(center.z, heelZ - sz * 0.006)
    near(bounds(bend).min.y, pad.height + 0.005)
    near(bounds(bend).max.y, pad.height + 0.544)
    const direction = new Vector3(sx, 0, sz).normalize()
    center.y = pad.height + 0.25
    const inside = new Raycaster(center, direction).intersectObject(bend)[0]
    const outside = new Raycaster(
      center.clone().addScaledVector(direction, 0.01),
      direction.clone().negate(),
    ).intersectObject(bend)[0]
    near(inside.distance, 0.002)
    near(0.01 - outside.distance, 0.006)
    for (const alongX of [true, false]) {
      const origin = new Vector3(
        heelX + sx * (alongX ? -0.054 : 0.02),
        pad.height + 0.393,
        heelZ + sz * (alongX ? 0.02 : -0.054),
      )
      const dir = alongX ? new Vector3(0, 0, -sz) : new Vector3(-sx, 0, 0)
      const ray = new Raycaster(origin, dir, 0, 0.03)
      for (const dy of [0, -0.0129, 0.0129, -0.0131, 0.0131]) {
        ray.ray.origin.y = pad.height + 0.393 + dy
        const hits = ray.intersectObjects(wings)
        assert.equal(hits.length > 0, Math.abs(dy) > 0.013)
        if (hits.length) near(hits[0].distance, 0.02)
      }
    }
  }
})

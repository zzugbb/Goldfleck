import { siteModel } from './site.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Box3, Raycaster, Texture, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { unpackGeometry } from '../../scripts/meshopt-glb.mjs'
import {
  unit,
  lines,
  pose,
  risers,
  edgeX,
  floors,
  roof,
  rad,
  drainRoute,
  drainProfile,
  exitInspection,
} from './layout.ts'

globalThis.self = globalThis
const loader = new GLTFLoader()
loader.register(() => ({ name: 'NoImages', loadTexture: () => Promise.resolve(new Texture()) }))
async function load(file) {
  const buf = await unpackGeometry(readFileSync(new URL(file + '.glb', import.meta.url)))
  const { scene } = await loader.parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), '')
  scene.updateMatrixWorld(true)
  return scene
}

const indoor = await load('indoor-unit'),
  plate = await load('wall-plate'),
  pair = await load('line-set'),
  full = await load('wall-ac')
const find = (name) => full.getObjectByName(name)
const mm = (x) => 1000 * x
const near = (a, b, eps = 0.001) => assert.ok(Math.abs(a - b) < eps, a + ' vs ' + b)
const box = (obj) => new Box3().setFromObject(obj, true)
const ray = (obj, origin, direction, limit = 3000) =>
  new Raycaster(
    new Vector3(...origin).multiplyScalar(0.001),
    new Vector3(...direction),
    0,
    limit * 0.001,
  ).intersectObject(obj, true)[0]
function miss(hit) {
  assert.ok(!hit, hit?.object.material.name + ' at ' + hit?.point.toArray())
}
const boundary = (node) => box(node).getSize(new Vector3()).multiplyScalar(1000)
test('壁挂空调 · 从检修进入导风特写，调送风或结束排水留在机内，主动返回恢复检修', () => {
  const service = { view: 0, cut: false }
  assert.deepEqual(exitInspection(1, service, 'adjust'), { view: 1, cut: false, restoreCamera: false })
  assert.deepEqual(exitInspection(1, service, 'return'), { ...service, restoreCamera: true })
  for (const cut of [true, false]) {
    const inside = { view: 1, cut }
    for (const action of ['adjust', 'return']) {
      assert.deepEqual(exitInspection(1, inside, action), { ...inside, restoreCamera: true })
    }
  }
  assert.deepEqual(exitInspection(1, undefined, 'return'), { view: 1, cut: false, restoreCamera: false })
})
test('壁挂空调 · 四件解压后独立载入并按同一墙面基准重合', () => {
  for (const obj of [indoor, plate, pair, full]) {
    obj.traverse((n) => {
      if (!n.isMesh) return
      const { index, attributes } = n.geometry
      for (const a of Object.values(attributes)) assert.ok(a.array.every(Number.isFinite))
      assert.ok(!index || index.array.every((i) => i < attributes.position.count))
    })
    near(mm(box(obj).min.z), 0)
  }
  for (const [obj, key] of [
    [indoor, 'INDOOR'],
    [plate, 'WALL_PLATE'],
    [pair, 'LINE_SET'],
  ]) {
    for (const end of ['min', 'max']) near(mm(box(obj)[end].distanceTo(box(find(key))[end])), 0)
  }
  near(mm(box(indoor).max.z), unit.depth)
  near(boundary(full).distanceTo(new Vector3(1589.05, 607, 285)), 0)
  near(mm(box(find('INTAKE')).max.y - box(find('CHASSIS')).min.y), unit.height)
  near(mm(ray(find('BEZEL'), [700, 50, 161], [-1, 0, 0]).point.x), unit.width / 2)
})
test('壁挂空调 · 左右网、导流片、翅片组、贯流叶轮和波纹圈复用网格', () => {
  for (const [key, prefix, num] of [
    ['FILTER_L', 'WEAVE', 24],
    ['OUTLET', 'GUIDE', 21],
    ['EVAPORATOR', 'FIN_BANK', 20],
    ['CROSS_FLOW', 'IMPELLER', 10],
    ['HOSE', 'RIB', 58],
  ]) {
    const items = find(key).children.filter((c) => c.name.startsWith(prefix))
    assert.equal(items.length, num)
    assert.equal(new Set(items.map((n) => n.children[0].geometry)).size, 1)
  }
  assert.equal(
    find('FILTER_L').children[0].children[0].geometry,
    find('FILTER_R').children[0].children[0].geometry,
  )
})
test('壁挂空调 · 背挂板长孔贯通、两侧挂舌及折边到位', () => {
  for (const a of [-1, 1]) {
    for (const x of [118, 225, 314, 445]) {
      for (const dx of [-11, 0, 11]) miss(ray(plate, [a * x + dx, 105, -5], [0, 0, 1]))
      assert.ok(ray(plate, [a * x, 113, -5], [0, 0, 1]))
    }
    for (const x of [198, 418]) {
      const contact = ray(find('CHASSIS'), [x * a, 141, 11], [0, 1, 0])
      near(mm(contact.point.y), mm(box(plate).max.y))
    }
  }
})
test('壁挂空调 · 两条接头同轴对接，立管露铜且末端开口', () => {
  for (const { x, r, outer, y, name } of lines) {
    near(mm(box(find(name)).max.x), -603)
    near(mm(box(find(name + '_TAIL')).min.x), -603)
    miss(ray(full, [-640, y, 70], [1, 0, 0], 48))
    assert.ok(ray(pair, [-640, y + r + 2, 70], [1, 0, 0], 24))
    miss(ray(pair, [x, 320, 70], [0, -1, 0], 175))
    near(mm(ray(pair, [x + r - 0.67, 320, 70], [0, -1, 0]).point.y), 306)
    near(mm(ray(pair, [x + outer - 1, 320, 70], [0, -1, 0]).point.y), 291)
  }
})
test('壁挂空调 · 接水盘坡向右端，出水孔、波纹管和尾管内部贯通', () => {
  const floor = (x) => mm(ray(find('PAN'), [x, 0, 197], [0, -1, 0]).point.y)
  near(floor(-500) - floor(470), 9700 / 1011, 0.01)
  miss(ray(full, [488, -66, 196], [1, 0, 0], 45))
  miss(ray(full, [532, -66.5, 196], [1, -6.25 / 110, 0], 105))
  miss(ray(full, [678, -315, 196], [0, 1, 0], 205))
  near(mm(ray(full, [688, -315, 196], [0, 1, 0]).point.y), -301)
})
test('壁挂空调 · 翻盖、左右网抽取和复位的几何顺序', () => {
  const lid = find('LID')
  near(
    lid.position
      .clone()
      .multiplyScalar(1000)
      .distanceTo(new Vector3(...unit.panel)),
    0,
  )
  const left = box(find('FILTER_L')),
    right = box(find('FILTER_R'))
  near(mm(right.min.x - left.max.x), 3)
  const bottom = mm(left.min.y),
    top = mm(left.max.y)
  const z = mm(left.max.z)
  const localTop = unit.panel[1] - top
  for (let n = 0; n <= 100; n++) {
    const t = n / 100
    const {
      left: [, dy, dz],
      lid: angle,
      right: other,
    } = pose(0, t, 0, 0)
    near(other[1], 0)
    if (t > 0) near(angle, -rad(72))
    // Transform the upper forward corner back into lid coordinates.
    assert.ok((z + dz - unit.panel[2]) * Math.cos(angle) + (localTop - dy) * Math.sin(angle) < 0)
    if (bottom + dy < -63) assert.ok(mm(left.min.z) + dz > 257)
    assert.deepEqual(pose(0, 0, t, 0).right, [0, dy, dz])
  }
  near(pose(0, 0, 0, 0).lid, 0)
})
test('壁挂空调 · 导风板闭合姿态与下载件一致，扫过 76 个开度不侵入前梁', () => {
  const vane = find('VANE')
  near(vane.rotation.x, pose(0, 0, 0, 0).vane)
  near(
    vane.position
      .clone()
      .multiplyScalar(1000)
      .distanceTo(new Vector3(...unit.vane)),
    0,
  )
  const saved = vane.rotation.x
  for (let i = 0; i <= 75; i++) {
    vane.rotation.x = pose(0, 0, 0, i).vane
    const b = box(vane)
    assert.ok(mm(b.max.y) < -95)
    assert.ok(mm(b.min.z) > 117)
  }
  vane.rotation.x = saved
  vane.updateMatrixWorld(true)
})
test('壁挂空调 · 两层立管逐毫米偏移，管径、机壳边线、转折和屋面端点一致', () => {
  assert.equal(edgeX, 4275)
  for (let move = 0; move <= 150; move++) {
    const [gas, liquid] = risers(0, move)
    assert.equal(gas.gap, 78 + move)
    assert.equal(liquid.gap, move - 78)
    assert.equal(gas.x - liquid.x, 170)
    for (const p of [gas, liquid]) {
      assert.equal(p.path[0][0], 4670)
      assert.equal(p.path[2][2] - p.path[1][2], 1000)
      assert.ok(p.z - p.r >= floors[1].z && p.z + p.r <= floors[1].z + floors[1].d)
      assert.deepEqual(p.path.at(-1), [p.x, roof, -10510])
      for (let i = 1; i < p.path.length; i++)
        assert.equal(p.path[i].filter((v, k) => v !== p.path[i - 1][k]).length, 1)
    }
    assert.deepEqual(risers(1, move), risers(1, 0))
  }
})
test('壁挂空调 · 弯头与直管相切，轨迹不逆坡，逐段通孔', () => {
  const route = drainRoute()
  const { cy, slope, tangentX, turnX, radius } = drainProfile
  near(route[3][0], tangentX)
  near((tangentX - turnX) / (route[3][1] - cy), slope)
  for (const [x, y] of route.slice(3, -1)) near(Math.hypot(x - turnX, y - cy), radius)
  for (let i = 1; i < route.length; i++) {
    const a = route[i - 1],
      b = route[i]
    assert.ok(b[1] <= a[1])
    const v = new Vector3(...b).sub(new Vector3(...a))
    const distance = v.length()
    miss(ray(full, a, v.normalize().toArray(), distance))
  }
})
test('壁挂空调 · 组合保温套、挂装垫片和侧壳真开孔', () => {
  for (const root of [indoor, pair, plate]) {
    assert.ok(!root.getObjectByName('JOINT_COVERS'))
    assert.ok(!root.getObjectByName('WALL_FIXINGS'))
  }
  for (const { y, outer } of lines) {
    const surface = ray(full, [-610, y, 140], [0, 0, -1])
    assert.equal(surface.object.material.name, 'Jacket')
    near(mm(surface.point.z), 70 + outer + 2.05)
    assert.equal(ray(pair, [-610, y, 140], [0, 0, -1]).object.material.name, 'Brass')
  }
  for (const x of [-445, -225, 225, 445, -885, -715]) {
    const y = x < -650 ? 201 : 105
    assert.ok(ray(find('WALL_FIXINGS'), [x + 6, y, 14], [0, 0, -1]))
  }
  for (const a of [-1, 1]) {
    const skin = find(a < 0 ? 'LEFT_CHEEK' : 'RIGHT_CHEEK')
    for (let n = 0; n < 5; n++) {
      const hit = ray(skin, [a * 590, 113 - n * 7, 172], [-a, 0, 0])
      assert.equal(hit.object.material.name, 'Air guide')
      near(Math.abs(mm(hit.point.x)), 561)
    }
  }
})
test('壁挂空调 · 两端盖与前盖侧边留缝，铰轴与固定耳同轴', () => {
  const lid = find('LID'),
    saved = lid.rotation.x
  const left = ray(find('LEFT_CHEEK'), [-550, 50, 161], [-1, 0, 0]).point.x,
    right = ray(find('RIGHT_CHEEK'), [550, 50, 161], [1, 0, 0]).point.x
  for (let a = 0; a <= 80; a++) {
    lid.rotation.x = -rad(a)
    const b = box(lid)
    // The baffles are behind the cover. Check the actual shell edge at X = ±561.
    near(mm(b.min.x - left), 1)
    near(mm(right - b.max.x), 1)
    for (const x of [-420, 360]) {
      miss(ray(lid, [x - 20, 149, 262], [1, 0, 0], 40))
      assert.ok(ray(lid, [x - 20, 149, 266.5], [1, 0, 0], 40))
    }
  }
  lid.rotation.x = saved
  lid.updateMatrixWorld(true)
})
test('壁挂空调 · 园区弯头切点接直段，重叠颜色止于机壳右侧', () => {
  const site = siteModel()
  const bends = site.group.children.filter((n) => n.geometry.type === 'TorusGeometry')
  const pipes = site.group.children.filter(
    (n) => n.geometry.type === 'CylinderGeometry' && !n.material.transparent,
  )
  const contact = site.group.children.find((n) => n.material.clippingPlanes)
  assert.equal(bends.length, 14)
  for (const d of [0, 39, 77, 78, 128, 150]) {
    site.set(d)
    site.group.updateMatrixWorld(true)
    assert.equal(contact.visible, d < 78)
    near(contact.material.clippingPlanes[0].constant * 1000, edgeX)
    const ends = pipes.flatMap((n) => [-0.5, 0.5].map((y) => n.localToWorld(new Vector3(0, y, 0))))
    for (const bend of bends) {
      const r = bend.geometry.parameters.radius
      for (const v of [new Vector3(r, 0, 0), new Vector3(0, r, 0)]) {
        const endpoint = bend.localToWorld(v)
        assert.ok(ends.some((p) => endpoint.distanceTo(p) < 1e-7))
      }
    }
  }
})

test('壁挂空调 · 检修时导风板保持收起，合盖遮住螺钉并露出接收窗', () => {
  for (let lift = 0; lift <= 80; lift++) {
    near(pose(lift, 0, 0).vane, find('VANE').rotation.x)
    near(pose(lift, 1, 0).vane, find('VANE').rotation.x)
  }
  for (const x of [-516, -30, 456]) {
    for (const y of [-72, -67, -62]) {
      const hit = ray(indoor, [x, y, 310], [0, 0, -1])
      assert.equal(hit.object.parent.name, 'LID')
    }
  }
  assert.equal(ray(indoor, [461, -82, 310], [0, 0, -1]).object.material.name, 'Smoked lens')
  const light = ray(indoor, [512, -82, 310], [0, 0, -1]).object.material
  assert.equal(light.name, 'Indicator')
  assert.equal(light.emissive.getHex(), 0)
})

test('壁挂空调 · 弧面标识笔画连续，电控盒通风槽露出内衬', () => {
  for (let i = -2; i <= 2; i++) {
    const half = 6 - Math.abs(i) * 1.5
    for (let dy = -half; dy <= half; dy += 0.25) {
      const hit = ray(find('LID'), [i * 7 + dy * Math.sin(0.26), 94 + dy * Math.cos(0.26), 300], [0, 0, -1])
      assert.equal(hit.object.material.name, 'Satin')
      assert.ok(mm(hit.point.z) <= unit.depth)
    }
  }
  for (let i = 0; i < 6; i++) {
    const hit = ray(find('FAN_MOTOR'), [518, 64 + i * 6, 250], [0, 0, -1])
    assert.equal(hit.object.material.name, 'Air guide')
    near(mm(hit.point.z), 214.4)
  }
})

test('壁挂空调 · 冷媒弯头与排水弯头内壁连续，径向和轴向开口一致', () => {
  for (const { name, x, y, r, outer } of lines) {
    const pipe = pair.getObjectByName(name)
    const insulation = pipe.children.find((n) => n.material?.name === 'EPDM')
    const elbow = 65
    for (let i = 0; i <= 32; i++) {
      const a = (i * Math.PI) / 64
      const row = [x + elbow * (1 - Math.cos(a)), y + elbow * (1 - Math.sin(a))]
      const bore = ray(pipe, [...row, 70], [0, 0, 1])
      assert.equal(bore.object.material.name, 'Copper')
      near(mm(bore.distance), r - 0.85)
      const surface = ray(insulation, [...row, 110], [0, 0, -1])
      near(mm(surface.point.z), 70 + outer)
    }
    near(mm(ray(pipe, [-600, y, 70 + r], [-1, 0, 0]).point.x), -603)
  }
  for (const p of drainRoute().slice(3, -1)) {
    near(mm(ray(find('HOSE'), p, [0, 0, 1]).distance), 8)
  }
})

test('壁挂空调 · 拆前框后保留出风框、导风驱动和回风栅支脚', () => {
  for (const scene of [indoor, full]) {
    const body = scene.getObjectByName('INDOOR')
    const outlet = body.getObjectByName('OUTLET')
    assert.equal(outlet.parent.name, 'INDOOR')
    const drive = outlet.getObjectByName('VANE_DRIVE')
    near(mm(ray(drive, [560, -125, 133], [-1, 0, 0]).point.x), 518.25)
    const plug = ray(drive, [544, 35, 164], [0, -1, 0])
    const socket = ray(body.getObjectByName('FAN_MOTOR'), [544, 10, 164], [0, 1, 0])
    near(plug.point.y, socket.point.y, 1e-6)
    for (const x of [-526, 526]) {
      const clip = ray(body.getObjectByName('INTAKE'), [x, 148, 0], [0, 0, 1])
      const back = ray(body.getObjectByName('CHASSIS'), [x, 148, 40], [0, 0, -1])
      near(mm(clip.point.z), mm(back.point.z))
    }
  }
})
test('壁挂空调 · 导风板的轴销和联轴套在开合全程与固定轴座同心', () => {
  const vane = find('VANE'),
    outlet = find('OUTLET')
  const [, y, z] = unit.vane
  const saved = vane.rotation.x
  try {
    for (const [x, r, bore] of [
      [-537, 2.5, 2.6],
      [477, 2.5, 2.6],
      [485, 2.5, 2.7],
      [491, 3, 3.2],
    ]) {
      for (const sign of [-1, 1]) {
        near(mm(ray(outlet, [x, y, z], [0, 0, sign]).distance), bore, 0.01)
        for (let tilt = 0; tilt <= 75; tilt++) {
          vane.rotation.x = pose(0, 0, 0, tilt).vane
          vane.updateMatrixWorld(true)
          // Cast toward the axis from the gap, outside the solid shaft.
          const hit = ray(vane, [x, y, z + sign * bore], [0, 0, -sign], 1)
          near(bore - mm(hit.distance), r, 0.015)
        }
      }
    }
  } finally {
    vane.rotation.x = saved
    vane.updateMatrixWorld(true)
  }
})

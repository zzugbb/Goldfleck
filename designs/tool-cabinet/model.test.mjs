import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Box3, Raycaster, Texture, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { unpackGeometry } from '../../scripts/meshopt-glb.mjs'
import {
  clearance,
  footprint,
  outlines,
  opening,
  front,
  face,
  pickUp,
  shelfTop,
  thickness,
  levels,
  boxLift,
  slide,
  reach,
  axis,
  hinge,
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

const full = await load('tool-cabinet')
const cart = await load('../service-cart/service-cart')
const bench = await load('../workbench/workbench')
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

const pair = (i) => ['L', 'R'].map((s) => find('DOOR_' + s + '_' + i))
const dims = (n) =>
  box(n)
    .getSize(new Vector3())
    .toArray()
    .map((x) => Math.round(mm(x)))
const points = (n) => {
  let count = 0
  n.traverse((o) => {
    if (o.isMesh) count += o.geometry.index?.count ?? o.geometry.attributes.position.count
  })
  return count
}
test('工具柜 · 闭合外廓含把手，三个单柜还原组合，底脚落地', async () => {
  assert.deepEqual(dims(full), [2550, 1830, 640])
  near(mm(box(full).max.z), face)
  near(mm(box(full).min.z), -320)
  for (const [i, id] of ['bins', 'tools', 'drawers'].entries()) {
    const part = await load(id)
    assert.deepEqual(dims(part), [848, 1830, 640])
    near(mm(box(part).min.y), 0)
    for (const x of [-380, 380])
      for (const z of [-250, 194]) near(mm(ray(part, [x, -20, z], [0, 1, 0]).point.y), 0)
    part.position.x = axis(i) / 1000
    part.updateMatrixWorld(true)
    const bay = find('BAY_' + (i + 1))
    near(box(part).min.distanceTo(box(bay).min), 0, 1e-6)
    near(box(part).max.distanceTo(box(bay).max), 0, 1e-6)
    assert.equal(points(part), points(bay))
  }
})
test('工具柜 · 层板、工具箱及空料盒各有独立放置基准', async () => {
  const kit = await load('toolbox'),
    deck = await load('shelf'),
    bin = await load('bin')
  assert.deepEqual(dims(kit), [464, 176, 356])
  assert.deepEqual(dims(deck), [770, thickness, 500])
  assert.equal(points(kit), points(find('SERVICE_KIT')))
  assert.equal(points(deck), points(find('SHELF')))
  for (const n of [kit, deck, bin]) near(box(n).min.y, 0)
  near(box(bin).max.z, 0)
  const bins = []
  full.traverse((n) => {
    if (/^BIN(_|$)/.test(n.name)) bins.push(n)
  })
  assert.equal(bins.length, 50)
  for (const n of bins) assert.deepEqual(dims(n), dims(bin))
})
test('工具柜 · 三对双开门围绕各自的铰轴，投影与实际顶点相符', () => {
  for (const i of [1, 2, 3]) {
    const doors = pair(i),
      shapes = outlines(doors)
    for (const [j, d] of doors.entries()) {
      near(mm(d.position.x), j ? hinge.x : -hinge.x)
      near(mm(d.position.z), hinge.z)
    }
    let last = 0
    for (let angle = 0; angle <= 90; angle++) {
      doors.forEach((d, j) => {
        d.rotation.y = opening(j, angle)
        d.updateMatrixWorld(true)
      })
      const end = front(shapes, angle)
      near(end, Math.max(...doors.map((d) => mm(box(d).max.z))))
      assert.ok(end > last)
      last = end
    }
    doors.forEach((d) => {
      d.rotation.y = 0
      d.updateMatrixWorld(true)
    })
  }
})
test('工具柜 · 481 档车距按闭门前沿计，检修台端退距和开角上限一致', () => {
  bench.rotation.y = -Math.PI / 2
  bench.position.set(0.2, 0, 2.43)
  const space = footprint(cart, bench)
  assert.equal(space.gap, 1360)
  assert.equal(space.depth, 700)
  near(space.offset, 350)
  const shapes = outlines(pair(2))
  for (let d = 120; d <= 600; d++) {
    const r = clearance(shapes, d, 90)
    assert.equal(r.blocked, d < 365)
    assert.ok(r.space >= 0)
    if (r.blocked) assert.ok(front(shapes, r.angle + 0.1) > face + d)
    near(front(shapes, r.angle) - face + r.space + space.depth + space.max - d, space.gap)
    near(clearance(shapes, d, 0).space, d)
  }
  near(clearance(shapes, 180, 90).angle, 30.8)
  near(clearance(shapes, 460, 90).space, 95)
})
test('工具柜 · 可调层板挂钩对准 25 mm 档位，孔间为实心立柱', () => {
  const uprights = find('BAY_2')
    .children.find((n) => n.name.startsWith('SHELL'))
    .children.filter((n) => n.name.startsWith('UPRIGHT'))
  assert.equal(uprights.length, 4)
  for (const rail of uprights) {
    const s = Math.sign(rail.scale.x),
      z = mm(rail.position.z)
    for (const h of levels) {
      const y = h - thickness - 20
      assert.equal(ray(rail, [s * 375, y, z], [s, 0, 0], 20), undefined)
      near(Math.abs(mm(ray(rail, [s * 375, y + 10, z], [s, 0, 0], 20).point.x)), 389)
    }
  }
})
test('工具柜 · 挡边、箱脚和箱顶与层板实测接触，先提后移', () => {
  const kit = find('SERVICE_KIT'),
    deck = find('ADJUSTABLE').children.find((n) => n.name.startsWith('SHELF'))
  near(mm(box(kit).min.y), shelfTop)
  const edge = mm(box(find('LIP')).max.y) - shelfTop
  near(edge, 24)
  near(boxLift - edge, 1)
  assert.ok(box(kit).max.z < box(find('LIP')).min.z)
  for (const [i, h] of levels.entries()) {
    const y = h - thickness
    deck.parent.position.y = y / 1000
    deck.parent.updateMatrixWorld(true)
    const bottom = mm(ray(deck, [183, 1005, 141], [0, 1, 0]).point.y)
    near(bottom, y)
    const top = mm(ray(kit, [183, 1020, 141], [0, -1, 0]).point.y)
    near(top, 1001)
    const room = Math.round(bottom - top)
    assert.equal(room, 19 + 25 * i)
    for (let p = 0; p <= boxLift + reach; p++) {
      const m = pickUp(room, p)
      assert.ok(m.lift <= room)
      assert.equal(m.blocked, !i && p > room)
      if (m.travel > 0) assert.ok(m.lift > edge)
    }
    const end = pickUp(room, boxLift + reach)
    if (i) assert.ok(mm(box(kit).min.z) + end.travel > face)
    else assert.equal(end.travel, 0)
  }
  deck.parent.position.y = (levels[2] - thickness) / 1000
  deck.parent.updateMatrixWorld(true)
})
test('工具柜 · 三层抽屉在全行程保持伸缩轨搭接，避开两扇门锁', () => {
  const doors = pair(3)
  doors.forEach((d, j) => {
    d.rotation.y = opening(j, 90)
    d.updateMatrixWorld(true)
  })
  const lo = box(doors[0]).max.x,
    hi = box(doors[1]).min.x
  for (let i = 0; i < 3; i++) {
    const d = find('TRAY_' + i),
      m = find('MID_' + i)
    const drawer = box(d),
      mid = box(m)
    assert.ok(drawer.min.x > lo && drawer.max.x < hi)
    near(mm(d.position.y), 725 - i * 200)
    for (let z = 0; z <= slide; z++) {
      const overlap = mm(mid.max.z - mid.min.z) - z / 2
      assert.ok(overlap > 219)
    }
    near(mm(drawer.max.z) + slide, 734)
  }
  doors.forEach((d) => {
    d.rotation.y = 0
    d.updateMatrixWorld(true)
  })
})
test('工具柜 · 冲孔板的 247 个方孔贯通，锁杆接收孔对齐', () => {
  const panel = find('TOOL_WALL').children.find((n) => n.material?.name === 'Mist powder coat')
  for (let i = -9; i <= 9; i++)
    for (let j = -6; j <= 6; j++) {
      const x = i * 38,
        y = 1480 + j * 38
      assert.equal(ray(panel, [x, y, -280], [0, 0, -1], 9), undefined)
      assert.ok(ray(panel, [x + 7, y, -280], [0, 0, -1], 9))
    }
  const shell = find('BAY_2').children.find((n) => n.name.startsWith('SHELL'))
  for (const s of [-1, 1]) {
    const h = 950 + s * 837
    assert.equal(ray(shell, [53, h, 252], [0, s, 0], 18), undefined)
    assert.ok(ray(shell, [62, h, 252], [0, s, 0], 18))
  }
})

test('工具柜 · 箱体加强筋避开密封条，箱扣、提手和后铰链的轴均穿入支座', async () => {
  const kit = await load('toolbox')
  for (const s of [-1, 1]) {
    for (const z of [0, 75, -75, 129, -129]) {
      const hit = ray(kit, [s * 240, 115, z], [-s, 0, 0])
      assert.equal(hit.object.material.name, 'Graphite rubber')
      near(Math.abs(mm(hit.point.x)), 231)
    }
    for (const [x, y, z, r, bore] of [
      [62 + 14, 73, 170, 3.2, 3.6],
      [122 + 31, 97, 169, 3, 3.4],
      [122 - 31, 142, 169, 3, 3.4],
      [122, 115, -164, 4, 4.4],
      [122 + 28, 115, -164, 4, 4.4],
      [122 - 28, 115, -164, 4, 4.4],
    ]) {
      // Probe the annular clearance from both sides of the same point.
      const p = [x * s, y + (r + bore) / 2, z]
      const shaft = ray(kit, p, [0, -1, 0], 1),
        wall = ray(kit, p, [0, 1, 0], 1)
      near(mm(shaft.point.y) - y, r)
      near(mm(wall.point.y) - y, bore)
      assert.equal(wall.object.material.name, 'Impact polypropylene')
    }
  }
})
test('工具柜 · 抽屉底板封到前壁，三层导轨的挂耳穿过立柱槽位', () => {
  const cabinet = find('BAY_3')
  const runners = cabinet.children.filter((n) => n.name.startsWith('RUNNER'))
  const shell = cabinet.children.find((n) => n.name.startsWith('SHELL'))
  assert.equal(runners.length, 3)
  for (const [i, runner] of runners.entries()) {
    const y = mm(runner.position.y),
      tray = find('TRAY_' + i)
    near(mm(tray.position.y), y)
    for (const x of [-300, 0, 300])
      for (const z of [198.5, 199, 199.9])
        near(mm(ray(tray, [axis(2) + x, y - 80, z], [0, 1, 0], 25).point.y), y - 64)
    for (const s of [-1, 1])
      for (const z of [-234, 178])
        for (const offset of [-25, 25]) {
          const p = [axis(2) + s * 400, y + offset, z]
          assert.equal(ray(shell, p, [-s, 0, 0], 20), undefined)
          near((mm(ray(runner, p, [-s, 0, 0], 15).point.x) - axis(2)) * s, 396)
          assert.ok(ray(runner, [axis(2) + s * 390, y + offset + 6, z], [0, -1, 0], 4))
        }
  }
})
test('工具柜 · 四扇实门的百叶均有穿孔、遮檐及下方出风间隙', () => {
  for (const i of [2, 3])
    for (const [j, leaf] of pair(i).entries()) {
      const x = axis(i - 1) + (j ? 1 : -1) * (hinge.x - 204)
      for (const s of [-1, 1])
        for (let k = 0; k < 5; k++) {
          const y = 950 + s * (605 + k * 21)
          assert.equal(ray(leaf, [x, y, 275], [0, 0, 1], 6), undefined)
          assert.ok(ray(leaf, [x, y, 275], [0, 0, 1], 15))
          assert.equal(ray(leaf, [x, y - 6, 283], [0, 1, 0], 6), undefined)
          assert.ok(ray(leaf, [x, y - 6, 283], [0, 1, 0], 13))
        }
    }
})

test('工具柜 · 共享网格在米制导出后不含零面积面或无效顶点', () => {
  const seen = new Set()
  const origin = new Vector3(),
    u = new Vector3(),
    v = new Vector3()
  full.traverse((node) => {
    if (!node.isMesh || seen.has(node.geometry)) return
    const geometry = node.geometry
    seen.add(geometry)
    const flat = geometry.index ? geometry.toNonIndexed() : geometry
    const p = flat.attributes.position
    for (let i = 0; i < p.count; i += 3) {
      origin.fromBufferAttribute(p, i)
      u.fromBufferAttribute(p, i + 1).sub(origin)
      v.fromBufferAttribute(p, i + 2).sub(origin)
      const area = u.cross(v).lengthSq()
      if (!Number.isFinite(area) || area === 0) assert.fail(node.parent.name + ' 三角面 ' + i / 3)
    }
  })
})

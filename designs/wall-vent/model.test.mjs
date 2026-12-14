import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Box3, Raycaster, Texture, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { unpackGeometry } from '../../scripts/meshopt-glb.mjs'
import { direction, facade, placeLabels, ports, size } from './layout.ts'

globalThis.self = globalThis
const loader = new GLTFLoader()
loader.register(() => ({ name: 'NoImages', loadTexture: () => Promise.resolve(new Texture()) }))
async function load(file) {
  const buf = await unpackGeometry(readFileSync(new URL(file + '.glb', import.meta.url)))
  const { scene } = await loader.parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), '')
  scene.updateMatrixWorld(true)
  return scene
}
const vent = await load('louver'),
  pass = await load('sleeve'),
  full = await load('wall-vent')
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
const surface = (node, m) => node.children.find((n) => n.material?.name === m)
const signs = [-1, 1]
function miss(hit) {
  assert.ok(!hit, hit?.object.material.name + ' at ' + hit?.point.toArray())
}

test('外墙风口 · 三份米制下载件基准一致，重复装配共享网格', () => {
  for (const [a, b] of [
    [vent, find('VENT')],
    [pass, find('WALL_PASS')],
  ]) {
    for (const k of ['min', 'max']) near(mm(box(a)[k].distanceTo(box(b)[k])), 0)
  }
  for (const [obj, expected] of [
    [vent, [650, 262, 110]],
    [pass, [652, 263, 440]],
    [full, [652, 516.5, 1482]],
  ]) {
    const d = box(obj).getSize(new Vector3()).multiplyScalar(1000)
    near(d.distanceTo(new Vector3(...expected)), 0)
    obj.traverse((n) => {
      if (!n.isMesh) return
      for (const attr of Object.values(n.geometry.attributes)) assert.ok(attr.array.every(Number.isFinite))
      if (n.geometry.index)
        assert.ok(n.geometry.index.array.every((i) => i < n.geometry.attributes.position.count))
    })
  }
  const blade = find('LOUVER').children.filter((n) => n.name.startsWith('BLADE'))
  assert.equal(blade.length, 5)
  assert.equal(new Set(blade.map((n) => n.children[0].geometry)).size, 1)
  blade.forEach((n, i) => near(mm(n.position.y), -95 + 38 * i))
})

test('外墙风口 · 百叶坡向室外，两侧排水孔开通，背网交叉且压入边框', () => {
  const blade = find('BLADE')
  const y = (z) => mm(ray(blade, [0, 0, z], [0, -1, 0]).point.y)
  near(y(-44) - y(-24), 20)
  for (const k of signs) {
    const test = (x) => ray(find('LOUVER'), [k * x, -110, 19], [0, 0, -1], 20)
    // At the weep, the first hit should be the sill inside the gasket.
    near(mm(test(265).point.z), (2 * 1.75) / 3.75)
    near(mm(test(240).point.z), 12)
    const sill = (z) => mm(ray(full, [k * 265, -100, z], [0, -1, 0]).point.y)
    near(sill(-28.5), -105)
    near(sill(-3), -108)
    near(sill(1.5), -111.0625)
  }
  const screen = find('SCREEN')
  for (const x of [-275, -1, 1, 275]) {
    assert.ok(ray(screen, [x, 1, -58], [0, 0, -1], 11))
    miss(ray(screen, [x + 1, 1, -58], [0, 0, -1], 11))
    assert.ok(ray(screen, [x + 1, 2, -58], [0, 0, -1], 11))
  }
  near(mm(box(surface(screen, 'EPDM')).max.z), -58)
  near(mm(box(screen).min.z), -68)
})

test('外墙风口 · 独立百叶的下槛与背网底部密封条贴合，避让四颗螺钉', () => {
  const louver = vent.getObjectByName('LOUVER')
  const screen = vent.getObjectByName('SCREEN')
  const seal = surface(screen, 'EPDM')
  for (const x of [-295, -246, -82, 0, 82, 246, 295]) {
    const bottom = ray(louver, [x, -118, -57], [0, 1, 0], 12)
    assert.ok(bottom, '下槛后沿在 X = ' + x + ' mm 处留缝')
    near(mm(bottom.point.y), -109)
    const contact = ray(louver, [x, -108, -61], [0, 0, 1])
    const gasket = ray(seal, [x, -108, -55], [0, 0, -1])
    near(mm(contact.point.z), -58)
    near(mm(gasket.point.z), mm(contact.point.z))
  }
  for (const x of [-246, -82, 82, 246]) {
    // Sample the head outside the cross recess, facing the back dam.
    const origin = [x + 1.7, -98.3, -56.2]
    const screw = ray(screen, origin, [0, 0, -1])
    const dam = ray(louver, origin, [0, 0, 1])
    near(mm(dam.point.z - screw.point.z), 0.4)
  }
})

test('外墙风口 · 开孔密封、变径和方管贯通，法兰与压筋不侵入内口', () => {
  const seal = box(surface(find('SLEEVE'), 'EPDM'))
  near(mm(seal.max.z), 0)
  near(mm(seal.min.z), -size.wall)
  near(mm(seal.max.x) * 2, size.opening[0])
  near(mm(seal.max.y) * 2, size.opening[1])
  for (const s of signs) {
    const hit = (z, axis) => mm(ray(full, [0, 0, z], axis).distance)
    for (const z of [-105, -205, -290, -379, -401, -515, -660, -920, -1180, -1437]) {
      const t = Math.min(1, Math.max(0, (-z - 200) / 180))
      near(hit(z, [s, 0, 0]), 298 - 63 * t)
      near(hit(z, [0, s, 0]), 109 - 14 * t)
    }
    for (const x of [-234.8, 0, 234.8]) miss(ray(full, [x, 94.8 * s, -1450], [0, 0, 1], 1130))
  }
  near(mm(box(find('DUCT')).min.z), size.end)
})

test('外墙风口 · 两对法兰四角穿栓，末端四孔留空，孔距 500 × 220 mm', () => {
  for (const i of signs)
    for (const j of signs) {
      const x = i * 250,
        y = j * 110
      for (const z of [-400, -920, -1442]) {
        const through = (obj, dx) => ray(obj, [x + dx, y, z - 22], [0, 0, 1], 44)
        const joint = z === -400 ? find('FLANGE') : z === -920 ? find('FLANGE_1') : find('DUCT')
        miss(through(surface(joint, 'Steel web'), 0))
        assert.ok(through(surface(joint, 'Steel web'), 6.2))
        if (z === -1442) miss(through(full, 0))
        else {
          near(mm(through(full, 0).point.z), z - 18)
          miss(through(surface(joint, 'EPDM'), 0))
        }
      }
    }
})

test('外墙风口 · 两道吊架底垫贴管，槽钢留孔，吊杆间距 538 mm', () => {
  const supports = find('WALL_VENT').children.filter((n) => n.name.startsWith('HANGER'))
  assert.equal(supports.length, 2)
  supports.forEach((obj, i) => {
    const z = size.hangers[i]
    near(mm(obj.position.z), z)
    const top = mm(box(surface(obj, 'EPDM')).max.y)
    near(top, -96)
    near(mm(ray(find('DUCT'), [0, -140, z], [0, 1, 0]).point.y), top)
    for (const k of signs) {
      const x = k * 269
      // Check the slot in the horizontal channel independently of the rod.
      const web = surface(obj, 'Steel web')
      miss(ray(web, [x + k * 5.4, -110, z], [0, 1, 0], 8))
      near(mm(ray(web, [x + k * 5.8, -110, z], [0, 1, 0], 8).point.y), -106)
      near(mm(ray(obj, [x, 0, z + 20], [0, 0, -1]).point.z), z + 4.9)
      near(mm(ray(obj, [x + 20 * k, 0, z], [-k, 0, 0]).point.x), x + 4.9 * k)
    }
  })
})
test('外墙风口 · 从室外看西立面，排风在左，楼层中心距分别为 3600 和 6500 mm', () => {
  for (const [floor, pitch] of [
    [0, 3600],
    [1, 6500],
  ]) {
    const p = ports(floor)
    assert.equal(p.supply - p.exhaust, pitch)
    assert.equal(p.pitch, pitch)
  }
})

test('外墙风口 · 五道集水槽两端均开向边框，竖向水路直达下槛', () => {
  const face = find('LOUVER')
  for (const k of signs) {
    const x = k * 291
    for (let i = 0; i < 5; i++) {
      const y = -95 + i * 38
      near(mm(ray(face, [x, y, -10], [-k, 0, 0]).point.x), k * 286)
    }
    near(mm(ray(full, [x, 90, -10], [0, -1, 0]).point.y), -102 - (44 * 6) / 51)
  }
})

test('外墙风口 · 四处吊杆上端连通，两侧穿栓均落入安装板孔内', () => {
  for (const z of size.hangers)
    for (const k of signs) {
      const top = (x) => mm(ray(full, [k * 269 + x, 400, z], [0, -1, 0]).point.y)
      near(top(0), 372)
      for (const dx of [-27, 27]) {
        near(top(dx), 352)
        near(top(dx + 5.2), 346)
        near(top(dx + 6.2), 352)
      }
    }
})

test('外墙风口 · 西立面同轴切层，顶面和侧面箭头均指向对应管端', () => {
  const centers = [
    [9350, 12950, 2510],
    [9000, 15500, 7510],
  ]
  for (const [i, expected] of centers.entries()) {
    const p = ports(i)
    assert.deepEqual([facade.centerX - p.supply, facade.centerX - p.exhaust, p.elevation], expected)
  }
  const x = new Vector3(1, 0, 0),
    y = new Vector3(0, 1, 0),
    z = new Vector3(0, 0, 1)
  for (const [role, sign] of [
    ['supply', -1],
    ['exhaust', 1],
  ]) {
    const { turn } = direction(role)
    near(x.clone().applyAxisAngle(y, turn).z, sign)
    near(
      x
        .clone()
        .applyAxisAngle(z, turn)
        .applyAxisAngle(x, -Math.PI / 2).z,
      sign,
    )
  }
})

test('外墙风口 · 侧视标牌让开，靠边编号不越界，错行不挪位', () => {
  const pair = (x, y) => ({ x, y })
  assert.deepEqual(placeLabels([pair(150, 120), pair(150, 114)], 300, 56, 27), [119, 181])
  const staggered = [pair(100, 160), pair(100, 80), pair(215, 160)]
  assert.deepEqual(placeLabels(staggered, 300, 27, 27), [100, 100, 215])
  for (const center of [5, 150, 295]) {
    const cluster = [1, -1, 2, 0, -2].map((dx) => pair(center + dx, 105 + dx))
    const xs = placeLabels(cluster, 300, 27, 27)
    for (const [i, x] of xs.entries()) {
      assert.ok(x >= 16.5 && x <= 283.5)
      for (const [j, p] of cluster.entries()) if (p.x < cluster[i].x) assert.ok(x - xs[j] >= 33)
    }
  }
})

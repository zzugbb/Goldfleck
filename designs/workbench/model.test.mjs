import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Box3, Raycaster, Texture, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { unpackGeometry } from '../../scripts/meshopt-glb.mjs'
import { cabinet, bin, chassis, top, cartProfile, coverMotion, docking, lamp, rad } from './layout.ts'
globalThis.self = globalThis
const loader = new GLTFLoader()
loader.register(() => ({ name: 'NoImages', loadTexture: () => Promise.resolve(new Texture()) }))
async function load(file) {
  const buf = await unpackGeometry(readFileSync(new URL(file + '.glb', import.meta.url)))
  const { scene } = await loader.parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), '')
  scene.updateMatrixWorld(true)
  return scene
}

const full = await load('workbench')
const cart = await load('../service-cart/service-cart')
const server = await load('chassis')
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

const bins = find('PEGBOARD').children.filter((o) => o.name.startsWith('BIN'))
test('检修工作台 · 分件装配原点和组合一致，台面、后槽和调平脚有实体', async () => {
  for (const [id, node] of Object.entries({
    base: 'BASE',
    drawers: 'CABINET',
    light: 'LIGHT',
    pegboard: 'PEGBOARD',
  })) {
    const asset = await load(id)
    const a = box(asset),
      b = box(find(node))
    near(a.min.distanceTo(b.min), 0, 1e-6)
    near(a.max.distanceTo(b.max), 0, 1e-6)
    const count = (obj) => {
      let n = 0
      obj.traverse((m) => {
        if (m.isMesh) n += m.geometry.index?.count ?? m.geometry.attributes.position.count
      })
      return n
    }
    assert.equal(count(asset), count(find(node)))
  }
  const all = box(full)
  near(mm(all.min.y), 0)
  near(mm(all.min.z), -564)
  near(mm(all.max.z), top.depth / 2)
  near(mm(all.max.x - all.min.x), top.width)
  near(mm(ray(full, [319, 1040, 256], [0, -1, 0]).point.y), top.height)
  near(mm(ray(full, [-280, 1040, 256], [0, -1, 0]).point.y), chassis.base)
  for (const x of [-660, 660])
    for (const z of [-396, 396]) near(mm(ray(full, [x, -100, z], [0, 1, 0]).point.y), 0)
})
test('检修工作台 · 挂板 33 × 11 个通孔，六只料盒、独立料盒和盒内件', async () => {
  const panel = find('PEGBOARD').children.find((o) => o.material?.name === 'Mist powder coat')
  for (let i = -16; i <= 16; i++)
    for (let j = -5; j <= 5; j++) {
      const x = i * bin.pitch,
        y = 1340 + j * bin.pitch
      assert.equal(ray(panel, [x, y, -450], [0, 0, -1], 16), undefined)
      assert.ok(ray(panel, [x + 5, y, -450], [0, 0, -1], 16))
    }
  assert.equal(bins.length, 6)
  const loose = box(await load('bin'))
  near(mm(loose.min.y), 0)
  near(mm(loose.max.z), 0)
  for (const b of bins) {
    const bounds = box(b)
    near(mm(bounds.max.z), bin.front)
    near(mm(bounds.min.y), mm(b.position.y))
    near(bounds.getSize(new Vector3()).distanceTo(loose.getSize(new Vector3())), 0, 1e-6)
  }
  assert.equal(bins.filter((b) => b.children.some((n) => n.name.startsWith('HEX_STOCK'))).length, 4)
})
test('检修工作台 · 机箱与盖板实测外沿，后移完成才抬升，重叠与相切均停住', () => {
  const lid = box(server.getObjectByName('COVER'))
  near(mm(lid.max.x - lid.min.x), chassis.width)
  near(mm(lid.max.z - lid.min.z), chassis.depth)
  near(mm(box(server).max.z), chassis.depth / 2)
  const y = mm(ray(server, [0, 200, -300], [0, -1, 0]).point.y)
  near(y, chassis.height)
  const first = box(bins[0])
  for (let shift = 0; shift <= chassis.shift; shift++) {
    const reach = coverMotion(shift, 500)
    const back = mm(lid.min.z) + chassis.z + shift - reach.slide
    near(reach.gap, back - mm(first.max.z))
    near(reach.remaining, 110 - shift)
    assert.equal(reach.blocked, shift <= 32)
    near(reach.lift, shift <= 32 ? mm(first.min.y) - chassis.base - y : 260)
    for (let k = 0; k <= 282; k++) {
      const { slide, lift } = coverMotion(shift, k)
      assert.equal(slide, Math.min(22, k))
      assert.equal(lift, Math.min(reach.lift, Math.max(0, k - 22)))
    }
  }
})
test('检修工作台 · 三层抽屉的拉手、固定轨与中轨，满伸仍保留重叠', () => {
  cabinet.centres.forEach((y, i) => {
    const drawer = find('DRAWER_' + i),
      runner = find('RUNNER_' + i)
    near(mm(drawer.position.y), y)
    const pull = ray(drawer, [cabinet.x, y + 36, 650], [0, 0, -1])
    near(mm(pull.point.z), cabinet.front + cabinet.pull)
    const middle = box(runner)
    near(mm(middle.max.z - middle.min.z), 500)
    for (let d = 0; d <= cabinet.stroke; d++) {
      const overlap = mm(middle.max.z - middle.min.z) - d / 2
      assert.ok(overlap >= 245.999)
    }
  })
})
test('检修工作台 · 按拉手选近侧车柱，核对三层实测停点和 501 / 502 mm 边界', () => {
  const { postX, postZ, rise } = cartProfile(cart)
  near(postX, 399.5, 0.05)
  near(postZ, -347.4, 0.05)
  assert.equal(rise, 50)
  near(mm(box(cart).min.z), -350, 0.01)
  for (const y of cabinet.centres) {
    const hit = ray(cart, [postX + 65, y + 36, -520], [0, 0, 1])
    near(mm(hit.point.z), postZ, 0.05)
  }
  for (let d = 40; d <= 600; d++) {
    const m = docking(d, postZ, 508)
    assert.equal(m.blocked, d <= 501)
    assert.equal(m.travel, Math.min(d + 6, 508))
    assert.ok(m.space >= 0 && (!m.blocked || m.space < 1))
    near(m.space, m.centre + postZ - 496 - m.travel)
    assert.equal(docking(d, postZ, 15).travel, 15)
  }
})
test('检修工作台 · 灯轴落在端座中心，俯仰 71 档均高于挂板', () => {
  const beam = find('BEAM')
  near(mm(beam.position.y), lamp.y)
  near(mm(beam.position.z), lamp.z)
  const board = box(find('PEGBOARD'))
  for (let a = -lamp.limit; a <= lamp.limit; a++) {
    beam.rotation.x = rad(a)
    beam.updateMatrixWorld(true)
    assert.ok(box(beam).min.y > board.max.y)
  }
  beam.rotation.x = 0
  beam.updateMatrixWorld(true)
})

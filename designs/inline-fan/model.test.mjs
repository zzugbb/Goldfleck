import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Box3, Raycaster, Texture, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { unpackGeometry } from '../../scripts/meshopt-glb.mjs'
import { fan, end, flexCenter, reducerStart, radians, sweep, fitRun } from './layout.ts'

globalThis.self = globalThis
const loader = new GLTFLoader()
loader.register(() => ({ name: 'NoImages', loadTexture: () => Promise.resolve(new Texture()) }))
async function load(file) {
  const buf = await unpackGeometry(readFileSync(new URL(file + '.glb', import.meta.url)))
  const { scene } = await loader.parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), '')
  scene.updateMatrixWorld(true)
  return scene
}
const unit = await load('inline-fan'),
  flex = await load('flexible-joint'),
  hanger = await load('fan-hanger'),
  full = await load('fan-module')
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
const signs = [-1, 1]
function miss(hit) {
  assert.ok(!hit, hit?.object.material.name + ' at ' + hit?.point.toArray())
}
const boundary = (node) => box(node).getSize(new Vector3()).multiplyScalar(1000)
test('管道风机 · 四份下载件独立载入、顶点有限、重复网格共享', () => {
  for (const obj of [unit, flex, hanger, full]) {
    obj.traverse((n) => {
      if (!n.isMesh) return
      for (const a of Object.values(n.geometry.attributes)) assert.ok(a.array.every(Number.isFinite))
      if (n.geometry.index)
        assert.ok(n.geometry.index.array.every((i) => i < n.geometry.attributes.position.count))
    })
  }
  for (const [obj, key] of [
    [unit, 'INLINE_FAN'],
    [flex, 'FLEX'],
    [hanger, 'ISOLATOR'],
  ])
    near(boundary(obj).distanceTo(boundary(find(key))), 0)
  const vanes = find('ROTOR').children.filter((n) => n.name.startsWith('VANE'))
  assert.equal(vanes.length, 11)
  assert.equal(new Set(vanes.map((n) => n.children[0].geometry)).size, 1)
  near(boundary(unit).z, fan.half * 2)
  for (const [obj, expected] of [
    [unit, [543, 350.538, 532]],
    [flex, [543, 293, 120]],
    [hanger, [620, 258, 50]],
    [full, [620, 574.038, 1148]],
  ]) {
    near(boundary(obj).distanceTo(new Vector3(...expected)), 0)
  }
  near(boundary(flex).z, fan.flex)
  near(boundary(full).z, 2 * end)
})
test('管道风机 · 两端风机法兰与软连接四孔贯通，装配穿栓', () => {
  for (const z of signs)
    for (const a of signs)
      for (const b of signs) {
        const x = (fan.pitch[0] * a) / 2,
          y = (fan.pitch[1] * b) / 2
        for (const [obj, d] of [
          [unit, fan.half],
          [flex, fan.flex / 2],
        ]) {
          miss(ray(obj, [x, y, z * (d + 1)], [0, 0, -z], 7))
          near(mm(ray(obj, [x - 7 * a, y, z * (d + 1)], [0, 0, -z], 7).point.z), z * d)
        }
        for (const center of [fan.half + 2, reducerStart - 2]) {
          assert.ok(ray(full, [x, y, z * (center + 21)], [0, 0, -z], 38))
        }
      }
})
test('管道风机 · 变径两端与外墙风管净口、孔位和端面匹配', async () => {
  const vent = await load('../wall-vent/wall-vent')
  near(mm(box(vent).min.z), -fan.wallEnd)
  for (const a of signs)
    for (const b of signs) {
      const x = 250 * a,
        y = 110 * b
      miss(ray(vent, [x, y, -1450], [0, 0, 1], 20))
      for (const s of signs) {
        miss(ray(full, [x, y, s * (end + 5)], [0, 0, -s], 12))
        miss(ray(full, [234 * a, 94 * b, s * (end + 5)], [0, 0, -s], end - 266))
        near(mm(ray(full, [241 * a, 99 * b, s * (end + 5)], [0, 0, -s]).point.z), s * end)
      }
    }
  for (const s of signs) {
    const adapter = full
      .getObjectByName('FAN_MODULE')
      .children.find((n) => n.name.startsWith('TRANSITION') && s * n.position.z > 0)
    near(mm(adapter.position.z), s * reducerStart)
    near(mm(ray(adapter, [0, 0, s * 565], [0, 1, 0]).point.y), 95)
    near(mm(ray(adapter, [0, 0, s * 565], [1, 0, 0]).point.x), 235)
    near(mm(ray(adapter, [0, 0, s * 403], [0, 1, 0]).point.y), 125)
    near(mm(ray(adapter, [0, 0, s * 403], [1, 0, 0]).point.x), 250)
  }
  near(Math.abs(mm(find('FLEX').position.z)), flexCenter)
})
test('管道风机 · 吊架顶板、隔振块与机顶安装面', () => {
  const roof = find('CASING'),
    frame = find('ISOLATOR')
  near(mm(box(frame).max.y), 370)
  for (const s of signs) {
    const x = s * 210,
      z = mm(frame.position.z)
    near(mm(ray(frame, [x - 15 * s, 119, z], [0, 1, 0]).point.y), 127)
    near(mm(ray(roof, [x - 15 * s, 140, z], [0, -1, 0]).point.y), 127)
    miss(ray(roof, [x, 135, z], [0, -1, 0], 16))
    assert.ok(ray(frame, [x, 145, z], [0, -1, 0], 30))
    for (const y of [167, 180, 193])
      assert.equal(ray(frame, [310 * s, y, z], [-s, 0, 0]).object.material.name, 'EPDM')
    near(mm(ray(frame, [s * 288, 355, z], [0, -1, 0]).point.y), 352)
  }
})
test('管道风机 · 叶轮轴心与导流圈对正，机内风路开通', () => {
  const rotor = find('ROTOR'),
    inlet = find('INLET')
  near(mm(box(rotor).max.y), 48)
  near(mm(ray(inlet, [87, 0, -58], [0, 1, 0]).point.y), 58)
  miss(ray(inlet, [0, 0, -58], [0, 1, 0]))
  near(mm(ray(inlet, [0, 103, 200], [0, 0, -1]).point.z), -260)
  near(mm(ray(inlet, [0, 0, 200], [0, 0, -1]).point.z), 152)
  for (const s of signs) near(mm(ray(inlet, [0, 61, -58], [s, 0, 0]).point.x), 86 * s, 0.2)
})
test('管道风机 · 真实网格逐半度复核翻转、洞边、首次接触和下探读数', () => {
  const pivot = unit.getObjectByName('SWING'),
    eye = unit.getObjectByName('DRIVE')
  const raw = [],
    p = new Vector3()
  pivot.traverse((n) => {
    if (!n.isMesh) return
    const attr = n.geometry.attributes.position
    for (let i = 0; i < attr.count; i++) {
      p.fromBufferAttribute(attr, i).applyMatrix4(n.matrixWorld)
      raw.push([mm(p.y) - fan.pivot[1], mm(p.z) - fan.pivot[2]])
    }
  })
  const { contact, limit } = sweep(raw)
  near(contact(limit).z, -183.422, 0.01)
  near(limit, 28.4, 0.05)
  near(contact(limit).drop, fan.trayDrop)
  assert.ok(contact(limit - 0.001).drop < fan.trayDrop)
  assert.ok(contact(limit + 0.001).drop > fan.trayDrop)
  for (let half = 0; half <= 180; half++) {
    const angle = half / 2
    pivot.rotation.x = -radians(angle)
    unit.updateMatrixWorld(true)
    const actual = box(pivot)
    near(-mm(actual.min.y), contact(angle).drop)
    assert.ok(mm(actual.min.z) > -360 && mm(actual.max.z) < 360)
    const motor = box(eye)
    assert.ok(mm(motor.max.y) < 58)
    if (mm(motor.max.y) >= -131) {
      assert.ok(mm(motor.min.z) > -236, angle + '° 下探后缘 ' + mm(motor.min.z))
      assert.ok(mm(motor.max.z) < 150)
    }
  }
  pivot.rotation.x = 0
  unit.updateMatrixWorld(true)
})
test('管道风机 · 两层 1002 个摆位均相对隔墙完成面量取', () => {
  const bounds = box(full)
  for (const level of [0, 1]) {
    for (let d = 475; d <= 975; d++) {
      const run = fitRun(level, d)
      near(run.center + mm(bounds.max.z) + run.gap, 3500 + level * 1000 - 95)
      near(run.upstream, run.center + mm(bounds.min.z) - 1440)
    }
    assert.equal(fitRun(level, 475).gap, -99)
    assert.equal(fitRun(level, 574).gap, 0)
    assert.equal(fitRun(level, 774).gap, 200)
  }
})

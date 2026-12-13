import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Box3, Raycaster, Texture, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { unpackGeometry } from '../../scripts/meshopt-glb.mjs'
import { measurementY, limits, spacing, reach, mount, portZ } from './layout.ts'
globalThis.self = globalThis
const loader = new GLTFLoader()
loader.register(() => ({ name: 'NoImages', loadTexture: () => Promise.resolve(new Texture()) }))
async function load(id) {
  const buf = await unpackGeometry(readFileSync(new URL(id + '.glb', import.meta.url)))
  const { scene } = await loader.parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), '')
  scene.updateMatrixWorld(true)
  return scene
}
const pair = await load('roof-ac'),
  unit = await load('outdoor-unit'),
  stand = await load('roof-stand')
const left = pair.getObjectByName('AC_01'),
  right = pair.getObjectByName('AC_02')
const box = (n) => new Box3().setFromObject(n, true)
const surface = (obj, name) => obj.children.find((n) => n.material?.name === name)
const near = (a, b, eps = 0.001) => assert.ok(Math.abs(a - b) < eps, a + ' vs ' + b)
const axis = (node, from, to, max = 2000) =>
  new Raycaster(
    new Vector3(...from).multiplyScalar(0.001),
    new Vector3(...to),
    0,
    max * 0.001,
  ).intersectObject(node, true)[0]
const sides = [-1, 1]
test('屋面空调 · 两台外机与单独下载件同尺寸，支架落地，扇叶避开护网', () => {
  const body = box(surface(unit.getObjectByName('CASE'), 'Porcelain'))
  near(body.max.y * 1000, 714)
  near(body.max.x * 1000, 400)
  near(body.min.x * 1000, -400)
  near(body.max.z * 1000, 142.5)
  near(body.min.z * 1000, -142.5)
  near(box(unit).min.y, 0)
  near(box(stand).min.y, 0)
  for (const group of [left, right]) {
    const find = (id) => group.children.find((n) => n.name.startsWith(id))
    for (const [node, ref] of [
      [find('OUTDOOR'), unit],
      [find('STAND'), stand],
    ]) {
      const b = box(node)
      near(1000 * b.min.y, ref === unit ? 200 : 0)
      near(b.getSize(new Vector3()).distanceTo(box(ref).getSize(new Vector3())), 0)
    }
  }
  const rotor = unit.getObjectByName('ROTOR')
  assert.ok(box(rotor).max.z < box(unit.getObjectByName('GUARD')).min.z)
  near(rotor.position.x * 1000, -97.5)
  near(rotor.position.y * 1000, 365)
  assert.equal(axis(unit.getObjectByName('CASE'), [0, -10, -98.5], [0, 1, 0], 30), undefined)
  assert.ok(axis(unit.getObjectByName('CASE'), [21.1, -10, -98.5], [0, 1, 0], 30))
})
test('屋面空调 · 500 × 314 支点、前脚 10 × 21 长孔、后脚开口与支架螺栓同轴', () => {
  const feet = unit.getObjectByName('FEET')
  for (const x of [-250, 250]) {
    const down = (dx, z) => axis(feet, [x + dx, 15, z], [0, -1, 0], 20)
    for (const k of sides) {
      assert.equal(down(0, 157 * k), undefined)
      assert.equal(down(4.9, 157 * k), undefined)
      assert.ok(down(5.1, 157 * k))
      assert.equal(down(0, 157 + 10.4 * k), undefined)
      assert.ok(down(0, 157 + 10.6 * k))
      near(axis(stand, [x, 240, 157 * k], [0, -1, 0]).point.y * 1000, 215)
      near(axis(stand, [x + 15, 240, 157 * k], [0, -1, 0]).point.y * 1000, mount.height)
    }
    assert.equal(down(0, -171), undefined)
    assert.ok(down(0, -146))
  }
})
test('屋面空调 · 双管阀口、罩板开孔及穿屋面套管逐一对照', () => {
  const lines = left.getObjectByName('LINES')
  const boots = lines.children.filter((n) => n.name.startsWith('FLASHING'))
  const valves = unit.getObjectByName('VALVES')
  const hood = unit.getObjectByName('HOOD')
  near(portZ, 28)
  const offset = left.position.x * 1000
  for (const [id, y, x, r, diameter] of [
    ['LIQUID', 164.5, 778, 17, 6.35],
    ['GAS', 99.5, 654, 21, 9.52],
  ]) {
    const branch = lines.getObjectByName(id)
    const through = (obj, dz) => axis(obj, [490, y, 28 + dz], [-1, 0, 0], 40)
    assert.equal(through(valves, diameter / 2 - 0.1), undefined)
    near(through(valves, diameter / 2 + 0.1).point.x * 1000, 466)
    assert.equal(through(hood, 23.9), undefined)
    near(through(hood, 24.1).point.x * 1000, 481)
    const jacket = surface(branch, 'Lagging')
    near(axis(jacket, [offset + 540, y + 200, 100], [0, 0, -1]).point.z * 1000, 28 + r)
    near(axis(jacket, [offset + x + 50, 99, 28], [-1, 0, 0]).point.x * 1000, offset + x + r)
    near(box(jacket).min.y, 0)
    const boot = boots.find((n) => Math.abs(n.position.x * 1000 - x) < 0.001)
    near(boot.position.z * 1000, 28)
    near(box(boot).min.y, 0)
    near(box(boot).max.y * 1000, 80)
  }
  const flex = box(lines.getObjectByName('CONDUIT'))
  near(flex.min.x * 1000, offset + 437.5, 0.02)
  near(flex.min.y * 1000, 0)
  near(boots[2].position.x * 1000, 538)
  near(boots[2].position.z * 1000, 90)
})
test('屋面空调 · 从保温外皮量到邻机进风面，逐毫米核对滑块及底座避让', () => {
  const x = left.position.x * 1000
  const wall = right.children.find((n) => n.name.startsWith('OUTDOOR'))
  const branch = left.getObjectByName('LIQUID')
  const p = axis(surface(branch, 'Lagging'), [x + 845, measurementY, 28], [-1, 0, 0]).point.x * 1000 - x
  const q = axis(wall, [0, measurementY, 28], [1, 0, 0]).point.x * 1000 - right.position.x * 1000
  near(p, 795)
  near(q, -400)
  near(reach, 395)
  const boots = left.getObjectByName('LINES').children.filter((n) => n.name.startsWith('FLASHING'))
  const maxBoot = Math.max(...boots.map((n) => box(n).max.x * 1000 - x))
  const minStand = box(stand).min.x * 1000
  for (let gap = limits.min; gap <= limits.max; gap++) {
    const pos = spacing(gap)
    near(pos.right + q - pos.left - p, pos.free)
    assert.ok(pos.right + minStand > pos.left + maxBoot)
  }
  for (const [gap, free] of [
    [315, -80],
    [395, 0],
    [745, 350],
    [760, 365],
  ]) {
    assert.equal(spacing(gap).free, free)
    assert.equal(spacing(gap).margin, free - 350)
  }
  near(right.position.x * 1000 + q - x - p, 365)
})

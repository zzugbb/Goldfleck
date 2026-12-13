import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Box3, Raycaster, Texture, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { unpackGeometry } from '../../scripts/meshopt-glb.mjs'
import { measurementY, limits, spacing, reach, mount, portZ, roofFinish } from './layout.ts'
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
    near(box(jacket).min.y * 1000, 84)
    const boot = boots.find((n) => Math.abs(n.position.x * 1000 - x) < 0.001)
    near(boot.position.z * 1000, 28)
    near(box(boot).min.y, 0)
    near(box(surface(boot, 'Boot')).max.y * 1000, 80)
    const lower = box(surface(boot, 'Lagging'))
    near(lower.min.y * 1000, 0)
    near(lower.max.y * 1000, box(jacket).min.y * 1000)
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
    near(pos.right + minStand - pos.left - maxBoot, pos.baseFree)
    assert.ok(pos.baseFree > 0)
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

test('屋面空调 · 背部及侧面的翅片有起伏，风叶闭合且避开导风圈', () => {
  const core = surface(unit.getObjectByName('INTAKE'), 'Fins')
  const back = (x) => axis(core, [x, 311, -150], [0, 0, 1]).point.z * 1000
  const side = (z) => axis(core, [-420, 311, z], [1, 0, 0]).point.x * 1000
  for (const x of [-340, 0, 340]) {
    near(back(x), -132.5)
    near(back(x + 0.7), -133.65)
  }
  for (const z of [-88.75, 1.25, 91.25]) {
    near(side(z), -389.5)
    near(side(z - 0.7), -390.65)
  }
  const rotor = unit.getObjectByName('ROTOR')
  const blades = rotor.children.filter((n) => n.rotation.z !== 0)
  assert.equal(new Set(blades.map((n) => n.geometry)).size, 1)
  assert.equal(blades.length, 3)
  const blade = blades[0].geometry
  const edges = new Map()
  const indices = blade.index.array
  for (let i = 0; i < indices.length; i++) {
    const a = indices[i], b = indices[i % 3 === 2 ? i - 2 : i + 1]
    const key = [Math.min(a, b), Math.max(a, b)].join('/')
    edges.set(key, (edges.get(key) ?? 0) + (a < b ? 1 : -1))
  }
  assert.ok([...edges.values()].every((n) => n === 0))
  const vertices = blade.attributes.position
  let radius = 0
  for (let i = 0; i < vertices.count; i++)
    radius = Math.max(radius, Math.hypot(vertices.getX(i), vertices.getY(i)) * 1000)
  near(radius, 223)
  const shroud = surface(unit.getObjectByName('FAN'), 'Chassis')
  const rim = axis(shroud, [-97.5, 365, 85], [1, 0, 0])
  near(rim.point.x * 1000 + 97.5 - radius, 3)
  assert.ok(axis(unit.getObjectByName('GUARD'), [-97.5, 325, 190], [0, 0, -1]))
})

test('屋面空调 · 两台机四个垫圈和上螺母均有贯通孔，底盘排水口与支架空隙对齐', () => {
  for (const group of [left, right]) {
    const offset = group.position.x * 1000
    const frame = group.children.find((n) => n.name.startsWith('STAND'))
    const hardware = frame.children.find((n) => n.name.startsWith('RETAINERS'))
    assert.equal(hardware.children.length, 4)
    for (const sign of sides) for (const k of sides) {
      const x = offset + sign * 250, z = k * 157
      const down = (dx) => axis(hardware, [x + dx, 220, z], [0, -1, 0], 20)
      assert.equal(down(4), undefined)
      near(down(5).point.y * 1000, 211)
      near(down(8).point.y * 1000, 205)
      near(axis(hardware, [x + 8, 200, z], [0, 1, 0]).point.y * 1000, 203)
      near(axis(frame, [x, 120, k * 210], [0, 1, 0]).point.y * 1000, 174)
    }
    for (const dx of [-20.8, 0, 20.8])
      assert.equal(axis(group, [offset + dx, -10, -98.5], [0, 1, 0], 228), undefined)
  }
})

test('屋面空调 · 实移双机，量两处进风肋、气管和管脚裙边的投影间隙', () => {
  const a = left.position.x, b = right.position.x
  try {
    const lines = left.getObjectByName('LINES')
    const gas = surface(lines.getObjectByName('GAS'), 'Lagging')
    const liquid = surface(lines.getObjectByName('LIQUID'), 'Lagging')
    const boots = lines.children.filter((n) => n.name.startsWith('FLASHING'))
    const wall = right.children.find((n) => n.name.startsWith('OUTDOOR'))
    const frame = right.children.find((n) => n.name.startsWith('STAND'))
    for (const [gap, free, base] of [[315, -80, 1], [395, 0, 81], [760, 365, 446]]) {
      const pos = spacing(gap)
      left.position.x = pos.left / 1000
      right.position.x = pos.right / 1000
      pair.updateMatrixWorld(true)
      for (const y of [239, 260.7]) {
        const rib = axis(wall, [0, y, 28], [1, 0, 0])
        const tube = axis(liquid, [pos.left + 850, y, 28], [-1, 0, 0])
        near((rib.point.x - tube.point.x) * 1000, free)
      }
      near(gap / 2 - box(gas).max.x * 1000, gap - 275)
      near((box(frame).min.x - Math.max(...boots.map((n) => box(n).max.x))) * 1000, base)
      assert.equal(pos.baseFree, base)
    }
  } finally {
    left.position.x = a
    right.position.x = b
    pair.updateMatrixWorld(true)
  }
})

test('屋面空调 · 双机液管和气管从阀口贯通弯头至屋面，保温层与铜管同心', () => {
  for (const station of [left, right]) {
    const offset = station.position.x * 1000
    const lines = station.children.find((n) => n.name.startsWith('SERVICES')).children[0]
    for (const [id, x, y, bend, r, cover] of [
      ['LIQUID', 778, 364.5, 85, 3.175, 17],
      ['GAS', 654, 299.5, 78, 4.76, 21],
    ]) {
      const branch = lines.children.find((n) => n.name.startsWith(id))
      const tube = surface(branch, 'Copper')
      const jacket = surface(branch, 'Lagging')
      const boot = lines.children.find((n) => n.name.startsWith('FLASHING_' + id))
      near(box(tube).min.x * 1000, offset + 466)
      near(box(tube).min.y * 1000, 0)
      assert.equal(axis(branch, [offset + 455, y, 28], [1, 0, 0], 96), undefined)
      assert.equal(axis(branch, [offset + x, -5, 28], [0, 1, 0], 210), undefined)
      // Sample the inner and outer faces on the straight runs and every bend station.
      function section(cx, cy, wrap) {
        const inner = (mesh) => axis(mesh, [offset + cx, cy, 28], [0, 0, 1]).point.z * 1000 - 28
        const outer = (mesh) => axis(mesh, [offset + cx, cy, 80], [0, 0, -1]).point.z * 1000 - 28
        near(inner(tube), r - 0.8)
        near(outer(tube), r)
        near(inner(wrap), r)
        near(outer(wrap), cover)
      }
      section(525, y, jacket)
      for (let i = 0; i <= 32; i++) {
        const t = i * Math.PI / 64
        section(x - bend + bend * Math.sin(t), y - bend + bend * Math.cos(t), jacket)
      }
      section(x, 100, jacket)
      section(x, 10, surface(boot, 'Lagging'))
    }
  }
})

test('屋面空调 · 四角护网收在固定耳背后，螺钉十字槽有深度', () => {
  const guard = unit.getObjectByName('GUARD')
  const wire = surface(guard, 'Enamel wire')
  const front = (node, x, y) => axis(node, [x, y, 180], [0, 0, -1]).point.z * 1000
  const heads = new Set()
  for (const s of sides) for (const k of sides) {
    const x = -97.5 + s * 231, y = 365 + k * 231
    for (const i of [23, 24, 25]) {
      const u = -97.5 + s * i * 9.6
      near(front(wire, u, 365 + k * 200), 155.95)
      near(front(wire, u, y), 155.5)
    }
    near(front(guard, x, y), 157.7)
    const rim = axis(guard, [x + 1.5, y + 1.5, 180], [0, 0, -1])
    near(rim.point.z * 1000, 159.14)
    heads.add(rim.object.geometry)
  }
  assert.equal(heads.size, 1)
})

test('屋面空调 · 全程两台机的底垫及套管裙边不跨板缝和倒角', () => {
  const { x, z, joint, bevel } = roofFinish
  function clearance(edges, lo, hi) {
    const i = edges.findIndex((v, j) => v <= lo && edges[j + 1] >= hi)
    assert.ok(i >= 0, '跨缝或越界 ' + [lo, hi])
    return Math.min(lo - edges[i], edges[i + 1] - hi) - joint / 2 - bevel
  }
  let min = Infinity
  for (const station of [left, right]) {
    const bounds = []
    station.traverse((n) => {
      if (n.name.startsWith('RAIL')) bounds.push(box(surface(n, 'Gasket')))
      if (n.name.startsWith('FLASHING')) bounds.push(box(surface(n, 'Boot')))
    })
    assert.equal(bounds.length, 5)
    for (let gap = limits.min; gap <= limits.max; gap++) {
      const pos = spacing(gap)
      const dx = (station === left ? pos.left : pos.right) - station.position.x * 1000
      for (const b of bounds)
        min = Math.min(min,
          clearance(x, b.min.x * 1000 + dx, b.max.x * 1000 + dx),
          clearance(z, b.min.z * 1000, b.max.z * 1000),
        )
    }
  }
  near(min, 34)
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Box3, Raycaster, Texture, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { unpackGeometry } from '../../scripts/meshopt-glb.mjs'
import { cableDirection, inspection, moduleHit } from './inspection.ts'
import {
  charger,
  start,
  end,
  headroom,
  inset,
  lateral,
  origin,
  panel,
  pitch,
  posts,
  rows,
  setback,
} from './layout.ts'
import { parkingAt } from '../wheel-stop/layout.ts'
import { parking } from '../ev-charger/parking.ts'

globalThis.self = globalThis
const loader = new GLTFLoader()
loader.register(() => ({ name: 'NoImages', loadTexture: () => Promise.resolve(new Texture()) }))
async function load(path) {
  const b = await unpackGeometry(readFileSync(new URL(path + '.glb', import.meta.url)))
  const { scene } = await loader.parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), '')
  scene.updateMatrixWorld(true)
  return scene
}
const triple = await load('./solar-carport')
const single = await load('./single-bay')
const unit = await load('./pv-module')
const near = (a, b, tol = 1e-5) => assert.ok(Math.abs(a - b) < tol, a + ' / ' + b)
const bounds = (n) => new Box3().setFromObject(n, true)
const frames = (g) => g.children[0].children.filter((n) => n.name.startsWith('FRAME'))
const hit = (obj, x, y, z, dy = -1) =>
  new Raycaster(new Vector3(x, y, z), new Vector3(0, dy, 0)).intersectObject(obj, true)[0]
const sides = [-1, 1]

test('光伏车棚 · 两种棚跨落地、柱位、复制间隔与阵列排布', () => {
  for (const [model, count, width] of [
    [triple, 7, 3 * pitch],
    [single, 2, pitch],
  ]) {
    const box = bounds(model)
    near(box.min.y, 0)
    near(width - (box.max.x - box.min.x), 0.08)
    assert.deepEqual(
      frames(model).map((n) => n.position.x),
      count === 7 ? posts : [-1.1, 1.1],
    )
    const modules = model.getObjectByName('ARRAY').children
    assert.equal(modules.length, count * 3)
    modules.forEach((n, i) => {
      near(n.position.x, ((i % count) - (count - 1) / 2) * lateral)
      near(n.position.z, rows[Math.floor(i / count)])
      assert.equal(n.children[0].geometry, modules[0].children[0].geometry)
    })
    assert.equal(
      model.getObjectByName('WIRING').children.filter((n) => n.name.startsWith('LEADS')).length,
      count * 3,
    )
  }
})
test('光伏车棚 · 单片外廓、边框高及四个 9 × 14 mm 长孔', () => {
  const box = bounds(unit)
  near(box.max.x - box.min.x, 1.134)
  near(box.max.z - box.min.z, 1.762)
  near(box.max.y, 0.03)
  const flange = unit.children[0].children.find((n) => n.material.name === 'Aluminium')
  near(bounds(flange).min.y, 0)
  for (const s of sides)
    for (const k of sides) {
      const x = 0.5475 * s,
        z = 0.55 * k
      for (const [a, b] of [
        [0, 0],
        [0.0044, 0],
        [0, 0.0069],
      ])
        assert.equal(hit(flange, x + s * a, 0.01, z + k * b), undefined)
      for (const [a, b] of [
        [0.0046, 0],
        [0, 0.0071],
      ])
        near(hit(flange, x + s * a, 0.01, z + k * b).point.y, 0.002)
    }
  near(panel.holeX, 0.5475)
  near(panel.holeZ, 0.55)
})
test('光伏车棚 · 每个滑块刻度实测梁下净高，含两种棚跨与四个立面', () => {
  for (const model of [triple, single])
    for (const frame of frames(model)) {
      const beam = frame.children.find((n) => n.name.startsWith('BEAM'))
      for (let i = Math.round(start * 100); i <= Math.round(end * 100); i++) {
        const z = inset + i / 100
        const h = hit(beam, frame.position.x, 0, z, 1).point.y
        near(h, headroom(z))
        assert.equal(h.toFixed(3), headroom(z).toFixed(3))
      }
    }
})
test('光伏车棚 · 柱脚落座、锚栓轴心和天沟出水口', () => {
  for (const model of [triple, single]) {
    for (const frame of frames(model)) {
      const base = frame.children.find((n) => n.material?.name === 'Pier')
      near(bounds(base).min.y, 0)
      near(bounds(base).max.y, 0.21)
      for (const s of sides)
        for (const k of sides) {
          const x = frame.position.x + s * 0.157,
            z = k * 0.194
          near(hit(frame, x, 0.4, z).point.y, 0.256 + 0.011 * 2.84)
          near(hit(frame, x + s * 0.03, 0.4, z).point.y, 0.256)
        }
    }
    const x = frames(model).at(-1).position.x,
      z = origin.z - 0.053
    const drain = model.getObjectByName('DRAIN')
    near(hit(drain, x + 0.063, 3, z).point.y, origin.y - 0.131)
    near(hit(drain, x + 0.05, 3, z).point.y, origin.y - 0.128)
    // The pipe penetrates the ground behind the pier, leaving the grout and plate clear.
    const shoe = bounds(drain.children.find((n) => n.material?.name === 'Washer'))
    const pier = bounds(
      frames(model)
        .at(-1)
        .children.find((n) => n.material?.name === 'Pier'),
    )
    near(shoe.min.y, 0)
    near(pier.min.z - shoe.max.z, 0.044)
    assert.equal(hit(drain, x, 2.1, -0.414), undefined)
    assert.ok(hit(drain, x + 0.041, 2.1, -0.414, 1))
    near(bounds(model.getObjectByName('RISER')).min.y, 0.256)
    assert.ok(hit(drain, x, 3, z).point.y < 2.5)
  }
})
test('光伏车棚 · 车辆停在车挡前，两侧柱基、充电桩和车身外廓不重叠', async () => {
  const ev = await load('../ev-charger/ev-charger')
  const stop = await load('../wheel-stop/wheel-stop')
  ev.position.set(charger.x, 0, charger.z + inset)
  const box = bounds(ev)
  const { car } = parking()
  car.scale.setScalar(0.001)
  const state = parkingAt(setback)
  for (const s of sides) {
    car.position.set(pitch * s, 0, inset + state.bumperZ - 0.66)
    stop.position.set(pitch * s, 0, inset + setback)
    const carBox = bounds(car)
    near(carBox.min.z, inset + state.bumperZ)
    near(inset + 5.1 - carBox.max.z, 0.398, 0.0001)
    near(carBox.min.z - box.max.z, 0.1761, 0.0001)
    near(carBox.min.z - 0.3, 0.142, 0.0001)
    assert.ok(!box.intersectsBox(carBox))
    for (const frame of frames(triple)) {
      const base = bounds(frame.children.find((n) => n.material?.name === 'Pier'))
      for (const other of [box, carBox, bounds(stop)]) assert.ok(!base.intersectsBox(other))
    }
    for (const t of sides) {
      const h = hit(stop, pitch * s + t * 0.758, 0.2, inset + state.contactZ).point.y
      near(h, state.contactY, 0.0002)
      const tire = hit(car, pitch * s + t * 0.758, 0, inset + state.contactZ, 1)
      near(tire.point.y, h, 0.0006)
    }
  }
})

function localRay(node, owner, origin, direction, max) {
  return new Raycaster(
    owner.localToWorld(new Vector3(...origin)),
    new Vector3(...direction).transformDirection(owner.matrixWorld),
    0,
    max,
  ).intersectObject(node, true)[0]
}
const material = (g, name) => g.children.find((n) => n.material?.name === name)
test('光伏车棚 · 柱顶板与下翼缘通孔同轴，垫圈外沿避开横向加劲板', () => {
  for (const model of [triple, single])
    for (const frame of frames(model)) {
      const cap = frame.children.find((n) => n.name.startsWith('CAP'))
      const beam = frame.children.find((n) => n.name.startsWith('BEAM'))
      const bolts = cap.children.filter((n) => n.name.startsWith('NUT'))
      assert.equal(bolts.length, 4)
      for (const bolt of bolts) {
        const { x, z } = bolt.position
        for (const part of [cap, beam]) {
          const plate = material(part, 'Galvanized')
          const check = (dx) => localRay(plate, cap, [x + dx, 0.019, z], [0, -1, 0], 0.045)
          assert.equal(check(0), undefined)
          assert.equal(check(0.0103), undefined)
          assert.ok(check(0.0107))
        }
        for (const side of sides)
          assert.equal(
            localRay(material(beam, 'Galvanized'), cap, [x, 0.021, z], [0, 0, side], 0.018),
            undefined,
          )
        assert.ok(localRay(material(cap, 'Fixings'), cap, [x, 0.019, z], [0, -1, 0], 0.003))
      }
    }
})
test('光伏车棚 · 检查檩条座孔、螺杆、组件安装孔与压座的落点', () => {
  for (const model of [triple, single]) {
    const roof = model.getObjectByName('SLOPE')
    const rails = model.getObjectByName('RAILS')
    const seats = rails.children.filter((n) => n.name.startsWith('SEAT'))
    const saddles = rails.children.filter((n) => n.name.startsWith('SADDLE'))
    assert.equal(seats.length, 6 * frames(model).length)
    for (const seat of seats) {
      const { x, z } = seat.position
      const frame = frames(model).find((n) => Math.abs(n.position.x - x) < 1e-6)
      const beam = frame.children.find((n) => n.name.startsWith('BEAM'))
      for (const s of sides) {
        for (const part of [beam, rails]) {
          const test = (dx) =>
            localRay(material(part, 'Galvanized'), roof, [x + s * 0.061 + dx, -0.119, z], [0, -1, 0], 0.035)
          assert.equal(test(0), undefined)
          assert.ok(test(0.0082))
        }
        assert.ok(localRay(material(seat, 'Fixings'), roof, [x + s * 0.061, -0.119, z], [0, -1, 0], 0.005))
      }
    }
    const modules = model.getObjectByName('ARRAY').children
    assert.equal(saddles.length, modules.length * 4)
    for (const unit of modules)
      for (const s of sides)
        for (const k of sides)
          assert.ok(
            saddles.some(
              (n) =>
                Math.abs(n.position.x - unit.position.x - s * 0.5475) < 1e-6 &&
                Math.abs(n.position.z - unit.position.z - k * 0.55) < 1e-6,
            ),
          )
  }
})
test('光伏车棚 · 两侧引线都从盒口进入线槽接头，立槽与斜槽贴合', () => {
  for (const model of [triple, single]) {
    const tray = model.getObjectByName('WIRING')
    const modules = model.getObjectByName('ARRAY').children
    const pairs = tray.children.filter((n) => n.name.startsWith('LEADS'))
    for (const unit of modules) {
      const pair = pairs.find((n) => n.position.distanceTo(unit.position) < 1e-6)
      const wire = material(pair, 'Jacket')
      const gland = material(pair, 'Junction')
      for (const k of sides) {
        assert.ok(localRay(material(unit, 'Jacket'), unit, [k * 0.44, -0.01, 0], [0, 1, 0], 0.022))
        assert.ok(localRay(wire, unit, [k * 0.441, -0.01, 0], [0, 1, 0], 0.022))
        assert.ok(localRay(wire, unit, [k * 0.451, -0.09, 0.145], [0, 1, 0], 0.022))
        assert.ok(localRay(gland, unit, [k * 0.451, -0.09, 0.155], [0, 1, 0], 0.022))
        near(
          localRay(material(tray, 'Edge'), unit, [k * 0.451, -0.074, 0.15], [0, 0, 1], 0.01).distance,
          0.0075,
        )
      }
    }
    const riser = model.getObjectByName('RISER')
    for (const z of [-0.034, 0.034]) {
      const x = riser.position.x
      near(hit(riser, x, 2.9, z).point.y, hit(material(tray, 'Edge'), x, 2.7, z, 1).point.y)
    }
  }
})

test('光伏车棚 · 隐藏梁时留下带孔柱顶板，隔离梁柱后可恢复整棚', () => {
  for (const model of [triple, single]) {
    const copy = model.clone()
    const { display, panels } = inspection(copy)
    display('open')
    assert.equal(panels.parent.visible, false)
    for (const frame of frames(copy)) {
      const cap = frame.children.find((n) => n.name.startsWith('CAP'))
      const shown = cap.children.filter((n) => n.visible)
      assert.deepEqual(
        shown.map((n) => n.material?.name),
        ['Galvanized'],
      )
      assert.equal(frame.children.find((n) => n.name.startsWith('BEAM')).visible, false)
      assert.equal(frame.children.filter((n) => n.name.startsWith('NUT') && n.visible).length, 4)
    }
    for (const frame of frames(copy)) {
      display({ frameX: frame.position.x + 0.06 })
      assert.deepEqual(
        frames(copy)
          .filter((n) => n.visible)
          .map((n) => n.position.x),
        [frame.position.x],
      )
      assert.equal(panels.parent.visible, false)
      assert.ok(frame.children.find((n) => n.name.startsWith('CAP')).children.every((n) => n.visible))
    }
    display('full')
    copy.traverse((n) => assert.ok(n.visible, n.name))
  }
})

test('光伏车棚 · 从上下两面点选同片组件，三只接线盒均定位到走线', () => {
  for (const model of [triple, single])
    for (const panel of model.getObjectByName('ARRAY').children) {
      for (const [x, z, side, view] of [
        [0, 0.25, 1, 'array'],
        [0, 0.25, -1, 'underside'],
        [0.22, 0, -1, 'underside'],
        ...[-0.377, 0, 0.377].map((x) => [x, 0, -1, 'cable']),
      ]) {
        const ray = new Vector3(0, -side, 0).transformDirection(panel.matrixWorld)
        const hit = localRay(panel, panel, [x, side * 0.1, z], [0, -side, 0], 0.15)
        assert.ok(hit)
        const pick = moduleHit(panel, hit.point, ray)
        assert.equal(pick.view, view)
        near(pick.target.distanceTo(view === 'cable' ? hit.point : panel.getWorldPosition(new Vector3())), 0)
      }
    }
})

test('光伏车棚 · 下引立槽与柱顶板侧边留缝，护座仍完整落在底板上', () => {
  for (const model of [triple, single]) {
    const frame = frames(model)[0]
    const cap = frame.children.find((n) => n.name.startsWith('CAP'))
    const riser = model.getObjectByName('RISER')
    const plate = bounds(material(cap, 'Galvanized'))
    const duct = bounds(material(riser, 'Edge'))
    near(duct.min.x - plate.max.x, 0.007)
    const boot = bounds(material(riser, 'Junction'))
    for (const x of [boot.min.x, boot.max.x])
      for (const z of [boot.min.z, boot.max.z])
        near(hit(frame, x, 0.3, z).point.y, boot.min.y)
  }
})

test('光伏车棚 · 从走线镜头看两种棚跨，所有接线盒均无遮挡', () => {
  for (const model of [triple, single]) {
    const copy = model.clone()
    const { display, panels } = inspection(copy)
    display('array')
    const meshes = []
    copy.traverseVisible((n) => {
      if (n.isMesh) meshes.push(n)
    })
    const direction = new Vector3(...cableDirection).normalize()
    for (const unit of panels.children) {
      for (const x of [-0.377, 0, 0.377]) {
        const target = unit.localToWorld(new Vector3(x, -0.0035, 0))
        const ray = new Raycaster(target.clone().addScaledVector(direction, 18), direction.clone().negate())
        const hit = ray.intersectObjects(meshes, false)[0]
        assert.ok(hit.object.parent === unit, hit.object.parent.name + ' 挡住了 ' + unit.name)
        assert.equal(moduleHit(unit, hit.point, ray.ray.direction).view, 'cable')
      }
    }
    display('full')
    copy.traverse((n) => assert.ok(n.visible, n.name))
  }
})

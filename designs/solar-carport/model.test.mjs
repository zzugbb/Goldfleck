import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Box3, Raycaster, Texture, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { unpackGeometry } from '../../scripts/meshopt-glb.mjs'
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
    near(hit(drain, x + 0.055, 3, z).point.y, origin.y - 0.131)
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
    assert.ok(carBox.max.z < inset + 5.1)
    assert.ok(!box.intersectsBox(carBox))
    for (const frame of frames(triple)) {
      const base = bounds(frame.children.find((n) => n.material?.name === 'Pier'))
      for (const other of [box, carBox, bounds(stop)]) assert.ok(!base.intersectsBox(other))
    }
    for (const t of sides) {
      const h = hit(stop, pitch * s + t * 0.758, 0.2, inset + state.contactZ).point.y
      near(h, state.contactY, 0.0002)
    }
  }
})

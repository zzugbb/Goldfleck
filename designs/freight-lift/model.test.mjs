import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { Box3, Raycaster, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { makeCargo } from './cargo.ts'
import { inside, maxInset, measure, tracks } from './layout.ts'

globalThis.self ??= globalThis
globalThis.createImageBitmap ??= async () => ({ width: 128, height: 128 })
const file = await readFile(new URL('./freight-lift.glb', import.meta.url))
const { scene } = await new GLTFLoader()
  .setMeshoptDecoder(MeshoptDecoder)
  .parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.length), '')
scene.updateMatrixWorld(true)
function part(name) {
  const node = scene.getObjectByName(name)
  assert.ok(node, name)
  return node
}
function bounds(name) {
  return new Box3().setFromObject(part(name), true)
}
const mm = (v) => Math.round(v * 100000) / 100
function probe(object, xyz, direction) {
  const hit = new Raycaster(
    new Vector3(...xyz).multiplyScalar(0.001),
    new Vector3(...direction),
  ).intersectObject(object, true)[0]
  assert.ok(hit, object.name + ' at ' + xyz)
  return hit.point.toArray().map(mm)
}

test('货梯 · 在交付件上量门框、内壁、顶灯、平台和后护板', () => {
  for (const sign of [-1, 1]) {
    assert.equal(probe(part('PORTAL'), [0, 1270, 452], [sign, 0, 0])[0], sign * 900)
    assert.equal(probe(scene, [0, 1450, -1120], [sign, 0, 0])[0], sign * 1080)
  }
  assert.equal(probe(scene, [0, 500, 359], [0, 1, 0])[1], 2600)
  assert.equal(probe(scene, [0, 500, -1240], [0, 1, 0])[1], 2750)
  assert.equal(probe(scene, [0, 500, -1240], [0, -1, 0])[1], 0)
  assert.equal(probe(scene, [0, 1400, -500], [0, 0, -1])[2], -2480)
  assert.equal(probe(scene, [6, 1030, -500], [0, 0, -1])[2], -2410)
  assert.equal(mm(bounds('REAR').max.z), -(maxInset + 1380))
})

test('货梯 · 平层缝、两对槽口、八扇门和十六只滑靴对位', () => {
  const car = bounds('CAR_SILL'),
    landing = bounds('LANDING_SILL')
  assert.equal(mm(landing.min.z - car.max.z), 30)
  const meshes = new Set()
  for (const track of tracks) {
    const sill = part(track.id.startsWith('CAR') ? 'CAR_SILL' : 'LANDING_SILL')
    for (const side of ['L', 'R']) {
      const leaf = part(track.id + '_' + side)
      const box = bounds(leaf.name)
      meshes.add(leaf.children[0].geometry)
      assert.equal(mm(box.min.y), -15.5)
      assert.equal(mm(box.max.x - box.min.x), 475)
      assert.equal(mm(side === 'L' ? -box.max.x : box.min.x), 900)
      for (const delta of [-195, 195]) {
        const x = mm(leaf.position.x) + delta
        const z = track.z
        assert.equal(probe(leaf, [x, -30, z], [0, 1, 0])[1], -15.5)
        assert.equal(probe(sill, [x, 80, z], [0, -1, 0])[1], -20)
        for (const sign of [-1, 1]) {
          assert.equal(probe(leaf, [x, -8, z + sign * 12], [0, 0, -sign])[2], z + sign * 4.5)
          assert.equal(probe(sill, [x, -8, z], [0, 0, sign])[2], z + sign * 7)
        }
      }
    }
  }
  assert.equal(meshes.size, 1)
  assert.equal(mm(bounds('CAR_FAST_R').min.z), inside)
})

test('货梯 · 各档开度沿实际门扇检查中缝与套叠，包装在门口时保留净宽', () => {
  const spans = tracks.map((t) => {
    const box = bounds(t.id + '_R')
    return { ...t, width: mm(box.max.x - box.min.x) }
  })
  for (let goal = 0; goal <= 1800; goal += 10) {
    const edges = spans.map((t) => t.start + (t.travel * goal) / 1800)
    assert.equal(Math.min(...edges) * 2, goal)
    for (const [a, b] of [
      [0, 1],
      [3, 2],
    ]) {
      assert.ok(edges[a] + spans[a].width >= edges[b])
      assert.ok(edges[b] + spans[b].width >= 900)
    }
    assert.equal(measure(goal, null).opening, goal)
    assert.equal(measure(goal, -230).opening, Math.max(goal, 1040))
    assert.equal(measure(goal, 550).opening, goal)
  }
})

test('货梯 · 门口首触、齐门前后 1 mm、后护板极限与侧向余量', () => {
  const held = measure(0, -230)
  assert.ok(held.touching && held.blocked)
  assert.equal(held.gap, -219)
  assert.equal(held.rear, 1260)
  assert.equal(held.lateral, 0)
  assert.equal(measure(0, -12).opening, 1040)
  assert.equal(measure(0, -11).opening, 0)
  assert.equal(measure(0, -10).gap, 1)
  assert.equal(measure(1800, 550).lateral, 380)
  assert.equal(measure(1800, 550).headroom, 280)
  assert.equal(measure(0, 550).gap, 561)
  assert.equal(measure(0, 550).rear, 480)
  assert.equal(measure(0, 1030).rear, 0)
})

test('货梯 · 包装、托底与束带共用读数外廓，地坎在行程内不高于地坪', () => {
  const crate = makeCargo(null)
  crate.updateMatrixWorld(true)
  const box = new Box3().setFromObject(crate, true)
  assert.deepEqual(box.getSize(new Vector3()).toArray().map(mm), [1040, 2320, 1380])
  assert.equal(mm(box.min.y), 0)
  for (const sign of [-1, 1]) {
    assert.equal(probe(crate, [sign * 600, 1000, 660], [-sign, 0, 0])[0], sign * 520)
    assert.equal(probe(crate, [sign * 473.5, 1030, -750], [0, 0, 1])[2], -690)
  }
  for (const name of ['CAR_SILL', 'LANDING_SILL']) {
    const sill = part(name)
    const z = name === 'CAR_SILL' ? 0 : 160
    for (const x of [-519, -444, 0, 444, 519]) {
      for (let dz = 1; dz < 130; dz++) {
        assert.ok(probe(sill, [x, 50, z + dz], [0, -1, 0])[1] <= 0)
      }
    }
  }
})

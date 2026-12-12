import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { Box3, Raycaster, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { makeCargo, makeLanding } from './cargo.ts'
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

test('货梯 · 门袋与门楣在两道地坎之间断开，门板含底部紧固件可收入各自隔槽', () => {
  const portal = part('PORTAL')
  for (const sign of [-1, 1]) {
    // A continuous 30 mm break must also pass through the jamb head and cap.
    for (const y of [110, 1290, 2750, 2926]) {
      const across = new Raycaster(new Vector3(0, y / 1000, 0.145), new Vector3(sign, 0, 0))
      assert.equal(across.intersectObject(portal, true).length, 0)
    }
    for (const track of tracks) {
      const id = track.id + (sign < 0 ? '_L' : '_R')
      const leaf = bounds(id)
      for (const x of [903, 978, 1138, 1333, 1370]) {
        for (const y of [37, 1300, 2580]) {
          const from = [x * sign, y, track.z]
          const low = probe(portal, from, [0, 0, -1])[2]
          const high = probe(portal, from, [0, 0, 1])[2]
          assert.ok(low < mm(leaf.min.z) && mm(leaf.max.z) < high, id + ' at ' + from)
        }
      }
    }
  }
})

test('货梯 · 轿顶压边贴合两侧，踢脚板和呼梯面板留出凹孔', () => {
  for (const s of [-1, 1]) {
    const wall = part(s < 0 ? 'LEFT' : 'RIGHT')
    const roof = part('ROOF')
    assert.equal(probe(wall, [s * 1114, 2820, -1200], [0, -1, 0])[1], 2750)
    assert.equal(probe(roof, [s * 1114, 2660, -1200], [0, 1, 0])[1], 2750)
  }
  const rear = part('REAR')
  assert.equal(probe(rear, [0, 123, -2350], [0, 0, -1])[2], -2468)
  assert.equal(probe(rear, [16, 123, -2350], [0, 0, -1])[2], -2461.5)
  const station = part('CALL')
  const hole = probe(station, [1220, 1246, 510], [0, 0, -1])[2]
  const face = probe(station, [1224, 1246, 510], [0, 0, -1])[2]
  assert.equal(face - hole, 2)
})

test('货梯 · 包装退到最外端仍由门厅地坪承托，齐门与后限位均可从模型量出', () => {
  const floor = makeLanding()
  floor.updateMatrixWorld(true)
  assert.equal(mm(new Box3().setFromObject(floor).min.z), 290)
  for (const x of [-444, 0, 444]) assert.ok(Math.abs(probe(floor, [x, 200, 600], [0, -1, 0])[1]) < 0.01)
  const cargo = makeCargo(null)
  for (const depth of [-230, -12, -11, -10, 550, 1030]) {
    cargo.position.z = -(690 + depth) / 1000
    cargo.updateMatrixWorld(true)
    const front = probe(cargo, [480, 1030, 1100], [0, 0, -1])[2]
    const back = probe(cargo, [473.5, 1030, -3000], [0, 0, 1])[2]
    const rail = probe(part('REAR'), [473.5, 1030, -1800], [0, 0, -1])[2]
    const nearLeaf = mm(bounds('CAR_FAST_R').min.z)
    const reading = measure(0, depth)
    assert.equal(nearLeaf - front, reading.gap)
    assert.equal(back - rail, reading.rear)
    assert.equal(reading.touching, front > nearLeaf)
  }
})

test('货梯 · 门边收口随门扇移动，闭合不留缝，挡门时对齐包装两侧', () => {
  for (const track of tracks) {
    for (const sign of [-1, 1]) {
      const leaf = part(track.id + (sign < 0 ? '_L' : '_R')).clone()
      const openX = leaf.position.x
      for (const opening of [0, 1040, 1800]) {
        leaf.position.x = openX - (sign * track.travel * (1 - opening / 1800)) / 1000
        leaf.updateMatrixWorld(true)
        const edge = track.start + (track.travel * opening) / 1800
        for (const y of [40, 1300, 2580]) {
          const from = [sign * (edge - 25), y, track.z]
          assert.equal(Math.abs(probe(leaf, from, [sign, 0, 0])[0]), edge)
        }
        for (const dir of [-1, 1]) {
          const from = [sign * (edge + 1.5), 1300, track.z + dir * 50]
          const ray = new Raycaster(new Vector3(...from).multiplyScalar(0.001), new Vector3(0, 0, -dir))
          const hit = ray.intersectObject(leaf, true)[0]
          assert.equal(hit.object.material.name, 'Black gasket')
          assert.equal(mm(hit.point.z), track.z + dir * 23)
        }
      }
    }
  }
})

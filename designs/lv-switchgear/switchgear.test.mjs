import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Box3, Vector3, Texture, Raycaster, AnimationMixer, LoopOnce } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { unpackGeometry } from '../../scripts/meshopt-glb.mjs'
import { readGlb } from '../../scripts/pack-glb.mjs'
import {
  cabinets,
  center,
  hasDrawers,
  bay,
  tiers,
  leaf,
  radians,
  stroke,
  swing,
  portZ,
  meterY,
} from './layout.ts'
const loader = new GLTFLoader()
loader.register(() => ({ name: 'NoBrowserImages', loadTexture: () => Promise.resolve(new Texture()) }))
async function load(id) {
  const bytes = await unpackGeometry(readFileSync(new URL('./' + id + '.glb', import.meta.url)))
  const { gltf } = readGlb(bytes)
  for (const image of gltf.images ?? []) assert.ok(image.bufferView >= 0 && !image.uri)
  const { scene, animations } = await loader.parseAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length),
    '',
  )
  scene.updateMatrixWorld()
  return { root: scene.children[0], animations }
}
const { root, animations } = await load('switchboard')
const get = (name) => root.getObjectByName(name)
const mm = (n) => Math.round(n * 10000) / 10
const box = (o) => new Box3().setFromObject(o, true)
const bounds = (o) => {
  const b = box(o)
  return [...b.min.toArray(), ...b.max.toArray()].map(mm)
}

function probe(o, x, y, z, dx = 0, dy = 0, dz = -1) {
  const ray = new Raycaster(new Vector3(x, y, z).multiplyScalar(0.001), new Vector3(dx, dy, dz))
  const first = ray.intersectObject(o)[0]
  assert.ok(first, [o.name, x, y, z].join(' '))
  return first
}
test('五柜连续排布，底座落地，顶板三条出线与场地登记坐标一致', () => {
  assert.deepEqual(bounds(root), [-2050, 0, -500, 2050, 2200, 500])
  assert.deepEqual(
    cabinets.slice(1, 4).map((c) => c.port),
    [-940, 360, 1280],
  )
  let left = -2050
  for (const [i, c] of cabinets.entries()) {
    const r = get(c.id)
    assert.deepEqual(bounds(r), [left, 0, -500, left + c.width, 2200, 500])
    left += c.width
    for (const t of [-1, 1]) {
      const foot = probe(r, center(i) + t * (c.width / 2 - 46), -10, 0, 0, 1, 0)
      assert.equal(mm(foot.point.y), 0)
      for (const side of [-1, 1]) {
        const cap = probe(r, c.port + 51 * side, 2250, portZ + 49 * t, 0, -1, 0)
        assert.equal(mm(cap.point.y), 2200)
      }
    }
  }
})
test('仪表后壳穿过面板方孔，左右卡扣位于钣金后方', () => {
  const face = new Vector3(0, 0, -1)
  for (const [i, c] of cabinets.entries()) {
    const x = center(i) + bay(i) - 106,
      m = get(c.id + 'Meter'),
      g = get(c.id + 'FrameFascia')
    assert.equal(mm(probe(m, x, meterY, 550).point.z), 435.1)
    for (const t of [-1, 1])
      for (const [dx, dy] of [
        [t, 0],
        [0, t],
      ]) {
        const ray = new Raycaster(
          new Vector3(x + dx * 45.8, meterY + dy * 45.8, 500).multiplyScalar(0.001),
          face,
        )
        assert.equal(ray.intersectObject(g).length, 0)
        assert.equal(mm(probe(g, x + dx * 46.2, meterY + dy * 46.2, 500).point.z), 420)
      }
  }
})
test('逐度核对双向柜门绕轴，避开相邻柜体与抽屉正面', () => {
  for (const [i, c] of cabinets.entries()) {
    const d = get(c.id + 'Door').clone()
    const { pivot } = leaf(i)
    assert.equal(mm(d.position.x), pivot)
    for (let a = 0; a <= swing; a++) {
      d.rotation.y = radians(i, a)
      const b = bounds(d)
      assert.ok(b[0] >= -c.width / 2 && b[3] <= c.width / 2, [i, a, ...b].join())
      assert.ok(b[2] >= 393, [i, a, b[2]].join())
      if (hasDrawers(i)) assert.ok(b[0] > bay(i) + 295)
    }
  }
})
test('六个单元导轨与托板对齐，抽到限位仍在承托范围内', () => {
  for (const i of [2, 3])
    for (const [j, y] of tiers.entries()) {
      const x = center(i) + bay(i),
        id = cabinets[i].id
      const tray = get(id + 'Tray' + j),
        d = get(id + 'Drawer' + j)
      for (const offset of [-195, 195])
        for (const z of [201, 355]) {
          const a = probe(tray, x + offset, y - 159, z, 0, -1, 0)
          assert.equal(mm(a.point.y), y - 168)
          for (const delta of [0, stroke]) {
            const b = probe(d, x + offset, y - 181, z - delta, 0, 1, 0)
            assert.equal(mm(b.point.y), y - 168)
          }
        }
      const b = bounds(d)
      assert.equal(b[1], y - 197)
      assert.equal(b[4], y + 197)
      assert.equal(b[0], x - 295)
      assert.equal(b[3], x + 295)
      assert.equal(b[5], 493)
    }
})
test('抽屉六组铜夹包在固定触片两侧，绝缘座之间留隙', () => {
  for (const i of [2, 3])
    for (const [j, y] of tiers.entries()) {
      const x = center(i) + bay(i),
        id = cabinets[i].id
      const tray = get(id + 'Tray' + j),
        d = get(id + 'Drawer' + j)
      for (const u of [24, 76, 128])
        for (const v of [-68, 80]) {
          assert.equal(mm(probe(tray, x + u, y + v, -121).point.z), -158)
          assert.equal(mm(probe(d, x + u, y + v, -182, 0, 0, 1).point.z), -156)
          for (const t of [-1, 1]) {
            const edge = probe(d, x + u, y + v, -168, t, 0, 0),
              blade = probe(tray, x + u + 9 * t, y + v, -168, -t, 0, 0)
            assert.equal(edge.object.material.name, 'Contacts')
            assert.equal(blade.object.material.name, 'Contacts')
            assert.equal(mm(edge.point.x), mm(blade.point.x))
          }
        }
    }
})
test('独立文件保留整列中对应网格、变换、实例和材质', async () => {
  for (const [file, node] of [
    ['incomer', 'LV01'],
    ['feeder', 'LV03'],
    ['drawer', 'LV03Drawer1'],
    ['meter', 'LV03Meter'],
  ]) {
    const { root: r } = await load(file)
    const s = get(node).clone()
    s.position.set(0, 0, 0)
    assert.deepEqual(bounds(s), bounds(r))
    function collect(o) {
      const a = []
      o.traverse((n) => {
        if (n.isMesh) a.push(n)
      })
      return a
    }
    const refs = collect(s),
      meshes = collect(r)
    assert.equal(refs.length, meshes.length)
    for (const [i, m] of meshes.entries()) {
      const ref = refs[i]
      assert.equal(m.material.name, ref.material.name)
      assert.deepEqual(m.matrixWorld.elements, ref.matrixWorld.elements)
      assert.deepEqual(m.instanceMatrix?.array, ref.instanceMatrix?.array)
      for (const attr of ['position', 'normal', 'uv'])
        assert.deepEqual(m.geometry.attributes[attr].array, ref.geometry.attributes[attr].array)
      assert.deepEqual(m.geometry.index?.array, ref.geometry.index?.array)
    }
  }
})
test('整列及独立开门动画保持轴心不变，抽屉前移后原位收回', async () => {
  for (const [asset, i] of [
    [{ root, animations }, 2],
    [await load('feeder'), 2],
    [await load('incomer'), 0],
  ]) {
    const model = asset.root.clone(),
      mixer = new AnimationMixer(model),
      id = cabinets[i].id
    const track = mixer.clipAction(asset.animations[0])
    track.setLoop(LoopOnce, 1)
    track.clampWhenFinished = true
    track.play()
    for (let n = 0; n <= 300; n++) {
      const t = n / 100
      mixer.setTime(t)
      const door = model.getObjectByName(id + 'Door'),
        a = Math.min(t, 1, 3 - t) * swing
      assert.equal(mm(door.position.x), leaf(i).pivot)
      assert.ok(Math.abs(door.quaternion.y - Math.sin(radians(i, a) / 2)) < 1e-6)
      if (i === 2)
        for (const j of [0, 1, 2]) {
          const value = mm(model.getObjectByName(id + 'Drawer' + j).position.z)
          assert.ok(Math.abs(value - (j === 1 ? Math.min(1, 3 - t, t) * stroke : 0)) < 0.01)
        }
    }
  }
})
test('检查共享网格的每个三角面面积与顶点法向', () => {
  const seen = new Set(),
    a = new Vector3(),
    b = new Vector3(),
    c = new Vector3(),
    n = new Vector3(),
    v = new Vector3()
  root.traverse((o) => {
    const g = o.geometry
    if (!g || seen.has(g)) return
    seen.add(g)
    const { position, normal } = g.attributes
    const id = (i) => (g.index ? g.index.getX(i) : i)
    for (let i = 0; i < (g.index?.count ?? position.count); i += 3) {
      a.fromBufferAttribute(position, id(i))
      b.fromBufferAttribute(position, id(i + 1))
      c.fromBufferAttribute(position, id(i + 2))
      b.sub(a).cross(c.sub(a))
      n.set(0, 0, 0)
      for (let j = 0; j < 3; j++) n.add(v.fromBufferAttribute(normal, id(i + j)))
      assert.ok(b.lengthSq() > 1e-22 && n.dot(b) > 0, o.name)
    }
  })
})
test('六层双侧滑条在整个抽拉行程内都留在导槽中，收回后贴近止挡', () => {
  for (const i of [2, 3])
    for (const [j, height] of tiers.entries()) {
      const id = cabinets[i].id,
        x = center(i) + bay(i)
      const tray = get(id + 'Tray' + j),
        drawer = get(id + 'Drawer' + j)
      for (const s of [-1, 1])
        for (const v of [-121, -93]) {
          const y = height + v,
            u = x + s * 260
          const runner = mm(probe(drawer, u, y, -115, 0, 0, 1).point.z)
          const stop = mm(probe(tray, u, y, 0).point.z)
          assert.equal(runner - stop, 0.5)
          // At this section the runners overlap the guide even at full extension.
          const z = 282
          for (const t of [-1, 1]) {
            const wall = probe(tray, u, y, z, 0, t, 0)
            assert.equal(mm(wall.point.y), y + 6 * t)
            for (let slide = 0; slide <= stroke; slide += 10) {
              const edge = probe(drawer, u, y + 7 * t, z - slide, 0, -t, 0)
              assert.equal(mm(edge.point.y), y + 4.5 * t)
            }
          }
          const side = probe(tray, u, y, z, s, 0, 0)
          const runnerSide = probe(drawer, u + 4 * s, y, z, -s, 0, 0)
          assert.equal(mm((side.point.x - runnerSide.point.x) * s), 1)
        }
    }
})
test('六个十针辅助接口逐针进入空心插套，针尖和底座间有余量', () => {
  for (const i of [2, 3])
    for (const [j, height] of tiers.entries()) {
      const id = cabinets[i].id,
        x = center(i) + bay(i),
        y = height - 14
      const tray = get(id + 'Tray' + j),
        drawer = get(id + 'Drawer' + j)
      for (let k = 0; k < 10; k++) {
        const u = x - 180 + 10 * k
        const tip = probe(drawer, u, y, -172, 0, 0, 1)
        assert.equal(tip.object.material.name, 'Nickel')
        assert.equal(mm(tip.point.z), -157)
        assert.equal(mm(probe(tray, u, y, -130).point.z), -160)
        assert.equal(mm(probe(tray, u + 2.7, y, -130).point.z), -150)
        assert.equal(mm(probe(tray, u + 4, y, -130).point.z), -148)
        for (const s of [-1, 1]) {
          const socket = probe(tray, u, y, -154, s, 0, 0)
          const pin = probe(drawer, u + 3 * s, y, -154, -s, 0, 0)
          assert.equal(socket.object.material.name, 'Contacts')
          assert.ok(Math.abs((socket.point.x - pin.point.x) * s * 1000 - 0.15) < 0.001)
        }
      }
    }
})
test('电缆室上下支承、三排夹具和控制线压盖落在相应安装面', () => {
  for (const i of [2, 3]) {
    const frame = get(cabinets[i].id + 'Frame'),
      x = center(i) + 300
    for (const k of [-1, 0, 1]) {
      const u = x + 17 + k * 51
      assert.equal(mm(probe(frame, u, 903, 225).point.z), 179)
      const base = probe(frame, u, 903, 164)
      const pad = probe(frame, u, 903, 162, 0, 0, 1)
      assert.equal(base.object.material.name, 'Insulator')
      assert.equal(pad.object.material.name, 'Nickel')
      assert.equal(mm(base.point.z), 163)
      assert.equal(mm(pad.point.z), 163)
      for (const y of [1772, 1375, 1100])
        for (const s of [-1, 1]) {
          const side = probe(frame, u + s * 24.5, y, 175, -s, 0, 0)
          assert.equal(mm(side.point.x), u + s * 23)
          assert.equal(side.object.material.name, 'Polyamide')
        }
    }
    for (const s of [-1, 1]) {
      const gland = probe(frame, x + s * 24, 555, 220)
      assert.equal(gland.object.material.name, 'Nickel')
      assert.ok(mm(gland.point.z) > 119)
    }
  }
})

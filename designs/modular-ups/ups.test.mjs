import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Box3, Vector3, Texture, Raycaster, AnimationMixer, LoopOnce } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { unpackGeometry } from '../../scripts/meshopt-glb.mjs'
import { readGlb } from '../../scripts/pack-glb.mjs'
import {
  levels,
  pivot,
  angle,
  base,
  num,
  plugs,
  pins,
  signals,
  ports,
  advance,
  travel,
  max,
  fans,
  pose,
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
const { root, animations } = await load('ups-cabinet')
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
      assert.ok(
        b.lengthSq() > 1e-22 && n.dot(b) > 0,
        [o.parent.name, o.name, o.material.name, i, b.lengthSq(), n.dot(b)].join(),
      )
    }
  })
})
test('闭柜外廓含门把与后盖紧固件，四只调平脚落地', () => {
  assert.deepEqual(bounds(root), [-400, 0, -575, 400, 2100, 575])
  for (const x of [-338, 338])
    for (const z of [-489, 451]) {
      const foot = probe(get('Frame'), x, -15, z, 0, 1, 0)
      assert.equal(foot.object.material.name, 'Rubber')
      assert.ok(Math.abs(foot.point.y) < 1e-6)
    }
})
test('五柜列坐标、进出线板编号和 34 个封盖', async () => {
  const { root: row, animations } = await load('ups-bank')
  assert.equal(animations.length, 0)
  assert.deepEqual(bounds(row), [-2000, 0, -575, 2000, 2100, 575])
  for (const [i, { x, z, label }] of ports.entries()) {
    const bay = row.getObjectByName('UPS' + num(Math.min(i, 4)))
    if (i < 5) assert.deepEqual(bounds(bay), [x - 400, 0, -575, x + 400, 2100, 575])
    assert.equal(probe(bay, x, 2120, z + 88, 0, -1, 0).object.material.name, 'paper' + label)
    for (const u of i === 5 ? [-43, 43] : [-92, 0, 92])
      for (const v of [-39, 39]) {
        assert.equal(mm(probe(bay, x + u, 2120, z + v, 0, -1, 0).point.y), 2100)
      }
  }
})
test('门轴逐度旋转，网门避开把手、控制单元与抽出时的面板', () => {
  const door = get('Door').clone()
  assert.deepEqual(door.position.toArray().map(mm), [pivot[0], 0, pivot[1]])
  const front = Math.max(bounds(get('Power05'))[5], bounds(get('Control'))[5])
  for (let i = 0; i <= 90; i++) {
    door.rotation.y = angle(i)
    const [, , z, x] = bounds(door)
    assert.ok(z > front)
    if (i === 90) assert.ok(x < bounds(get('Power05'))[0])
  }
  assert.deepEqual(bounds(door), [-392, 140, 540, -330.2, 1658, 1269])
})
test('八层全行程两侧始终承托，折边不碰相邻层', () => {
  for (let i = 0; i < levels; i++) {
    const power = get('Power' + num(i)),
      guide = get('Guide' + num(i)),
      y = base(i)
    assert.deepEqual(bounds(power), [-241, y - 1.8, -384, 241, y + 128.8, 466.6])
    assert.ok(bounds(power)[4] < base(i + 1) - 8)
    for (const x of [-208, 208]) {
      for (let t = 0; t <= travel; t += 10) {
        for (const z of [-283 + t, 375]) {
          assert.equal(mm(probe(guide, x, y + 2, z, 0, -1, 0).point.y), y)
          assert.equal(mm(probe(power, x, y - 2, z - t, 0, 1, 0).point.y), y)
        }
      }
      assert.equal(mm(probe(guide, x, y + 26, 0, Math.sign(x), 0, 0).point.x), Math.sign(x) * 228)
    }
  }
})
test('逐孔核对八层动力针、信号针与双导向销的插入深度及孔内间隙', () => {
  for (let i = 0; i < levels; i++) {
    const power = get('Power' + num(i)),
      guide = get('Guide' + num(i)),
      y = base(i)
    function pair(x, h, r, inner, tip, mouth, floor) {
      assert.equal(mm(probe(power, x, y + h, -410, 0, 0, 1).point.z), tip)
      assert.equal(mm(probe(guide, x, y + h, -330).point.z), floor)
      const z = tip + 6
      const bore = probe(guide, x, y + h, z, 1, 0, 0)
      const pin = probe(power, x + r + 1, y + h, z, -1, 0, 0)
      assert.ok(Math.abs(mm(bore.point.x) - x - inner) < 1e-6)
      assert.ok(Math.abs(mm(pin.point.x) - x - r) < 1e-6)
      assert.equal(mm(probe(guide, x + inner + 0.25, y + h, -330).point.z), mouth)
      assert.ok(r < inner && tip > floor && tip < mouth)
    }
    for (const x of plugs.slice(0, 3)) for (const dx of pins) pair(x + dx, 49, 5.5, 5.9, -371, -354, -380)
    for (const [dx, dy] of signals) pair(plugs[3] + dx, 49 + dy, 1.4, 1.8, -369, -354, -380)
    for (const x of [-200, 200]) pair(x, 56, 6, 6.4, -384, -360, -408)
  }
})
test('风扇与面板孔同轴，三组风扇互不重叠，蜂窝网有通孔', () => {
  for (let i = 0; i < levels; i++) {
    const unit = get('Power' + num(i))
    for (const [j, x] of fans.entries()) {
      const f = unit.children.find((n) => n.name.startsWith('Fan' + num(j)))
      assert.deepEqual(f.position.toArray().map(mm), [x, 64, 409])
      assert.equal(mm(probe(unit, x, base(i) + 64, 405, 1, 0, 0).point.x), x + 47)
      assert.equal(mm(probe(f, x + 20, base(i) + 64, 415, 1, 0, 0).point.x), x + 47)
      if (j > 0)
        assert.ok(bounds(f)[0] > bounds(unit.children.find((n) => n.name.startsWith('Fan' + num(j - 1))))[3])
    }
  }
  const door = get('Door')
  assert.equal(
    new Raycaster(new Vector3(0.008, 0.9055, 1), new Vector3(0, 0, -1)).intersectObject(door).length,
    0,
  )
  assert.equal(mm(probe(door, 0, 905.5, 1000).point.z), 539.5)
})
test('换层中途改变目标与反向合柜时先收回，减弱动态可直达', () => {
  const m = { current: 4, wanted: 1, value: max, goal: max }
  function tick() {
    const i = m.current
    advance(m, 16, false)
    if (i !== m.current) assert.ok(m.value <= 90)
    if (pose(m.value).slide > 0) assert.equal(pose(m.value).turn, 90)
  }
  for (let k = 0; k < 8; k++) tick()
  assert.equal(m.current, 4)
  m.wanted = 7
  m.goal = 217
  for (let k = 0; k < 120; k++) tick()
  assert.equal(m.current, 7)
  assert.equal(pose(m.value).slide, 127)
  m.goal = 0
  for (let k = 0; k < 120; k++) tick()
  assert.deepEqual(pose(m.value), { turn: 0, slide: 0 })
  m.goal = max
  m.wanted = 0
  advance(m, 0, true)
  assert.equal(m.current, 0)
  assert.equal(m.value, max)
})
test('单柜动画先开门再抽第五层，复位时顺序相反', () => {
  const model = root.clone(),
    mixer = new AnimationMixer(model)
  const track = mixer.clipAction(animations[0])
  track.setLoop(LoopOnce, 1)
  track.clampWhenFinished = true
  track.play()
  for (let i = 0; i <= 500; i++) {
    const t = i / 100
    mixer.setTime(t)
    const door = model.getObjectByName('Door')
    assert.ok(Math.abs(door.quaternion.y - Math.sin(angle(90 * Math.min(1, t, 5 - t)) / 2)) < 1e-6)
    for (let j = 0; j < levels; j++) {
      const z = mm(model.getObjectByName('Power' + num(j)).position.z)
      assert.ok(Math.abs(z - (j === 4 ? travel * Math.max(0, Math.min(1, t - 1, 4 - t)) : 0)) < 0.01)
    }
  }
})
test('独立文件保留整柜中对应网格、变换、实例和材质', async () => {
  for (const [file, node] of [
    ['controller', 'Control'],
    ['power-module', 'Power05'],
    ['module-guide', 'Guide05'],
    ['cooling-fan', 'Fan01'],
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
test('两侧支承接触控制单元底面，四组控制针进入固定背板', () => {
  const control = get('Control'),
    frame = get('Frame')
  for (const x of [-213, 213]) {
    assert.equal(mm(probe(frame, x, 1542, 0, 0, -1, 0).point.y), 1540)
    assert.equal(mm(probe(control, x, 1538, 0, 0, 1, 0).point.y), 1540)
  }
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 10; j++) {
      const x = -168 + 112 * i - 36 + 8 * j
      assert.equal(mm(probe(control, x, 1602, -350, 0, 0, 1).point.z), -340)
      assert.equal(mm(probe(frame, x, 1602, -329).point.z), -358)
      assert.equal(mm(probe(frame, x + 2.8, 1602, -329).point.z), -336)
      assert.equal(mm(probe(frame, x, 1602, -338, 1, 0, 0).point.x), x + 2.4)
    }
})
test('右立柱的八块层号牌露在外侧，紧固件避开标签', () => {
  for (let i = 0; i < levels; i++) {
    for (const dx of [-16, 0, 16]) {
      const hit = probe(get('Frame'), 305 + dx, base(i) + 64, 580)
      assert.equal(hit.object.material.name, 'paper' + num(i))
    }
  }
})

test('八层三路风道从风扇安装面穿过翅片、尾网、托架与后隔板', () => {
  // Start behind the rotor. Stop before the independently pitched outer door mesh.
  for (let i = 0; i < levels; i++) {
    const power = get('Power' + num(i))
    const path = [power, get('Guide' + num(i)), get('Rear')]
    for (const x of fans) {
      for (const offset of [-15, 5, 15]) {
        const ray = new Raycaster(
          new Vector3(x + offset, base(i) + 102, 408.5).multiplyScalar(0.001),
          new Vector3(0, 0, -1),
          0,
          0.96,
        )
        assert.equal(ray.intersectObjects(path).length, 0)
      }
      const fin = probe(power, x, base(i) + 102, 400)
      assert.equal(mm(fin.point.z), 380)
      assert.equal(fin.object.material.name, 'Impeller')
      assert.equal(mm(probe(power, x, base(i) + 102, -340, 0, 0, 1).point.z), -332)
    }
  }
})
test('八层面板与导轨四个固定孔对中，背部接合面与柜内配对件贴合', () => {
  for (let i = 0; i < levels; i++) {
    const power = get('Power' + num(i))
    const guide = get('Guide' + num(i))
    const y = base(i)
    assert.deepEqual(bounds(guide), [-244, y - 8, -450, 244, y + 114, 402])
    for (const x of [-231, 231]) {
      for (const h of [22, 106]) {
        assert.equal(mm(probe(power, x + 3, y + h, 420).point.z), 412.5)
        assert.equal(mm(probe(guide, x + 3, y + h, 420).point.z), 402)
        const bore = probe(guide, x, y + h, 397, 1, 0, 0)
        assert.equal(mm(bore.point.x), x + 2.6)
      }
    }
    for (const x of plugs) {
      const a = probe(guide, x, y + 49, -460, 0, 0, 1)
      const b = probe(get('Rear'), x, y + 49, -440)
      assert.equal(mm(a.point.z), -450)
      assert.equal(mm(b.point.z), mm(a.point.z))
    }
  }
})
test('控制单元三个通信口凹入金属外框，八个触片在口内，侧板拉手有抓取空间', () => {
  const control = get('Control')
  for (const x of [113, 151, 189]) {
    assert.equal(mm(probe(control, x, 1613, 430).point.z), 411)
    assert.equal(mm(probe(control, x + 12, 1613, 430).point.z), 423)
    for (let k = 0; k < 8; k++) {
      const contact = probe(control, x - 7 + 2 * k, 1610.5, 430)
      assert.equal(contact.object.material.name, 'Contacts')
      assert.ok(contact.point.z > 0.411 && contact.point.z < 0.423)
    }
  }
  for (const s of [-1, 1])
    for (const y of [340, 1820]) {
      const depth = (dy) => mm(probe(get('Covers'), s * 410, y + dy, -18, -s, 0, 0).point.x) * s
      assert.equal(depth(0), 383)
      assert.equal(depth(9), 400)
    }
})

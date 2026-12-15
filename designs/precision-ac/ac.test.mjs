import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Box3, Vector3, Texture, Raycaster, AnimationMixer, LoopOnce } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { unpackGeometry } from '../../scripts/meshopt-glb.mjs'
import { readGlb } from '../../scripts/pack-glb.mjs'
import { angle, pose, pivot, travel, sweep, parts, pipes, drain, rows } from './layout.ts'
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
const { root, animations } = await load('precision-ac')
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
test('整机动画先开门再抽滤芯，复位时顺序相反', () => {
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
    assert.ok(
      Math.abs(door.quaternion.y - Math.sin(angle(90 * Math.min(1, t / 1.2, (5 - t) / 1.2)) / 2)) < 1e-6,
    )

    const z = model.getObjectByName('Filter').position.z
    assert.ok(
      Math.abs(1000 * z - 64 - travel * Math.max(0, Math.min(1, (t - 1.2) / 0.8, (3.8 - t) / 0.8))) < 0.01,
    )
  }
})
test('独立文件保留整机对应网格、变换、实例和材质', async () => {
  for (const [node, file] of parts) {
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
test('下载表的宽深高和装配点与整机及六件拆件一致', () => {
  const lines = readFileSync(new URL('./README.md', import.meta.url), 'utf8').split('\n')
  for (const [node, file] of [[root.name, 'precision-ac'], ...parts]) {
    const row = lines.find((line) => line.includes('](' + file + '.glb)'))
    assert.ok(row, file)
    const [, , dimensions, origin] = row.split('|')
    const part = get(node)
    // Round the full span once. Rounding each extreme first can lose a tenth of a millimetre.
    const { x, y, z } = box(part).getSize(new Vector3())
    assert.deepEqual(dimensions.split('×').map(Number), [x, z, y].map(mm), file)
    assert.deepEqual(origin.replaceAll('−', '-').split(',').map(Number), part.position.toArray().map(mm), file)
  }
})
test('机身与送风软接同轴，底座四角接地且螺栓不低于脚垫', () => {
  assert.deepEqual(
    bounds(root).map((n) => n || 0),
    [-540, 0, -425, 540, 2000, 425],
  )
  assert.deepEqual(bounds(get('Cuff')), [-324, 1840, -244, 324, 2000, 244])
  for (const x of [-431, 431])
    for (const z of [-326, 326]) {
      const pad = probe(root, x, -20, z, 0, 1, 0)
      assert.equal(pad.object.material.name, 'Rubber')
      assert.ok(Math.abs(pad.point.y) < 1e-6)
      assert.ok(probe(root, x + 40, -20, z + 34, 0, 1, 0).point.y > 0.007)
    }
  for (const y of [1835, 1845, 1995]) {
    for (const [dx, dz, size] of [
      [1, 0, 290],
      [0, 1, 210],
      [-1, 0, 290],
      [0, -1, 210],
    ]) {
      assert.equal(mm(probe(root, 0, y, 0, dx, 0, dz).distance), size)
    }
  }
})
test('逐度核对开门占用，与锁头及门边的最前点一致', () => {
  const door = get('Door').clone()
  assert.deepEqual(door.position.toArray().map(mm), [pivot[0], 0, pivot[1]])
  const stowed = bounds(get('Filter'))
  let max = 0
  for (let i = 0; i <= 90; i++) {
    door.rotation.y = angle(i)
    door.updateMatrixWorld()
    const b = box(door),
      reach = Math.max(0, b.max.z * 1000 - 425)
    const { projection, slide } = pose(i)
    assert.equal(slide, 0)
    assert.ok(projection >= reach - 0.001 && projection < reach + 1.001, [i, projection, reach].join())
    assert.ok(b.min.z * 1000 > stowed[5] && b.max.x < 0.305)
    max = Math.max(max, projection)
  }
  assert.equal(sweep, max)
  assert.equal(pose(90).projection, 794)
  assert.equal(sweep, 795)
  assert.ok(bounds(door)[3] < stowed[0] - 5)
})
test('从闭合至检修位，滤芯下方两道导轨有承托，提手与孔口互不遮挡', () => {
  const f = get('Filter').clone(),
    frame = get('Chassis')
  assert.deepEqual(bounds(f), [-465, 450, 61, 275, 1050, 361])
  for (let i = 0; i <= travel; i += 5) {
    const { turn, slide } = pose(90 + i)
    assert.equal(turn, 90)
    assert.equal(slide, i)
    f.position.z = 0.064 + i / 1000
    f.updateMatrixWorld()
    assert.equal(bounds(f)[5], 361 + i)
    for (const x of [-445, 255]) {
      const z = Math.max(173, 75 + i)
      assert.equal(mm(probe(frame, x, 456, z, 0, -1, 0).point.y), 450)
      assert.equal(mm(probe(f, x, 445, z, 0, 1, 0).point.y), 450)
    }
  }
  for (const x of [-464, -352, 162, 274])
    for (const y of [450, 750, 1050]) {
      const ray = new Raycaster(new Vector3(x, y, 450).multiplyScalar(0.001), new Vector3(0, 0, -1), 0, 0.12)
      assert.equal(ray.intersectObject(frame).length, 0)
    }
})
test('接水盘底向出水侧降低，短管、盘壁与侧板有贯通的净孔', () => {
  const [x, y, z] = drain
  const tray = get('Tray'),
    water = get('Water')
  const a = probe(tray, -440, 465, 110, 0, -1, 0),
    b = probe(tray, 330, 465, 110, 0, -1, 0)
  assert.ok(a.point.y > b.point.y + 0.011)
  assert.equal(bounds(tray)[3], 375)
  assert.equal(bounds(water)[3], x)
  for (const offset of [-12, 0, 12]) {
    const ray = new Raycaster(new Vector3(0.6, (y + offset) / 1000, z / 1000), new Vector3(-1, 0, 0), 0, 0.28)
    assert.equal(ray.intersectObject(root).length, 0)
  }
  assert.equal(mm(probe(tray, 360, 405, 110, 0, 1, 0).distance), 14)
  assert.equal(mm(probe(water, 402, 405, 110, 0, 1, 0).distance), 14)
})
test('供回水两路对中，翅片与铜管匹配，侧板开孔露出接管', () => {
  assert.equal(get('FinPack').children[0].count, 98)
  for (const y of pipes) {
    assert.equal(mm(probe(get('Coil'), 335, y + 17, -36, -1, 0, 0).point.x), 310)
    assert.equal(mm(probe(get('Water'), 302, y + 17, -36, 1, 0, 0).point.x), 310)
    assert.equal(mm(probe(root, 570, y + 17, -36, -1, 0, 0).point.x), 522)
    assert.equal(mm(probe(root, 530, y, -36, 0, 1, 0).distance), 32)
  }
  for (const y of rows)
    for (const z of [-108, -36]) {
      const hit = probe(get('Coil'), -400, y + 22, z, 0, -1, 0)
      assert.equal(hit.object.material.name, 'Drawn copper')
      assert.equal(mm(hit.point.y), y + 9.2)
    }
})
test('盘管后腔至集流口留空，叶轮下口与集流圈、侧支撑留间隙', () => {
  for (const x of [-104, -65, -30]) {
    const ray = new Raycaster(new Vector3(x / 1000, 0.8, -0.271), new Vector3(0, 1, 0), 0, 0.38)
    assert.equal(ray.intersectObject(root).length, 0)
    const bell = probe(root, x, 1165, -62, 0, 1, 0)
    assert.ok(bell.point.y > 1.49)
  }
  const impeller = get('Impeller')
  assert.equal(impeller.children.find((o) => o.name.includes('BatchVane')).count, 9)
  const b = bounds(impeller)
  assert.equal(b[1], 1353)
  assert.equal(b[4], 1553.8) // Includes screw heads above the backplate.
  assert.ok(b[0] > -352 + 12 && b[3] < 202 - 12)
  assert.ok(b[2] > -339 + 12 && b[5] < 215 - 12)
})
test('单件与整机的慢转动画仅驱动叶轮，绕固定机轴一周', async () => {
  for (const file of ['precision-ac', 'ec-fan']) {
    const { root: r, animations: clips } = await load(file)
    const study = clips.find((a) => a.name === 'ImpellerStudy')
    assert.deepEqual(
      study.tracks.map((t) => t.name),
      ['Impeller.quaternion'],
    )
    const mixer = new AnimationMixer(r)
    mixer.clipAction(study).play()
    const rotor = r.getObjectByName('Impeller')
    const spider = r.getObjectByName('Spider')
    for (let i = 0; i <= 40; i++) {
      mixer.setTime(i / 10)
      r.updateMatrixWorld()
      const v = new Vector3(1, 0, 0).applyQuaternion(rotor.quaternion)
      assert.ok(
        v.distanceTo(new Vector3(Math.cos((i * Math.PI) / 20), 0, -Math.sin((i * Math.PI) / 20))) < 1e-6,
      )
      assert.equal(spider.rotation.y, 0)
    }
  }
})

test('盘底到达出水孔下沿，支承条落在斜底下方', () => {
  const tray = get('Tray')
  const y = mm(probe(tray, 346, 426, drain[2], 0, -1, 0).point.y)
  const invert = mm(probe(tray, 349, drain[1], drain[2], 0, -1, 0).point.y)
  assert.equal(y, invert)
  assert.equal(invert, 391)
  for (const z of [-124, 64])
    for (const x of [-459, -287, 9, 327]) {
      const underside = probe(tray, x, 370, z, 0, 1, 0).point.y
      const cushion = probe(get('Chassis'), x, 401, z, 0, -1, 0).point.y
      assert.ok(Math.abs(underside - cushion) < 0.00006, [x, z, underside, cushion].join())
    }
})
test('滤芯后密封与盘管过渡框四边贴合，迎风面可通至管排', () => {
  const f = get('Filter'),
    bulk = get('Partitions')
  for (const [x, y] of [
    [-456, 752],
    [266, 752],
    [-95, 459],
    [-95, 1041],
  ]) {
    const b = probe(bulk, x, y, 70),
      g = probe(f, x, y, 55, 0, 0, 1)
    assert.equal(mm(b.point.z), 61)
    assert.equal(mm(g.point.z), 61)
    assert.equal(b.object.material.name, 'Rubber')
    assert.equal(g.object.material.name, 'Rubber')
  }
  for (const [x, y] of [
    [-436, 750],
    [253, 750],
    [0, 466],
    [0, 1036],
  ]) {
    assert.equal(mm(probe(bulk, x, y, 38).point.z), 13)
  }
  for (const x of [-395, -173, 6, 210])
    for (const y of [490, 780, 1012]) {
      assert.equal(
        new Raycaster(
          new Vector3(x, y, 59).multiplyScalar(0.001),
          new Vector3(0, 0, -1),
          0,
          0.059,
        ).intersectObject(bulk).length,
        0,
      )
    }
})
test('抽芯门与四处背板凹把均向内退让，进线口有封堵', () => {
  const door = get('Door')
  assert.ok(mm(probe(door, 151, 284, 450).point.z) < 390)
  assert.equal(mm(probe(door, 34, 284, 450).point.z), 416)
  for (const x of [-269, 269])
    for (const y of [241, 1598]) {
      const hit = probe(root, x, y - 4, -460, 0, 0, 1)
      assert.equal(mm(hit.point.z), -400)
      assert.equal(hit.object.material.name, 'Polyamide')
    }
  const plug = probe(root, 550, 1420, 299, -1, 0, 0)
  assert.equal(plug.object.material.name, 'Rubber')
  assert.equal(mm(plug.point.x), 530)
  assert.equal(probe(root, 550, 1469, 299, -1, 0, 0).object.material.name, 'paperQF-25')
})
test('滤材顶盖可独立选择，铜管两排各有九处交错回弯', () => {
  const lid = get('FilterLid')
  assert.ok(lid.parent === get('Filter'))
  assert.equal(mm(probe(lid, -95, 1100, 200, 0, -1, 0).point.y), 1040)
  const bends = get('Coil').children.find((n) => n.name.includes('BatchReturn'))
  assert.equal(bends.count, 18)
  for (const z of [-108, -36])
    for (let i = 0; i < 9; i++) {
      const dir = i % 2 ? -1 : 1
      const turn = probe(bends, i % 2 ? 320 : -500, rows[i] + 29, z, dir, 0, 0)
      assert.equal(mm(turn.point.x), i % 2 ? 290.2 : -480.2)
    }
})
test('线束两端落在接头中心且避开风机前立柱和叶轮', () => {
  const lead = get('FanHarness')
  const pts = []
  lead.traverse((o) => {
    if (!o.isMesh) return
    const pos = o.geometry.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const pt = new Vector3().fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld).multiplyScalar(1000)
      const { x, y, z } = pt
      assert.ok(y > 1554)
      assert.ok(x < 189 || x > 215 || z < 202 || z > 228)
      pts.push(pt)
    }
  })
  for (const [x, y, z, axis] of [
    [51, 1600, 5.5, 'z'],
    [309, 1580, 263, 'x'],
  ]) {
    const ring = pts.filter((p) => Math.abs(p[axis] - (axis === 'z' ? z : x)) < 0.001)
    assert.ok(ring.length >= 16)
    assert.ok(ring.every((p) => Math.abs(p.distanceTo(new Vector3(x, y, z)) - 5) < 0.001))
  }
})

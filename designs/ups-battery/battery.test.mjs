import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Box3, Vector3, Texture, Raycaster, AnimationMixer, LoopOnce } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { unpackGeometry } from '../../scripts/meshopt-glb.mjs'
import { readGlb } from '../../scripts/pack-glb.mjs'
import {
  angle,
  aisle,
  base,
  depth,
  doorProfile,
  grip,
  height,
  levels,
  pitch,
  pose,
  remaining,
  rowCount,
  slot,
  travel,
  width,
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
const { root, animations } = await load('battery-cabinet')
const get = (name) => root.getObjectByName(name)
const mm = (n) => Math.round(n * 10000) / 10
const box = (o) => new Box3().setFromObject(o, true)
const bounds = (o) => {
  const b = box(o)
  return [...b.min.toArray(), ...b.max.toArray()].map(mm)
}
const front = (o, x, y) =>
  new Raycaster(new Vector3(x / 1000, y / 1000, 2), new Vector3(0, 0, -1)).intersectObject(o)[0]?.point.z
const splits = [
  ['battery-module', 'Module06'],
  ['carrier', 'Carrier06'],
  ['management', 'Management'],
]
test('整柜及实例柜列保持落地面、宽深高和正向', async () => {
  assert.deepEqual(bounds(root), [-width / 2, 0, -depth / 2, width / 2, height, depth / 2])
  const { root: bank } = await load('battery-bank')
  assert.deepEqual(bounds(bank), [
    (-rowCount * width) / 2,
    0,
    -depth / 2,
    (rowCount * width) / 2,
    height,
    depth / 2,
  ])
  assert.ok(bank.children.every((n) => n.isInstancedMesh && n.count % rowCount === 0))
  assert.equal(
    bank.children.reduce((n, o) => n + o.count, 0),
    rowCount * root.getObjectsByProperty('isMesh', true).length,
  )
})
test('拆件的全部网格、材质与相对变换和整柜逐项相同', async () => {
  for (const [id, name] of splits) {
    const { root: part } = await load(id)
    const assembly = get(name).clone()
    assembly.position.set(0, 0, 0)
    assert.deepEqual(bounds(part), bounds(assembly))
    assert.equal(part.children.length, assembly.children.length)
    for (const [j, m] of part.children.entries()) {
      const ref = assembly.children[j]
      assert.equal(m.material.name, ref.material.name)
      assert.deepEqual(m.matrix.elements, ref.matrix.elements)
      for (const attr of ['position', 'normal', 'uv'])
        assert.deepEqual(m.geometry.attributes[attr].array, ref.geometry.attributes[attr].array)
      assert.deepEqual(m.geometry.index?.array, ref.geometry.index?.array)
    }
  }
})
test('冲孔门与模块格栅在孔心可透视，孔间留有金属', () => {
  const grille = get('Door').children.find((n) => n.name.startsWith('DoorVent'))
  assert.equal(front(grille, 4, 277.5), undefined)
  assert.equal(mm(front(grille, 4, 284)), 391)
  const panel = get('Module06').children.find((n) => n.name.startsWith('ModuleVent'))
  assert.equal(front(panel, 0, base(5) + 43), undefined)
  assert.equal(mm(front(panel, 0, base(5) + 47)), 306)
})
test('十层底面落在双侧托架上，抽出全程仍有支承并避开上一层', () => {
  for (let i = 0; i < levels; i++) {
    const cell = get('Module' + slot(i)),
      tray = get('Carrier' + slot(i))
    const b = bounds(cell)
    assert.equal(b[1], base(i))
    assert.equal(b[5], grip)
    assert.ok(b[4] < base(i) + pitch - 8)
    for (const x of [-208, 208]) {
      for (const z of [-55, 240]) {
        const ray = new Raycaster(
          new Vector3(x / 1000, (base(i) + 3) / 1000, z / 1000),
          new Vector3(0, -1, 0),
        )
        assert.equal(mm(ray.intersectObject(tray)[0].point.y), base(i))
      }
    }
    assert.ok(b[0] > -224 && b[3] < 224)
    assert.ok(b[2] + travel < -55)
  }
})
test('盲插两极和信号排在后板齐平，移动后分离', () => {
  const cell = get('Module06'),
    seat = get('Carrier06')
  const y = base(5) + 65
  for (const [x, dy] of [
    [154, 0],
    [-154, 0],
    [0, 5],
    [0, -5],
  ]) {
    const hit = new Raycaster(
      new Vector3(x / 1000, (y + dy) / 1000, -1),
      new Vector3(0, 0, 1),
    ).intersectObject(cell)[0]
    assert.equal(mm(hit.point.z), -328)
    assert.equal(mm(front(seat, x, y + dy)), -328)
  }
})
test('整度开门的最远点和每毫米抽拉余量来自实际顶点', () => {
  const door = get('Door').clone(),
    profile = doorProfile(door)
  let tip = 0
  const cell = get('Module06').clone()
  for (let p = 0; p <= 90 + travel; p++) {
    const { degrees, slide } = pose(p)
    if (p <= 90) {
      door.rotation.y = angle(degrees)
      const b = box(door)
      tip = b.max.z * 1000
      assert.equal(mm(b.max.z), Math.round(profile[p] * 10) / 10)
      if (p === 90) assert.ok(mm(b.max.x) < -244.5)
    }
    cell.position.z = slide / 1000
    const actual = box(cell).max.z * 1000
    assert.equal(Math.round(actual), grip + slide)
    const front = Math.max(tip, actual, depth / 2)
    assert.equal(Math.round(remaining(profile, p)), Math.round(depth / 2 + aisle - front))
  }

  assert.equal(Math.round(remaining(profile, 0)), 1480)
  assert.equal(Math.round(remaining(profile, 90 + travel)), 936)
})
test('独立动画先开门后移出第六层，其他九层保持原位', () => {
  const model = root.clone(),
    mixer = new AnimationMixer(model)
  const action = mixer.clipAction(animations[0])
  action.setLoop(LoopOnce, 1)
  action.clampWhenFinished = true
  action.play()
  for (let i = 0; i <= 200; i++) {
    mixer.setTime(i / 100)
    assert.ok(
      Math.abs(model.getObjectByName('Door').quaternion.y - Math.sin(angle(Math.min(i, 100) * 0.9) / 2)) <
        1e-6,
    )
    for (let j = 0; j < levels; j++)
      assert.equal(
        mm(model.getObjectByName('Module' + slot(j)).position.z),
        j === 5 ? (Math.max(0, i - 100) * travel) / 100 : 0,
      )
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

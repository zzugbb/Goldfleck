import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Box3, Vector3, Texture, Raycaster } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { unpackGeometry } from '../../scripts/meshopt-glb.mjs'
import { readGlb } from '../../scripts/pack-glb.mjs'
import { travel, beamLength, wheelRadius, positionEntry } from './motion.ts'
import { relief } from './letters.ts'
import { onTap, stoneDownload } from './interactions.ts'
import { personalize } from './personalize.ts'

globalThis.self = globalThis
const loader = new GLTFLoader()
loader.register(() => ({ name: 'SkipBrowserImages', loadTexture: () => Promise.resolve(new Texture()) }))
const ids = ['entrance', 'monument', 'gate', 'booth', 'barriers', 'pedestrian']
const bytes = (id) => readFileSync(new URL(id + '.glb', import.meta.url))
const array = (b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)
async function parse(raw) {
  const data = await unpackGeometry(raw)
  const { gltf } = readGlb(data)
  assert.ok(gltf.images.every((im) => im.bufferView != null && !im.uri))
  const { scene } = await loader.parseAsync(array(data), '')
  scene.updateMatrixWorld(true)
  return scene
}
const [root, ...components] = await Promise.all(ids.map((id) => parse(bytes(id))))
const find = (id) => root.getObjectByName(id)
const bounds = (o) => new Box3().setFromObject(o, true)
const near = (a, b, tol = 1e-5) => assert.ok(Math.abs(a - b) < tol, a + ' ≠ ' + b)
test('入口与五个独立构件使用同一比例，各自落地，表面朝向一致', () => {
  near(bounds(find('Plaza')).max.x, 11.4)
  near(bounds(find('Plaza')).min.z, -5)
  for (const [i, scene] of components.entries()) {
    const id = ids[i + 1],
      box = bounds(scene)
    near(box.min.y, 0)
    const assembled = bounds(find(id))
    for (const axis of ['x', 'y', 'z'])
      for (const side of ['min', 'max'])
        near(box[side][axis] + find(id).position[axis], assembled[side][axis])
  }
  const a = new Vector3(),
    b = new Vector3(),
    c = new Vector3(),
    sum = new Vector3(),
    n = new Vector3()
  root.traverse((o) => {
    if (!o.isMesh) return
    const {
      index,
      attributes: { position, normal },
    } = o.geometry
    for (let t = 0; t < (index?.count ?? position.count); t += 3) {
      const vertex = (j) => (index ? index.getX(t + j) : t + j)
      a.fromBufferAttribute(position, vertex(0))
      b.fromBufferAttribute(position, vertex(1)).sub(a)
      c.fromBufferAttribute(position, vertex(2)).sub(a)
      sum.set(0, 0, 0)
      for (let j = 0; j < 3; j++) sum.add(n.fromBufferAttribute(normal, vertex(j)))
      assert.ok(b.cross(c).lengthSq() > 1e-21 && b.dot(sum) >= 0, o.name)
    }
  })
})
test('沿轨道逐步收门，两侧滚轮夹持上梁，闸杆抬升让开檐口和中岛', () => {
  const rail = bounds(find('gate_Steel'))
  const eave = bounds(find('Eaves'))
  const wheels = ['WHEEL_L', 'WHEEL_R'].map(find)
  const guides = find('gate').children.filter((o) => o.name.startsWith('ROLLER_F'))
  const leaf = find('SLIDING_LEAF')
  const width = bounds(leaf).max.x
  near(width, 3.65)
  near(rail.max.y, 0.032)
  const beams = ['WEST_PIVOT', 'EAST_PIVOT'].map(find)
  const rollerRadius = bounds(guides[0]).getSize(new Vector3()).x / 2
  near(rollerRadius, 0.033)
  const start = beams.map((o, i) => o.localToWorld(new Vector3((1 - 2 * i) * beamLength, 0, 0)))
  try {
    for (let step = 0; step <= 200; step++) {
      const f = step / 200
      positionEntry(root, f, f)
      root.updateMatrixWorld(true)
      const left = leaf.position.x - width,
        right = leaf.position.x + width
      assert.ok(left >= -11.03001 && right <= 3.65001)
      assert.ok(guides.some((o) => o.position.x > left && o.position.x < right))
      for (const wheel of wheels) {
        const p = wheel.getWorldPosition(new Vector3())
        near(p.y - wheelRadius, rail.max.y)
        assert.ok(p.x >= rail.min.x && p.x <= rail.max.x)
        near(wheel.rotation.z * wheelRadius, travel * f)
      }
      for (const [i, pivot] of beams.entries()) {
        const tip = pivot.localToWorld(new Vector3((1 - 2 * i) * beamLength, 0, 0))
        const beam = bounds(pivot)
        assert.ok(beam.min.z > eave.max.z)
        assert.ok(i ? beam.min.x > 0.17 : beam.max.x < -0.17)
        near(tip.y, start[i].y + beamLength * Math.sin((f * Math.PI) / 2))
        if (!step) near(tip.y - 0.068, 0.962)
      }
    }
    assert.ok(bounds(leaf).max.x < -3.6)
    assert.ok(bounds(beams[0]).max.x < -3.6 && bounds(beams[1]).min.x > 3.6)
  } finally {
    positionEntry(root, 0, 0)
    root.updateMatrixWorld(true)
  }
})
test('整套与拆件换字只更新立体字，字腔保留，原图像、节点及装配不变', async () => {
  const mask = Uint8Array.from({ length: 400 }, (_, i) =>
    i % 20 < 4 || i % 20 >= 16 || i < 80 || i >= 320 ? 255 : 0,
  )
  const geometry = relief(mask, 20)
  for (const id of ['entrance', 'monument']) {
    const original = bytes(id)
    const changed = Buffer.from(await personalize(array(original), geometry).arrayBuffer())
    const before = readGlb(original),
      after = readGlb(changed)
    for (const k of ['materials', 'nodes', 'meshes', 'images', 'textures'])
      assert.deepEqual(before.gltf[k], after.gltf[k])
    assert.ok(after.binary.subarray(0, before.binary.length).equals(before.binary))
    const scene = await parse(changed)
    const mesh = scene.getObjectByName('LETTERING')
    const local = mesh.getWorldPosition(new Vector3())
    const hits = (x) =>
      new Raycaster(local.clone().add(new Vector3(x, 0, 1)), new Vector3(0, 0, -1)).intersectObject(mesh)
    assert.equal(hits(0).length, 0)
    assert.ok(hits(0.28).length > 0)
    near(bounds(mesh).min.z, bounds(scene.getObjectByName('Quarried')).max.z)
    assert.deepEqual(mesh.geometry.attributes.position.array, geometry.attributes.position.array)
  }
})

test('道闸机箱落在齐平垫座上，门卫室执手穿过金属门梃', () => {
  for (const side of ['West', 'East']) {
    const pad = bounds(find(side + 'Plinth'))
    const motor = find(side + 'Motor')
    near(pad.min.y, 0)
    near(pad.max.y, 0.12)
    near(bounds(motor).min.y, pad.max.y)
    const center = pad.getCenter(new Vector3())
    const base = motor.getWorldPosition(new Vector3())
    near(center.x, base.x)
    near(center.z, base.z)
  }
  for (const side of [-1, 1]) {
    const lever = find(side < 0 ? 'OuterLever' : 'InnerLever')
    const axis = lever.getWorldPosition(new Vector3())
    // Probe beside the spindle, inside the rosette.
    const ray = new Raycaster(axis.clone().add(new Vector3(0, 0.018, side * 0.2)), new Vector3(0, 0, -side))
    const stile = ray
      .intersectObject(find('ServiceDoor'))
      .find((hit) => hit.object.material.name === 'Anodized')
    near(stile.point.z, axis.z + side * 0.055)
    const trim = bounds(lever)
    assert.ok(trim.min.z <= stile.point.z && trim.max.z >= stile.point.z)
  }
})

test('尾挡两脚跨轨，轮缘低于轨顶，拉手避开导向柱', () => {
  const stop = find('EndStop')
  const hit = (z) =>
    new Raycaster(stop.localToWorld(new Vector3(0, 0.05, z)), new Vector3(0, -1, 0)).intersectObject(stop)
  assert.equal(hit(0).length, 0)
  for (const side of [-1, 1]) near(hit(side * 0.111)[0].point.y, 0.018)
  const rail = bounds(find('gate_Steel'))
  for (const id of ['WHEEL_R', 'WHEEL_L']) {
    const flange = bounds(find(id)).min.y
    assert.ok(flange > 0.016 && flange < rail.max.y)
  }
  const z = find('gate').position.z
  assert.ok(bounds(find('FrontPull')).max.z < z + 0.1235)
  assert.ok(bounds(find('RearPull')).min.z > z - 0.1235)
})

test('旋转后回到起点、取消手势和双指缩放均不选中构件', () => {
  const canvas = new EventTarget()
  let taps = 0
  onTap(canvas, () => taps++)
  const send = (type, x = 12, id = 1) =>
    canvas.dispatchEvent(
      Object.assign(new Event('pointer' + type), {
        clientX: x,
        clientY: 45,
        pointerId: id,
        isPrimary: id === 1,
        button: 0,
      }),
    )
  send('down')
  send('move', 43)
  send('move')
  send('up')
  send('down')
  send('cancel')
  send('up')
  send('down')
  send('down', 90, 2)
  send('up', 90, 2)
  send('up')
  assert.equal(taps, 0)
  send('down')
  send('up', 14)
  assert.equal(taps, 1)
})

test('首次换字等待下载时只保留当前园名的点击，读取失败可以重试', async () => {
  const link = new EventTarget()
  let count = 0
  link.removeAttribute = (key) => delete link[key]
  link.hasAttribute = (key) => key in link
  link.setAttribute = (key, value) => {
    link[key] = value
  }
  link.click = () => {
    if (link.dispatchEvent(new Event('click', { cancelable: true }))) count++
  }
  let attempt = 0
  const note = { textContent: '就绪' }
  const stone = stoneDownload(link, note, async () => {
    if (!attempt++) throw Error('离线')
    return new ArrayBuffer(0)
  })
  const ready = () => new Promise((resolve) => setImmediate(resolve))
  stone.update(() => new Blob(['甲']))
  await ready()
  assert.match(note.textContent, /重试/)
  link.click()
  stone.update(() => new Blob(['乙']))
  await ready()
  assert.equal(count, 0)
  assert.equal(await (await fetch(link.href)).text(), '乙')
  URL.revokeObjectURL(link.href)
  stone.update(() => new Blob(['丙']))
  link.click()
  link.click()
  await ready()
  assert.equal(count, 1)
  assert.equal(await (await fetch(link.href)).text(), '丙')
  URL.revokeObjectURL(link.href)
  stone.update(() => new Blob(['丁']))
  link.click()
  stone.reset()
  await ready()
  assert.equal(count, 1)
  assert.equal(attempt, 2)
  assert.equal(note.textContent, '就绪')
})

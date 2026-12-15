import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Box3, Vector3, Texture, Raycaster, AnimationMixer, LoopOnce, Group, MeshStandardMaterial } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { addOpening } from './site.ts'
import { unpackGeometry } from '../../scripts/meshopt-glb.mjs'
import { readGlb } from '../../scripts/pack-glb.mjs'
import {
  height,
  width,
  pitch,
  count,
  pose,
  load,
  speed,
  shaft,
  initial,
  track,
  shoe,
  margin,
  canPass,
  distance,
} from './motion.ts'
globalThis.self = globalThis
const loader = new GLTFLoader()
loader.register(() => ({ name: 'SkipBrowserImages', loadTexture: () => Promise.resolve(new Texture()) }))
const ids = ['door', 'drive', 'guides', 'control']
const bytes = (id) => readFileSync(new URL(id + '.glb', import.meta.url))
const array = (b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)
async function parse(raw) {
  const data = await unpackGeometry(raw)
  const { gltf } = readGlb(data)
  assert.ok(gltf.images.every((im) => im.bufferView != null && !im.uri))
  const { scene, animations } = await loader.parseAsync(array(data), '')
  scene.updateMatrixWorld(true)
  scene.animations = animations
  return scene
}
const [root, ...components] = await Promise.all(ids.map((id) => parse(bytes(id))))
const find = (id) => root.getObjectByName(id)
const bounds = (o) => new Box3().setFromObject(o, true)
const near = (a, b, tol = 1e-5) => assert.ok(Math.abs(a - b) < tol, a + ' ≠ ' + b)

test('门洞两侧和顶部仅露出金属包边，墙体与饰面不侵入包边厚度', () => {
  const site = new Group(),
    cap = new MeshStandardMaterial()
  addOpening(site, new MeshStandardMaterial(), new MeshStandardMaterial(), cap)
  site.updateMatrixWorld(true)
  const check = (origin, direction, clear, thickness) => {
    const hits = new Raycaster(origin, direction).intersectObject(site)
    near(hits[0].distance, clear)
    assert.equal(hits[0].object.material, cap)
    const backing = hits.find((hit) => hit.object !== hits[0].object)
    assert.ok(backing, '包边外应有墙体或饰面')
    assert.ok(backing.distance >= clear + thickness - 1e-5)
  }
  for (const z of [-0.29, -0.151, -0.011]) {
    for (const s of [-1, 1]) {
      for (const y of [0.22, 1.53, height - 0.04])
        check(new Vector3(0, y, z), new Vector3(s, 0, 0), width / 2, 0.01)
      check(new Vector3(s * 1.12, 0, z), new Vector3(0, 1, 0), height, 0.026)
    }
  }
})

test('四份文件无退化面或反向面', () => {
  for (const root of [find('RollingDoor'), ...components]) {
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
  }
})

test('下载拆件复装后与整门一致，导轨内沿和门下净高以实物网格为准', () => {
  for (const [i, name] of ['Drive', 'Guides', 'Control'].entries()) {
    const original = find(name),
      copy = components[i].children[0]
    assert.equal(copy.name, name)
    assert.equal(copy.position.length(), 0)
    const a = bounds(original),
      b = bounds(copy).translate(original.position)
    near(a.min.distanceTo(b.min), 0)
    near(a.max.distanceTo(b.max), 0)
    assert.equal(original.children.length, copy.children.length)
  }
  near(bounds(find('Bottom')).min.y, initial)
  near(bounds(find('Guides')).min.y, 0)
  near(bounds(find('RightGuide')).min.x, width / 2)
  near(bounds(find('LeftGuide')).max.x, -width / 2)
  near(bounds(find('Brackets')).min.y, 2.834)
  near(bounds(find('Hood')).min.y, 2.965)
})
test('沿轴线检查轴套与减速机的贯通口、端盖和导轨内槽', () => {
  const ray = (name, x, y, z, dx, dy, dz) =>
    new Raycaster(new Vector3(x, y, z), new Vector3(dx, dy, dz)).intersectObject(find(name))[0]?.point
  near(ray('Drive', 1.51, shaft.y, shaft.z, 1, 0, 0).x, 1.7425)
  near(ray('Drive', 1.51, shaft.y + 0.06, shaft.z, 1, 0, 0).x, 1.56)
  assert.equal(ray('Brackets', -1.6, shaft.y, shaft.z, 1, 0, 0), undefined)
  for (const sign of [-1, 1]) {
    const name = sign > 0 ? 'RightGuide' : 'LeftGuide'
    near(ray(name, 0, 1, track, sign, 0, 0).x, sign * 1.476)
    for (const dz of [-1, 1]) {
      const hit = ray(name, sign * 1.44, 1, track, 0, 0, dz)
      near(hit.z, track + dz * 0.022)
    }
  }
})
test('每毫米核对卷绕的连续性、刚性节距、导轨与卷筒间距', () => {
  let previous
  for (let mm = 0; mm <= height * 1000; mm++) {
    const { pins, turn } = pose(mm / 1000)
    near(pins.at(-1).y, mm / 1000 + shoe)
    near(pins.at(-1).z, track)
    if (previous) assert.ok(turn > previous.turn)
    pins.forEach((p, j) => {
      if (previous) assert.ok(distance(previous.pins[j], p) < 0.0011)
      if (j) near(distance(p, pins[j - 1]), pitch, 1e-8)
      if (p.y <= 2.9) near(p.z, track)
      assert.ok(distance(p, shaft) >= shaft.r - 1e-7)
      assert.ok(p.y < 3.48 && p.z < 0.475 && p.z > 0.03)
    })
    previous = { pins, turn }
  }
})
test('卷层之间留出端锁厚度，帘片弦线避开支承环', () => {
  for (let cm = 0; cm <= height * 100; cm++) {
    const { pins } = pose(cm / 100)
    pins.slice(1).forEach((p, i) => {
      const a = pins[i]
      function toSegment(q) {
        const t = Math.max(
          0,
          Math.min(1, ((q.y - a.y) * (p.y - a.y) + (q.z - a.z) * (p.z - a.z)) / (pitch * pitch)),
        )
        return distance(q, { y: a.y + t * (p.y - a.y), z: a.z + t * (p.z - a.z) })
      }
      assert.ok(toSegment(shaft) > 0.117)
      for (let j = 0; j < pins.length; j++) if (j !== i && j !== i + 1) assert.ok(toSegment(pins[j]) > 0.015)
    })
  }
})
test('实载 Open 动画正反向定位，逐帧核对卷筒、铰点和密封条', () => {
  const door = find('RollingDoor').clone(),
    mixer = new AnimationMixer(door),
    clip = root.animations[0]
  assert.equal(clip.name, 'Open')
  near(clip.duration, 7)
  assert.equal(clip.tracks.length, 2 + 2 * count)
  const action = mixer.clipAction(clip).setLoop(LoopOnce, 1)
  action.clampWhenFinished = true
  const slats = Array.from({ length: count }, (_, i) => door.getObjectByName('Slat' + i))
  const anchor = door.getObjectByName('Anchor'),
    bottom = door.getObjectByName('Bottom')
  for (const cm of [...Array.from({ length: 281 }, (_, i) => i), 158, 0, 233, 280, 0]) {
    const h = cm / 100
    action.reset().play()
    mixer.setTime(h / speed)
    door.updateMatrixWorld(true)
    near(bounds(bottom).min.y, h)
    const { pins } = pose(h)
    near(distance(anchor.getWorldPosition(new Vector3()), pins[0]), 0)
    slats.forEach((slat, i) => {
      near(distance(slat.position, pins[i + 1]), 0)
      near(distance(new Vector3(0, pitch, 0).applyMatrix4(slat.matrixWorld), pins[i]), 0)
    })
  }
})
test('包装机柜齐平时不演示搬运，净高有余量才放行', () => {
  assert.ok(load.width < width)
  assert.equal(margin(initial), -740)
  assert.equal(margin(height), 480)
  assert.equal(canPass(2.31), false)
  assert.equal(canPass(load.height), false)
  assert.equal(canPass(2.33), true)
})

function probe(object, origin, direction) {
  return new Raycaster(new Vector3(...origin), new Vector3(...direction)).intersectObject(object)[0]?.point
}

test('两端滑块与衬条各留 2.5 mm，底部胶条贯通且贴合底梁', () => {
  const bottom = find('Bottom')
  for (const s of [-1, 1]) {
    const rail = find(s === 1 ? 'RightGuide' : 'LeftGuide')
    for (const d of [-1, 1]) {
      const x = s * 1.408
      const liner = probe(rail, [x, initial + 0.051, track], [0, 0, d])
      const end = probe(bottom, [x, initial + 0.051, track + d * 0.025], [0, 0, -d])
      near((liner.z - end.z) * d, 0.0025)
    }
    assert.equal(probe(bottom, [s * 1.5, initial + 0.009, track], [-s, 0, 0]), undefined)
    near(probe(bottom, [s * 1.5, initial + 0.001, track], [-s, 0, 0]).x, s * 1.398)
  }
  near(probe(bottom, [0, initial + 0.009, track], [0, 1, 0]).y, initial + 0.0155)
  const seal = bottom.children.find((o) => o.material?.name === 'EPDM')
  const beam = bottom.children.find((o) => o.material?.name === 'Graphite')
  near(bounds(seal).max.y, bounds(beam).min.y)
  near(probe(bottom, [0, initial - 0.01, track], [0, 1, 0]).y, initial)
})
test('控制盒和驱动拆件的接头留出线孔，整门的两路管线伸入接头', () => {
  const [motor, , control] = components
  for (const s of [-1, 1]) {
    const x = s * 0.043
    near(probe(control, [x, 0.214, 0.055], [0, -1, 0]).y, 0.1565)
    near(probe(control, [x + 0.009, 0.214, 0.055], [0, -1, 0]).y, 0.186)
    near(probe(find('Conduit'), [1.731 + x, 1.4, 0.055], [0, 1, 0]).y, 1.4665)
  }
  near(probe(motor, [0.208, -0.4, 0.053], [0, 1, 0]).y, -0.3285)
  near(probe(motor, [0.217, -0.4, 0.053], [0, 1, 0]).y, -0.364)
  near(probe(find('Conduit'), [1.79, 2.89, 0.306], [-1, 0, 0]).x, 1.7755, 0.0005)
})
test('罩壳 21 道通槽、护网后叶片与两侧地脚螺钉的凹槽', () => {
  const hood = find('Hood')
  for (let i = 0; i < 21; i++) {
    const x = 0.978 + i * 0.016
    assert.equal(probe(hood, [x - 0.003, shaft.y, 0.46], [0, 0, 1]), undefined)
    near(probe(hood, [x - 0.006, shaft.y, 0.46], [0, 0, 1]).z, 0.48)
  }
  const [motor, guides] = components
  const blade = probe(motor, [0.1, -0.54, 0.101], [0, 1, 0])
  assert.ok(blade.y > -0.47 && blade.y < -0.45)
  for (const s of [-1, 1]) {
    const at = (dx) => probe(guides, [s * 1.523 + dx, 0.06, 0.072], [0, -1, 0]).y
    near(at(0.007) - at(0), 0.0054)
  }
})

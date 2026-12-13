import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Box3, Raycaster, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { readGlb, writeGlb } from '../../scripts/pack-glb.mjs'
import { unpackGeometry } from '../../scripts/meshopt-glb.mjs'
import { rig, surround, travel } from './layout.ts'
import { yard } from './yard.ts'

// Node has no image decoder. Keep the actual geometry and node transforms.
const { gltf, binary } = readGlb(
  await unpackGeometry(readFileSync(new URL('service-barrier.glb', import.meta.url))),
)
for (const material of gltf.materials) {
  delete material.pbrMetallicRoughness.baseColorTexture
  delete material.normalTexture
}
const bytes = writeGlb(gltf, [binary], binary.length)
const { scene } = await new GLTFLoader().parseAsync(
  bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length),
  '',
)
const model = scene.getObjectByName('SERVICE_BARRIER')
const stretch = rig(model)
const part = (name) => model.getObjectByName(name)
const bounds = (obj) => new Box3().setFromObject(obj, true)
const near = (a, b) => assert.ok(Math.abs(a - b) < 0.01, a + ' vs ' + b)
const pos = (name, x = 0) =>
  part(name)
    .localToWorld(new Vector3(x / 1000, 0, 0))
    .multiplyScalar(1000)
function checkSize(width) {
  const box = bounds(model)
  near(box.min.y * 1000, 0)
  near(box.max.y * 1000, 1030)
  for (const s of ['min', 'max']) {
    const sign = s === 'min' ? -1 : 1
    near(box[s].x * 1000, (sign * width) / 2)
    near(box[s].z * 1000, sign * 230)
  }
}
test('检修围挡 · 下载件全展，四轮落地，两层扁钢三孔贯通', () => {
  checkSize(3000)
  for (const side of ['L', 'R']) {
    const base = part('BASE_' + side)
    for (const z of [-0.18, 0.18]) {
      const hit = new Raycaster(
        new Vector3(base.position.x + 0.006, -0.1, z),
        new Vector3(0, 1, 0),
      ).intersectObject(base, true)[0]
      near(hit.point.y * 1000, 0)
    }
  }
  for (const node of model.children.filter((node) => /^(UP|DOWN)_/.test(node.name))) {
    const blade = detached(node)
    const count = (x) =>
      new Raycaster(new Vector3(x, 0, 0.1), new Vector3(0, 0, -1)).intersectObject(blade, true).length
    for (const x of [-0.41, 0, 0.41]) {
      assert.equal(count(x), 0)
      assert.ok(count(x + 0.006) > 0)
    }
  }
})
test('检修围挡 · 271 档伸缩，铆轴对孔、右柱朝上、滑套与立柱同轴', () => {
  for (let width = 300; width <= 3000; width += 10) {
    stretch(width)
    model.updateMatrixWorld(true)
    checkSize(width)
    const { rise, pitch } = travel(width)
    assert.ok((pitch * rise) / 820 > 25)
    for (const s of ['L', 'R']) {
      const post = part('POST_' + s)
      const slide = pos('SLIDE_' + s)
      near(slide.x, pos(post.name).x)
      near(slide.y, 180 + rise)
      near(post.localToWorld(new Vector3(0, 1, 0)).y, 1)
      const top = pos('HIGH_' + (s === 'L' ? 0 : 5))
      near(Math.abs(top.x - slide.x), 41)
      near(top.y, slide.y)
    }
    for (let i = 0; i < 5; i++) {
      for (const name of ['UP', 'DOWN']) {
        for (const sign of [-1, 0, 1]) {
          const tip = pos(name + '_' + i, sign * 410)
          const high = name === 'UP' ? sign > 0 : sign < 0
          const anchor = pos(sign === 0 ? 'HUB_' + i : (high ? 'HIGH_' : 'LOW_') + (i + Number(sign > 0)))
          near(tip.x, anchor.x)
          near(tip.y, anchor.y)
          near(tip.z, name === 'UP' ? 3.5 : -3.5)
        }
      }
    }
  }
})

function hits(node, origin, direction) {
  const ray = new Raycaster(
    new Vector3(...origin).multiplyScalar(0.001),
    new Vector3(...direction).normalize(),
  )
  return ray.intersectObject(node, true)
}
function detached(source) {
  const node = source.clone()
  node.position.setScalar(0)
  node.rotation.set(0, 0, 0)
  node.updateMatrixWorld(true)
  return node
}
test('检修围挡 · 两端滑套导向口、夹耳和铰轴间隙', () => {
  const slide = detached(part('SLIDE_L'))
  const detachedPost = detached(part('POST_L'))
  for (let i = 0; i < 32; i++) {
    const a = (i * Math.PI) / 16
    const dir = [Math.cos(a), 0, Math.sin(a)]
    // Compare the actual post contour and the tightest cross section of the guide.
    const inside = hits(slide, [0, 16, 0], dir)[0].distance * 1000
    const outside =
      40 -
      hits(
        detachedPost,
        dir.map((v, k) => (k === 1 ? 900 : 40 * v)),
        dir.map((v) => -v),
      )[0].distance *
        1000
    assert.ok(inside > outside && inside - outside < 0.55)
  }
  for (const s of [-1, 1]) {
    for (const x of [0, 3.99]) assert.equal(hits(slide, [41 + x, 0, 25 * s], [0, 0, -s]).length, 0)
    near(hits(slide, [47, 0, 25 * s], [0, 0, -s])[0].distance * 1000, 13)
    near(hits(slide, [47, 0, 0], [0, 0, s])[0].distance * 1000, 8)
  }
  const box = bounds(slide)
  const top = 180 + travel(300).rise + box.max.y * 1000
  const bottom = 180 + travel(3000).rise + box.min.y * 1000
  assert.ok(1021.5 - top > 2)
  assert.ok(bottom - 749 > 3)
})

test('检修围挡 · 两只制动轮短销让开胎面，压块留隙，16 个安装孔对齐', () => {
  for (const side of ['L', 'R']) {
    const base = detached(part('BASE_' + side))
    const wheel = base.children.find((node) => node.name.startsWith('CASTER_FRONT'))
    const pedal = wheel.children.find((node) => node.name.startsWith('BRAKE'))
    for (const sign of [-1, 1]) {
      const pivot = hits(pedal, [6, 54, 180], [0, 0, sign])[0]
      assert.ok(pivot.distance * 1000 > 13)
      const tyre = hits(wheel, [6, 54, 180 + sign * 13], [0, 0, -sign])[0]
      near(Math.abs(tyre.point.z * 1000 - 180), 11)
    }
    // The support plane tangent to the 30 mm tyre separates it from the shoe,
    // the bridge and the pedal. The two side arms stay outside the 22 mm tread.
    const v = new Vector3()
    let clearance = Infinity
    pedal.traverse((node) => {
      if (!node.isMesh) return
      const { position } = node.geometry.attributes
      const idx = node.geometry.index
      for (let i = 0; i < idx.count; i += 3) {
        let lo = Infinity,
          hi = -Infinity,
          support = Infinity
        for (let j = i; j < i + 3; j++) {
          v.fromBufferAttribute(position, idx.getX(j)).applyMatrix4(node.matrixWorld).multiplyScalar(1000)
          lo = Math.min(lo, v.z)
          hi = Math.max(hi, v.z)
          support = Math.min(support, (v.x - 6) * Math.sin(0.46) + (v.y - 30) * Math.cos(0.46) - 30)
        }
        if (lo <= 191 && hi >= 169) clearance = Math.min(clearance, support)
      }
    })
    assert.ok(clearance > 0.35 && clearance < 0.5, '压块间隙 ' + clearance)
    for (const x of [-31, 31])
      for (const end of [-180, 180])
        for (const dz of [-24, 24]) {
          const z = end + dz
          near(hits(base, [x, 115, z], [0, -1, 0])[0].point.y * 1000, 93.5)
          near(hits(base, [x, 60, z], [0, 1, 0])[0].point.y * 1000, 75.775)
          assert.ok(Math.abs(hits(base, [x, 85, z], [1, 0, 0])[0].distance * 1000 - 3.33) < 0.1)
        }
  }
})
test('检修围挡 · 围井 141 档，实测四个转角、八只支脚和路缘内沿', () => {
  const site = yard(model, null)
  const kerb = bounds(site.group.getObjectByName('CURB_2')).min.z * 1000
  near(kerb, 2700)
  const feet = site.corners.map(({ panel }) =>
    ['L', 'R'].map((side) => panel.getObjectByName('BASE_' + side)),
  )
  const origin = bounds(detached(feet[0][0]))
  for (let outer = 2000; outer <= 3400; outer += 10) {
    site.update(outer)
    site.group.updateMatrixWorld(true)
    const boxes = feet.map((pair) => pair.map((foot) => origin.clone().applyMatrix4(foot.matrixWorld)))
    const limit = new Box3()
    for (let i = 0; i < 4; i++) {
      const [start, end] = boxes[i]
      limit.union(start).union(end)
      const next = boxes[(i + 1) % 4][0]
      const separation = Math.max(
        ...['x', 'z'].map((k) => Math.max(end.min[k] - next.max[k], next.min[k] - end.max[k])),
      )
      near(separation * 1000, 10)
      const a = feet[i][1].getWorldPosition(new Vector3())
      const b = feet[(i + 1) % 4][0].getWorldPosition(new Vector3())
      near(a.distanceTo(b) * 1000, 280)
      const ribbon = site.corners[i].ribbon
      for (const post of [a, b]) {
        const p = ribbon.worldToLocal(post)
        near(p.x * 1000, 0)
        near(p.z * 1000, post === a ? 0 : -280)
      }
    }
    near((limit.max.x - limit.min.x) * 1000, outer)
    near((limit.max.z - limit.min.z) * 1000, outer)
    near(kerb - limit.max.z * 1000, surround(outer).clear)
    near((boxes[0][1].max.x - boxes[0][0].min.x) * 1000, surround(outer).width)
  }
  // Actual end-pad and rail faces are narrower here than the mounting plates.
  const [a, b] = [feet[0][1], feet[1][0]]
  const r = a.getWorldPosition(new Vector3()).x * 1000
  const from = [r, 106, r - 240]
  const gap = hits(a, from, [0, 0, 1])[0].distance + hits(b, from, [0, 0, -1])[0].distance
  near(gap * 1000, 26)
  const strap = detached(site.corners[0].ribbon)
  for (const y of [416, 620])
    for (const z of [0, -140, -280]) {
      assert.equal(hits(strap, [0, y - 40, z], [0, 1, 0]).length, 0)
      for (const side of [-1, 1]) near(hits(strap, [0, y, z], [side, 0, 0])[0].distance * 1000, 16.2)
    }
})

test('检修围挡 · 三个标注沿总览视线命中左上夹耳轴、中央铆轴、右前刹车', () => {
  const eye = new Vector3(0.38, 0.32, 1).normalize()
  for (const width of [1050, 1650, 2250, 3000]) {
    stretch(width)
    model.updateMatrixWorld(true)
    const { post, rise } = travel(width)
    for (const [x, y, z, target] of [
      [-post + 41, 180 + rise, 16, 'HIGH_0'],
      [0, 180 + rise / 2, 11, 'HUB_2'],
      [post + 30, 67.8, 180, 'BRAKE'],
    ]) {
      const origin = new Vector3(x, y, z).addScaledVector(eye, 4000)
      const hit = hits(model, origin.toArray(), eye.clone().negate().toArray())[0]
      let node = hit.object
      while (node && !node.name.startsWith(target)) node = node.parent
      assert.ok(node, width + ' ' + target)
    }
  }
})

test('检修围挡 · 两端下轴螺栓穿过固定套和立柱的同心孔', () => {
  for (const side of ['L', 'R']) {
    const post = detached(part('POST_' + side))
    const bolt = post.children.find((node) => node.name.startsWith('LOWER_BOLT'))
    near(bolt.position.y * 1000, 180)
    post.remove(bolt)
    for (const sign of [-1, 1]) {
      for (const x of [0, 3.17]) assert.equal(hits(post, [x, 180, 40 * sign], [0, 0, -sign]).length, 0)
      for (const z of [-18, 0, 18]) near(hits(post, [0, 180, z], [sign, 0, 0])[0].distance * 1000, 3.52)
      near(hits(post, [5, 180, 40 * sign], [0, 0, -sign])[0].distance * 1000, 19.55)
    }
    bolt.updateMatrixWorld(true)
    for (const z of [-20, 0, 20]) near(hits(bolt, [10, 180, z], [-1, 0, 0])[0].distance * 1000, 6.83)
  }
})

test('检修围挡 · 四轮各自按支脚行程滚动，271 档胎面均贴地', () => {
  const wheels = []
  model.traverse((node) => {
    if (node.name.startsWith('WHEEL')) wheels.push(node)
  })
  assert.equal(wheels.length, 4)
  stretch(3000)
  const start = wheels.map((w) => w.getWorldPosition(new Vector3()))
  for (let width = 3000; width >= 300; width -= 10) {
    stretch(width)
    model.updateMatrixWorld(true)
    wheels.forEach((wheel, i) => {
      const hub = wheel.getWorldPosition(new Vector3())
      near((hub.x - start[i].x) * 1000 + wheel.rotation.z * 30, 0)
      near(hub.y * 1000, 30)
      near((hub.z - start[i].z) * 1000, 0)
      near(bounds(wheel).min.y * 1000, 0)
    })
  }
})

test('检修围挡 · 井盖两侧起吊槽和周边环缝低于盖面', () => {
  const site = yard(model, null)
  site.update(2600)
  site.group.updateMatrixWorld(true)
  const height = (x) => hits(site.group, [x, 100, 0], [0, -1, 0])[0].point.y * 1000
  near(height(0), 9.25)
  for (const sign of [-1, 1]) {
    near(height(sign * 303), 2)
    near(height(sign * 420), 2)
    near(height(sign * 434), 9.25)
  }
})

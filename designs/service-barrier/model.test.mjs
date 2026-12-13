import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Box3, Raycaster, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { readGlb, writeGlb } from '../../scripts/pack-glb.mjs'
import { unpackGeometry } from '../../scripts/meshopt-glb.mjs'
import { rig, surround, travel } from './layout.ts'

// Node has no image decoder. Keep the actual geometry and node transforms.
const { gltf, binary } = readGlb(
  await unpackGeometry(readFileSync(new URL('service-barrier.glb', import.meta.url))),
)
for (const material of gltf.materials) delete material.pbrMetallicRoughness.baseColorTexture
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
  for (const name of ['UP_0', 'DOWN_4']) {
    const blade = part(name).clone()
    blade.position.setScalar(0)
    blade.rotation.set(0, 0, 0)
    blade.updateMatrixWorld()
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
    if (width % 100 === 0) checkSize(width)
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
          const high = (name === 'UP') === sign > 0
          const anchor = pos(sign === 0 ? 'HUB_' + i : (high ? 'HIGH_' : 'LOW_') + (i + Number(sign > 0)))
          near(tip.x, anchor.x)
          near(tip.y, anchor.y)
          near(tip.z, name === 'UP' ? 3.5 : -3.5)
        }
      }
    }
  }
})
test('检修围挡 · 141 档围井，支脚距转角邻脚 10 mm，按模型外沿复测净宽', () => {
  const left = bounds(part('BASE_L')).translate(part('BASE_L').position.clone().negate())
  const right = bounds(part('BASE_R')).translate(part('BASE_R').position.clone().negate())
  for (let outer = 2000; outer <= 3400; outer += 10) {
    const { width, radius, clear } = surround(outer)
    stretch(width)
    const end = radius + right.max.z * 1000
    near(end * 2, outer)
    near(2700 - end, clear)
    near(pos('BASE_R').x - pos('BASE_L').x + (right.max.x - left.min.x) * 1000, width)
    near(radius * 2 - (width - 80) + left.min.x * 1000 - right.max.z * 1000, 10)
  }
})

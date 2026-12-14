import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Box3, Vector3, Texture, Raycaster } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { unpackGeometry } from '../../scripts/meshopt-glb.mjs'
import { readGlb } from '../../scripts/pack-glb.mjs'
import {
  floor,
  water,
  outlet,
  range,
  spacing,
  ports,
  point,
  path,
  lift,
  maxHeight,
  minHeight,
  normalHeight,
} from './layout.ts'
globalThis.self = globalThis
const loader = new GLTFLoader()
loader.register(() => ({ name: 'SkipBrowserImages', loadTexture: () => Promise.resolve(new Texture()) }))
const ids = ['fountain', 'basin', 'nozzle', 'light']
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

test('四份文件无退化面或反向面，均以安装面为零点', () => {
  for (const root of [find('Fountain'), ...components]) {
    near(bounds(root).min.y, 0)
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
test('池沿、溢流口和回水格栅与铺装和预设水位一致', () => {
  const pool = bounds(find('Basin'))
  near(pool.max.y, 0.497)
  near(pool.max.x, 4.432)
  near(pool.max.z, 1.933)
  near(bounds(find('Surface')).max.y, water)
  const down = (x, z) => new Raycaster(new Vector3(x, 1, z), new Vector3(0, -1, 0))
  near(down(0, -1.514).intersectObject(find('Overflow'))[0].point.y, water)
  near(down(3, 1.25).intersectObject(find('Collector'))[0].point.y, floor + 0.0185)
  near(down(3.0075, 1.25).intersectObject(find('Basin'))[0].point.y, floor - 0.01)
  near(down(3, 0.82).intersectObject(find('Basin'))[0].point.y, floor - 0.016)
  near(down(3.12, 0.82).intersectObject(find('Basin'))[0].point.y, floor)
})
test('拆件原位复装、支架高度和灯环内孔通过检查', () => {
  const [pool, nozzle, light] = components
  const check = (obj, detached, offset) => {
    const a = bounds(obj),
      b = bounds(detached).translate(offset)
    for (const key of ['min', 'max']) near(a[key].distanceTo(b[key]), 0)
  }
  check(find('Basin'), pool, new Vector3())
  for (const i of range) {
    const [head, ring, supports] = find('Jet' + (i + 2)).children
    check(head, nozzle, new Vector3(i * spacing, floor, 0))
    check(ring, light, new Vector3(i * spacing, floor + 0.092, 0))
    near(bounds(supports).max.y, bounds(ring).min.y)
    near(bounds(head).min.y, floor)
  }
  const ray = new Raycaster(new Vector3(0, 0.04, 0), new Vector3(1, 0, 0))
  near(ray.intersectObject(light)[0].distance, 0.056)
  const neck = new Raycaster(new Vector3(0.1, 0.132, 0), new Vector3(-1, 0, 0))
  near(neck.intersectObject(nozzle)[0].distance, 0.061)
})
test('16 个喷孔与水束起点对齐，中心贯通，静态高度与预览一致', () => {
  assert.equal(ports.length, 16)
  const nozzle = components[1]
  for (const p of ports) {
    const [x, y, z] = point(0, p, normalHeight, 0)
    near(y, outlet)
    const axis = new Vector3(p.dx, 1, p.dz).normalize()
    const at = new Vector3(x, y - floor, z)
    const side = new Vector3(1, -p.dx, 0).normalize()
    const hit = (offset) =>
      new Raycaster(
        at.clone().addScaledVector(axis, 0.04).addScaledVector(side, offset),
        axis.clone().negate(),
        0,
        0.061,
      ).intersectObject(nozzle)
    assert.equal(hit(0).length, 0)
    near(hit(p.radius + 0.0009)[0].distance, 0.04, 0.00008)
  }
  for (const i of range) near(bounds(find('Spray' + (i + 2))).max.y, water + lift(i, normalHeight))
})
test('所有高度档位的五组喷流均落在池内，顶点符合高度读数', () => {
  for (let step = Math.round(minHeight * 10); step <= Math.round(maxHeight * 10); step++) {
    const h = step / 10
    for (const i of range)
      for (const p of ports) {
        const { speed, duration } = path(i, p, h)
        near(point(i, p, h, speed / 9.81 / duration)[1], water + lift(i, h) * p.scale)
        near(point(i, p, h, 1)[1], water)
        for (let j = 0; j <= 100; j++) {
          const [x, y, z] = point(i, p, h, j / 100)
          assert.ok(Math.abs(x) < 4 - 0.25 && Math.abs(z) < 1.5 - 0.25 && y >= water - 1e-6)
        }
      }
  }
})

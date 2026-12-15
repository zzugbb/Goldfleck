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
  launchHistory,
  frequency,
  samples,
  landingRadius,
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
  near(down(3.0975, 1.25).intersectObject(find('Basin'))[0].point.y, floor - 0.01)
  near(down(3, 0.82).intersectObject(find('Basin'))[0].point.y, floor - 0.016)
  near(down(3.12, 0.82).intersectObject(find('Basin'))[0].point.y, floor)
})
test('五组供水口和两个排水口贯穿铺装与池底，接口没有封底', () => {
  const pool = components[0]
  for (const [x, z, r] of [
    ...range.map((i) => [i * spacing, 0, 0.032]),
    [3, 1.25, 0.039],
    [0, -1.626, 0.039],
  ]) {
    const ray = new Raycaster(new Vector3(x + 0.0075, -0.1, z), new Vector3(0, 1, 0), 0, z < 0 ? 0.49 : 1)
    assert.equal(ray.intersectObject(pool).length, 0)
    const down = new Raycaster(new Vector3(x + 0.0075, z < 0 ? 0.39 : 1, z), new Vector3(0, -1, 0))
    assert.equal(down.intersectObject(pool).length, 0)
    const bore = new Raycaster(new Vector3(x, 0.055, z), new Vector3(1, 0, 0))
    near(bore.intersectObject(pool)[0].distance, r)
  }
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
        assert.ok((duration + 0.34) * frequency < samples - 1)
        if (p !== ports[0]) {
          const [x, , z] = point(i, p, h, 1)
          near(Math.hypot(x - i * spacing, z), landingRadius(i, p, h))
          near(landingRadius(i, p, h, 0), Math.hypot(p.x, p.z))
        }
        for (let j = 0; j <= 100; j++) {
          const [x, y, z] = point(i, p, h, j / 100)
          assert.ok(Math.abs(x) < 4 - 0.25 && Math.abs(z) < 1.5 - 0.25 && y >= water - 1e-6)
        }
      }
  }
})

test('变高和停喷保留飞行中水滴的发射条件，静态模式立即切换', () => {
  const history = launchHistory()
  history.advance(0.1, maxHeight, 1)
  history.advance(0.2, minHeight, 0)
  const pair = (age) => Array.from(history.values.slice(age * 2, age * 2 + 2))
  near(pair(0)[0], minHeight)
  assert.equal(pair(0)[1], 0)
  near(pair(14)[0], maxHeight)
  near(pair(21)[0], normalHeight)
  assert.equal(pair(21)[1], 1)
  history.reset(minHeight, 0)
  near(pair(samples - 1)[0], minHeight)
  assert.equal(pair(samples - 1)[1], 0)
})

test('溢流与回水拆件包含接管和法兰，隐藏其他节点后仍直通底面', () => {
  for (const model of [root, components[0]]) {
    for (const [name, x, z, y] of [
      ['Overflow', 0, -1.626, 0.315],
      ['Collector', 3, 1.25, floor - 0.01],
    ]) {
      const fitting = model.getObjectByName(name)
      near(bounds(fitting).min.y, 0)
      const bore = new Raycaster(new Vector3(x, 0.04, z), new Vector3(1, 0, 0))
      near(bore.intersectObject(fitting)[0].distance, 0.039)
      const flange = new Raycaster(new Vector3(x + 0.0525, y + 0.009, z), new Vector3(0, -1, 0))
      near(flange.intersectObject(fitting)[0].point.y, y + 0.004)
    }
  }
})
test('盖板五颗内六角螺钉位于壳体密封圈上方，喷嘴下端与套座整圈贴合', () => {
  const nozzle = components[1],
    cap = outlet - floor - 0.018
  const down = (x, z) =>
    new Raycaster(new Vector3(x, cap + 0.025, z), new Vector3(0, -1, 0)).intersectObject(nozzle)
  for (let i = 0; i < 5; i++) {
    const a = (2 * Math.PI * i) / 5,
      x = 0.0655 * Math.cos(a),
      z = 0.0655 * Math.sin(a)
    const hits = down(x, z)
    near(hits[0].point.y, cap + 0.0006)
    near(down(x + 0.0028, z)[0].point.y, cap + 0.002)
    assert.ok(hits.some((h) => Math.abs(h.point.y - (cap - 0.01)) < 1e-5))
    for (const p of ports) assert.ok(Math.hypot(x - p.x, z - p.z) > p.radius + 0.003 + 0.0042)
  }
  for (const p of ports) {
    const x = p.x - 0.015 * p.dx,
      z = p.z - 0.015 * p.dz
    for (let j = 0; j < 8; j++) {
      const a = (Math.PI * j) / 4
      const start = new Vector3(
        x + (p.radius + 0.0008) * Math.cos(a),
        cap + 0.002,
        z + (p.radius + 0.0008) * Math.sin(a),
      )
      const hit = new Raycaster(start, new Vector3(0, 1, 0)).intersectObject(nozzle)[0]
      near(hit.point.y, cap + 0.003)
    }
  }
})

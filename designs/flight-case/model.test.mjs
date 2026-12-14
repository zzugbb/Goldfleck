import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Box3, Raycaster, Texture, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { unpackGeometry } from '../../scripts/meshopt-glb.mjs'
import {
  cases,
  deck,
  pivotZ,
  trayY,
  seat,
  pocket,
  pose,
  stayAngles,
  armLength,
  rad,
  envelope,
  pan,
  packing,
  loading,
} from './layout.ts'
globalThis.self = globalThis
const loader = new GLTFLoader()
loader.register(() => ({ name: 'NoImages', loadTexture: () => Promise.resolve(new Texture()) }))
async function load(file) {
  const buf = await unpackGeometry(readFileSync(new URL(file + '.glb', import.meta.url)))
  const { scene } = await loader.parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), '')
  scene.updateMatrixWorld(true)
  return scene
}

const full = await load('station')
const cart = await load('../service-cart/service-cart')
const chassis = await load('../workbench/chassis')
chassis.rotation.y = Math.PI / 2
const models = await Promise.all(['large', 'small', 'table', 'carrier', 'handle'].map(load))
const [large, small, table, carrier, handle] = models
const find = (name) => full.getObjectByName(name)
const mm = (x) => 1000 * x
const near = (a, b, eps = 0.001) => assert.ok(Math.abs(a - b) < eps, a + ' vs ' + b)
const box = (obj) => new Box3().setFromObject(obj, true)
const ray = (obj, origin, direction, limit = 3000) =>
  new Raycaster(
    new Vector3(...origin).multiplyScalar(0.001),
    new Vector3(...direction),
    0,
    limit * 0.001,
  ).intersectObject(obj, true)[0]

test('六份米制下载件的外廓、基准面和装配位置一致', () => {
  const dims = [
    [3800, 1100, 1255],
    [964, 794, 475],
    [754, 794, 365],
    [3800, 1100, 780],
    [760, 580, 146.5],
    [178.96, 24.4, 124.96],
  ]
  ;[full, ...models].forEach((o, i) => {
    const [width, depth, height] = dims[i]
    assert.deepEqual(envelope(o), { width, depth, height })
    if (o !== handle) near(mm(box(o).min.y), 0)
  })
  for (const [i, name] of ['LARGE', 'SMALL', 'STAGING', 'CARRIER'].entries()) {
    const n = find(name)
    assert.deepEqual(envelope(n), envelope(models[i]))
    const pos = n.getWorldPosition(new Vector3())
    near(mm(pos.y), i === 2 ? 0 : deck + (i === 3 ? trayY : 0))
    near(mm(pos.x), i === 2 ? 0 : cases[i % 3].x)
    near(pos.z, 0)
  }
})

test('六只台脚及两箱各四个底脚落在实际支承面上', () => {
  for (const s of [-1, 1]) {
    for (const x of [-1740, 0, 1740]) near(mm(ray(table, [x, -20, 462 * s], [0, 1, 0]).point.y), 0)
    for (const [i, obj] of [large, small].entries())
      for (const a of [-1, 1]) {
        const x = a * (cases[i].width / 2 - 73) + 16
        near(mm(ray(obj, [x, -15, 312 * s], [0, 1, 0]).point.y), 0)
        near(mm(ray(table, [x + cases[i].x, 850, 312 * s], [0, -1, 0]).point.y), deck)
      }
  }
})

test('独立提手的安装面、凹盘深度和四个侧板开口相符', () => {
  near(mm(box(handle).min.z), -18.5)
  near(mm(ray(handle, [85, 16, -35], [0, 0, 1]).point.z), 0)
  for (const [i, o] of [large, small].entries()) {
    const grips = o
      .getObjectsByProperty('isObject3D', true)
      .filter((n) => n.name.startsWith('RECESSED_HANDLE'))
    assert.equal(grips.length, 2)
    for (const g of grips) {
      near(mm(Math.abs(g.position.x)), cases[i].width / 2)
      near(mm(g.position.y), cases[i].seam / 2)
      near(g.getWorldDirection(new Vector3()).x, Math.sign(g.position.x))
      const hit = ray(
        o,
        [Math.sign(g.position.x) * (cases[i].width / 2 + 20), cases[i].seam / 2, 0],
        [-Math.sign(g.position.x), 0, 0],
      )
      near(mm(hit.distance), 36)
    }
  }
})

test('蝶翼、锁钩和上盖按顺序动作，左右两片活动铰链始终同轴', () => {
  for (const [i, asset] of [large, small].entries()) {
    const body = asset.clone()
    const lid = body.getObjectByName('LID_' + i)
    near(mm(lid.position.y), cases[i].seam)
    near(mm(lid.position.z), pivotZ)
    const all = body.getObjectsByProperty('isObject3D', true)
    const pieces = (prefix) =>
      all.filter((n) => n.name.startsWith(prefix)).sort((a, b) => a.position.x - b.position.x)
    const fixed = pieces('PIN_BLOCK'),
      moving = pieces('HINGE_LEAF')
    for (const prefix of ['HOOK_', 'WING_', 'PIN_BLOCK', 'HINGE_LEAF', 'KEEPER', 'LATCH_'])
      assert.equal(pieces(prefix).length, 2)
    for (let t = 0; t <= 100; t++) {
      const p = pose(t)
      if (t <= 9) assert.equal(p.rise, 0)
      if (t <= 14) assert.equal(p.swing, 0)
      if (t <= 24) assert.equal(p.angle, 0)
      if (p.angle > 0) {
        near(p.turn, Math.PI / 2)
        near(p.rise, 12)
        near(p.swing, rad(54))
      }
      lid.rotation.x = -rad(p.angle)
      body.updateMatrixWorld(true)
      for (const k of [0, 1])
        near(
          moving[k].getWorldPosition(new Vector3()).distanceTo(fixed[k].getWorldPosition(new Vector3())),
          0,
          1e-7,
        )
    }
    near(pose(100).angle, 102)
  }
})

test('实际槽壁、承托层、内托口与左右取放边界', () => {
  for (const s of [-1, 1]) {
    near(mm(ray(carrier, [0, 90, 0], [s, 0, 0]).distance), pocket.width / 2)
    near(mm(ray(carrier, [0, 90, 0], [0, 0, s]).distance), 274.3)
    near(mm(ray(carrier, [100, 90, 0], [0, 0, s]).distance), pocket.depth / 2)
  }
  near(mm(ray(carrier, [0, 200, 0], [0, -1, 0]).point.y), seat)
  near(mm(ray(carrier, [355, 200, 0], [0, -1, 0]).point.y), 146)
  const size = envelope(chassis)
  assert.deepEqual(size, { width: 640, depth: 450.4, height: 91.05 })
  near(mm(box(chassis).min.y), 0)
  for (let x = -32; x <= 32; x++) {
    const valid = Math.abs(x) <= 8
    for (let p = 0; p <= 100; p++) {
      const r = packing(size, x, p)
      assert.equal(r.ok, valid)
      near(r.left, 8 + x)
      near(r.right, 8 - x)
      near(r.front, 8.8)
      near(r.lift, Math.max(valid ? 0 : 108, 240 * (1 - p / 100)))
      assert.equal(r.blocked, !valid && p >= 55)
    }
  }
})

test('上盘卷边双向实测与三件货物的两组朝向保持一致', () => {
  const rim = pan(cart)
  near(rim.width, 992.9)
  near(rim.depth, 692.9)
  near(rim.lip, 40)
  for (const axis of ['x', 'z'])
    for (const s of [-1, 1]) {
      const sheet = cart.getObjectByName('UPPER_TRAY').children.find((n) => n.name.startsWith('Pressed_tray'))
      const origin = rim.center.toArray().map(mm)
      origin[1] += 36
      const dir = new Vector3()
      dir[axis] = s
      near(mm(ray(sheet, origin, dir.toArray()).distance) * 2, axis === 'x' ? rim.width : rim.depth, 0.051)
    }
  for (const [i, o] of [large, small, carrier].entries())
    for (const rotated of [false, true]) {
      const projected = o.clone()
      projected.rotation.y = rotated ? Math.PI / 2 : 0
      const expected = envelope(projected)
      for (let p = 0; p <= 100; p++) {
        const r = loading(rim, envelope(o), rotated, p)
        near(r.size.width, expected.width)
        near(r.size.depth, expected.depth)
        near(2 * r.front, (rotated ? [-271.1, -61.1, -67.1] : [-101.1, -101.1, 112.9])[i])
        assert.equal(r.ok, i === 2 && !rotated)
        near(r.lift, Math.max(r.ok ? 0 : 41, 180 * (1 - p / 100)))
      }
    }
})

test('导出几何均有有限坐标、法线和非零面积，重复实例共享几何', () => {
  const seen = new Set(),
    a = new Vector3(),
    b = new Vector3(),
    c = new Vector3()
  let count = 0
  for (const o of [full, ...models])
    o.traverse((n) => {
      if (!n.isMesh) return
      count++
      const g = n.geometry
      if (seen.has(g)) return
      seen.add(g)
      const { position, normal } = g.attributes
      assert.equal(position.count, normal.count)
      for (let i = 0; i < position.count; i++) near(a.fromBufferAttribute(normal, i).length(), 1)
      const vertex = (i) => (g.index ? g.index.getX(i) : i)
      for (let j = 0; j < (g.index?.count ?? position.count); j += 3) {
        a.fromBufferAttribute(position, vertex(j))
        b.fromBufferAttribute(position, vertex(j + 1)).sub(a)
        c.fromBufferAttribute(position, vertex(j + 2)).sub(a)
        assert.ok(b.cross(c).lengthSq() > 0)
      }
    })
  assert.ok(count > seen.size)
})

test('两箱四副折叠撑杆的中销对齐，完全展开时两臂共线', () => {
  for (const [i, model] of [large, small].entries()) {
    const g = model.clone()
    const lid = g.getObjectByName('LID_' + i)
    for (const s of ['L', 'R']) {
      const lower = g.getObjectByName('STAY_BASE_' + i + '_' + s)
      const upper = g.getObjectByName('STAY_TOP_' + i + '_' + s)
      const joint = (arm, x) => arm.localToWorld(new Vector3(x, armLength, 0).multiplyScalar(0.001))
      const offset = (arm) => arm.getWorldPosition(new Vector3())
      lid.rotation.x = 0
      near(mm(joint(lower, 2).distanceTo(joint(upper, -2))), 0)
      for (let step = 0; step <= 400; step++) {
        const { angle } = pose(step / 4)
        const r = stayAngles(angle)
        lid.rotation.x = -rad(angle)
        lower.rotation.x = r.lower
        upper.rotation.x = r.upper
        const elbow = joint(lower, 2)
        near(mm(elbow.distanceTo(joint(upper, -2))), 0)
        const from = offset(lower),
          to = offset(upper)
        const span = mm(Math.hypot(to.y - from.y, to.z - from.z))
        if (step === 400) near(span, 2 * armLength)
        else assert.ok(span < 2 * armLength)
        assert.ok(Math.abs(mm(elbow.x)) > cases[i].width / 2 - 27)
      }
    }
  }
})

test('合盖后四块定位垫对准机箱平面，避开扳手与侧边紧固件', () => {
  const pads = large.getObjectByName('LID_CUSHIONS')
  const y = seat + trayY
  const server = chassis.clone()
  server.position.y = y / 1000
  server.updateMatrixWorld(true)
  for (const a of [-1, 1])
    for (const b of [-1, 1]) {
      const x = a * 164,
        z = b * 130
      const face = ray(pads, [x, y, z], [0, 1, 0])
      const top = ray(server, [x, 400, z], [0, -1, 0])
      near(mm(face.point.y - top.point.y), 0.5)
    }
  for (const [x, z] of [
    [160, 0],
    [-220, 198],
    [226, -198],
  ]) {
    const hit = ray(large.getObjectByName('LID_0'), [x, y, z], [0, 1, 0])
    assert.ok(mm(hit.point.y) > y + envelope(server).height)
  }
})

test('橡胶脚垫的螺栓头沉入脚底，实际接触面保留环形胶垫', () => {
  for (const [i, obj] of [large, small].entries())
    for (const a of [-1, 1])
      for (const b of [-1, 1]) {
        const x = a * (cases[i].width / 2 - 73),
          z = b * 312
        const bolt = ray(obj, [x, -10, z], [0, 1, 0])
        const foot = ray(obj, [x + 16, -10, z], [0, 1, 0])
        near(mm(bolt.point.y), 8)
        near(mm(foot.point.y), 0)
        assert.equal(foot.object.material.name, 'Graphite rubber')
      }
})

test('从斜向看两箱所有棱边和箱口转角，最外层均有铝型材覆盖', () => {
  for (const [i, model] of [large, small].entries()) {
    const { width, height, seam } = cases[i]
    const expectMetal = (start, dir) => {
      const hit = ray(model, start, new Vector3(...dir).normalize().toArray(), 20)
      assert.equal(hit?.object.material.name, 'Satin aluminium', start.join(','))
    }
    for (const s of [-1, 1]) {
      for (const [y, t] of [
        [height - 12, 1],
        [18, -1],
      ]) {
        expectMetal([0, y + t * 10, s * 395], [0, -t, -s])
        expectMetal([s * (width / 2 + 10), y + t * 10, 0], [-s, -t, 0])
      }
      for (const a of [-1, 1]) {
        for (const y of [seam / 2, seam - 16, seam + 16, seam + 37])
          expectMetal([s * (width / 2 + 10), y, a * 395], [-s, 0, -a])
      }
    }
  }
})

test('四把锁的双钩均落在销轴顶面，提起后留出外翻间隙', () => {
  for (const [i, model] of [large, small].entries()) {
    const lid = model.getObjectByName('LID_' + i)
    for (const side of ['L', 'R']) {
      const hook = model.getObjectByName('HOOK_' + i + '_' + side)
      const p = hook.getWorldPosition(new Vector3()).multiplyScalar(1000)
      for (const x of [p.x - 15, p.x + 15]) {
        const y = mm(ray(lid, [x, cases[i].seam + 32, p.z], [0, -1, 0]).point.y)
        const bearing = ray(hook, [x, y - 2, p.z], [0, 1, 0])
        near(mm(bearing.point.y), y)
        const lip = ray(hook, [x, p.y + 75, p.z - 7], [0, 1, 0])
        assert.ok(mm(lip.point.y) < y && mm(lip.point.y) + pose(14).rise > y)
      }
    }
  }
})

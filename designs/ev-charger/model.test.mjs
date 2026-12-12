import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { Box3, Vector3, Raycaster } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { parked, pose, contacts, readings, length, gland, dock, socket, vehicle } from './layout.ts'
import { parking } from './parking.ts'
import { cableGeometry } from './cable.ts'

const file = await readFile(new URL('./ev-charger.glb', import.meta.url))
const { scene } = await new GLTFLoader()
  .setMeshoptDecoder(MeshoptDecoder)
  .parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength), '')
scene.scale.setScalar(1000)
scene.updateMatrixWorld(true)
const part = (name) => scene.getObjectByName(name)
function near(actual, expected, tolerance = 0.01) {
  assert.ok(Math.abs(actual - expected) <= tolerance, actual + ' vs ' + expected)
}
function hit(node, from, dir) {
  const h = new Raycaster(new Vector3(...from), new Vector3(...dir)).intersectObject(node, true)[0]
  assert.ok(h, node.name + ' at ' + from)
  return h.point
}
test('充电桩 · 米制底座落地，四角螺柱与检修盖、挂座位置一致', () => {
  assert.equal(part('EV_CHARGER').children.length, 10)
  const base = part('BASE'),
    b = new Box3().setFromObject(base, true)
  near(b.min.y, 0)
  near(b.max.x - b.min.x, 300)
  near(b.max.z - b.min.z, 246)
  for (const x of [-1, 1])
    for (const y of [-1, 1]) {
      near(hit(base, [115 * x, 100, 91 * y], [0, -1, 0]).y, 36.5)
      near(hit(part('HOLSTER'), [dock.x + 30 * x, dock.y + 30 * y, 300], [0, 0, -1]).z, 257.48, 0.05)
      near(hit(part('SERVICE'), [41 * x, 434 + y * 257, -100], [0, 0, 1]).z, -62.48, 0.05)
    }
  near(hit(part('HOLSTER'), [87, 1275, 400], [0, 0, -1]).z, 250.5)
  near(hit(part('HOLSTER'), [121, 1275, 400], [0, 0, -1]).z, 286)
  near(hit(part('GLAND'), [-140, 940, 162], [0, 1, 0]).y, 1018.5)
})
test('充电桩 · 七孔端面有孔深，平边向上，枪头进入挂座 34.5 mm', () => {
  const head = part('PLUG')
  const b = new Box3().setFromObject(head, true)
  near(b.min.z, dock.z - 34.5, 0.01)
  near(b.max.x - b.min.x, 70)
  near(b.max.z - b.min.z, 215.9, 0.02)
  near(b.max.y - b.min.y, 137, 0.02)
  assert.deepEqual(
    contacts.map((c) => c[2]),
    [4.5, 4.5, 6.5, 6.5, 6.5, 6.5, 6.5],
  )
  for (const [x, y, r] of contacts) {
    const z = hit(head, [dock.x - x, dock.y + y, 215], [0, 0, 1]).z
    near(z, 264)
    near(hit(head, [87 - x, 1275 + y, 255], [1, 0, 0]).x, 87 - x + r, 0.02)
  }
  near(hit(head, [87, 1296, 215], [0, 0, 1]).z, 251.5)
})
function checkBend(path) {
  near(length(path), 5000)
  for (let i = 2; i < path.length; i++) {
    const a = path[i - 2],
      b = path[i - 1],
      c = path[i]
    const r =
      (a.distanceTo(b) * b.distanceTo(c) * a.distanceTo(c)) /
      (2 * b.clone().sub(a).cross(c.clone().sub(b)).length())
    assert.ok(r >= 127.5, 'bend ' + i + ' = ' + r)
  }
}
test('充电桩 · 收纳枪线与交付网格对应，盘线无互穿，接在两端护套上', () => {
  const path = parked()
  checkBend(path)
  const mesh = part('CABLE').isMesh ? part('CABLE') : part('CABLE').children[0]
  const p = mesh.geometry.attributes.position
  assert.equal(p.count, path.length * 16)
  for (let i = 0; i < path.length; i++) {
    const center = new Vector3()
    for (let j = 0; j < 16; j++) {
      const point = new Vector3().fromBufferAttribute(p, 16 * i + j).applyMatrix4(mesh.matrixWorld)
      near(point.distanceTo(path[i]), 8.5)
      center.add(point)
    }
    near(center.divideScalar(16).distanceTo(path[i]), 0)
    for (let j = i + 6; j < path.length; j++) assert.ok(path[i].distanceTo(path[j]) > 17)
  }
  near(path[0].distanceTo(gland), 0)
  near(path.at(-1).distanceTo(pose(null).end), 0)
  near(hit(part('SADDLE'), [0, 1100, 182], [0, -1, 0]).y, 1006.5)
})
test('充电桩 · 车位横移 41 档，核对实际接口、车头退距、线长、离地与越线', () => {
  const { car } = parking()
  const bounds = new Box3().setFromObject(car, true)
  near(bounds.min.z, 660)
  near(bounds.max.z - bounds.min.z, vehicle.length)
  near(bounds.min.y, 0)
  const solids = []
  car.traverse((node) => {
    if (node.isMesh) solids.push(new Box3().setFromObject(node, true))
  })
  let previous = -Infinity
  for (let x = -200; x <= 200; x += 10) {
    const r = readings(x),
      port = socket(x)
    car.position.x = 1000 + x
    car.updateMatrixWorld(true)
    const tip = pose(x).root
    // Test the mouth against the rim, then pass probes around the full barrel.
    // The opposite quarter panel should still be solid.
    near(hit(car, [-600, port.y + 36, port.z], [1, 0, 0]).x, port.x)
    near(hit(car, [2500, port.y, port.z], [-1, 0, 0]).x, 1000 + x + vehicle.width / 2)
    near(hit(car, [-600, port.y, port.z], [1, 0, 0]).x - tip.x, 5.5)
    for (const sign of [-1, 1]) {
      near(hit(car, [tip.x, port.y, port.z], [0, sign, 0]).y, port.y + 32 * sign)
      near(hit(car, [tip.x, port.y, port.z], [0, 0, sign]).z, port.z + 32 * sign)
    }
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6
      near(hit(car, [-600, port.y + 29 * Math.cos(a), port.z + 29 * Math.sin(a)], [1, 0, 0]).x, port.x + 40)
    }
    near(pose(x).root.x - 34.5, port.x)
    near(r.points.at(-1).distanceTo(pose(x).end), 0)
    near(r.points[0].distanceTo(gland), 0)
    checkBend(r.points)
    // Bound each entire cable segment including its jacket in car-local
    // coordinates. Check even the extreme offsets against all vehicle parts.
    const segment = new Box3()
    for (let i = 1; i < r.points.length; i++) {
      segment.setFromPoints([r.points[i - 1], r.points[i]]).expandByScalar(8.5)
      segment.min.x -= car.position.x
      segment.max.x -= car.position.x
      assert.ok(
        !solids.some((box) => segment.intersectsBox(box)),
        '横移 ' + x + ' mm，第 ' + i + ' 段与车身包围盒相交',
      )
    }
    const tube = cableGeometry(r.points, 'connected')
    tube.computeBoundingBox()
    const { min } = tube.boundingBox
    near(min.x + 400, r.margin, 0.001)
    near(min.y, r.height, 0.001)
    assert.equal(Math.round(min.x + 400), Math.round(r.margin))
    assert.equal(Math.round(min.y), Math.round(r.height))
    near(r.gap, bounds.min.z - 500)
    near(r.spacing, bounds.min.z - hit(part('HOLSTER'), [121, 1275, 400], [0, 0, -1]).z)
    assert.ok(r.margin > previous && r.height > 0 && r.straight < 5000)
    previous = r.margin
    tube.dispose()
  }
  assert.deepEqual(
    [-200, 0, 200].map((x) => Math.round(readings(x).margin)),
    [-118, 29, 155],
  )
})

test('充电桩 · 半毫米附近的量线读数与高密度曲线复算一致', () => {
  // Reference pairs (margin, height) from a 9,000-segment fit of the same 5 m cable.
  for (const [offset, margin, height] of [
    [-160, -88, 285],
    [-110, -50, 284],
    [-30, 8, 283],
    [140, 121, 284],
    [150, 127, 284],
  ]) {
    const r = readings(offset)
    assert.deepEqual([Math.round(r.margin), Math.round(r.height)], [margin, height])
  }
})

test('充电桩 · 背盖百叶、支座面板、铰链与搭扣', () => {
  const service = part('SERVICE')
  for (let j = 0; j < 5; j++) {
    const y = 242 + j * 17
    // Look up below the overhanging lip at the recessed backing.
    near(hit(service, [0, y - 9, -74], [0, 0.6, 0.8]).z, -57.5)
    near(hit(service, [0, y - 7, -74], [0, 0, 1]).z, -61)
  }
  for (const y of [1180, 1510]) {
    for (const x of [-91, 91]) {
      near(hit(part('POST'), [x, y, -100], [0, 0, 1]).z, 43.5)
      near(hit(part('POST'), [x, y + 10, -100], [0, 0, 1]).z, 50)
      near(hit(part('POST'), [x, y + 25, -100], [0, 0, 1]).z, 52)
      // The cast body's front plane is at z=54, behind the steel facing.
      const casting = part('POST').children.find((m) => m.material.name === 'Anodised frame')
      near(hit(casting, [x, y + 25, -100], [0, 0, 1]).z, 54)
    }
  }
  for (const y of [1225, 1510]) {
    for (const dy of [-18, 0, 18]) {
      near(hit(part('BODY'), [-240, y + dy, 140], [1, 0, 0]).x, -185)
    }
    for (const dy of [-10, 10]) {
      near(hit(part('BODY'), [240, y + dy, 140], [-1, 0, 0]).x, 184.5)
    }
    near(hit(part('BODY'), [240, y, 117], [-1, 0, 0]).x, 189.5)
  }
})

test('充电桩 · 交付文件的表面法线均为单位向量', () => {
  scene.traverse((node) => {
    if (!node.isMesh) return
    const normal = node.geometry.attributes.normal
    const n = new Vector3()
    for (let i = 0; i < normal.count; i++) near(n.fromBufferAttribute(normal, i).length(), 1, 0.0001)
  })
})

test('充电桩 · 两侧轮拱有内衬，车轮落地，车顶沿窗框弧线收口', () => {
  const { car } = parking()
  car.updateMatrixWorld(true)
  for (const s of [-1, 1]) {
    for (const axle of [860, 3540]) {
      const z = vehicle.front + axle
      near(hit(car, [s * 1200, 650, z], [-s, 0, 0]).x, s * 655)
      for (const dz of [-45, 0, 45]) near(hit(car, [s * 758, -100, z + dz], [0, 1, 0]).y, 0)
    }
    for (const dz of [1840, 1950, 2400, 3030, 3210, 3320]) {
      const y = (x) => hit(car, [x, 2000, vehicle.front + dz], [0, -1, 0]).y
      near(y(s * 700), y(0), 0.1)
    }
  }
})

test('充电桩 · 量取插入段的平顶截面、三处凹槽与握柄尾宽', () => {
  const head = part('PLUG')
  const root = head.getWorldPosition(new Vector3())
  function span(z, y = 0) {
    const level = root.y + y
    const side = (sign) => hit(head, [root.x + 100 * sign, level, root.z + z], [-sign, 0, 0]).x
    const vertical = (sign) => hit(head, [root.x, level + 100 * sign, root.z + z], [0, -sign, 0]).y - level
    return { width: side(1) - side(-1), top: vertical(1), bottom: vertical(-1) }
  }
  for (const z of [3, 25, 34]) {
    const { width, top, bottom } = span(z)
    near(width, 63)
    near(top, 24.5)
    near(top - bottom, 56)
  }
  near(span(10).width, 63 - 2 * 1.6)
  near(span(10).bottom, -31.5 + 1.6)
  near(span(181.4, -68.6).width, 46.4)
})

test('充电桩 · 挂座安装板、内衬和车端腔壁均让开枪头', () => {
  const head = part('PLUG')
  const origin = head.getWorldPosition(new Vector3())
  let radius = 0
  head.traverse((node) => {
    if (!node.isMesh) return
    const p = node.geometry.attributes.position
    for (let i = 0; i < p.count; i++) {
      const v = new Vector3().fromBufferAttribute(p, i).applyMatrix4(node.matrixWorld).sub(origin)
      if (v.z < 34.5) radius = Math.max(radius, Math.hypot(v.x, v.y))
    }
  })
  near(radius, 31.5)
  const { car, inlet } = parking()
  car.position.x = 1000
  car.updateMatrixWorld(true)
  const port = socket(0)
  // Sample radially between as well as at the vertices of the liner facets.
  let parkedGap = Infinity,
    connectedGap = Infinity
  for (const depth of [1, 3, 6, 14, 26, 33]) {
    const a = dock.clone().setZ(dock.z - depth),
      b = port.clone().setX(port.x + depth)
    for (let i = 0; i < 192; i++) {
      const angle = (i * Math.PI) / 96,
        c = Math.cos(angle),
        s = Math.sin(angle)
      const [seat] = new Raycaster(a, new Vector3(c, s, 0)).intersectObject(part('HOLSTER'), true)
      // A positive fit alone would miss the plate showing through the liner.
      assert.equal(seat.object.material.name, depth < 2 ? 'Amber insert' : 'Rubber seals')
      const vehicleSide = hit(inlet, b.toArray(), [0, s, c])
      parkedGap = Math.min(parkedGap, seat.distance - radius)
      connectedGap = Math.min(connectedGap, vehicleSide.distanceTo(b) - radius)
    }
  }
  assert.ok(parkedGap > 0.42 && connectedGap > 0.45)
})

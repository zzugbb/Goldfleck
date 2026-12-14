import {
  Mesh,
  Group,
  MeshStandardMaterial,
  Shape,
  Path,
  ExtrudeGeometry,
  LatheGeometry,
  Vector2,
  CylinderGeometry,
  BoxGeometry,
  BufferGeometry,
  Float32BufferAttribute,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { saveMetalwork } from '../../scripts/metalwork-glb.mjs'
import { png } from '../../scripts/glb-surfaces.mjs'
import { size } from './layout.ts'

const pi = Math.PI
const signs = [-1, 1]
const mat = (name, color, roughness, metalness) =>
  new MeshStandardMaterial({ name, color, roughness, metalness })
const frame = mat('Anodized', 0x4b6266, 0.35, 0.61)
const vane = mat('Powder', 0x69878b, 0.36, 0.44)
const bladePaint = mat('Louvre coating', 0x668389, 0.41, 0.49)
const edge = mat('Satin', 0x9eacac, 0.34, 0.68)
const seal = mat('EPDM', 0x242e31, 0.83, 0)
const reveal = mat('Return lip', 0x5e7479, 0.44, 0.55)
const mesh = mat('Insect screen', 0x465154, 0.5, 0.45)
const zinc = mat('Galvanized', 0xbfc6c6, 0.54, 0.67)
const nut = mat('Bright steel', 0xbec4c6, 0.29, 0.83)
const rail = mat('Steel web', 0x959fa2, 0.52, 0.68)
const liner = mat('Liner', 0x718184, 0.57, 0.6)
function group(name, parent) {
  const obj = new Group()
  obj.name = name
  parent?.add(obj)
  return obj
}
function add(g, m, geo, x, y, z) {
  const part = new Mesh(geo, m)
  part.position.set(x, y, z)
  g.add(part)
  return part
}
function box(g, m, x, y, z, w, h, d, r = 0) {
  return add(g, m, r ? new RoundedBoxGeometry(w, h, d, 2, r) : new BoxGeometry(w, h, d), x, y, z)
}
function cylinder(g, m, x, y, z, r, h, axis = 'y', segments = 20) {
  const c = add(g, m, new CylinderGeometry(r, r, h, segments), x, y, z)
  if (axis === 'z') c.rotation.x = pi / 2
  if (axis === 'x') c.rotation.z = pi / 2
}
function polygon(points, hole = false) {
  const p = hole ? new Path() : new Shape()
  p.moveTo(...points[0])
  for (const [x, y] of points.slice(1)) p.lineTo(x, y)
  return p.closePath()
}
function rect(w, h, hole = false, dx = 0, dy = 0) {
  const x = w / 2,
    y = h / 2
  return polygon(
    [
      [-x, -y],
      [x, -y],
      [x, y],
      [-x, y],
    ].map(([u, v]) => [u + dx, v + dy]),
    hole,
  )
}
function drill(shape, x, y, r) {
  const p = new Path()
  p.absarc(x, y, r, 0, 2 * pi, true)
  shape.holes.push(p)
}
function extrude(g, m, shape, x, y, z, depth, bevel = 0) {
  const geo = new ExtrudeGeometry(shape, {
    depth: depth - 2 * bevel,
    curveSegments: 8,
    bevelEnabled: !!bevel,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
  })
  return add(g, m, geo, x, y, z + bevel)
}
function rim(g, m, z, w, h, a, b, d, bevel = 0) {
  const s = rect(w - 2 * bevel, h - 2 * bevel)
  s.holes.push(rect(a + 2 * bevel, b + 2 * bevel, true))
  return extrude(g, m, s, 0, 0, z, d, bevel)
}
// Cross-section points describe depth and height. Sweep along local X.
function fold(g, m, w, y, points) {
  const geo = new ExtrudeGeometry(polygon(points.map(([z, v]) => [-z, v])), { depth: w, bevelEnabled: false })
  geo.rotateY(pi / 2)
  add(g, m, geo, -w / 2, y, 0)
}
function washer(g, m, x, y, z, r, outer, h, axis = 'z') {
  const t = Math.min(0.28, h / 4)
  const p = [
    [r, 0],
    [outer - t, 0],
    [outer, t],
    [outer, h - t],
    [outer - t, h],
    [r, h],
    [r, 0],
  ]
  const a = add(
    g,
    m,
    new LatheGeometry(
      p.map((v) => new Vector2(...v)),
      28,
    ),
    x,
    y,
    z,
  )
  if (axis === 'z') a.rotation.x = pi / 2
}
function hex(g, x, y, z, r, h, axis = 'z', bore = 0) {
  const s = polygon(
    Array.from({ length: 6 }, (_, i) => [r * Math.cos((i * pi) / 3), r * Math.sin((i * pi) / 3)]),
  )
  if (bore) drill(s, 0, 0, bore + 0.35)
  const part = extrude(g, nut, s, x, y, z, h, 0.35)
  if (axis === 'y') {
    part.rotation.x = -pi / 2
    part.position.set(x, y + 0.35, z)
  }
}
// A continuous helical crest on the exposed length. The ends run into
// the shaft, so there are no detached rings or open tips.
function thread(turns, pitch, core) {
  const obj = group('THREAD')
  const pos = [],
    uv = [],
    indices = []
  const n = 24 * turns
  for (let i = 0; i <= n; i++) {
    const a = (i * 2 * pi) / 24
    const fade = Math.min(i, n - i, 8) / 8
    for (const [j, dr] of [0, 0.43, 0.43, 0].entries()) {
      const r = core - 0.06 + fade * dr
      pos.push(Math.cos(a) * r, (i / 24 + [0, 0.32, 0.48, 0.8][j]) * pitch, -Math.sin(a) * r)
      uv.push(i / 24, j / 3)
      const k = i * 4 + j
      if (i < n && j < 3) indices.push(k, k + 4, k + 1, k + 1, k + 4, k + 5)
    }
  }
  const geo = new BufferGeometry()
  geo.setIndex(indices)
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  geo.computeVertexNormals()
  add(obj, nut, geo, 0, 0, 0)
  return obj
}
const boltThread = thread(2, 1.05, 4.95)
function fastener() {
  const g = group('SCREW'),
    x = 0,
    y = 0,
    z = 0
  washer(g, edge, x, y, z, 2.5, 5, 1)
  const head = new Shape()
  head.absarc(0, 0, 3.8, 0, 2 * pi, false)
  head.holes.push(
    polygon(
      [
        [-0.55, -0.55],
        [-0.55, -2.3],
        [0.55, -2.3],
        [0.55, -0.55],
        [2.3, -0.55],
        [2.3, 0.55],
        [0.55, 0.55],
        [0.55, 2.3],
        [-0.55, 2.3],
        [-0.55, 0.55],
        [-2.3, 0.55],
        [-2.3, -0.55],
      ],
      true,
    ),
  )
  extrude(g, nut, head, x, y, z + 1, 2.6, 0.22)
  cylinder(g, seal, x, y, z + 1, 2.5, 0.6, 'z')
  return batch(g)
}
const screwHead = fastener()
function screw(g, x, y, z) {
  const copy = screwHead.clone()
  copy.position.set(x, y, z)
  g.add(copy)
}
// Merge by material within each selectable subassembly. Generate physical-scale UVs.
function batch(g) {
  const bins = new Map()
  for (const obj of [...g.children]) {
    if (!obj.isMesh) continue
    obj.updateMatrix()
    const geo = obj.geometry.index ? obj.geometry.toNonIndexed() : obj.geometry
    geo.applyMatrix4(obj.matrix)
    const { position: p, normal: n, uv } = geo.attributes
    for (let i = 0; i < p.count; i++) {
      const side = Math.abs(n.getX(i)) > 0.65,
        horizontal = Math.abs(n.getY(i)) > 0.65
      if (obj.material === bladePaint) {
        // The back of the blade sits in the shade of the blade above.
        uv.setXY(i, 0.5 + p.getX(i) / 610, (p.getZ(i) + 56) / 56)
      } else if (obj.material === frame || obj.material === edge || obj.material === reveal) {
        const upright = side || (!horizontal && Math.abs(p.getX(i)) > 285 && Math.abs(p.getY(i)) < 108)
        uv.setXY(
          i,
          (upright ? p.getY(i) : p.getX(i)) / 80,
          (side || horizontal ? p.getZ(i) : upright ? p.getX(i) : p.getY(i)) / 22,
        )
      } else uv.setXY(i, (side ? p.getZ(i) : p.getX(i)) / 162, (horizontal ? p.getZ(i) : p.getY(i)) / 162)
    }
    if (!bins.has(obj.material)) bins.set(obj.material, [])
    bins.get(obj.material).push(geo)
    g.remove(obj)
  }
  for (const [m, geos] of bins) add(g, m, mergeGeometries(geos), 0, 0, 0)
  return g
}
function louver() {
  const g = group('LOUVER')
  const [w, h] = size.face
  // Leave the lower seal below the outlets, including its rounded inner edge.
  const gasket = rect(w - 5, h - 5)
  gasket.holes.push(rect(599, 225, true, 0, -2))
  extrude(g, seal, gasket, 0, 0, 0, 2, 0.5)
  const face = rect(w - 2, h - 2)
  face.holes.push(rect(572, 210, true))
  for (const x of [-265, 265]) {
    face.holes.push(rect(31, 7, true, x, -110))
  }
  extrude(g, frame, face, 0, 0, 2, 10, 1)
  rim(g, vane, 11.9, 578, 216, 570, 208, 2, 0.7)
  // The sill forms the bottom of this channel. No flat rail across the drains.
  box(g, frame, 0, 108, -28, 596, 2, 60)
  for (const s of signs) box(g, frame, s * 297, -1, -28, 2, 216, 60)
  // Miter lines where the four face extrusions meet.
  for (const x of signs)
    for (const y of signs) box(g, seal, x * 305, y * 117, 12.05, 43, 0.65, 0.25).rotation.z = x * y * 0.57
  for (const s of signs) {
    // The gutter ends discharge behind the face into the jamb pockets.
    box(g, frame, s * 290, 0, 0.25, 12, 207, 3.5, 1)
    box(g, frame, s * 294, 0, -2, 4, 207, 2, 0.5)
    // A 10 mm clear discharge beside every trough, with a rear divider.
    box(g, frame, s * 291, 0, -20, 10, 202, 2, 0.5)
    box(g, reveal, s * 287, 0, -17.5, 2, 202, 3, 0.5)
    for (let j = 0; j < 5; j++) {
      const y = -95 + 38 * j
      box(g, frame, s * 291, y + 14, -29, 10, 2, 14, 0.45)
      cylinder(g, edge, s * 291, y + 14, -33, 1.8, 3, 'y', 12)
    }
    for (const y of [-105, 0, 105]) screw(g, s * 310, y, 12)
    screw(g, s * 183, 117, 12)
  }
  const blade = group('BLADE')
  fold(blade, bladePaint, 572, 0, [
    [-55, 39],
    [-55, 46],
    [-53, 46],
    [-53, 40],
    [-14, 1],
    [-5, 1],
    [-5, 9],
    [-3, 9],
    [-3, -1],
    [-15, -1],
  ])
  fold(blade, frame, 572, 0, [
    [-6, 8],
    [-6, 4],
    [-5, 4],
    [-5, 8],
  ])
  cylinder(blade, edge, 0, 9, -4, 1.25, 572, 'x', 16)
  // Keep the rear hem readable from the service side.
  cylinder(blade, reveal, 0, 45.5, -54, 1.1, 572, 'x', 12)
  batch(blade)
  for (let i = 0; i < 5; i++) {
    const copy = blade.clone()
    copy.position.y = -95 + 38 * i
    g.add(copy)
  }
  // Head drip, raised back dam, sloping sill, hem and two open weeps.
  fold(g, vane, 570, 0, [
    [2, 104],
    [2, 107],
    [-57, 107],
    [-57, 105],
    [-8, 105],
    [-8, 99],
    [-6, 99],
    [-6, 104],
  ])
  fold(g, vane, 592, 0, [
    [-56, -94],
    [-54, -94],
    [-54, -102],
    [-3, -108],
    [0, -108.25],
    [2, -112],
    [2, -113.7],
    [0, -109.95],
    [-3, -109.7],
    // Fold under the back dam to meet the screen gasket below the screw heads.
    [-54, -103.7],
    [-54, -109],
    [-58, -109],
    [-58, -107],
    [-56, -107],
  ])
  fold(g, frame, 650, 0, [
    [12, -114],
    [42, -119],
    [42, -132],
    [38, -132],
    [38, -130],
    [40, -130],
    [40, -121],
    [12, -116],
  ])
  for (const x of [-265, 265]) {
    box(g, vane, x, -107, 13, 32, 1.4, 3, 0.55)
  }
  return batch(g)
}
function screen() {
  const g = group('SCREEN')
  rim(g, seal, -60, 594, 218, 590, 214, 2)
  rim(g, edge, -68, 594, 218, 560, 190, 8, 0.7)
  rim(g, seal, -65, 563, 193, 554, 184, 2)
  rim(g, reveal, -67.8, 564, 194, 555, 185, 2.8, 0.6)
  rim(g, edge, -63, 564, 194, 555, 185, 2.8, 0.6)
  for (const s of signs) {
    for (const x of [-246, -82, 82, 246]) screw(g, x, s * 100, -60)
    for (const y of [-66, 0, 66]) screw(g, s * 286, y, -60)
  }
  // Real crossing wire courses. Reuse the same ten-wire panel in every bay.
  const strip = group('WIRE')
  for (let i = 0; i < 10; i++) cylinder(strip, mesh, i * 2, 0, -63.76, 0.25, 186, 'y', 8)
  batch(strip)
  for (let i = 0; i < 28; i++) {
    const copy = strip.clone()
    copy.position.x = -279 + i * 20
    g.add(copy)
  }
  const row = group('CROSSWIRE')
  for (let i = 0; i < 6; i++) cylinder(row, mesh, 0, i * 2, -64.24, 0.25, 560, 'x', 8)
  batch(row)
  for (let i = -46; i <= 38; i += 6) {
    const copy = row.clone()
    copy.position.y = i * 2
    g.add(copy)
  }
  for (let i = 44; i <= 46; i++) cylinder(g, mesh, 0, i * 2, -64.24, 0.25, 560, 'x', 8)
  return batch(g)
}
// Four folded faces form an open reducer. Return along the inner surface to
// give the sheet a real edge at both ends, including in the downloaded GLB.
function reducer(g) {
  const pos = [],
    uv = []
  const loops = [
    [-200, 300, 111],
    [-380, 236, 96],
    [-380, 235, 95],
    [-200, 298, 109],
  ]
  const rings = loops.map(([z, x, y]) => [
    [-x, -y, z],
    [x, -y, z],
    [x, y, z],
    [-x, y, z],
  ])
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 4; j++) {
      const a = rings[i],
        b = rings[(i + 1) % 4],
        k = (j + 1) % 4
      for (const v of [a[j], b[j], b[k], a[j], b[k], a[k]]) {
        pos.push(...v)
        uv.push(0, 0)
      }
    }
  const geo = new BufferGeometry()
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  geo.computeVertexNormals()
  add(g, zinc, geo, 0, 0, 0)
}
function sleeve() {
  const g = group('SLEEVE')
  const [w, h] = size.opening
  rim(g, seal, -size.wall, w, h, 600, 222, size.wall)
  rim(g, liner, -68, 600, 222, 598, 220, 68)
  rim(g, liner, -200, 600, 222, 596, 218, 132)
  rim(g, rail, -71, 596, 218, 558, 188, 3)
  rim(g, frame, -203, 652, 262, 600, 222, 3, 0.65)
  for (const s of signs)
    for (const y of [-100, 0, 100]) {
      washer(g, nut, s * 316, y, -204, 3, 6, 1)
      hex(g, s * 316, y, -208, 4.7, 4)
    }
  reducer(g)
  // Turned edges on the sloping transition. Keep the clear bore unchanged.
  for (const k of signs) {
    box(g, rail, k * 269.4, 0, -290, 3, 186, 190, 1).rotation.y = k * Math.atan2(64, 180)
    box(g, rail, 0, k * 104.6, -290, 462, 2.5, 179, 0.65).rotation.x = -k * Math.atan2(15, 180)
  }
  rim(g, zinc, -398, 472, 192, 470, 190, 18)
  rim(g, edge, -383, 478, 198, 472, 192, 3, 0.6)
  return batch(g)
}
function flange(g, z, sign) {
  const s = rect(529.2, 249.2)
  s.holes.push(rect(470.8, 190.8, true))
  for (const x of signs) for (const y of signs) drill(s, x * 250, y * 110, 5.9)
  extrude(g, rail, s, 0, 0, z + (sign > 0 ? 2 : -6), 4, 0.4)
  for (const k of signs) {
    box(g, zinc, 0, k * 123, z + sign * 12, 469, 4, 12, 0.8)
    box(g, zinc, k * 263, 0, z + sign * 12, 4, 189, 12, 0.8)
    box(g, edge, 0, k * 99, z + sign * 10, 469, 6, 8, 1)
    box(g, edge, k * 239, 0, z + sign * 10, 6, 189, 8, 1)
  }
}
function coupling(g, z) {
  const gasket = rect(526, 246)
  gasket.holes.push(rect(470, 190, true))
  for (const i of signs) for (const k of signs) drill(gasket, i * 250, k * 110, 5.5)
  extrude(g, seal, gasket, 0, 0, z - 2, 4)
  flange(g, z, 1)
  flange(g, z, -1)
  for (const i of signs) {
    for (const k of signs) {
      const x = i * 250,
        y = k * 110
      cylinder(g, nut, x, y, z - 5, 4.95, 26, 'z')
      washer(g, nut, x, y, z + 6, 5, 11, 2)
      washer(g, nut, x, y, z - 8, 5, 11, 2)
      hex(g, x, y, z + 8, 9, 6)
      hex(g, x, y, z - 15, 9, 7, 'z', 5)
      const crest = boltThread.clone()
      crest.rotation.x = pi / 2
      crest.position.set(x, y, z - 17.97)
      g.add(crest)
    }
    for (const x of [-132, 0, 132]) {
      box(g, edge, x, i * 126, z, 75, 2, 39, 0.65)
      for (const k of signs) box(g, edge, x, i * 121, z + k * 19, 75, 10, 2, 0.6)
    }
    box(g, edge, i * 266, 0, z, 2, 84, 39, 0.65)
    for (const k of signs) box(g, edge, i * 261, 0, z + k * 19, 10, 84, 2, 0.6)
  }
}
function duct() {
  const g = group('DUCT')
  const [w, h] = size.duct
  for (const [front, rear] of [
    [size.joint - 2, -918],
    [-922, size.end],
  ]) {
    const depth = front - rear
    rim(g, zinc, rear, w + 2, h + 2, w, h, depth)
    for (const s of signs) {
      box(g, rail, s * 238, s * 94, (front + rear) / 2, 4, 7, depth - 30, 1)
      for (const dz of [-225, 225]) {
        const z = (front + rear) / 2 + dz
        for (const x of [-192, -96, 0, 96, 192]) {
          cylinder(g, rail, x, s * 96.65, z, 3.8, 1.3, 'y', 12)
          cylinder(g, nut, x, s * 97.6, z, 2.2, 0.8, 'y', 12)
        }
        for (const y of [-66, 0, 66]) {
          cylinder(g, rail, s * 236.65, y, z, 3.8, 1.3, 'x', 12)
          cylinder(g, nut, s * 237.6, y, z, 2.2, 0.8, 'x', 12)
        }
      }
      // Shallow pressed ribs with rounded ends.
      for (const dz of [-145, 0, 145]) {
        const z = (front + rear) / 2 + dz
        box(g, edge, 0, s * 98.25, z, 423, 4.5, 10, 2)
        box(g, edge, s * 238.25, 0, z, 4.5, 144, 10, 2)
      }
    }
  }
  const second = joint.clone()
  second.position.z = -920 - size.joint
  g.add(second)
  flange(g, size.end - 2, 1)
  return batch(g)
}
function hanger() {
  const g = group('HANGER')
  const channel = rect(616, 41)
  for (const s of signs) drill(channel, s * 269, 0, 5.6)
  for (let i = -7; i <= 7; i++) {
    const x = i * 32
    const slot = new Path().moveTo(x - 5, -6).lineTo(x + 5, -6)
    slot.absarc(x + 5, 0, 6, -pi / 2, pi / 2, false).lineTo(x - 5, 6)
    slot.absarc(x - 5, 0, 6, pi / 2, (3 * pi) / 2, false).closePath()
    channel.holes.push(slot)
  }
  extrude(g, rail, channel, 0, -106, 0, 2.5).rotation.x = -pi / 2
  box(g, seal, 0, -99.75, 0, 470, 7.5, 40, 1)
  const stud = thread(12, 1.5, 4.9)
  const tail = thread(9, 1.5, 4.9)
  for (const s of signs) {
    box(g, rail, 0, -125.25, s * 19.25, 616, 38.5, 2.5, 0.9)
    box(g, rail, 0, -143.25, s * 14, 616, 2.5, 9, 0.8)
    box(g, rail, 0, -140, s * 10, 616, 7, 2, 0.65)
    const x = s * 269
    cylinder(g, rail, x, 119, 0, 4.9, 502)
    for (const [start, form] of [
      [-131.8, tail],
      [-93.5, stud],
      [316.7, stud],
    ]) {
      const threads = form.clone()
      threads.position.set(x, start, 0)
      g.add(threads)
    }
    for (const y of [-108, -103.5, 344]) washer(g, nut, x, y, 0, 5, 11, 2, 'y')
    for (const y of [-116, -101.5, 336]) hex(g, x, y, 0, 9, 8, 'y', 5)
    const plate = rect(78, 52)
    for (const a of [-27, 0, 27]) drill(plate, a, 0, 5.5)
    extrude(g, rail, plate, x, 346, 0, 6).rotation.x = -pi / 2
    washer(g, nut, x, 352, 0, 5, 11, 2, 'y')
    hex(g, x, 354, 0, 9, 14, 'y', 5)
    cylinder(g, nut, x, 371, 0, 4.9, 2)
    for (const dx of [-27, 27]) {
      washer(g, nut, x + dx, 344, 0, 5, 10, 2, 'y')
      hex(g, x + dx, 338, 0, 8, 6, 'y')
      cylinder(g, nut, x + dx, 348, 0, 4.9, 8)
    }
  }
  return batch(g)
}
const face = group('VENT')
face.add(louver(), screen())
const pass = group('WALL_PASS')
pass.add(face.clone(), sleeve())
const assembly = group('WALL_VENT')
const joint = group('FLANGE', assembly)
coupling(joint, size.joint)
batch(joint)
assembly.add(pass.clone(), duct())
const support = hanger()
for (const z of size.hangers) {
  const copy = support.clone()
  copy.position.z = z
  assembly.add(copy)
}
let seed = 257
const powder = png(128, 128, 1, () => [255 - (((seed = Math.imul(seed, 1664525) + 1013904223) >>> 0) % 14)])
const brushed = png(256, 128, 1, (x, y) => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
  const grain = (Math.imul(y + 37, 2654435761) >>> 0) % 13
  return [236 + Math.round(grain * 0.75 + 4 * Math.sin(2 * pi * (x / 256 + y / 9)) + (seed % 6))]
})
const shade = png(256, 128, 1, (x, y) => {
  const v = y / 127
  const light = Math.min(1, 0.44 + 0.78 * v)
  const corner = 0.68 + 0.32 * Math.min(1, Math.min(x, 255 - x) / 16)
  return [Math.round((246 + (((seed = Math.imul(seed, 1664525) + 1013904223) >>> 0) % 10)) * light * corner)]
})
const converted = new Set()
for (const [root, id] of [
  [face, 'louver'],
  [pass, 'sleeve'],
  [assembly, 'wall-vent'],
]) {
  root.traverse((obj) => {
    obj.position.multiplyScalar(0.001)
    if (obj.isMesh && !converted.has(obj.geometry)) {
      obj.geometry.scale(0.001, 0.001, 0.001)
      converted.add(obj.geometry)
    }
  })
  await saveMetalwork(root, id, import.meta.url, {
    Powder: [powder, 'Powder coat'],
    Anodized: [brushed, 'Extrusion grain'],
    Satin: [brushed, 'Brushed metal'],
    'Return lip': [brushed, 'Return lip'],
    'Louvre coating': [shade, 'Blade recess'],
  })
}

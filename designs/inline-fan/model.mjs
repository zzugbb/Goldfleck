import {
  CatmullRomCurve3,
  TubeGeometry,
  Vector3,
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
  PlaneGeometry,
  BufferGeometry,
  Float32BufferAttribute,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'
import { saveMetalwork } from '../../scripts/metalwork-glb.mjs'
import { png } from '../../scripts/glb-surfaces.mjs'
import { plates } from './plates.mjs'
import { fan, flexCenter, reducerStart } from './layout.ts'
const pi = Math.PI
const signs = [-1, 1]
const mat = (name, color, roughness, metalness) =>
  new MeshStandardMaterial({ name, color, roughness, metalness })
const edge = mat('Satin', 0x9eacac, 0.34, 0.68)
const seal = mat('EPDM', 0x242e31, 0.83, 0)
const zinc = mat('Galvanized', 0xbfc6c6, 0.54, 0.67)
const nut = mat('Bright steel', 0xbec4c6, 0.29, 0.83)
const rail = mat('Steel web', 0x959fa2, 0.52, 0.68)
const dataPlate = mat('Duct plate', 0xffffff, 0.46, 0.18)
const boxPlate = mat('Motor plate', 0xffffff, 0.49, 0.12)
function inscription(parent, m, x, y, z, w, h) {
  const geo = new PlaneGeometry(w, h)
  const uv = geo.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i))
  return add(parent, m, geo, x, y, z)
}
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
    curveSegments: shape.userData?.segments ?? 8,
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
// Merge by material within each selectable subassembly. Generate physical-scale UVs.
function batch(g) {
  const bins = new Map()
  for (const obj of [...g.children]) {
    if (!obj.isMesh) continue
    obj.updateMatrix()
    const geo = obj.geometry.index ? obj.geometry.toNonIndexed() : obj.geometry
    geo.applyMatrix4(obj.matrix)
    const { position: p, normal: n, uv } = geo.attributes
    const period = obj.material === fabric ? 56 : 230
    if (obj.material !== dataPlate && obj.material !== boxPlate)
      for (let i = 0; i < p.count; i++) {
        const side = Math.abs(n.getX(i)) > 0.65,
          horizontal = Math.abs(n.getY(i)) > 0.65
        uv.setXY(i, (side ? p.getZ(i) : p.getX(i)) / period, (horizontal ? p.getZ(i) : p.getY(i)) / period)
      }
    if (!bins.has(obj.material)) bins.set(obj.material, [])
    bins.get(obj.material).push(geo)
    g.remove(obj)
  }
  for (const [m, geos] of bins) add(g, m, mergeGeometries(geos), 0, 0, 0)
  return g
}
const coat = mat('Petrol enamel', 0x18625f, 0.345, 0.45)
const shadow = mat('Phosphated steel', 0x354247, 0.47, 0.65)
const cable = mat('Cable jacket', 0x242b30, 0.54, 0.04)
const polymer = mat('Polyamide', 0xbfc2b9, 0.47, 0.06)
const fabric = mat('PVC cloth', 0x425156, 0.76, 0.02)
const label = mat('Direction', 0xebeee7, 0.48, 0.17)

const screwHead = fastener()
function instance(parent, template, x = 0, y = 0, z = 0) {
  const copy = template.clone()
  copy.position.set(x, y, z)
  parent.add(copy)
  return copy
}
function screw(g, x, y, z, axis = 'z', sign = 1) {
  const a = instance(g, screwHead, x, y, z)
  if (axis === 'x') a.rotation.y = (sign * pi) / 2
  if (axis === 'y') a.rotation.x = (-sign * pi) / 2
  if (axis === 'z' && sign < 0) a.rotation.y = pi
}
function turned(g, m, profile, x = 0, z = 0, steps = 80) {
  return add(
    g,
    m,
    new LatheGeometry(
      profile.map((v) => new Vector2(...v)),
      steps,
    ),
    x,
    0,
    z,
  )
}
function plate(g, m, shape, y, d, z = 0) {
  const piece = extrude(g, m, shape, 0, y, z, d)
  piece.rotation.x = -pi / 2
  return piece
}
function corners(small, fn) {
  const [w, h] = small ? [500, 220] : fan.pitch
  for (const a of signs) for (const b of signs) fn((a * w) / 2, (b * h) / 2)
}
function face(g, z, small = false, gasket = false) {
  const [w, h] = small ? [470, 190] : fan.port
  const [a, b] = small ? [530, 250] : fan.rim
  const t = gasket ? 1.6 : 0.3
  const s = rect(a - 2 * t, b - 2 * t)
  s.holes.push(rect(w + (gasket ? 0 : 0.6), h + (gasket ? 0 : 0.6), true))
  corners(small, (x, y) => drill(s, x, y, (small ? 5.9 : 4.5) + (gasket ? 0 : 0.3)))
  extrude(g, gasket ? seal : edge, s, 0, 0, z - 2, 4, gasket ? 0 : 0.3)
}
function coupling() {
  const g = group('JOINT')
  face(g, 0, false, true)
  const stud = group('BOLT')
  cylinder(stud, nut, 0, 0, -4.7, 3.85, 24.4, 'z')
  washer(stud, nut, 0, 0, 6, 4, 8, 1.5)
  washer(stud, nut, 0, 0, -7.5, 4, 8, 1.5)
  hex(stud, 0, 0, 7.5, 6.85, 5)
  hex(stud, 0, 0, -13, 6.85, 5.5, 'z', 4)
  const tip = thread(3, 1, 3.85)
  tip.rotation.x = pi / 2
  tip.position.z = -16.9

  stud.add(tip)
  batch(stud)
  corners(false, (x, y) => instance(g, stud, x, y, 0))
  return batch(g)
}
// Closed rectangular sheet with independent inner and outer skins, in axial order.
function skin(g, m, rings) {
  const v = [],
    uv = []
  for (let i = 0; i < rings.length; i++) {
    const loop = ([z, x, y]) => [
      [-x, -y, z],
      [x, -y, z],
      [x, y, z],
      [-x, y, z],
    ]
    const a = loop(rings[i]),
      b = loop(rings[(i + 1) % rings.length])
    for (let j = 0; j < 4; j++) {
      const k = (j + 1) % 4
      for (const p of [a[j], a[k], b[k], a[j], b[k], b[j]]) {
        v.push(...p)
        uv.push(0, 0)
      }
    }
  }
  const geo = new BufferGeometry()
  geo.setAttribute('position', new Float32BufferAttribute(v, 3))
  geo.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  geo.computeVertexNormals()
  add(g, m, toCreasedNormals(geo, pi / 4), 0, 0, 0)
}
function flexible() {
  const g = group('FLEX')
  const outer = [],
    inner = []
  for (let i = 0; i <= 48; i++) {
    const z = -42 + (i * 84) / 48,
      r = Math.sin((i * pi) / 48) ** 2 * (5 + 2.5 * Math.cos((i * pi) / 8))
    outer.push([z, 252 + r, 127 + r])
    inner.unshift([z, 250 + r, 125 + r])
  }
  skin(g, fabric, [...outer, ...inner])
  for (const s of signs) {
    face(g, 58 * s)
    rim(g, rail, s > 0 ? 42 : -56, 504, 254, 500, 250, 14)
    rim(g, edge, s > 0 ? 36 : -49, 510, 260, 504, 254, 13, 0.55)
    rim(g, shadow, s > 0 ? 34 : -36, 508, 258, 504, 254, 2, 0.3)
    for (const k of signs) {
      for (const x of [-208, -104, 0, 104, 208]) cylinder(g, nut, x, 130.8 * k, 43 * s, 3.4, 1.6, 'y')
      for (const y of [-93, 0, 93]) {
        cylinder(g, nut, 255.8 * k, y, 43 * s, 3.4, 1.6, 'x')
        cylinder(g, shadow, 256.75 * k, y, 43 * s, 1.25, 0.3, 'x')
      }
    }
  }
  return batch(g)
}
function transition() {
  const g = group('TRANSITION')
  face(g, 2)
  face(g, fan.transition - 2, true)
  rim(g, zinc, 4, 503, 253, 500, 250, 16)
  skin(g, zinc, [
    [20, 251.5, 126.5],
    [160, 236.5, 96.5],
    [160, 235, 95],
    [20, 250, 125],
  ])
  rim(g, zinc, 160, 473, 193, 470, 190, 16)
  for (const s of signs) {
    box(g, rail, 0, s * 98, 168, 452, 3, 16, 0.7)
    box(g, rail, s * 238, 0, 168, 3, 175, 16, 0.7)
    box(g, rail, 0, s * 128, 12, 480, 3, 16, 0.7)
    for (const x of [-200, -100, 0, 100, 200]) {
      cylinder(g, nut, x, s * 130.2, 12, 3, 1.4)
      cylinder(g, nut, x, s * 100.3, 168, 3, 1.6)
    }
    // Folded longitudinal seams follow the two changing cross sections.
    box(g, rail, s * 244.9, 0, 90, 2, 188, 140.5, 0.45).rotation.y = -s * Math.atan2(15, 140)
    for (const x of [-222, 222])
      box(g, rail, x, s * 112.45, 90, 8, 2, 143.1, 0.45).rotation.x = s * Math.atan2(30, 140)
  }
  return batch(g)
}
// Open frame hung from two insulated rods, aligned with the mounting rail on the lid.
function hanger() {
  const g = group('ISOLATOR')
  const web = rect(576, 42)
  for (const s of signs) drill(web, 270 * s, 0, 5.5)
  for (const x of [-210, 210]) drill(web, x, 0, 4.5)
  plate(g, rail, web, 127, 4)
  for (const k of signs) {
    box(g, zinc, 0, 144, k * 19, 576, 26, 4, 0.8)
    box(g, edge, 0, 158, k * 16, 576, 2, 10, 0.6)
    washer(g, nut, 210 * k, 131, 0, 4, 9, 2, 'y')
    hex(g, 210 * k, 133, 0, 7, 6, 'y')
    cylinder(g, nut, 210 * k, 128, 0, 3.95, 12)
    washer(g, nut, 210 * k, 123, 0, 4, 8, 2, 'y')
    hex(g, 210 * k, 117, 0, 6.9, 6, 'y')
  }
  const mount = group('MOUNT')
  cylinder(mount, nut, 0, 144, 0, 4.9, 64)
  cylinder(mount, seal, 0, 182, 0, 5, 12)
  for (const y of [125, 131, 160, 198, 344]) washer(mount, nut, 0, y, 0, 5, 11, 2, 'y')
  for (const y of [118, 133, 153, 200, 337, 352]) hex(mount, 0, y, 0, 8.5, 7, 'y', 5)
  const lowerThread = thread(4, 1.25, 4.9)
  lowerThread.position.y = 112
  mount.add(lowerThread)
  for (const y of [141, 208, 324, 359.5]) {
    const crest = thread(6, 1.5, 4.9)
    crest.position.y = y
    mount.add(crest)
  }
  for (const y of [162, 194]) washer(mount, edge, 0, y, 0, 5, 25, 4, 'y')
  turned(mount, seal, [
    [5, 166],
    [23, 166],
    [24, 167],
    [24, 170],
    [21, 173],
    [20, 179],
    [21, 187],
    [24, 190],
    [24, 193],
    [23, 194],
    [5, 194],
    [5, 166],
  ])
  cylinder(mount, nut, 0, 279, 0, 4.9, 182)
  const top = rect(80, 50)
  for (const x of [-28, 0, 28]) drill(top, x, 0, 5.5)
  plate(mount, rail, top, 346, 6)
  for (const x of [-28, 28]) {
    washer(mount, nut, x, 344, 0, 5, 10, 2, 'y')
    hex(mount, x, 338, 0, 8, 6, 'y')
    cylinder(mount, nut, x, 348, 0, 4.9, 8)
  }
  batch(mount)
  for (const s of signs) instance(g, mount, s * 270)
  return batch(g)
}
function shell() {
  const g = group('CASING')
  for (const s of signs) {
    face(g, s * 264)
    box(g, zinc, s * 251, 0, 0, 2, 250, 524, 0.45)
    box(g, rail, s * 250, 126, 0, 8, 2, 524, 0.4)
    box(g, edge, s * 253, 116, 0, 2, 18, 522, 0.4)
    box(g, zinc, s * 253, -114.5, 0, 2, 21, 524, 0.5)
    for (const z of [-241, -120, 0, 120, 241]) {
      for (const y of [-115, 116]) {
        cylinder(g, nut, 255 * s, y, z, 3.9, 2, 'x')
        cylinder(g, shadow, 256.25 * s, y, z, 1.6, 0.5, 'x')
      }
    }
    for (const z of [-254, 254]) {
      box(g, rail, s * 253, 1, z, 2, 206, 16, 0.5)
      for (const y of [-85, -29, 29, 85]) cylinder(g, nut, s * 255, y, z, 3.5, 2, 'x')
    }
    // Painted dimensional arrow on each side, always pointing toward the outlet.
    box(g, coat, 252.5 * s, 37, 54, 1, 58, 152, 0.45)
    for (const z of [-157, 177]) {
      box(g, zinc, 253 * s, 0, z, 2, 194, 9, 0.96)
      for (const y of [-89, 89]) cylinder(g, nut, 255 * s, y, z, 3.4, 2, 'x')
    }
    // The two outward faces have opposite reading directions in local Z.
    box(g, shadow, 252.5 * s, 27, -88, 1, 79, 96, 0.47)
    box(g, edge, 253.5 * s, 27, -88, 1, 76, 93, 0.48)
    for (const y of [-4, 58]) for (const z of [-128, -48]) cylinder(g, nut, 254.8 * s, y, z, 2.3, 1.6, 'x')
    inscription(g, dataPlate, 254.08 * s, 27, -88, 72, 54).rotation.y = (s * pi) / 2
    const mark = polygon([
      [-60 * s, 0],
      [-27 * s, 20],
      [-27 * s, 7],
      [54 * s, 7],
      [54 * s, -7],
      [-27 * s, -7],
      [-27 * s, -20],
    ])
    extrude(g, label, mark, s * 253.8, 37, 54, 0.8).rotation.y = (-s * pi) / 2
  }
  const top = rect(492, 524)
  for (const x of [-210, 210]) for (const z of [-182, 182]) drill(top, x, z, 4.5)
  plate(g, zinc, top, 125, 2)
  for (const z of [-242, -88, 88, 242]) box(g, zinc, 0, 129, z, 414, 4, 9, 1.95)
  // Square return around the maintenance opening. Seal is compressed against the door.
  const sill = rect(508, 524)
  sill.holes.push(rect(426, 426, true, 0, 23))
  plate(g, rail, sill, -128, 3)
  const strip = rect(442, 441)
  strip.holes.push(rect(428, 428, true))
  plate(g, seal, strip, -131, 3, -23)
  const air = group('INLET', g)
  const baffle = rect(500, 412)
  baffle.userData = { segments: 56 }
  const throat = new Path()
  throat.absarc(0, 2, 107, 0, 2 * pi, true)
  baffle.holes.push(throat)
  plate(air, rail, baffle, 76, 2, -56)
  box(air, zinc, 0, -23.5, 151, 500, 203, 2)
  // The plenum divider crosses the hatch cutout. Close the last 6 mm down to the lid.
  box(air, rail, 0, -123.5, 155, 426, 3, 6)
  // Step out under the sill to meet the perimeter gasket on both sides.
  const dividerSeal = polygon([
    [-213, -125],
    [213, -125],
    [213, -128],
    [214, -128],
    [214, -131],
    [-214, -131],
    [-214, -128],
    [-213, -128],
  ])
  extrude(air, seal, dividerSeal, 0, 0, 150, 8)
  // Close the intake plenum above the discharge. Otherwise air bypasses the impeller.
  box(air, zinc, 0, 101.5, -261, 500, 47, 2)
  box(air, rail, 0, 119, -258, 500, 12, 4)
  for (let x = -212; x < 230; x += 106) cylinder(air, nut, x, 119, -263, 3, 2, 'z')
  turned(
    air,
    edge,
    [
      [88, 58],
      [88, 62],
      [89, 66],
      [91, 70],
      [95, 74],
      [101, 77],
      [107, 78],
      [118, 78],
      [118, 80],
      [107, 80],
      [101, 79],
      [94, 76],
      [89, 72],
      [87, 68],
      [86, 63],
      [86, 58],
      [88, 58],
    ],
    0,
    -58,
    112,
  )
  for (let i = 0; i < 8; i++) {
    const a = (i * pi) / 4
    cylinder(air, nut, 112 * Math.sin(a), 81, 112 * Math.cos(a) - 58, 3.7, 2)
  }
  batch(air)
  return batch(g)
}
function rotor() {
  const g = group('ROTOR')
  // Axis through the stationary bearing boss. Backplate, swept vanes and front shroud rotate together.
  turned(g, coat, [
    [48, 0],
    [136, 0],
    [139, 2],
    [139, 4],
    [48, 4],
    [48, 0],
  ])
  turned(g, coat, [
    [74, 132],
    [136, 132],
    [138, 133],
    [138, 135],
    [136, 136],
    [115, 137],
    [95, 142],
    [87, 142],
    [74, 136],
    [74, 132],
  ])
  const vane = group('VANE')
  const pts = []
  for (const d of [0, 1.8]) {
    const edge = []
    for (let i = 0; i <= 20; i++) {
      const t = i / 20,
        r = 75 + 61 * t,
        a = 0.12 * t + 0.42 * t * t + d / r
      edge.push([r * Math.cos(a), r * Math.sin(a)])
    }
    pts.push(...(d ? edge.reverse() : edge))
  }
  const bevel = 0.23
  const blade = extrude(vane, coat, polygon(pts), 0, 4, 0, 128, bevel)
  // Extrusion bevel is centred on the local Z axis before the blade is turned upright.
  blade.position.set(0, 4 + bevel, 0)
  blade.rotation.x = -pi / 2
  blade.geometry = toCreasedNormals(blade.geometry, pi / 6)
  batch(vane)
  for (let i = 0; i < 11; i++) instance(g, vane).rotation.y = (i * 2 * pi) / 11

  // Rolled intake lip and the ring of rivets fastening the shroud to the vane tabs.
  turned(
    g,
    edge,
    [
      [74, 134],
      [74, 136],
      [77, 137.39],
      [76.5, 138.1],
      [74, 137.3],
      [73.1, 136],
      [73.1, 134],
      [74, 134],
    ],
    0,
    0,
    112,
  )
  const rivet = group('SHROUD_RIVET')
  turned(
    rivet,
    nut,
    [
      [0, 0],
      [3.4, 0],
      [3.4, 0.65],
      [3, 1.05],
      [1.4, 1.4],
      [0, 1.4],
    ],
    0,
    0,
    18,
  )
  batch(rivet)
  const t = (122 - 75) / 61,
    phi = 0.12 * t + 0.42 * t * t + 0.9 / 122
  for (let i = 0; i < 11; i++) {
    const a = phi + (2 * pi * i) / 11
    instance(g, rivet, 122 * Math.cos(a), 136.4, -122 * Math.sin(a))
  }
  turned(g, shadow, [
    [0, -6],
    [45, -6],
    [48, -2],
    [48, 7],
    [52, 9],
    [52, 75],
    [48, 82],
    [40, 86],
    [0, 86],
  ])
  for (const y of [16, 24, 32, 40, 48, 56, 64]) washer(g, edge, 0, y, 0, 52, 54, 2, 'y')
  turned(g, edge, [
    [0, 86],
    [39, 86],
    [39, 89],
    [34, 92],
    [23, 92],
    [22, 95],
    [0, 95],
  ])
  cylinder(g, nut, 0, 98, 0, 13, 6, 'y', 40)
  hex(g, 0, 101, 0, 10, 6, 'y')
  for (let i = 0; i < 6; i++) {
    const a = (i * pi) / 3
    screw(g, 30 * Math.sin(a), 92, 30 * Math.cos(a), 'y')
    cylinder(g, nut, 62 * Math.sin(a), 5, 62 * Math.cos(a), 3.5, 2)
  }
  return batch(g)
}
function hinge(fixed, door, x) {
  const leaf = group('KNUCKLE', fixed)
  leaf.position.x = x
  cylinder(leaf, shadow, 0, -136, 210, 3.85, 81, 'x', 32)
  for (const s of signs) {
    cylinder(leaf, nut, s * 41, -136, 210, 6, 2, 'x')
    box(leaf, edge, 27 * s, -129.5, 225, 17, 3, 26, 0.6)
    screw(leaf, 27 * s, -131, 230, 'y', -1)
  }
  for (const [start, length, moving] of [
    [-38, 21, false],
    [-16.5, 33, true],
    [17, 21, false],
  ]) {
    const a = turned(moving ? door : leaf, nut, [
      [4, 0],
      [7.4, 0],
      [8, 0.6],
      [8, length - 0.6],
      [7.4, length],
      [4, length],
      [4, 0],
    ])
    a.position.set((moving ? x : 0) + start, -136, 210)
    a.rotation.z = -pi / 2
  }
  box(door, edge, x, -135.5, 189, 33, 3, 28, 0.65)
  for (const d of [-9, 9]) screw(door, x + d, -137, 183, 'y', -1)
  batch(leaf)
}
function hatch(fixed) {
  const pivot = group('SWING')
  pivot.position.set(...fan.pivot)
  const door = group('PANEL', pivot)
  door.position.copy(pivot.position).negate()
  const panel = rect(462, 445)
  // Z runs from −244 to 201.
  drill(panel, 0, 36.5, 13)
  for (const x of [-221, 221]) for (const z of [-211, -22, 157]) drill(panel, x, -21.5 - z, 3.25)
  plate(door, zinc, panel, -134, 3, -21.5)
  for (const s of signs) {
    box(door, rail, 229 * s, -140, -21.5, 4, 12, 443, 0.7)
    if (s < 0) box(door, rail, 0, -140, -239, 454, 12, 4, 0.7)
    else {
      box(door, rail, 0, -140, 196, 280, 12, 4, 0.7)
      for (const k of signs) box(door, rail, k * 201, -140, 196, 52, 12, 4, 0.7)
    }
    box(door, zinc, 189 * s, -137, -35, 10, 6, 325, 2.8)
    hinge(fixed, door, s * 158)
    // Captive fasteners retained on the moving cover when released.
    for (const z of [-211, -22, 157]) {
      washer(door, shadow, 221 * s, -135, z, 3, 6, 1, 'y')
      hex(door, 221 * s, -139, z, 5, 4, 'y')
      cylinder(door, nut, 221 * s, -133, z, 2.95, 4)
    }
  }
  const drive = group('DRIVE', door)
  drive.position.set(...fan.rotor)
  const motor = group('MOTOR', drive)
  turned(motor, shadow, [
    [0, -37],
    [69, -37],
    [71, -35],
    [71, -31],
    [46, -31],
    [40, -27],
    [36, -20],
    [36, -6],
    [0, -6],
  ])
  for (let i = 0; i < 8; i++) {
    const rib = group('FIN')
    box(rib, edge, 50, -22, 0, 29, 17, 2, 0.65)
    batch(rib)
    drive.add(rib)
    rib.rotation.y = (i * pi) / 4
    const a = (i * pi) / 4
    washer(door, nut, 61 * Math.sin(a), -136, -58 + 61 * Math.cos(a), 3.5, 7, 2, 'y')
    hex(door, 61 * Math.sin(a), -141, -58 + 61 * Math.cos(a), 5.8, 5, 'y')
  }
  batch(motor)
  drive.add(rotor())
  const terminals = group('JUNCTION', door)
  box(terminals, shadow, 133, -135, 124, 106, 2, 81, 0.9)
  box(terminals, polymer, 133, -155, 124, 106, 38, 81, 4)
  box(terminals, seal, 133, -175, 124, 105, 2, 80, 0.9)
  box(terminals, polymer, 133, -180, 124, 108, 8, 83, 3)
  box(terminals, edge, 133, -184.25, 124, 56, 0.5, 26, 0.22)
  inscription(terminals, boxPlate, 133, -184.58, 124, 54, 24).rotation.x = pi / 2
  for (const a of signs) for (const b of signs) screw(terminals, 133 + 43 * a, -184, 124 + 31 * b, 'y', -1)
  for (const [x, y, z, axis] of [
    [0, -134, -58, 'y'],
    [103, -157, 83.5, 'z'],
    [151, -157, 83.5, 'z'],
  ]) {
    const socket = group('GLAND', terminals)
    socket.position.set(x, y, z)
    if (axis === 'z') socket.rotation.x = pi / 2
    cylinder(socket, seal, 0, -2, 0, 14, 4)
    cylinder(socket, shadow, 0, -9, 0, 13, 10, 'y', 6)
    cylinder(socket, cable, 0, -16, 0, 10, 4)
    cylinder(socket, shadow, 0, -21, 0, 11.5, 6, 'y', 12)
    cylinder(socket, seal, 0, -25, 0, 8, 2)
    batch(socket)
  }
  cylinder(terminals, polymer, 151, -157, 56, 7, 3, 'z')
  const curve = new CatmullRomCurve3(
    [
      [0, -160, -58],
      [0, -184, -58],
      [12, -197, -52],
      [53, -192, -28],
      [94, -172, 8],
      [103, -157, 38],
      [103, -157, 57.5],
    ].map((p) => new Vector3(...p)),
  )
  add(terminals, cable, new TubeGeometry(curve, 64, 5.8, 16, false), 0, 0, 0)
  batch(terminals)
  batch(door)
  return pivot
}
const unit = group('INLINE_FAN')
const fixed = shell()
unit.add(fixed, hatch(fixed))
const flex = flexible(),
  support = hanger(),
  adapter = transition(),
  joint = coupling()
// Captive sleeves occupy the 2 mm roof thickness only on the detached hanger.
const loose = support.clone()
const spacers = group('SPACERS', loose)
for (const x of [-210, 210]) washer(spacers, shadow, x, 125, 0, 4, 7, 2, 'y')
batch(spacers)
const full = group('FAN_MODULE')
full.add(unit.clone())
for (const s of signs) {
  instance(full, support, 0, 0, s * 182)
  instance(full, flex, 0, 0, s * flexCenter)
  instance(full, adapter, 0, 0, s * reducerStart).rotation.y = s === 1 ? 0 : pi
  for (const z of [fan.half + 2, reducerStart - 2])
    instance(full, joint, 0, 0, s * z).rotation.y = s === 1 ? 0 : pi
}
let seed = 119
const noise = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) >>> 24) / 255
const cloth = png(128, 128, 1, (x, y) => [
  220 + Math.round(6 * Math.cos(((x + y) * pi) / 2) + 4 * Math.cos(((x - y) * pi) / 2) + 13 * noise()),
])
const grain = png(128, 128, 1, () => [242 + Math.round(13 * noise())])
const converted = new Set()
for (const [root, id] of [
  [unit, 'inline-fan'],
  [flex, 'flexible-joint'],
  [loose, 'fan-hanger'],
  [full, 'fan-module'],
]) {
  root.traverse((n) => {
    n.position.multiplyScalar(0.001)
    if (n.isMesh && !converted.has(n.geometry)) {
      n.geometry.scale(0.001, 0.001, 0.001)
      converted.add(n.geometry)
    }
  })
  await saveMetalwork(root, id, import.meta.url, {
    ...plates,
    'PVC cloth': [cloth, 'Woven coating'],
    'Petrol enamel': [grain, 'Enamel'],
  })
}

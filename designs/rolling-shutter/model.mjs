import {
  BoxGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Shape,
  Path,
  PlaneGeometry,
  TubeGeometry,
  CatmullRomCurve3,
  Vector3,
  Mesh,
  MeshStandardMaterial,
  InstancedMesh,
  AnimationClip,
  VectorKeyframeTrack,
  QuaternionKeyframeTrack,
  Quaternion,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { saveMetalwork } from '../../scripts/metalwork-glb.mjs'
import { badge } from '../roof-ac/plates.mjs'
import { png } from '../../scripts/glb-surfaces.mjs'
import { group, rng } from '../greenbelt/geometry.mjs'
import { height, width, count, initial, pose, track, shaft, speed } from './motion.ts'

const tau = Math.PI * 2,
  sides = [-1, 1],
  random = rng(73),
  maps = {},
  cache = new Map()
function mat(name, color, roughness = 0.44, metalness = 0.32, grain = 0) {
  if (grain) {
    const lines = Array.from({ length: 128 }, random)
    maps[name] = [
      png(128, 128, 1, (_, y) => [Math.round(255 - grain * (0.55 * random() + 0.45 * lines[y]))]),
      name + ' finish',
    ]
  }
  return new MeshStandardMaterial({ name, color, roughness, metalness })
}
const skin = mat('Pearl aluminium', 0xd0d6d8, 0.38, 0.54, 24),
  dark = mat('Graphite', 0x303941, 0.39, 0.42, 22),
  steel = mat('Galvanized', 0xb3bec6, 0.34, 0.69),
  silver = mat('Turned', 0xe0e5e5, 0.24, 0.81),
  rubber = mat('EPDM', 0x181e22, 0.76, 0.01),
  seam = mat('Shadow', 0x11181b, 0.58, 0.12),
  orange = mat('Traffic amber', 0xffac16, 0.39, 0.2),
  blue = mat('Enamel', 0x245065, 0.37, 0.43, 25),
  pale = mat('Powder', 0xe9e8dd, 0.46, 0.19),
  red = mat('Stop', 0xcd3323, 0.32, 0.14),
  green = mat('Pilot', 0x44c897, 0.25, 0.15),
  black = mat('Ink', 0x1e282e, 0.54, 0.08)
function mesh(p, m, g, x, y, z) {
  const o = new Mesh(g, m)
  o.position.set(x, y, z)
  p.add(o)
  return o
}
function cached(key, build) {
  if (!cache.has(key)) cache.set(key, build())
  return cache.get(key)
}
function box(p, m, x, y, z, w, h, d, r = 0) {
  const g = cached(['b', w, h, d, r].join(), () =>
    r ? new RoundedBoxGeometry(w, h, d, 1, r) : new BoxGeometry(w, h, d),
  )
  return mesh(p, m, g, x, y, z)
}
function pin(p, m, x, y, z, r, l, axis = 'z', n = 24) {
  const g = cached(['p', r, l, n].join(), () => new CylinderGeometry(r, r, l, n))
  const o = mesh(p, m, g, x, y, z)
  if (axis === 'z') o.rotation.x = Math.PI / 2
  if (axis === 'x') o.rotation.z = -Math.PI / 2
  return o
}
function face(points) {
  const s = new Shape()
  for (const [i, [x, y]] of points.entries())
    if (i) s.lineTo(x, y)
    else s.moveTo(x, y)
  return s.closePath()
}
function extrude(s, d) {
  return new ExtrudeGeometry(s, { depth: d, curveSegments: 18, bevelEnabled: false })
}
function plate(p, m, x, y, z, outline, d = 0.001) {
  return mesh(p, m, extrude(face(outline), d), x, y, z)
}
// Extrude the actual YZ section across the span. +Z is the service face.
function span(p, m, x, y, z, len, yz) {
  const g = extrude(face(yz.map(([v, w]) => [-w, v])), len).rotateY(Math.PI / 2)
  return mesh(p, m, g, x - len / 2, y, z)
}
function tag(parent, text, x, y, z, w) {
  const label = mat(text, 0xffffff, 0.51, 0.06)
  maps[text] = badge(text)
  const face = new PlaneGeometry(w, (w * 30) / 112)
  const uv = face.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i))
  mesh(parent, label, face, x, y, z)
}
function polygon(path, r, n) {
  for (let j = 0; j < n; j++) {
    const a = (j * tau) / n
    if (j) path.lineTo(r * Math.cos(a), r * Math.sin(a))
    else path.moveTo(r, 0)
  }
  return path.closePath()
}
function ring(p, m, x, y, z, outer, inner, length, axis = 'x', facets = 0) {
  const g = cached(['r', outer, inner, length, axis, facets].join(), () => {
    const s = new Shape(),
      hole = new Path()
    if (facets) polygon(s, outer, facets)
    else s.absarc(0, 0, outer, 0, tau, false)
    hole.absarc(0, 0, inner, 0, tau, true)
    s.holes.push(hole)
    const g = extrude(s, length).translate(0, 0, -length / 2)
    return axis === 'x' ? g.rotateY(Math.PI / 2) : axis === 'y' ? g.rotateX(-Math.PI / 2) : g
  })
  return mesh(p, m, g, x, y, z)
}
function bolt(p, x, y, z, r = 0.007, axis = 'z', sign = 1) {
  const fasten = (m, h, len, r, n) =>
    pin(
      p,
      m,
      x + (axis === 'x' ? sign * h : 0),
      y + (axis === 'y' ? sign * h : 0),
      z + (axis === 'z' ? sign * h : 0),
      r,
      len,
      axis,
      n,
    )
  fasten(silver, r * 0.13, r * 0.26, r * 1.32, 18)
  const geometry = cached('socket' + r, () => {
    const head = polygon(new Shape(), r, 6)
    head.holes.push(polygon(new Path(), r * 0.41, 6))
    return new ExtrudeGeometry(head, {
      depth: r * 0.62,
      bevelSize: r * 0.055,
      bevelThickness: r * 0.06,
      bevelSegments: 1,
    }).translate(0, 0, r * 0.32)
  })
  const head = mesh(p, steel, geometry, x, y, z)
  if (axis === 'x') head.rotation.y = (sign * Math.PI) / 2
  else if (axis === 'y') head.rotation.x = (-sign * Math.PI) / 2
  else if (sign < 0) head.rotation.y = Math.PI
  fasten(seam, r * 0.36, r * 0.2, r * 0.55, 12)
}
function wire(p, m, r, points) {
  return mesh(
    p,
    m,
    new TubeGeometry(new CatmullRomCurve3(points.map((v) => new Vector3(...v))), 48, r, 10, false),
    0,
    0,
    0,
  )
}
function batch(p) {
  const byMat = new Map()
  for (const o of [...p.children]) {
    if (!o.isMesh || o.name || o.isInstancedMesh) continue
    const items = byMat.get(o.material) ?? new Map()
    byMat.set(o.material, items)
    if (!items.has(o.geometry)) items.set(o.geometry, [])
    items.get(o.geometry).push(o)
    o.updateMatrix()
    p.remove(o)
  }
  let index = 0
  for (const [m, types] of byMat) {
    const pieces = []
    for (const [g, list] of types) {
      if (list.length >= 4) {
        const inst = new InstancedMesh(g, m, list.length)
        list.forEach((o, j) => inst.setMatrixAt(j, o.matrix))
        inst.name = p.name + '_Series' + index++
        p.add(inst)
      } else
        for (const o of list) pieces.push((g.index ? g.toNonIndexed() : g.clone()).applyMatrix4(o.matrix))
    }
    if (pieces.length) mesh(p, m, mergeGeometries(pieces), 0, 0, 0).name = p.name + '_Face' + index++
  }
}
function chevrons(p, x, y, z, len, h) {
  const n = Math.floor(len / (h * 2.4)),
    w = len / n
  for (let j = 0; j < n; j++) {
    const start = x - len / 2 + j * w
    plate(
      p,
      black,
      start,
      y,
      z,
      [
        [0, -h / 2],
        [w * 0.48, -h / 2],
        [w * 0.9, h / 2],
        [w * 0.42, h / 2],
      ],
      0.0006,
    )
  }
}
const root = group(null, 'RollingDoor')
const guides = group(root, 'Guides')
const half = width / 2
for (const sign of sides) {
  const rail = group(guides, sign === 1 ? 'RightGuide' : 'LeftGuide', sign * half, 0, 0)
  const x = (u) => sign * u
  // Open channels with a fixing leg, twin pile strips and a splayed mouth.
  box(rail, dark, x(0.076), 1.45, 0.006, 0.148, 2.9, 0.012, 0.002)
  box(rail, steel, x(0.081), 1.44, 0.025, 0.01, 2.88, 0.026, 0.001)
  box(rail, steel, x(0.081), 1.44, track, 0.01, 2.88, 0.044, 0.001)
  for (const side of sides) {
    const z = track + side * 0.026
    box(rail, steel, x(0.05), 1.44, z, 0.072, 2.88, 0.008, 0.001)
    box(rail, dark, x(0.007), 1.44, z, 0.014, 2.88, 0.008, 0.001)
    box(rail, rubber, x(0.008), 1.44, track + side * 0.017, 0.013, 2.88, 0.01, 0.001)
    const bell = span(rail, steel, x(0.043), 2.88, z, 0.086, [
      [0, -0.004],
      [0, 0.004],
      [0.074, 0.004 + side * 0.018],
      [0.074, -0.004 + side * 0.018],
    ])
    bell.name = 'Bell' + (sign + 2) + '_' + (side + 2)
  }
  box(rail, dark, x(0.044), 1.411, 0.102, 0.083, 2.822, 0.008, 0.0015)
  box(rail, steel, x(0.072), 1.41, 0.107, 0.009, 2.82, 0.002)
  for (let j = 0; j < 9; j++) {
    const y = 0.105 + j * 0.33
    bolt(rail, x(0.118), y, 0.012, 0.012)
    bolt(rail, x(0.045), y, 0.106, 0.006)
  }
  for (const y of [0.17, 0.4, 2.63]) box(rail, orange, x(0.028), y, 0.107, 0.026, 0.112, 0.002, 0.0009)
  box(rail, steel, x(0.122), 0.005, 0.062, 0.072, 0.01, 0.1, 0.002)
  bolt(rail, x(0.123), 0.01, 0.072, 0.01, 'y')
  batch(rail)
}
const support = group(root, 'Brackets')
const { y: cy, z: cz } = shaft
for (const sign of sides) {
  const x = sign * 1.512
  // The side plate and its bearing surround a continuous 40 mm shaft.
  const outline = face([
    [0.016, -0.27],
    [0.401, -0.27],
    [0.492, -0.179],
    [0.492, 0.18],
    [0.402, 0.27],
    [0.016, 0.27],
  ])
  const bore = new Path()
  bore.absarc(cz, 0, 0.037, 0, tau, true)
  outline.holes.push(bore)
  mesh(support, dark, extrude(outline, 0.012).rotateY(-Math.PI / 2), x + 0.006, cy, 0)
  box(support, steel, sign * 1.535, 3.236, 0.008, 0.082, 0.536, 0.016, 0.002)
  box(support, steel, sign * 1.508, 2.934, 0.009, 0.126, 0.068, 0.018, 0.002)
  // Strap the bearing plate to the exposed flange of the jamb, clear of the mouth.
  box(support, steel, sign * 1.518, 2.891, 0.022, 0.048, 0.114, 0.008, 0.001)
  box(support, dark, sign * 1.518, 2.867, 0.015, 0.046, 0.066, 0.006)
  for (const y of [2.851, 2.925]) bolt(support, sign * 1.518, y, 0.026, 0.008)
  for (const y of [2.99, 3.14, 3.32, 3.45]) bolt(support, sign * 1.555, y, 0.016, 0.011)
  ring(support, steel, x + sign * 0.016, cy, cz, 0.078, 0.021, 0.02)
  ring(support, black, x + sign * 0.032, cy, cz, 0.047, 0.0205, 0.012)
  for (let j = 0; j < 6; j++) {
    const a = (j * tau) / 6
    bolt(support, x + sign * 0.026, cy + 0.062 * Math.sin(a), cz + 0.062 * Math.cos(a), 0.008, 'x', sign)
  }
  for (const y of [3.095, 3.365])
    for (const z of [0.06, 0.421]) bolt(support, x + sign * 0.006, y, z, 0.009, 'x', sign)
}
batch(support)
const hood = group(root, 'Hood')
span(hood, dark, 0, cy, 0, 3.012, [
  [0.27, 0.005],
  [0.27, 0.403],
  [0.175, 0.493],
  [0.175, 0.48],
  [0.257, 0.398],
  [0.257, 0.005],
])
span(hood, dark, 0, cy, 0, 3.012, [
  [-0.175, 0.493],
  [-0.27, 0.403],
  [-0.27, 0.15],
  [-0.257, 0.15],
  [-0.257, 0.398],
  [-0.175, 0.48],
])
// Cut through the fascia. Each returned fin shades the opening behind it.
const grille = face([
  [-1.506, -0.175],
  [1.506, -0.175],
  [1.506, 0.175],
  [-1.506, 0.175],
])
for (let i = 0; i < 21; i++) {
  const x = 0.978 + i * 0.016
  const slot = new Path()
  slot.moveTo(x - 0.004, -0.042)
  slot.lineTo(x - 0.004, 0.042)
  slot.absarc(x, 0.042, 0.004, Math.PI, 0, true)
  slot.lineTo(x + 0.004, -0.042)
  slot.absarc(x, -0.042, 0.004, 0, -Math.PI, true)
  grille.holes.push(slot)
  box(hood, dark, x + 0.002, cy, 0.496, 0.011, 0.083, 0.002, 0.0007).rotation.y = 0.75
}
mesh(
  hood,
  dark,
  new ExtrudeGeometry(grille, { depth: 0.013, bevelEnabled: false, curveSegments: 4 }),
  0,
  cy,
  0.48,
)
for (const x of [-1.471, -0.51, 0.51, 1.471]) {
  box(hood, black, x, cy + 0.0065, 0.4934, 0.004, 0.321, 0.0008)
  for (const y of [cy - 0.139, cy + 0.139]) for (const s of sides) bolt(hood, x + s * 0.015, y, 0.493, 0.0055)
}
box(hood, steel, 0, cy + 0.17, 0.494, 2.995, 0.006, 0.002)
box(hood, orange, 0, cy - 0.16, 0.494, 2.995, 0.012, 0.002)
for (let j = 0; j < 3; j++)
  plate(
    hood,
    orange,
    -1.34 + j * 0.057,
    cy,
    0.493,
    [
      [-0.04, -0.061],
      [0, -0.061],
      [0.042, 0.061],
      [0.002, 0.061],
    ],
    0.002,
  )
box(hood, silver, -1.018, cy, 0.494, 0.29, 0.086, 0.002, 0.0007)
tag(hood, 'GF / 01', -1.018, cy, 0.4952, 0.282)
batch(hood)

const drum = group(root, 'Drum', 0, cy, cz)
pin(drum, dark, 0, 0, 0, 0.091, 2.923, 'x', 64)
pin(drum, silver, 0.076, 0, 0, 0.02, 3.292, 'x', 32)
for (const s of sides) {
  pin(drum, steel, s * 1.47, 0, 0, 0.084, 0.017, 'x', 48)
  pin(drum, dark, s * 1.49, 0, 0, 0.037, 0.023, 'x')
  for (let j = 0; j < 6; j++)
    bolt(drum, s * 1.4785, 0.059 * Math.cos((j * tau) / 6), 0.059 * Math.sin((j * tau) / 6), 0.007, 'x', s)
}
for (const x of [-1.32, -0.66, 0, 0.66, 1.32]) {
  pin(drum, steel, x, 0, 0, 0.11, 0.082, 'x', 64)
  box(drum, blue, x, 0, -0.114, 0.078, 0.035, 0.009, 0.001)
  box(drum, silver, x, 0, -0.12, 0.06, 0.008, 0.005)
}
batch(drum)
const drive = group(root, 'Drive', 1.56, cy, cz)
// Shaft-mounted right-angle gear unit, torque reaction and ribbed motor.
ring(drive, blue, 0.089, 0, 0, 0.117, 0.0205, 0.165)
ring(drive, dark, 0.005, 0, 0, 0.092, 0.0205, 0.01)
ring(drive, steel, 0.176, 0, 0, 0.109, 0.021, 0.013)
pin(drive, blue, 0.192, 0, 0, 0.084, 0.019, 'x', 40)
pin(drive, black, 0.204, 0, 0, 0.052, 0.008, 'x', 36)
pin(drive, steel, 0.21, 0, 0, 0.032, 0.006, 'x', 32)
for (let j = 0; j < 8; j++) {
  const a = (tau * j) / 8
  bolt(drive, 0.1825, 0.095 * Math.sin(a), 0.095 * Math.cos(a), 0.007, 'x')
}
box(drive, blue, 0.092, -0.068, 0.075, 0.159, 0.151, 0.105, 0.016)
box(drive, dark, 0.024, -0.101, 0.112, 0.02, 0.216, 0.034, 0.004)
box(drive, steel, -0.014, -0.165, 0.112, 0.056, 0.07, 0.028, 0.002)
bolt(drive, 0.034, -0.165, 0.112, 0.011, 'x')
const mx = 0.1,
  mz = 0.062
for (const [y, r, len, m] of [
  [-0.154, 0.089, 0.026, steel],
  [-0.179, 0.084, 0.024, blue],
  [-0.293, 0.069, 0.204, blue],
  [-0.402, 0.08, 0.016, steel],
]) {
  pin(drive, m, mx, y, mz, r, len, 'y', 40)
}
for (let j = 0; j < 26; j++) {
  const a = (tau * j) / 26
  box(
    drive,
    blue,
    mx + 0.074 * Math.sin(a),
    -0.293,
    mz + 0.074 * Math.cos(a),
    0.004,
    0.2,
    0.012,
    0.001,
  ).rotation.y = a
  box(
    drive,
    dark,
    mx + 0.078 * Math.sin(a),
    -0.463,
    mz + 0.078 * Math.cos(a),
    0.009,
    0.06,
    0.004,
    0.001,
  ).rotation.y = a
}
// Open fan cowl with an impeller recessed behind the guard.
ring(drive, dark, mx, -0.41875, mz, 0.072, 0.068, 0.0175, 'y')
ring(drive, dark, mx, -0.431, mz, 0.08, 0.068, 0.007, 'y')
ring(drive, dark, mx, -0.4975, mz, 0.08, 0.064, 0.009, 'y')
pin(drive, black, mx, -0.449, mz, 0.017, 0.078, 'y', 32)
for (let j = 0; j < 9; j++) {
  const a = (j * tau) / 9
  const blade = box(
    drive,
    blue,
    mx + 0.041 * Math.sin(a),
    -0.46,
    mz + 0.041 * Math.cos(a),
    0.016,
    0.004,
    0.054,
    0.0015,
  )
  blade.rotation.order = 'YXZ'
  blade.rotation.set(0.12, a, 0.56)
}
for (let j = 0; j < 3; j++)
  box(drive, dark, mx, -0.5, mz, 0.134, 0.004, 0.004, 0.001).rotation.y = (j * Math.PI) / 3
for (let j = 1; j < 5; j++) ring(drive, steel, mx, -0.5035, mz, 0.015 * j + 0.002, 0.015 * j, 0.003, 'y')
pin(drive, dark, mx, -0.5035, mz, 0.011, 0.003, 'y', 24)
for (const s of sides)
  for (const t of sides) {
    pin(drive, silver, mx + s * 0.056, -0.2925, mz + t * 0.056, 0.003, 0.217, 'y', 12)
    pin(drive, blue, mx + s * 0.056, -0.402, mz + t * 0.056, 0.008, 0.016, 'y')
    bolt(drive, mx + s * 0.056, -0.41, mz + t * 0.056, 0.005, 'y', -1)
  }
box(drive, blue, 0.165, -0.265, 0.062, 0.01, 0.092, 0.072, 0.002)
box(drive, blue, 0.202, -0.265, 0.062, 0.074, 0.127, 0.112, 0.009)
box(drive, dark, 0.239, -0.265, 0.062, 0.008, 0.128, 0.109, 0.003)
box(drive, steel, 0.245, -0.265, 0.062, 0.004, 0.119, 0.102, 0.0015)
for (const y of [-0.309, -0.221]) for (const z of [0.028, 0.096]) bolt(drive, 0.247, y, z, 0.004, 'x')
// Nameplate and retaining pins on the tops of the cooling ribs.
box(drive, silver, 0.1, -0.283, 0.144, 0.092, 0.055, 0.005, 0.0015)
box(drive, black, 0.1, -0.283, 0.147, 0.087, 0.05, 0.001)
tag(drive, 'GF / M1', 0.1, -0.274, 0.1477, 0.077)
tag(drive, 'A1 / 01', 0.1, -0.295, 0.1477, 0.062)
for (const s of sides)
  for (const t of sides) pin(drive, silver, 0.1 + s * 0.039, -0.283 + t * 0.021, 0.148, 0.0016, 0.001)
ring(drive, steel, 0.208, -0.338, 0.053, 0.016, 0.0082, 0.019, 'y', 8)
ring(drive, rubber, 0.208, -0.35575, 0.053, 0.012, 0.00765, 0.0165, 'y')
batch(drive)
const control = group(root, 'Control', 1.731, 1.31, 0)
for (const y of [-0.16, 0.16]) {
  box(control, steel, 0, y, 0.006, 0.154, 0.048, 0.012, 0.004)
  for (const x of [-0.06, 0.06]) bolt(control, x, y + Math.sign(y) * 0.012, 0.012, 0.005)
}
box(control, dark, 0, 0, 0.055, 0.179, 0.313, 0.086, 0.009)
box(control, rubber, 0, 0, 0.099, 0.18, 0.313, 0.006, 0.002)
box(control, pale, 0, 0, 0.116, 0.183, 0.316, 0.029, 0.007)
for (const s of sides) for (const t of sides) bolt(control, s * 0.075, t * 0.142, 0.1305, 0.0045)
box(control, black, 0, 0.094, 0.133, 0.143, 0.068, 0.008, 0.003)
box(control, blue, 0, 0.097, 0.137, 0.122, 0.039, 0.003, 0.001)
pin(control, green, 0.059, 0.069, 0.137, 0.004, 0.004)
for (let j = 0; j < 2; j++) {
  const x = -0.035 + j * 0.021
  for (const h of [-0.012, 0.012]) box(control, green, x, 0.097 + h, 0.139, 0.012, 0.002, 0.001)
  for (const h of [-0.006, 0.006])
    for (const s of sides) box(control, green, x + s * 0.007, 0.097 + h, 0.139, 0.002, 0.009, 0.001)
}
for (const s of sides) {
  const y = s > 0 ? 0.021 : -0.106
  box(control, dark, 0, y, 0.138, 0.095, 0.043, 0.016, 0.007)
  box(control, black, 0, y, 0.147, 0.084, 0.036, 0.007, 0.003)
  plate(
    control,
    pale,
    0,
    y,
    0.1505,
    [
      [-0.012, -s * 0.005],
      [0.012, -s * 0.005],
      [0, s * 0.008],
    ],
    0.001,
  )
}
pin(control, orange, 0, -0.042, 0.133, 0.039, 0.005)
pin(control, dark, 0, -0.042, 0.142, 0.026, 0.014)
pin(control, red, 0, -0.042, 0.158, 0.029, 0.018, 'z', 40)
pin(control, red, 0, -0.042, 0.169, 0.024, 0.005, 'z', 40)
box(control, pale, 0, -0.042, 0.172, 0.015, 0.015, 0.001)
for (const s of sides) {
  ring(control, steel, s * 0.043, 0.166, 0.055, 0.014, 0.0084, 0.019, 'y', 8)
  ring(control, black, s * 0.043, 0.18075, 0.055, 0.011, 0.0081, 0.0105, 'y')
}
batch(control)
const harness = group(root, 'Conduit')
for (const s of sides) {
  const x = 1.731 + s * 0.043
  const end = s > 0 ? 2.68 : 2.49
  pin(harness, dark, x, (end + 1.4665) / 2, 0.055, 0.008, end - 1.4665, 'y')
  for (const y of [1.565, 1.996, 2.409]) {
    box(harness, steel, x, y, 0.023, 0.034, 0.018, 0.046, 0.002)
    ring(harness, silver, x, y, 0.055, 0.012, 0.0082, 0.014, 'y')
    for (const side of sides) {
      box(harness, silver, x + side * 0.013, y, 0.048, 0.008, 0.014, 0.004, 0.001)
      bolt(harness, x + side * 0.013, y, 0.05, 0.0026)
    }
  }
  pin(harness, steel, x, end, 0.055, 0.012, 0.033, 'y', 12)
}
wire(harness, rubber, 0.0075, [
  [1.774, 2.68, 0.055],
  [1.774, 2.721, 0.055],
  [1.774, 2.755, 0.082],
  [1.768, 2.768, 0.243],
  [1.768, 2.802, 0.306],
  [1.768, 2.865, 0.306],
  [1.768, 2.9065, 0.306],
])
wire(harness, rubber, 0.0075, [
  [1.688, 2.49, 0.055],
  [1.688, 2.531, 0.055],
  [1.688, 2.571, 0.022],
  [1.688, 2.571, 0.006],
])
pin(harness, dark, 1.688, 2.571, 0.007, 0.021, 0.014)
batch(harness)

const curtain = group(root, 'Curtain')
const bottom = group(curtain, 'Bottom')
// The broad face stops inside the opening. Narrow end shoes run between the liners.
box(bottom, dark, 0, 0.056, track, 2.796, 0.076, 0.031, 0.002)
for (const s of sides) {
  box(bottom, black, s * 1.422, 0.055, track, 0.048, 0.075, 0.019, 0.002)
  for (const y of [0.032, 0.078]) pin(bottom, silver, s * 1.446, y, track, 0.004, 0.002, 'x', 12)
}
// Closed hollow seal with a flat contact patch and two retaining shoulders.
const bulb = face([
  [0, -0.006],
  [0.003, -0.011],
  [0.009, -0.014],
  [0.014, -0.013],
  [0.018, -0.009],
  [0.018, 0.009],
  [0.014, 0.013],
  [0.009, 0.014],
  [0.003, 0.011],
  [0, 0.006],
])
const voidPath = new Path()
voidPath.absellipse(0.009, 0, 0.0065, 0.0095, 0, tau, true)
bulb.holes.push(voidPath)
mesh(
  bottom,
  rubber,
  extrude(bulb, 2.796)
    .rotateZ(Math.PI / 2)
    .rotateY(Math.PI / 2),
  -1.398,
  0,
  track,
)

for (const side of sides) {
  box(bottom, steel, 0, 0.024, track + side * 0.016, 2.788, 0.012, 0.006, 0.001)
  box(bottom, orange, 0, 0.061, track + side * 0.017, 2.789, 0.054, 0.003, 0.001)
  const marking = group(bottom, 'Stripes' + (side + 2), 0, 0.061, track + side * 0.0185)
  if (side < 0) marking.rotation.y = Math.PI
  chevrons(marking, 0, 0, 0, 2.61, 0.048)
  batch(marking)
  for (let j = -4; j <= 4; j++) bolt(bottom, j * 0.314, 0.025, track + side * 0.019, 0.004, 'z', side)
}
batch(bottom)
const templates = []
for (let n = 0; n < 2; n++) {
  const p = group(null, 'Strip' + n)
  // Shallow convex slat with two rolled stiffening beads and a lower interlock.
  const profile = [
    [0.004, 0.001],
    [0.011, 0.004],
    [0.016, 0.0048],
    [0.018, 0.0035],
    [0.021, 0.00392],
    [0.023, 0.0055],
    [0.038, 0.0065],
    [0.052, 0.0055],
    [0.054, 0.0038],
    [0.057, 0.0035],
    [0.059, 0.0048],
    [0.064, 0.004],
    [0.071, 0.001],
  ]
  span(p, skin, 0, 0, 0, 2.89, [
    ...profile,
    ...profile
      .slice()
      .reverse()
      .map(([y, z]) => [y, z - 0.0018]),
  ])
  pin(p, steel, 0, 0, 0, 0.005, 2.893, 'x', 14)
  if (!n)
    for (const s of sides) {
      box(p, dark, s * 1.447, 0.0375, 0, 0.005, 0.064, 0.014, 0.001)
      for (const y of [0.017, 0.057]) pin(p, silver, s * 1.45, y, 0, 0.005, 0.003, 'x', 12)
    }
  batch(p)
  templates.push(p)
}
const slats = Array.from({ length: count }, (_, i) => {
  const o = templates[i % 2].clone()
  o.name = 'Slat' + i
  for (const c of o.children) c.name = o.name + '_' + c.material.name.replaceAll(' ', '')
  curtain.add(o)
  return o
})
pin(drum, silver, 0, 0, -shaft.r, 0.005, 2.89, 'x', 16).name = 'Anchor'
function set(h) {
  const { slats: state, turn } = pose(h)
  bottom.position.y = h
  drum.rotation.x = turn
  state.forEach(({ y, z, angle }, i) => {
    slats[i].position.set(0, y, z)
    slats[i].rotation.x = angle
  })
}
set(initial)
const frames = 280
const times = Array.from({ length: frames + 1 }, (_, j) => (j * height) / (frames * speed))
const states = times.map((t) => pose(t * speed))
function spin(angles) {
  const q = new Quaternion(),
    axis = new Vector3(1, 0, 0)
  const values = []
  for (const a of angles) {
    const rotation = q.setFromAxisAngle(axis, a).toArray()
    const i = values.length
    if (i && rotation[0] * values[i - 4] + rotation[3] * values[i - 1] < 0)
      for (let j = 0; j < 4; j++) rotation[j] *= -1
    values.push(...rotation)
  }
  return values
}
const tracks = [
  new VectorKeyframeTrack('Bottom.position', [0, height / speed], [0, 0, 0, 0, height, 0]),
  new QuaternionKeyframeTrack('Drum.quaternion', times, spin(states.map((s) => s.turn))),
]
for (const [i, slat] of slats.entries()) {
  // Keep the boundary samples on either side of constant straight travel.
  const rotations = states.map((s) => s.slats[i].angle)
  const keys = times
    .map((_, k) => k)
    .filter((k) => rotations[k] !== rotations[k - 1] || rotations[k] !== rotations[k + 1])
  const keyTimes = keys.map((k) => times[k])
  tracks.push(
    new VectorKeyframeTrack(
      slat.name + '.position',
      times,
      states.flatMap((s) => [0, s.slats[i].y, s.slats[i].z]),
    ),
    new QuaternionKeyframeTrack(slat.name + '.quaternion', keyTimes, spin(keys.map((k) => rotations[k]))),
  )
}
const clip = new AnimationClip('Open', height / speed, tracks)
await saveMetalwork(root, 'door', import.meta.url, maps, [clip])
for (const [part, id] of [
  [drive, 'drive'],
  [guides, 'guides'],
  [control, 'control'],
]) {
  const copy = part.clone()
  copy.position.set(0, 0, 0)
  await saveMetalwork(copy, id, import.meta.url, maps)
}

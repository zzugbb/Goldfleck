import {
  Group,
  Mesh,
  MeshStandardMaterial,
  BoxGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Shape,
  Path,
  CatmullRomCurve3,
  TubeGeometry,
  LatheGeometry,
  Vector2,
  Vector3,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { png } from '../../scripts/glb-surfaces.mjs'
export const signs = [-1, 1]
export const material = (name, color, roughness = 0.42, metalness = 0.12) =>
  new MeshStandardMaterial({ name, color, roughness, metalness })
export const coat = material('Mist powder coat', 0xced5d5, 0.52, 0.21),
  blue = material('Slate enamel', 0x416387, 0.39, 0.28),
  dark = material('Deep blue', 0x203951, 0.46, 0.28),
  black = material('Graphite rubber', 0x1c262b, 0.73, 0.01),
  steel = material('Stainless', 0xb7c2c8, 0.3, 0.8),
  alu = material('Satin aluminium', 0xb3bbbd, 0.36, 0.63),
  nut = material('Nickel', 0xdde1dd, 0.26, 0.82),
  amber = material('Orange ABS', 0xe77527, 0.43, 0.01),
  cyan = material('Marine ABS', 0x2a6290, 0.46, 0.01),
  white = material('Ivory', 0xf5f3e8, 0.42, 0.02),
  brass = material('Brass', 0xd09b49, 0.32, 0.72),
  mat = material('Dissipative rubber', 0x53968c, 0.68, 0.015),
  birch = material('Birch', 0xefbe82, 0.47, 0.01),
  edge = material('Veneer edge', 0xdeac75, 0.58, 0.01)
let seed = 712
const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
const pixels = (n, fn) => png(n, n, 1, (x, y) => [Math.round(fn(x, y))])
export const maps = {
  'Mist powder coat': [pixels(128, () => 243 + rand() * 12), 'Powder'],
  'Slate enamel': [pixels(128, () => 242 + rand() * 13), 'Lacquer'],
  'Dissipative rubber': [pixels(128, () => 236 + rand() * 19), 'Rubber'],
  'Satin aluminium': [pixels(128, (_, y) => 224 + 11 * Math.sin(y * 1.9) + 18 * rand()), 'Brushed'],
  Birch: [
    pixels(512, (x, y) => {
      const t = (x * Math.PI) / 256,
        w = y + 0.88 * Math.sin(4 * t + y / 32) + 1.52 * Math.cos(t - y / 53) + 1.2 * Math.sin(y / 10 + t)
      return (
        231 +
        3 * Math.sin(1.88 * w) +
        5 * Math.sin(0.31 * w) +
        3 * Math.cos(0.06 * w) +
        8 * rand() +
        4 * Math.cos(Math.floor(y / 64) * 2)
      )
    }),
    'Laminated birch',
  ],
  'Veneer edge': [
    pixels(128, (x, y) => 184 + 38 * ((y >> 3) % 2) + 13 * rand() + 6 * Math.sin(x * 0.098 + y * 0.4)),
    'Plywood plies',
  ],
}
export function group(name, parent, x = 0, y = 0, z = 0) {
  const o = new Group()
  o.name = name
  o.position.set(x, y, z)
  parent?.add(o)
  return o
}
export function instance(parent, template, x, y, z, name = template.name) {
  const o = template.clone()
  o.name = name
  o.position.set(x, y, z)
  parent.add(o)
  return o
}
function add(g, m, geo, x, y, z) {
  const o = new Mesh(geo, m)
  o.position.set(x, y, z)
  g.add(o)
  return o
}
export function box(g, m, x, y, z, w, h, d, r = 0) {
  return add(g, m, r ? new RoundedBoxGeometry(w, h, d, 1, r) : new BoxGeometry(w, h, d), x, y, z)
}
function orient(o, axis) {
  if (axis === 'z') o.rotation.x = Math.PI / 2
  if (axis === 'x') o.rotation.z = -Math.PI / 2
  return o
}
export function cyl(g, m, x, y, z, r, h, axis = 'y', n = 24) {
  return orient(add(g, m, new CylinderGeometry(r, r, h, n), x, y, z), axis)
}
export function turn(g, m, x, y, z, profile, axis = 'y', n = 32) {
  return orient(
    add(
      g,
      m,
      new LatheGeometry(
        profile.map((p) => new Vector2(...p)),
        n,
      ),
      x,
      y,
      z,
    ),
    axis,
  )
}
export function ring(g, m, x, y, z, inside, r, h, axis = 'y', n = 24) {
  const t = Math.min(0.5, h / 4, (r - inside) / 3),
    a = h / 2
  return turn(
    g,
    m,
    x,
    y,
    z,
    [
      [inside, -a],
      [r - t, -a],
      [r, -a + t],
      [r, a - t],
      [r - t, a],
      [inside, a],
      [inside, -a],
    ],
    axis,
    n,
  )
}
export function wire(g, m, r, pts, segments = 36) {
  return add(
    g,
    m,
    new TubeGeometry(new CatmullRomCurve3(pts.map((v) => new Vector3(...v))), segments, r, 12, false),
    0,
    0,
    0,
  )
}
export function polygon(pts, cut = false) {
  const p = cut ? new Path() : new Shape()
  for (const [i, [x, y]] of pts.entries())
    if (i) p.lineTo(x, y)
    else p.moveTo(x, y)
  return p.closePath()
}
export function rect(w, h, x = 0, y = 0, cut = false) {
  const a = w / 2,
    b = h / 2
  return polygon(
    [
      [x - a, y - b],
      [x + a, y - b],
      [x + a, y + b],
      [x - a, y + b],
    ],
    cut,
  )
}
export function hole(s, x, y, r) {
  const p = new Path()
  p.absarc(x, y, r, 0, Math.PI * 2, true)
  s.holes.push(p)
  return s
}
// Extrusion centred on the given point. XY faces +Z, -ZY faces +X, X(-Z) faces +Y.
export function plate(g, m, x, y, z, shape, d, axis = 'z', bevel = 0) {
  const geo = new ExtrudeGeometry(shape, {
    depth: d - 2 * bevel,
    bevelEnabled: !!bevel,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 2,
    curveSegments: 8,
  })
  geo.translate(0, 0, -d / 2 + bevel)
  if (axis === 'x') geo.rotateY(Math.PI / 2)
  if (axis === 'y') geo.rotateX(-Math.PI / 2)
  return add(g, m, geo, x, y, z)
}
export function bolt(g, x, y, z, axis = 'z', s = 1, r = 6) {
  const d = (k) => [
    x + (axis === 'x' ? k * s : 0),
    y + (axis === 'y' ? k * s : 0),
    z + (axis === 'z' ? k * s : 0),
  ]
  ring(g, steel, ...d(0.7), r * 0.44, r * 1.26, 1.4, axis, 16)
  cyl(g, nut, ...d(2.3), r, 2.4, axis, 16)
  ring(g, nut, ...d(4.3), r * 0.48, r * 0.99, 1.8, axis, 6)
  cyl(g, black, ...d(3.56), r * 0.47, 0.14, axis, 6)
}
// Batch only the fixed meshes of a subassembly. Preserve shared children and moving pivots.
export function batch(g) {
  const bins = new Map()
  for (const o of [...g.children]) {
    if (!o.isMesh) continue
    o.updateMatrix()
    const a = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry
    a.applyMatrix4(o.matrix)
    const m = o.material
    const { position: p, normal: n, uv } = a.attributes
    if (maps[m.name]) {
      for (let i = 0; i < p.count; i++) {
        const u = Math.abs(n.getX(i)) > 0.6 ? p.getZ(i) : p.getX(i)
        const v = Math.abs(n.getY(i)) > 0.6 ? p.getZ(i) : p.getY(i)
        uv.setXY(i, u / (m === birch ? 1500 : 170), v / (m === edge ? 40 : m === birch ? 600 : 120))
      }
    }
    if (!bins.has(m)) bins.set(m, [])
    bins.get(m).push(a)
    g.remove(o)
  }
  for (const [m, geos] of bins) add(g, m, mergeGeometries(geos), 0, 0, 0)
  return g
}

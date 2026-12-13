import {
  BoxGeometry,
  BufferGeometry,
  Float32BufferAttribute,
  Mesh,
  MeshStandardMaterial,
  Group,
  CylinderGeometry,
  Shape,
  Path,
  ExtrudeGeometry,
  TorusGeometry,
  Vector3,
  CurvePath,
  LineCurve3,
  TubeGeometry,
  Curve,
  LatheGeometry,
  Vector2,
  DoubleSide,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { saveMetalwork } from '../../scripts/metalwork-glb.mjs'
import { png } from '../../scripts/glb-surfaces.mjs'
import { body, mount, pipes, portZ, limits, spacing } from './layout.ts'

const mat = (name, color, roughness = 0.48, metalness = 0.18) =>
  new MeshStandardMaterial({ name, color, roughness, metalness })
const enamel = mat('Porcelain', 0xe1e0d6, 0.36),
  lip = mat('Edge', 0xc3c4bc, 0.43),
  dark = mat('Gasket', 0x252b2e, 0.82, 0)
const steel = mat('Galvanized', 0xc6cbcb, 0.57, 0.68),
  zinc = mat('Fasteners', 0xbfc4c5, 0.31, 0.78)
const mesh = mat('Enamel wire', 0x343b3e, 0.43, 0.42),
  brass = mat('Brass', 0xca9342, 0.32, 0.72)
const fan = mat('Rotor', 0x495155, 0.36, 0.06),
  coil = mat('Fins', 0xffffff, 0.46, 0.55)
const pipe = mat('Lagging', 0xadb4b1, 0.69, 0.08),
  hose = mat('Flexible conduit', 0x424b51, 0.6, 0.12)
const copper = mat('Copper', 0xc27748, 0.3, 0.76),
  ink = mat('Printed', 0x26373d),
  tag = mat('Label', 0xe9652c)
const membrane = mat('Boot', 0x495252, 0.76, 0),
  drain = mat('Base pan', 0x929b9d, 0.48, 0.5)
const sides = [-1, 1],
  pi = Math.PI
const v = (...args) => new Vector3(...args)
function group(name, parent, x = 0, y = 0, z = 0) {
  const g = new Group()
  g.name = name
  g.position.set(x, y, z)
  parent?.add(g)
  return g
}
function add(g, m, geometry, x, y, z) {
  const obj = new Mesh(geometry, m)
  obj.position.set(x, y, z)
  g.add(obj)
  return obj
}
function box(g, m, x, y, z, w, h, d, b = 0) {
  return add(g, m, b ? new RoundedBoxGeometry(w, h, d, 2, b) : new BoxGeometry(w, h, d), x, y, z)
}
function cyl(g, m, x, y, z, r, h, axis = 'y', n = 32) {
  const a = add(g, m, new CylinderGeometry(r, r, h, n), x, y, z)
  if (axis === 'z') a.rotation.x = pi / 2
  if (axis === 'x') a.rotation.z = -pi / 2
  return a
}
function ring(g, m, x, y, z, r, t, axis = 'z', n = 64) {
  const obj = add(g, m, new TorusGeometry(r, t, 8, n), x, y, z)
  if (axis === 'x') obj.rotation.y = pi / 2
  if (axis === 'y') obj.rotation.x = pi / 2
  return obj
}
function sleeve(g, m, x, y, z, profile) {
  return add(
    g,
    m,
    new LatheGeometry(
      profile.map((p) => new Vector2(...p)),
      48,
    ),
    x,
    y,
    z,
  )
}
// Keep each selectable assembly separate while sharing its meshes between the two units.
function batch(g) {
  const parts = new Map()
  for (const child of g.children.slice()) {
    if (!child.isMesh) continue
    const m = child.material
    child.updateMatrix()
    const geo = child.geometry.index ? child.geometry.toNonIndexed() : child.geometry
    geo.applyMatrix4(child.matrix)
    if ([steel, coil, enamel, pipe].includes(m)) {
      const { position: p, uv, normal } = geo.attributes
      for (let i = 0; i < p.count; i++) {
        const x = Math.abs(normal.getX(i)),
          y = Math.abs(normal.getY(i)),
          z = Math.abs(normal.getZ(i))
        const scale = m === coil ? 80 : m === steel ? 285 : 160
        uv.setXY(
          i,
          (x > Math.max(y, z) ? p.getZ(i) : p.getX(i)) / scale,
          (y > Math.max(x, z) ? p.getZ(i) : p.getY(i)) / scale,
        )
      }
    }
    if (!parts.has(m)) parts.set(m, [])
    parts.get(m).push(geo)
    g.remove(child)
  }
  for (const [m, geos] of parts) add(g, m, mergeGeometries(geos), 0, 0, 0)
  return g
}
function slot(s, x, z, r, half = 0) {
  const hole = new Path()
  hole.absarc(x, -z + half, r, 0, pi, false)
  hole.absarc(x, -z - half, r, pi, 2 * pi, false)
  hole.closePath()
  s.holes.push(hole)
}
function sheet(g, m, s, x, y, z, h, floor = true) {
  const geo = new ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 16 })
  if (floor) geo.rotateX(-pi / 2)
  return add(g, m, geo, x, y, z)
}
function rect(w, d) {
  const a = w / 2,
    b = d / 2
  return new Shape().moveTo(-a, -b).lineTo(-a, b).lineTo(a, b).lineTo(a, -b).closePath()
}
function screw(g, x, y, z, axis = 'z', sign = 1) {
  const face = axis === 'z'
  const at = (h) => (face ? [x, y, z + h * sign] : [x + h * sign, y, z])
  cyl(g, zinc, ...at(0.55), 5, 1.1, axis, 20)
  cyl(g, zinc, ...at(2), 3.9, 2.1, axis, 6)
  for (const width of [1, 5]) box(g, dark, ...at(3.08), face ? width : 0.16, 6 - width, face ? 0.16 : width)
}
const { fanX: fx, fanY: fy } = body
function rotor(g) {
  // Swept, pitched blades with a rounded trailing tip.
  const blades = group('ROTOR', g, fx, fy, 65)
  const a = [],
    uv = [],
    idx = []
  for (let i = 0; i <= 32; i++)
    for (let j = 0; j <= 20; j++) {
      const u = i / 32,
        t = j / 20
      const angle = u * u * 0.59 + (t - 0.5) * (1.02 + 0.37 * Math.sin(pi * u))
      const r = 49 + u * (174 - 29 * (2 * t - 1) ** 4)
      a.push(r * Math.cos(angle), r * Math.sin(angle), (t - 0.5) * (45 + u * 37) + 14 * Math.sin(pi * t) * u)
      uv.push(u, t)
      const k = a.length / 3 - 1
      if (i && j) idx.push(k - 22, k - 1, k, k - 22, k, k - 21)
    }
  const geom = new BufferGeometry()
  geom.setAttribute('position', new Float32BufferAttribute(a, 3))
  geom.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  geom.setIndex(idx)
  geom.computeVertexNormals()
  fan.side = DoubleSide
  for (let i = 0; i < 3; i++) add(blades, fan, geom, 0, 0, 0).rotation.z = (i * 2 * pi) / 3 + 0.1
  cyl(blades, fan, 0, 0, 0, 59, 80, 'z', 64)
  cyl(blades, dark, 0, 0, 42, 35, 4, 'z')
  cyl(blades, zinc, 0, 0, 48, 10, 9, 'z', 6)
  for (const r of [20, 48, 55]) ring(blades, fan, 0, 0, 40, r, 1.8)
  batch(blades)
}
function front(root) {
  const g = group('FAN', root)
  const fascia = rect(774, 651)
  slot(fascia, fx, 0, 237)
  sheet(g, enamel, fascia, 0, fy, 139.5, 3, false)
  const shroud = sleeve(g, mesh, fx, fy, 0, [
    [238, 49],
    [229, 79],
    [229, 129],
    [234, 138],
    [237, 139.5],
    [237, 142.5],
    [232, 140],
    [226, 130],
    [226, 78],
    [235, 49],
    [238, 49],
  ])
  shroud.rotation.x = pi / 2
  ring(g, lip, fx, fy, 142.5, 238, 3, 'z', 128)
  const grille = group('GUARD', g)
  for (const r of [225, 235]) ring(grille, mesh, fx, fy, 149, r, 2.2, 'z', 128)
  rotor(g)
  for (let i = -24; i <= 24; i++) cyl(grille, mesh, fx + i * 10, fy, 155, 1.55, 496, 'y', 10)
  for (let i = -4; i <= 4; i++) cyl(grille, mesh, fx, fy + i * 60, 151.8, 1.9, 496, 'x', 12)
  for (const s of sides) {
    box(grille, mesh, fx + s * 248, fy, 149, 8, 500, 14, 3)
    box(grille, mesh, fx, fy + s * 248, 149, 493, 8, 14, 3)
    for (const k of sides) {
      cyl(grille, mesh, fx + s * 234, fy + k * 234, 148, 13, 11, 'z', 24)
      screw(grille, fx + s * 234, fy + k * 234, 154)
    }
  }
  batch(grille)
  for (let i = 0; i < 4; i++) {
    const h = i === 0 ? 382 : 271
    box(g, lip, 193 + 42 * i, 86 + h / 2, 142, 29, h, 5, 2)
    box(g, enamel, 193 + 42 * i, 86 + h / 2, 144, 23, h - 5, 6, 3)
  }
  for (const [y, w, x] of [
    [56, 724, 0],
    [665, 505, fx],
  ]) {
    box(g, lip, x, y, 142, w, 14, 5, 2)
    box(g, enamel, x, y, 144, w - 6, 10, 5, 2)
  }
  // Identification strip, recessed fasteners and pressed returns.
  box(g, ink, 269, 613, 143, 152, 41, 2, 1)
  for (let i = 0; i < 3; i++) box(g, tag, 211 + i * 10, 613, 144.4, 6, 21, 0.9).rotation.z = -0.32
  for (const [y, w] of [
    [620, 86],
    [612, 68],
    [605, 48],
  ])
    box(g, lip, 248 + w / 2, y, 144.4, w, 3, 0.9)
  for (const x of [-360, 0, 360]) screw(g, x, 42, 142.5)
  for (const x of [-365, 365]) for (const y of [108, 610]) screw(g, x, y, 142.5)
  batch(g)
}
function housing(unit) {
  const g = group('CASE', unit)
  const pan = rect(788, 278)
  slot(pan, 0, -98.5, 21)
  sheet(g, drain, pan, 0, 10, 0, 7)
  sleeve(g, drain, 0, 4, -98.5, [
    [21, 0],
    [24, 0],
    [24, 6],
    [21, 6],
    [21, 0],
  ])
  for (const k of sides) {
    box(g, lip, 0, 26, k * 136, 791, 19, 13, 3)
    box(g, enamel, k * 384, 354, 0, 9, 674, 280, 4)
    if (k === 1) box(g, enamel, 393, 354, 0, 14, 675, 280, 6)
    box(g, enamel, k * 390, 354, 137, 18, 671, 11, 4)
    box(g, enamel, k * 390, 354, -137, 18, 671, 11, 4)
    box(g, dark, 0, 688, k * 139, 774, 3, 5)
  }
  box(g, enamel, 0, 698, 0, 800, 24, 285, 8)
  for (let i = -1; i <= 1; i++) box(g, enamel, 0, 709, i * 85, 732, 10, 76, 5)
  box(g, mesh, 0, 353, -106, 766, 671, 14)
  box(g, dark, 203, 356, 0, 6, 665, 202)
  box(g, mesh, fx, 365, -52, 28, 665, 25)
  cyl(g, mesh, fx, fy, -6, 67, 68, 'z')
  for (const x of [-372, 372]) for (const y of [64, 655]) screw(g, x, y, -142.5, 'z', -1)
  // Coil broad face, vertical ribs, return fins and punched inlet slots.
  const back = group('INTAKE', unit)
  box(back, coil, 0, 354, -123, 752, 655, 20)
  for (let j = 0; j < 30; j++) box(back, mesh, 0, 42 + j * 21, -133.4, 748, 1.6, 1.5)
  for (const x of [-373, -122, 122, 373]) box(back, lip, x, 354, -138, 9, 660, 9, 2)
  for (let i = 0; i <= 4; i++) box(back, lip, 0, 30 + 162 * i, -138, 751, 6, 8, 2)
  box(back, coil, -390, 354, 0, 3, 639, 202)
  for (let j = 0; j <= 29; j++) {
    box(back, enamel, -396, 39 + j * 21.7, 0, 8, 5, 219, 1.5)
    box(back, lip, -394, 35 + j * 21.7, 0, 8, 2, 206, 0.8).rotation.z = -0.68
  }
  for (const z of [-118, 0, 118]) box(back, enamel, -394, 354, z, 12, 653, Math.abs(z) < 100 ? 8 : 34, 1.5)
  box(back, lip, -409, 667, 0, 21, 15, 78, 5)
  box(back, dark, -406, 659, 0, 15, 4, 67, 2)
  box(back, enamel, -418, 665, 0, 8.6, 17, 81, 4)
  for (const z of [-118, 118]) for (const y of [51, 357, 643]) screw(back, -400, y, z, 'x', -1)
  batch(back)
  // Two rear open notches and two front oblong slots. All four fasteners share the support axes.
  const feet = group('FEET', unit)
  for (const x of [-mount.halfPitch, mount.halfPitch]) {
    const s = rect(40, 344.5)
    slot(s, 0, mount.halfDepth, 5, 5.5)
    const fork = new Shape().moveTo(-20, -172.25).lineTo(-20, 172.25).lineTo(-5, 172.25).lineTo(-5, 152)
    fork.absarc(0, 152, 5, pi, 2 * pi, false)
    fork.lineTo(5, 172.25).lineTo(20, 172.25).lineTo(20, -172.25).closePath()
    fork.holes = s.holes
    sheet(feet, steel, fork, x, 0, 0, 3)
    for (const k of sides) box(feet, steel, x + k * 18, 6.5, 0, 4, 7, 277, 1)
  }
  batch(feet)
  batch(g)
}
function service(unit) {
  const g = group('VALVES', unit)
  // Cast bodies, stem caps, open flares and the gas service port.
  for (const { id, y, diameter } of pipes) {
    box(g, steel, 400, y, portZ, 5, 46, 63, 2)
    for (const s of sides) screw(g, 402, y + 12 * s, portZ + 23 * s, 'x')
    cyl(g, brass, 425, y, portZ, 13, 46, 'x')
    cyl(g, brass, 437, y, portZ, 15, 13, 'x', 6)
    cyl(g, brass, 424, y + 9, portZ, 10, 18)
    cyl(g, brass, 424, y + 21, portZ, 14, 14, 'y', 6)
    ring(g, brass, 424, y + 14, portZ, 11, 1.6, 'y')
    if (id === 'GAS') {
      cyl(g, brass, 422, y, portZ + 18, 7, 25, 'z')
      cyl(g, zinc, 422, y, portZ + 33, 10, 12, 'z', 6)
    }
    const r = diameter / 2
    sleeve(g, brass, 448, y, portZ, [
      [r, 0],
      [10, 0],
      [10, 16],
      [9, 18],
      [r, 18],
      [r, 0],
    ]).rotation.z = -pi / 2
    for (let i = 0; i < 5; i++) ring(g, brass, 450 + i * 1.8, y, portZ, 10, 0.63, 'x', 24)
  }
  batch(g)
  const hood = group('HOOD', unit)
  // Formed rain hood, open below. The valve view removes it to expose the joints.
  box(hood, enamel, 439, 215, 28, 84, 6, 132, 3)
  for (const s of sides) box(hood, enamel, 439, 127, 28 + 64 * s, 84, 172, 4, 2)
  const cheek = rect(128, 169)
  for (const p of pipes) slot(cheek, 0, 126 - p.y, 24)
  // Rotate a vertical sheet so its local Y remains the valve height.
  sheet(hood, enamel, cheek, 477, 126, 28, 4, false).rotation.y = pi / 2
  batch(hood)
  const panel = group('POWER', unit)
  box(panel, lip, 400, 488, 42, 6, 327, 123, 3)
  box(panel, enamel, 410, 488, 42, 20, 315, 112, 8)
  box(panel, dark, 419, 595, 42, 4, 49, 78, 2)
  box(panel, lip, 427, 614, 42, 22, 18, 87, 6)
  box(panel, enamel, 432, 613, 42, 12, 24, 90, 5)
  for (let j = 0; j < 6; j++) box(panel, lip, 420, 531 - j * 8, 42, 6, 4, 77, 2)
  for (const s of sides) for (const y of [346, 631]) screw(panel, 420, y, 42 + 43 * s, 'x')
  box(panel, ink, 420, 418, 42, 1, 71, 75)
  for (let i = 0; i < 10; i++) box(panel, lip, 421, 444 - i * 6, 43 + (i % 3) * 4, 1, 2, 61 - (i % 3) * 8)
  box(panel, tag, 421, 458, 42, 1, 6, 75)
  cyl(panel, dark, 425, 349, 90, 12, 11, 'x', 6)
  cyl(panel, zinc, 434, 349, 90, 10, 7, 'x')
  batch(panel)
}
function support() {
  const g = group('STAND')
  for (const s of sides) {
    const x = s * mount.halfPitch
    box(g, dark, x, 5, 0, 100, 10, 515, 4)
    box(g, steel, x, 14, 0, 96, 8, 486, 3)
    for (const k of sides) {
      const z = k * mount.halfDepth
      box(g, steel, x, 79, z, 56, 122, 62, 3)
      box(g, steel, x, 78, z, 47, 119, 65, 2)
      for (const j of sides) {
        const rib = new Shape().moveTo(0, 0).lineTo(38, 0).lineTo(0, 62).closePath()
        sheet(g, steel, rib, x + j * 2, 18, z + k * 31, 4, false).rotation.y = (-k * pi) / 2
      }
      for (const dx of [-37, 37]) cyl(g, zinc, x + dx, 21, z, 6, 6, 'y', 6)
    }
    // Open channel with a drilled top plate, load spreaders and elastomer pads.
    const top = rect(82, 460)
    for (const k of sides) slot(top, 0, k * mount.halfDepth, 5.5)
    sheet(g, steel, top, x, 174, 0, 6)
    for (const k of sides) {
      box(g, steel, x + k * 38, 157, 0, 6, 34, 460)
      box(g, steel, x + k * 17.5, 143, 0, 35, 6, 460)
      const z = k * mount.halfDepth
      for (const [m, y, h] of [
        [zinc, 180, 3],
        [dark, 183, 14],
        [zinc, 197, 3],
      ]) {
        const pad = rect(52, 47)
        slot(pad, 0, 0, 5.5)
        sheet(g, m, pad, x, y, z, h)
      }
      cyl(g, zinc, x, 194, z, 4, 42)
      cyl(g, zinc, x, 171, z, 7, 6, 'y', 6)
      cyl(g, drain, x, 204, z, 9, 2)
      cyl(g, zinc, x, 208, z, 7.6, 6, 'y', 6)
      for (let j = 0; j < 4; j++) ring(g, drain, x, 211.4 + j, z, 4, 0.34, 'y', 24)
    }
  }
  box(g, steel, 0, 113, 0, 450, 32, 38, 2)
  for (const x of [-230, 230]) {
    box(g, steel, x, 121, 0, 10, 38, 56)
    for (const z of [-19, 19]) cyl(g, zinc, x, 121, z, 5, 15, 'x', 6)
  }
  return batch(g)
}
// Exact quarter-circle between two tangent runs.
class Bend extends Curve {
  constructor(x, y, z, r) {
    super()
    Object.assign(this, { x, y, z, r })
  }
  getPoint(t, target = new Vector3()) {
    const a = (t * pi) / 2
    return target.set(this.x - this.r + this.r * Math.sin(a), this.y - this.r + this.r * Math.cos(a), this.z)
  }
}
function elbow(g, m, start, y, z, x, r, outer) {
  const path = new CurvePath()
  const arc = new Bend(x, y, z, r)
  path.add(new LineCurve3(v(start, y, z), arc.getPoint(0)))
  path.add(arc)
  path.add(new LineCurve3(arc.getPoint(1), v(x, 0, z)))
  add(g, m, new TubeGeometry(path, 80, outer, 24, false), 0, 0, 0)
}
function boot(parent, x, z, r) {
  const g = group('FLASHING', parent, x, 0, z)
  sleeve(g, membrane, 0, 0, 0, [
    [r, 0],
    [r + 19, 0],
    [r + 19, 3],
    [r + 17, 5],
    [r + 15, 6],
    [r + 9, 34],
    [r + 7, 41],
    [r + 5, 54],
    [r + 5, 80],
    [r, 80],
    [r, 0],
  ])
  for (const [h, d] of [
    [11, 14],
    [33, 10],
    [50, 6],
    [78, 5],
  ])
    ring(g, dark, 0, h, 0, r + d, 1.6, 'y')
  sleeve(g, zinc, 0, 64, 0, [
    [r + 5, 0],
    [r + 6, 0],
    [r + 6, 10],
    [r + 5, 10],
    [r + 5, 0],
  ])
  box(g, zinc, 0, 69, r + 7, 14, 8, 6, 1)
  cyl(g, zinc, 1, 69, r + 10, 3, 17, 'x', 12)
  cyl(g, zinc, 11, 69, r + 10, 4, 5, 'x', 6)
  batch(g)
}
function connections(parent) {
  const g = group('LINES', parent)
  for (const p of pipes) {
    const y = p.y + mount.height
    const branch = group(p.id, g)
    cyl(branch, brass, 468, y, portZ, p.id === 'GAS' ? 15 : 13, 18, 'x', 6)
    ring(branch, brass, 477, y, portZ, 9, 1.2, 'x')
    cyl(branch, copper, 479, y, portZ, p.diameter / 2, 12, 'x')
    cyl(branch, dark, 484, y, portZ, p.radius + 1, 4, 'x')
    elbow(branch, pipe, 485, y, portZ, p.x, p.bend, p.radius)
    for (const x of [490, 510, p.x - p.bend - 14]) ring(branch, lip, x, y, portZ, p.radius, 0.9, 'x')
    cyl(branch, p.id === 'GAS' ? ink : tag, 526, y, portZ, p.radius + 0.35, 12, 'x')
    cyl(branch, copper, p.x, 4, portZ, p.diameter / 2, 8)
    batch(branch)
    boot(g, p.x, portZ, p.radius)
  }
  const flex = group('CONDUIT', g)
  elbow(flex, hose, 437.5, 549, 90, 538, 66, 8)
  for (let y = 84; y < 481; y += 6) ring(flex, hose, 538, y, 90, 8, 0.91, 'y', 16)
  for (let i = 0; i < 18; i++) {
    const a = (i * pi) / 36
    ring(flex, hose, 472 + 66 * Math.sin(a), 483 + 66 * Math.cos(a), 90, 8, 0.91, 'x', 16).rotation.set(
      0,
      pi / 2,
      -a,
      'ZXY',
    )
  }
  for (let x = 441; x < 472; x += 6) ring(flex, hose, x, 549, 90, 8, 0.91, 'x', 16)
  boot(g, 538, 90, 8)
  batch(flex)
}
const outer = group('OUTDOOR')
housing(outer)
front(outer)
service(outer)
const stand = support()
const lines = group('SERVICES')
connections(lines)
const pair = group('ROOF_AC')
const placement = spacing(limits.initial)
for (const [id, x] of [
  ['AC_01', placement.left],
  ['AC_02', placement.right],
]) {
  const station = group(id, pair, x)
  const unit = outer.clone()
  unit.position.y = mount.height
  station.add(unit, stand.clone())
  station.add(lines.clone())
}
const maps = {
  Fins: [
    png(256, 256, 3, (x, y) => {
      const a = [81, 121, 138, 129, 95, 76, 54, 36][x % 8] + (y % 7 === 0 ? 6 : 0)
      return [a * 0.66, a, a * 1.13]
    }),
    'Folded fins',
  ],
}
let state = 821
for (const [name, grain] of [
  ['Porcelain', 8],
  ['Lagging', 24],
]) {
  maps[name] = [
    png(128, 128, 1, () => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0
      return [255 - (grain * state) / 4294967296]
    }),
    name,
  ]
}
const converted = new Set()
for (const [root, file] of [
  [outer, 'outdoor-unit'],
  [stand, 'roof-stand'],
  [pair, 'roof-ac'],
]) {
  root.traverse((n) => {
    n.position.multiplyScalar(0.001)
    if (n.isMesh && !converted.has(n.geometry)) {
      n.geometry.scale(0.001, 0.001, 0.001)
      converted.add(n.geometry)
    }
  })
  await saveMetalwork(root, file, import.meta.url, maps)
}

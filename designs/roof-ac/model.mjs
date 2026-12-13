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
  PlaneGeometry,
  ExtrudeGeometry,
  TorusGeometry,
  LatheGeometry,
  Vector2,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { saveMetalwork } from '../../scripts/metalwork-glb.mjs'
import { png } from '../../scripts/glb-surfaces.mjs'
import { body, mount, pipes, skirt, portZ, limits, spacing } from './layout.ts'
import { badge, servicePlate } from './plates.mjs'

const mat = (name, color, roughness = 0.48, metalness = 0.18) =>
  new MeshStandardMaterial({ name, color, roughness, metalness })
const enamel = mat('Porcelain', 0xdadbd4, 0.33, 0.09),
  lip = mat('Edge', 0xc3c4bc, 0.43),
  dark = mat('Gasket', 0x252b2e, 0.82, 0)
const steel = mat('Galvanized', 0xb8bfc1, 0.57, 0.72),
  zinc = mat('Fasteners', 0xa4aaab, 0.27, 0.82)
const mesh = mat('Chassis', 0x292f32, 0.53, 0.26),
  wire = mat('Enamel wire', 0xc7c9c4, 0.39, 0.17),
  brass = mat('Brass', 0xbc8a48, 0.395, 0.79)
const fan = mat('Rotor', 0x3e4749, 0.39, 0.06),
  coil = mat('Fins', 0xffffff, 0.51, 0.42)
const pipe = mat('Lagging', 0xadb4b1, 0.69, 0.08),
  hose = mat('Flexible conduit', 0x424b51, 0.6, 0.12)
const copper = mat('Copper', 0xc27748, 0.3, 0.76),
  ink = mat('Printed', 0x26373d),
  tag = mat('Label', 0xe9652c)
const membrane = mat('Boot', 0x495252, 0.76, 0),
  drain = mat('Base pan', 0x929b9d, 0.48, 0.5)
const sides = [-1, 1],
  pi = Math.PI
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
  let geometry = new CylinderGeometry(r, r, h, n)
  if (n === 6) {
    // Wrench flats need separate normals across each edge.
    geometry = geometry.toNonIndexed()
    geometry.computeVertexNormals()
  }
  const a = add(g, m, geometry, x, y, z)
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
    // A shared screw head keeps its own transform at each fixing.
    if (!child.isMesh || child.geometry === screwHead) continue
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
        const scale = m === coil ? 80 : m === steel ? 168 : 91
        uv.setXY(
          i,
          ((child.userData.returnCore ?? (x > Math.max(y, z))) ? p.getZ(i) : p.getX(i)) / scale,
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
// A recessed drive with a floor behind the opening. Keep the bevel
// separate from the washer so both remain visible at grazing angles.
function fastenerHead() {
  const head = new Shape()
  for (let i = 0; i < 6; i++) {
    const a = i * pi / 3
    head[i ? 'lineTo' : 'moveTo'](3.65 * Math.cos(a), 3.65 * Math.sin(a))
  }
  head.closePath()
  const r = 0.68, length = 2.45
  const recess = new Path().moveTo(r, -r)
    .lineTo(length, -r).lineTo(length, r).lineTo(r, r)
    .lineTo(r, length).lineTo(-r, length).lineTo(-r, r)
    .lineTo(-length, r).lineTo(-length, -r).lineTo(-r, -r)
    .lineTo(-r, -length).lineTo(r, -length).closePath()
  head.holes.push(recess)
  return new ExtrudeGeometry(head, {
    depth: 1.6, bevelSegments: 1, bevelSize: 0.22, bevelThickness: 0.22,
  })
}
const screwHead = fastenerHead()
function screw(g, x, y, z, axis = 'z', sign = 1) {
  const face = axis === 'z'
  const at = (h) => (face ? [x, y, z + h * sign] : [x + h * sign, y, z])
  cyl(g, drain, ...at(0.55), 5, 1.1, axis, 24)
  cyl(g, dark, ...at(1.4), 2.75, 0.6, axis, 16)
  const head = add(g, zinc, screwHead, ...at(1.32))
  head.rotation.y = face ? (sign < 0 ? pi : 0) : sign * pi / 2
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
  // A moulded skin on each side, joined along the entire perimeter.
  const count = a.length / 3
  for (let i = 0; i < count; i++) {
    a.push(a[3 * i], a[3 * i + 1], a[3 * i + 2] - (2.8 - 1.4 * uv[2 * i]))
    uv.push(uv[2 * i], uv[2 * i + 1])
  }
  idx.push(...idx.slice().reverse().map((i) => i + count))
  const edge = (i, j) => idx.push(i, i + count, j, j, i + count, j + count)
  for (let i = 0; i < 32; i++) {
    edge(i * 21, i * 21 + 21)
    edge(i * 21 + 41, i * 21 + 20)
  }
  for (let i = 0; i < 20; i++) {
    edge(i + 1, i)
    edge(count - 21 + i, count - 20 + i)
  }
  const geom = new BufferGeometry()
  geom.setAttribute('position', new Float32BufferAttribute(a, 3))
  geom.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  geom.setIndex(idx)
  geom.computeVertexNormals()

  cyl(blades, fan, 0, 0, 0, 59, 80, 'z', 64)
  cyl(blades, dark, 0, 0, 42, 35, 4, 'z')
  cyl(blades, drain, 0, 0, 45, 14, 2, 'z')
  cyl(blades, zinc, 0, 0, 50, 10, 8, 'z', 6)
  cyl(blades, mesh, 0, 0, 55, 5, 2, 'z')
  for (let i = 0; i < 9; i++) {
    const a = i * 2 * pi / 9
    box(blades, fan, 42 * Math.cos(a), 42 * Math.sin(a), 41, 13, 2.4, 3, 1).rotation.z = a
  }
  for (const r of [35, 48, 55]) ring(blades, fan, 0, 0, 40, r, 1.8)
  batch(blades)
  // Keep one closed blade mesh, instanced by the three hub rotations.
  for (let i = 0; i < 3; i++) add(blades, fan, geom, 0, 0, 0).rotation.z = (i * 2 * pi) / 3 + 0.1
}
function decal(g, name, w, h, x, y, z) {
  const face = new PlaneGeometry(w, h)
  // Embedded PNGs in glTF start at the upper left.
  const uv = face.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i))
  return add(g, mat(name, 0xffffff, 0.52, 0.03), face, x, y, z)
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
  rotor(g)
  // Welded vertical wires terminate inside the rails, clear of the four fixing ears.
  for (let i = -25; i <= 25; i++) {
    const x = fx + i * 9.6
    const short = Math.abs(i) > 22
    cyl(grille, wire, x, fy, 154.5, 1.45, short ? 414 : 495, 'y', 8)
    if (short) {
      // Turn the ends in behind the face of each mounting ear.
      for (const k of sides)
        cyl(grille, wire, x, fy + k * 212, 153, 1.45, 11, 'y', 8).rotation.x = -k * Math.atan(0.3)
    }
  }
  for (const s of sides) {
    cyl(grille, wire, fx, fy + s * 165, 151.3, 2, 495, 'x', 10)
    box(grille, wire, fx + s * 248, fy, 149, 8, 498, 14, 3)
    box(grille, wire, fx, fy + s * 248, 149, 493, 8, 14, 3)
    for (const k of sides) {
      const x = fx + s * 231, y = fy + k * 231
      box(grille, wire, x, y, 149, 35, 35, 13, 5)
      cyl(grille, lip, x, y, 155.5, 9, 1, 'z', 24)
      screw(grille, x, y, 156)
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
  decal(g, 'Badge', 149, 39.9, 269, 613, 144.05)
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
  // Stamped drip tray. Leave the full outlet and the two mounting tracks open.
  ring(g, drain, 0, 9.8, -98.5, 28, 2.1, 'y')
  for (const x of [-315, -160, 160, 315])
    for (const z of [-60, 60]) box(g, drain, x, 9, z, 23, 6, Math.abs(x) > 200 ? 99 : 69, 3)
  for (const z of [-41, 45, 115]) box(g, drain, 0, 8.6, z, 419, 6, 16, 3)
  for (const k of sides) {
    box(g, drain, 0, 13, k * 138, 780, 11, 6, 2)
    box(g, drain, k * 391, 13, 0, 7, 11, 271, 2)
    box(g, lip, 0, 26, k * 136, 791, 19, 13, 3)
    box(g, enamel, k * 384, 354, 0, 9, 674, 280, 4)
    if (k === 1) box(g, enamel, 393, 354, 0, 14, 675, 280, 6)
    box(g, enamel, k * 390, 354, 137, 18, 671, 11, 4)
    box(g, enamel, k * 390, 354, -137, 18, 671, 11, 4)
    box(g, dark, 0, 688, k * 139, 774, 3, 5)
  }
  box(g, enamel, 0, 37, 139.5, 776, 6, 6, 1)
  for (const sign of sides)
    for (const z of [-36, 35]) screw(g, sign * 400, 697, z, 'x', sign)
  for (const y of [62, 301, 649]) screw(g, 400, y, 126, 'x')
  box(g, enamel, 0, 698, 0, 800, 24, 285, 8)
  for (let i = -1; i <= 1; i++) box(g, enamel, 0, 709, i * 85, 732, 10, 76, 5)
  box(g, mesh, 0, 353, -106, 766, 650, 14)
  box(g, dark, 203, 356, 0, 6, 665, 202)
  box(g, mesh, fx, 352, -52, 28, 670, 25)
  cyl(g, mesh, fx, fy, -13, 67, 56, 'z')
  cyl(g, zinc, fx, fy, 21, 9, 14, 'z')
  for (const dx of [-33, 33]) {
    box(g, mesh, fx + dx, 350, -53, 9, 665, 27, 2)
    for (const dy of [-43, 43]) screw(g, fx + dx, fy + dy, 15)
  }
  for (const x of [-372, 372]) for (const y of [64, 655]) screw(g, x, y, -142.5, 'z', -1)
  // Coil broad face, vertical ribs, return fins and punched inlet slots.
  const back = group('INTAKE', unit)
  // Folded edges give the core a real silhouette at grazing angles.
  function fins(x, z, width, height, side) {
    const panel = new Shape().moveTo(0, 0)
    for (let i = 0; i < width; i += 2.5)
      panel.lineTo(i + 0.45, 1.15).lineTo(i + 0.95, 1.15).lineTo(i + 2.5, 0)
    panel.lineTo(width, -18).lineTo(0, -18).closePath()
    const face = sheet(back, coil, panel, x, 354 - height / 2, z, height)
    face.userData.returnCore = side
    if (side) face.rotation.y = pi / 2
  }
  fins(-375, -132.5, 750, 653, false)
  fins(-389.5, 101.25, 202.5, 639, true)
  for (const k of sides) {
    box(back, enamel, k * 375, 354, -137.5, 15, 668, 10, 2)
    box(back, lip, 0, 354 + k * 325, -136, 745, 10, 11, 1)
    cyl(back, wire, k * 124, 354, -139.5, 1.85, 650)
  }
  for (let j = 0; j < 5; j++) cyl(back, wire, 0, 67 + 142 * j, -136.4, 1.6, 750, 'x', 10)
  const bank = group('LOUVRES', back)
  for (let j = 0; j < 5; j++) {
    box(bank, enamel, -396, 39 + j * 21.7, 0, 8, 5, 219, 1.5)
    box(bank, lip, -394, 35 + j * 21.7, 0, 8, 2, 206, 0.8).rotation.z = -0.68
  }
  batch(bank)
  for (let j = 1; j < 6; j++) {
    const repeat = bank.clone()
    repeat.position.y = 5 * j * 21.7
    back.add(repeat)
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
    const fork = new Shape().moveTo(-14, -172.25)
      .quadraticCurveTo(-20, -172.25, -20, -166.25).lineTo(-20, 166.25)
      .quadraticCurveTo(-20, 172.25, -14, 172.25).lineTo(-5, 172.25).lineTo(-5, 152)
    fork.absarc(0, 152, 5, pi, 2 * pi, false)
    fork.lineTo(5, 172.25).lineTo(14, 172.25).quadraticCurveTo(20, 172.25, 20, 166.25)
      .lineTo(20, -166.25).quadraticCurveTo(20, -172.25, 14, -172.25).closePath()
    slot(fork, 0, mount.halfDepth, 5, 5.5)
    sheet(feet, steel, fork, x, 0, 0, 3)
    for (const k of sides) {
      box(feet, steel, x + k * 18, 6.5, 0, 4, 7, 277, 1)
      box(feet, steel, x + k * 13, 9, 0, 8, 2, 273, 0.8)
      for (const z of [-115, 0, 115]) cyl(feet, drain, x + k * 13, 7.9, z, 2.5, 0.4)
    }
  }
  batch(feet)
  batch(g)
}
function service(unit) {
  const g = group('VALVES', unit)
  // Cast bodies, stem caps, open flares and the gas service port.
  for (const { id, y, diameter } of pipes) {
    box(g, steel, 400, y, portZ, 5, 46, 63, 2)
    for (const s of sides) screw(g, 402.5, y + 12 * s, portZ + 23 * s, 'x')
    cyl(g, brass, 425, y, portZ, 12.5, 46, 'x')
    cyl(g, brass, 438, y, portZ, 15.7, 12, 'x', 6)
    for (const x of [405, 446]) ring(g, brass, x, y, portZ, 12.7, 0.85, 'x')
    // Tilt the stems towards the rear, with the gas service connection facing down and forward.
    const angle = ((id === 'GAS' ? 43 : 35) * pi) / 180
    const cap = (sign, radius, length) => {
      const offset = (d) => [423, y + sign * d * Math.sin(angle), portZ - sign * d * Math.cos(angle)]
      const turn = (o) => {
        o.rotation.x += angle - pi / 2
      }
      turn(cyl(g, brass, ...offset(12), radius * 0.68, 18))
      turn(cyl(g, brass, ...offset(17), radius * 0.92, 3))
      turn(cyl(g, dark, ...offset(19), radius * 0.76, 1.4))
      const metal = sign > 0 ? brass : zinc
      turn(cyl(g, metal, ...offset(19.5 + length / 2), radius, length, 'y', 6))
      turn(cyl(g, metal, ...offset(20 + length), radius * 0.85, 1.2))
      turn(ring(g, metal, ...offset(20 + length), radius * 0.77, 0.8, 'y', 24))
    }
    cap(1, 13.7, 12)
    if (id === 'GAS') cap(-1, 10, 10)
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
  box(hood, enamel, 439, 220, 28, 86, 5, 132, 2).rotation.z = -0.18
  const side = new Shape().moveTo(399, 31).lineTo(399, 227)
    .lineTo(481, 212).lineTo(481, 41).closePath()
  for (const z of [-38, 90]) {
    sheet(hood, enamel, side, 0, 0, z, 4, false)
    box(hood, lip, 402, 129, z + 2, 4, 191, 7, 2)
  }
  box(hood, enamel, 402, 232, portZ, 5, 24, 27, 2)
  screw(hood, 404.5, 236, portZ, 'x')
  const cheek = rect(128, 169)
  for (const p of pipes) slot(cheek, 0, 126 - p.y, 24)
  // Rotate a vertical sheet so its local Y remains the valve height.
  sheet(hood, enamel, cheek, 477, 126, 28, 4, false).rotation.y = pi / 2
  for (const p of pipes) ring(hood, lip, 480.8, p.y, portZ, 25.2, 1.1, 'x')
  batch(hood)
  const panel = group('POWER', unit)
  box(panel, lip, 400, 488, 42, 6, 327, 123, 3)
  box(panel, enamel, 410, 488, 42, 20, 315, 112, 8)
  box(panel, dark, 419, 595, 42, 4, 49, 78, 2)
  box(panel, lip, 427, 614, 42, 22, 18, 87, 6)
  box(panel, enamel, 432, 613, 42, 12, 24, 90, 5)
  for (let j = 0; j < 6; j++) box(panel, lip, 420, 531 - j * 8, 42, 6, 4, 77, 2)
  for (const s of sides) for (const y of [374, 468, 631]) screw(panel, 420, y, 42 + 43 * s, 'x')
  box(panel, enamel, 428, 581, 42, 25, 11, 85, 5)
  box(panel, lip, 427, 575, 42, 20, 4, 79, 2)
  box(panel, enamel, 423, 348, 90, 6, 31, 32, 3)
  decal(panel, 'Service plate', 74, 74, 420.08, 419, 42).rotation.y = pi / 2
  cyl(panel, dark, 425, 349, 90, 12, 11, 'x', 6)
  cyl(panel, zinc, 434, 349, 90, 10, 7, 'x')
  for (const x of [431, 435]) ring(panel, zinc, x, 349, 90, 10, 0.7, 'x', 24)
  batch(panel)
}
function support() {
  const frame = group('STAND')
  const retainers = group('RETAINERS', frame)
  const leg = group('RAIL', frame, -mount.halfPitch)
  function buildRail(g) {
    box(g, dark, 0, 5, 0, mount.baseWidth, 10, 515, 4)
    box(g, steel, 0, 14, 0, 96, 8, 486, 3)
    for (const k of sides) {
      const z = k * mount.halfDepth
      box(g, steel, 0, 79, z, 56, 122, 62, 3)
      const rib = new Shape().moveTo(0, 0).lineTo(38, 0).lineTo(0, 62).closePath()
      sheet(g, steel, rib, k * 2, 18, z + k * 31, 4, false).rotation.y = (-k * pi) / 2
      box(g, steel, 0, 20, z, 90, 4, 78, 2)
      for (const dx of [-37, 37]) {
        cyl(g, drain, dx, 23, z, 7, 2)
        cyl(g, zinc, dx, 27, z, 6, 6, 'y', 6)
      }
    }
    // Open channel with a drilled top plate, load spreaders and elastomer pads.
    const top = rect(82, 460)
    for (const k of sides) slot(top, 0, k * mount.halfDepth, 5.5)
    sheet(g, steel, top, 0, 174, 0, 6)
    for (const k of sides) {
      box(g, steel, k * 38, 157, 0, 6, 34, 460)
      box(g, steel, k * 26, 143, 0, 18, 6, 460, 1)
      const z = k * mount.halfDepth
      for (const [m, y, h] of [
        [zinc, 180, 3],
        [dark, 183, 14],
        [zinc, 197, 3],
      ]) {
        const pad = new Shape().moveTo(-23, -23.5)
          .lineTo(23, -23.5).quadraticCurveTo(26, -23.5, 26, -20.5)
          .lineTo(26, 20.5).quadraticCurveTo(26, 23.5, 23, 23.5)
          .lineTo(-23, 23.5).quadraticCurveTo(-26, 23.5, -26, 20.5)
          .lineTo(-26, -20.5).quadraticCurveTo(-26, -23.5, -23, -23.5).closePath()
        slot(pad, 0, 0, 5.5)
        sheet(g, m, pad, 0, y, z, h)
      }
      cyl(g, zinc, 0, 194, z, 4, 42)
      cyl(g, zinc, 0, 171, z, 7, 6, 'y', 6)
      for (let j = 0; j < 4; j++) ring(g, drain, 0, 211.4 + j, z, 4, 0.34, 'y', 24)
    }
    batch(g)
  }
  buildRail(leg)
  const opposite = leg.clone()
  opposite.position.x = mount.halfPitch
  frame.add(opposite)
  const set = group('NUT_WASHER')
  sleeve(set, drain, 0, 203, 0, [
    [4.3, 0], [8.8, 0], [9, 0.2], [9, 1.8], [8.8, 2], [4.3, 2], [4.3, 0],
  ])
  const nut = new Shape()
  for (let i = 0; i < 6; i++) {
    const a = i * pi / 3
    nut[i ? 'lineTo' : 'moveTo'](7.4 * Math.cos(a), 7.4 * Math.sin(a))
  }
  nut.closePath()
  slot(nut, 0, 0, 4.45)
  const hex = new ExtrudeGeometry(nut, {
    depth: 5.2, bevelSize: 0.4, bevelThickness: 0.4, bevelSegments: 2,
  }).rotateX(-pi / 2)
  add(set, zinc, hex, 0, 205.4, 0)
  batch(set)
  for (const x of sides) for (const z of sides) {
    const hardware = set.clone()
    hardware.position.set(x * mount.halfPitch, 0, z * mount.halfDepth)
    retainers.add(hardware)
  }
  box(frame, steel, 0, 113, 0, 450, 32, 38, 2)
  for (const x of [-230, 230]) {
    box(frame, steel, x, 121, 0, 10, 38, 56)
    for (const z of [-19, 19]) cyl(frame, zinc, x, 121, z, 5, 15, 'x', 6)
  }
  return batch(frame)
}
// Rings normal to a straight run, a quarter bend and a vertical drop.
// Use the same angular stations for the copper and insulation. Each shell
// has its own bore and flat annular ends, including the cut at roof level.
function elbow(g, m, start, y, z, x, r, outer, inner, bottom = 0) {
  const path = [[start, y, 0]]
  for (let i = 0; i <= 32; i++) {
    const a = i * pi / 64
    path.push([x - r + r * Math.sin(a), y - r + r * Math.cos(a), a])
  }
  path.push([x, bottom, pi / 2])
  const positions = [], normals = [], uv = [], indices = []
  const segments = 24
  function loop(index, radius, face) {
    const [cx, cy, angle] = path[index]
    const startIndex = positions.length / 3
    const s = Math.sin(angle), c = Math.cos(angle)
    for (let j = 0; j < segments; j++) {
      const a = j * 2 * pi / segments
      const dx = Math.cos(a) * s, dy = Math.cos(a) * c, dz = Math.sin(a)
      positions.push(cx + radius * dx, cy + radius * dy, z + radius * dz)
      if (face) normals.push(face * c, -face * s, 0)
      else {
        const k = radius === outer ? 1 : -1
        normals.push(dx * k, dy * k, dz * k)
      }
      uv.push(j / segments, index / (path.length - 1))
    }
    return startIndex
  }
  function join(a, b) {
    for (let i = 0; i < segments; i++) {
      const j = (i + 1) % segments
      indices.push(a + i, a + j, b + i, b + i, a + j, b + j)
    }
  }
  let outside = loop(0, outer, 0), inside = loop(0, inner, 0)
  for (let i = 1; i < path.length; i++) {
    const nextOuter = loop(i, outer, 0), nextInner = loop(i, inner, 0)
    join(outside, nextOuter)
    join(nextInner, inside)
    outside = nextOuter
    inside = nextInner
  }
  const end = path.length - 1
  join(loop(0, inner, -1), loop(0, outer, -1))
  join(loop(end, outer, 1), loop(end, inner, 1))
  const geo = new BufferGeometry()
  geo.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geo.setAttribute('normal', new Float32BufferAttribute(normals, 3))
  geo.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  geo.setIndex(indices)
  add(g, m, geo, 0, 0, 0)
}

function coupling(branch, y, size, radius) {
  // The socket accepts the male end up to x=466. The smaller shoulder
  // supports the outgoing tube without closing off the centre.
  const hex = new Shape()
  for (let i = 0; i < 6; i++) {
    const a = i * pi / 3
    hex[i ? 'lineTo' : 'moveTo'](size * Math.cos(a), size * Math.sin(a))
  }
  hex.closePath()
  slot(hex, 0, 0, 10.6)
  const shell = new ExtrudeGeometry(hex, {
    depth: 16, bevelSize: 0.35, bevelThickness: 0.5, bevelSegments: 2,
  })
  add(branch, brass, shell, 460, y, portZ).rotation.y = pi / 2
  sleeve(branch, brass, 466, y, portZ, [
    [radius, 0], [10.7, 0], [10.7, 10.5], [9.8, 11.5], [radius, 11.5], [radius, 0],
  ]).rotation.z = -pi / 2
}
const bootCut = 84
function boot(parent, id, x, z, r, bore) {
  const g = group('FLASHING_' + id, parent, x, 0, z)
  // Retain the jacket inside the flashing when the upper run is exposed.
  if (bore) sleeve(g, pipe, 0, 0, 0, [
    [bore, 0], [r, 0], [r, bootCut], [bore, bootCut], [bore, 0],
  ])
  sleeve(g, membrane, 0, 0, 0, [
    [r, 0],
    [r + skirt, 0],
    [r + skirt, 3],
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
  for (let i = 0; i < 11; i++) {
    const a = (i - 5) * 0.165 + pi / 2
    box(g, dark, (r + 6) * Math.sin(a), 69, (r + 6) * Math.cos(a), 1.1, 5.8, 0.25).rotation.y = a
  }
  box(g, zinc, 0, 69, r + 7, 14, 8, 6, 1)
  cyl(g, zinc, 1, 69, r + 10, 3, 17, 'x', 12)
  cyl(g, zinc, 11, 69, r + 10, 4, 5, 'x', 6)
  box(g, dark, 13.5, 69, r + 10, 0.2, 5.8, 1)
  ring(g, membrane, 0, 4.5, 0, r + 16, 1, 'y')
  batch(g)
}
function connections(parent) {
  const g = group('LINES', parent)
  for (const p of pipes) {
    const y = p.y + mount.height
    const branch = group(p.id, g)
    const r = p.diameter / 2
    coupling(branch, y, p.id === 'GAS' ? 15 : 13, r)
    elbow(branch, copper, 466, y, portZ, p.x, p.bend, r, r - 0.8)
    elbow(branch, pipe, 485, y, portZ, p.x, p.bend, p.radius, r, bootCut)
    sleeve(branch, dark, 482, y, portZ, [
      [r, 0], [p.radius, 0], [p.radius + 1, 1], [p.radius + 1, 4],
      [p.radius, 4], [p.radius, 3], [r, 3], [r, 0],
    ]).rotation.z = -pi / 2
    for (const x of [490, 510, p.x - p.bend - 14]) ring(branch, lip, x, y, portZ, p.radius, 0.9, 'x')
    const band = p.id === 'GAS' ? ink : tag
    sleeve(branch, band, 520, y, portZ, [
      [p.radius, 0], [p.radius + 0.35, 0], [p.radius + 0.35, 12], [p.radius, 12], [p.radius, 0],
    ]).rotation.z = -pi / 2
    batch(branch)
    boot(g, p.id, p.x, portZ, p.radius, r)
  }
  const flex = group('CONDUIT', g)
  elbow(flex, hose, 437.5, 549, 90, 538, 66, 8, 6.5)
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
  cyl(flex, dark, 538, 1, 90, 6.5, 2)
  boot(g, 'POWER', 538, 90, 8)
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
  const plate = unit.getObjectByName('FAN').children.find((n) => n.material?.name === 'Badge')
  plate.material = plate.material.clone()
  plate.material.name = id + ' badge'
  unit.position.y = mount.height
  station.add(unit, stand.clone())
  station.add(lines.clone())
}
const maps = {
  Badge: badge('GF / AC'),
  'AC_01 badge': badge('AC / 01'),
  'AC_02 badge': badge('AC / 02'),
  'Service plate': servicePlate(),
  Fins: [
    png(256, 256, 3, (x, y) => {
      const a = [58, 146, 173, 130, 101, 91, 73, 54][x % 8]
        + 12 * Math.sin(2 * pi * y / 64) + (y % 8 === 0 ? -16 : 0)
      return [a * 0.79, a, a * 1.09]
    }),
    'Folded fins',
  ],
}
let state = 821
for (const [name, grain] of [
  ['Porcelain', 11],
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

// Node 24. Author rigid assemblies in mm. Store one mesh per finish and reuse
// identical assemblies at each scissor station, in the same pose as the viewer.
import { writeFileSync } from 'node:fs'
import { crc32, deflateSync } from 'node:zlib'
import {
  BoxGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  LatheGeometry,
  Mesh,
  MeshStandardMaterial,
  Path,
  Shape,
  ShapeGeometry,
  Vector3,
  Vector2,
  TorusGeometry,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries, mergeVertices, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { packGlb, readGlb, writeGlb } from '../../scripts/pack-glb.mjs'
import { compressGeometry, unpackGeometry } from '../../scripts/meshopt-glb.mjs'
import { bays, link, rig, offset, lower, wheelRadius } from './layout.ts'

const root = new Group()
root.name = 'SERVICE_BARRIER'
const pi = Math.PI
const sides = [-1, 1]
function material(name, color, metalness, roughness) {
  return new MeshStandardMaterial({ name, color, metalness, roughness })
}
const red = material('Signal red enamel', 0xb8241b, 0.08, 0.42)
const film = material('Prismatic white tape', 0xfaf9f3, 0.01, 0.32)
const zinc = material('Zinc plate', 0xbcc5c7, 0.76, 0.35)
const chrome = material('Burnished rivet', 0xd4d6d5, 0.88, 0.24)
const dark = material('Phosphate', 0x333942, 0.65, 0.43)
const rubber = material('Rubber', 0x22272a, 0.01, 0.82)
const plastic = material('Polyamide', 0x40484b, 0.03, 0.5)
const amber = material('Brake tab', 0xf8a331, 0.12, 0.44)
const batch = new Map()
function add(mat, g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z)
  g.deleteAttribute('uv')
  if (!batch.has(mat)) batch.set(mat, [])
  batch.get(mat).push(g.index ? g.toNonIndexed() : g)
}
function assembly() {
  const group = new Group()
  for (const [mat, list] of batch) {
    const flat = mergeGeometries(list)
    // Lathe poles and closed extrusion paths can emit zero-area faces.
    const a = new Vector3(),
      b = new Vector3(),
      c = new Vector3(),
      valid = []
    const position = flat.attributes.position
    for (let i = 0; i < position.count; i += 3) {
      a.fromBufferAttribute(position, i)
      b.fromBufferAttribute(position, i + 1).sub(a)
      c.fromBufferAttribute(position, i + 2).sub(a)
      if (b.cross(c).lengthSq() > 1e-14) valid.push(i, i + 1, i + 2)
    }
    flat.setIndex(valid)
    const g = mergeVertices(flat, 1e-7)
    const { position: p } = g.attributes
    const uv = []
    const repeat = mat === film ? 64 : 52
    for (let i = 0; i < p.count; i++) {
      // Oblique projection avoids a flat texture along the edges of folded steel.
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i)
      uv.push((x + (mat === film ? 1 : 0.62) * z) / repeat, (y + (mat === film ? 0 : 0.69) * z) / repeat)
    }
    if (mat === film || mat === red || mat === zinc || mat === rubber)
      g.setAttribute('uv', new p.constructor(new Float32Array(uv), 2))
    g.normalizeNormals()
    g.scale(0.001, 0.001, 0.001)
    // Preserve every float, index and seam. Place parallel surfaces next to
    // one another so Meshopt encodes shorter normal and position deltas.
    const order = Array.from({ length: p.count }, (_, i) => i)
    const n = g.attributes.normal
    order.sort(
      (a, b) =>
        n.getZ(a) - n.getZ(b) ||
        n.getY(a) - n.getY(b) ||
        n.getX(a) - n.getX(b) ||
        p.getZ(a) - p.getZ(b) ||
        p.getY(a) - p.getY(b) ||
        p.getX(a) - p.getX(b),
    )
    const inverse = []
    order.forEach((index, i) => (inverse[index] = i))
    for (const attribute of Object.values(g.attributes)) {
      const old = attribute.array.slice()
      const size = attribute.itemSize
      order.forEach((index, i) =>
        attribute.array.set(old.subarray(index * size, (index + 1) * size), i * size),
      )
    }
    g.setIndex(Array.from(g.index.array, (i) => inverse[i]))
    group.add(new Mesh(g, mat))
  }
  batch.clear()
  return group
}
function place(group, name, reverse = false) {
  const node = group.clone()
  node.name = name
  if (reverse) node.rotation.y = pi
  root.add(node)
}
function box(m, x, y, z, w, h, d, r = 0, rz = 0) {
  add(m, r ? new RoundedBoxGeometry(w, h, d, 2, r) : new BoxGeometry(w, h, d), x, y, z, 0, 0, rz)
}
function disc(m, x, y, z, r, h, count = 36, vertical = false) {
  if (count === 6) {
    const bevel = Math.min(0.31, h * 0.18)
    add(m, cut(hexagon(r - bevel), h, bevel), x, y, z, vertical ? -pi / 2 : 0)
  } else add(m, new CylinderGeometry(r, r, h, count), x, y, z, vertical ? 0 : pi / 2)
}
function lathe(m, x, y, z, points, segments = 56) {
  const g = new LatheGeometry(
    points.map((pair) => new Vector2(...pair)),
    segments,
  )
  add(m, toCreasedNormals(g, pi / 4), x, y, z, pi / 2)
}
function hole(shape, x, y, r) {
  const path = new Path()
  path.absarc(x, y, r, 0, 2 * pi, false)
  shape.holes.push(path)
}
function cut(shape, d, b = 0.45, segments = 20) {
  const g = toCreasedNormals(
    new ExtrudeGeometry(shape, {
      depth: d - 2 * b,
      bevelSize: b,
      bevelThickness: b,
      bevelSegments: 3,
      curveSegments: segments,
    }).translate(0, 0, -d / 2 + b),
    pi * 0.28,
  )
  // Keep the broad flats planar. A smoothed bevel normal otherwise interpolates
  // across the long triangles between punched holes, leaving a diagonal streak.
  const { position, normal } = g.attributes
  for (let i = 0; i < position.count; i++) {
    const z = position.getZ(i)
    if (Math.abs(Math.abs(z) - d / 2) < 0.0001) normal.setXYZ(i, 0, 0, Math.sign(z))
  }
  return g
}
function rectangle(w, h, r) {
  const x = w / 2,
    y = h / 2
  const shape = new Shape()
  shape.absarc(x - r, y - r, r, 0, pi / 2, false)
  shape.absarc(-x + r, y - r, r, pi / 2, pi, false)
  shape.absarc(-x + r, -y + r, r, pi, 1.5 * pi, false)
  shape.absarc(x - r, -y + r, r, 1.5 * pi, 2 * pi, false)
  shape.closePath()
  return shape
}
// Turned washers with an open bore, rolled outer edge and recessed seat.
function washer(mat, x, y, z, outer, inner, depth, segments = 32) {
  const t = depth / 2,
    b = Math.min(0.21, t * 0.36)
  lathe(
    mat,
    x,
    y,
    z,
    [
      [inner, -t],
      [outer - b, -t],
      [outer, -t + b],
      [outer, t - b],
      [outer - b, t],
      [inner, t],
      [inner, -t],
    ],
    segments,
  )
}
function hexagon(r) {
  const hex = new Shape()
  for (let i = 0; i < 6; i++) {
    const a = (i * pi) / 3
    hex[i ? 'lineTo' : 'moveTo'](r * Math.cos(a), r * Math.sin(a))
  }
  hex.closePath()
  return hex
}
function nut(mat, x, y, z, r, t, bore) {
  const hex = hexagon(r - 0.32)
  hole(hex, 0, 0, bore + 0.32)
  add(mat, cut(hex, t, 0.3, 10), x, y, z)
}

// A single rounded strap with three drilled holes and inset bands on both faces.
const bar = new Shape()
const h = link / 2
bar.absarc(h, 0, 12, -pi / 2, pi / 2, false)
bar.absarc(-h, 0, 12, pi / 2, pi * 1.5, false)
bar.closePath()
for (const x of [-h, 0, h]) hole(bar, x, 0, 4.65)
add(red, cut(bar, 5, 0.5))
for (const side of sides)
  for (const x of [-298, -112, 112, 298]) {
    add(film, cut(rectangle(93.9, 18.9, 1.65), 0.22, 0.05, 5), x, 0, side * 2.61)
  }
const blade = assembly()
for (let i = 0; i < bays; i++) {
  place(blade, 'UP_' + i)
  place(blade, 'DOWN_' + i)
}

function pin(end) {
  const seat = end ? 12 : 6
  for (const s of sides) {
    washer(zinc, 0, 0, s * (seat + 0.65), 9.8, 4.1, 1.3, 48)
    add(dark, new TorusGeometry(7.6, 0.22, 6, 48), 0, 0, s * (seat + 1.28))
  }
  lathe(chrome, 0, 0, 0, [
    [0, seat + 1.25],
    [7, seat + 1.25],
    [7, seat + 2.3],
    [6.7, seat + 3.2],
    [5.5, seat + 4.1],
    [3, seat + 4.8],
    [0, seat + 5],
  ])
  nut(zinc, 0, 0, -seat - 3.55, 6.9, 4.5, 4.04)
  washer(dark, 0, 0, -seat - 6, 4.9, 4.02, 0.4)
  lathe(
    chrome,
    0,
    0,
    -seat,
    [
      [0, -7.4],
      [3.38, -7.4],
      [3.92, -6.9],
      [3.92, -6.7],
      [3.64, -6.5],
      [3.92, -6.3],
      [3.92, -6.14],
      [0, -6.14],
    ],
    32,
  )
  disc(dark, 0, 0, -2.45, 4, 2 * seat + 7.5)
  washer(dark, 0, 0, 0, 8, 4.05, 2)
  if (end) for (const s of sides) washer(plastic, 0, 0, s * 7, 7.7, 4.08, 2)
  return assembly()
}
const rivet = pin(false),
  front = pin(true),
  rear = front.clone()
washer(zinc, 0, 0, 0, 7.5, 4.08, 5)
const spacer = assembly()
for (const joint of [front, rear]) {
  const insert = spacer.clone()
  insert.position.z = joint === front ? 0.0035 : -0.0035
  joint.add(insert)
}
for (let i = 0; i < bays; i++) place(rivet, 'HUB_' + i)
for (let i = 0; i <= bays; i++)
  for (const tier of ['LOW', 'HIGH'])
    place(i === 0 || i === bays ? ((tier === 'LOW') === (i === 0) ? rear : front) : rivet, tier + '_' + i)

// Fixed clevis and sliding square sleeve. Leave the post visible through the bore.
function clevis(y) {
  for (const s of sides) {
    const ear = new Shape()
    ear.moveTo(19, -12)
    ear.lineTo(offset, -12)
    ear.absarc(offset, 0, 12, -pi / 2, pi / 2, false)
    ear.lineTo(19, 12)
    ear.closePath()
    hole(ear, offset, 0, 4.55)
    add(zinc, cut(ear, 4, 0.35), 0, y, s * 10)
    box(zinc, 20.55, y, s * 12.13, 2.45, 23, 2.45, 1.08)
    const bead = []
    for (let i = 0; i <= 32; i++) bead.push([i % 2 ? 1.03 : 1.24, -11 + (i * 22) / 32])
    add(
      zinc,
      new LatheGeometry(
        bead.map((pair) => new Vector2(...pair)),
        10,
      ),
      20.88,
      y,
      s * 12.42,
    )
  }
}
// Drill the rectangular flats without changing the rolled corners. Match the
// actual bevel tangencies of the extrusion, including both inside faces.
function drilled(mat, geometry, y, planes, centerY) {
  const p = geometry.attributes.position
  const faces = new Map(planes.map((z) => [z, []]))
  const keep = []
  for (let i = 0; i < p.count; i += 3) {
    const vertices = [i, i + 1, i + 2]
    const face = planes.find((z) => vertices.every((v) => Math.abs(p.getZ(v) - z) < 0.0001))
    if (face === undefined) keep.push(...vertices)
    else faces.get(face).push(...vertices)
  }
  geometry.setIndex(keep)
  const radius = 3.52
  planes.forEach((z, i) => {
    const vertices = faces.get(z)
    if (vertices.length !== 6) throw Error('固定孔未落在平直面')
    const halfWidth = Math.max(...vertices.map((v) => p.getX(v)))
    const halfHeight = Math.max(...vertices.map((v) => p.getY(v)))
    const face = new Shape()
    face.moveTo(-halfWidth, -halfHeight)
    face.lineTo(halfWidth, -halfHeight)
    face.lineTo(halfWidth, halfHeight)
    face.lineTo(-halfWidth, halfHeight)
    face.closePath()
    hole(face, 0, centerY - y, radius)
    add(mat, new ShapeGeometry(face, 20), 0, y, z, 0, i % 2 ? 0 : pi)
    if (i % 2)
      lathe(
        mat,
        0,
        centerY,
        0,
        [
          [radius, z],
          [radius, planes[i - 1]],
        ],
        40,
      )
  })
  add(mat, geometry, 0, y, 0)
}
function collarBody() {
  const section = rectangle(40, 40, 2.2)
  section.holes.push(rectangle(34, 34, 1.9))
  return cut(section, 36, 0.45, 6).rotateX(pi / 2)
}
clevis(0)
const ears = assembly()
add(zinc, collarBody())
const collar = assembly()
collar.add(ears.clone())
// Both guide lips share the same open liner and seal.
const lip = rectangle(36.4, 36.4, 2.3)
lip.holes.push(rectangle(32.7, 32.7, 2.12))
add(rubber, cut(lip, 1.65, 0.16, 6), 0, 18.73, 0, pi / 2)
const liner = rectangle(32.86, 32.86, 2.1)
liner.holes.push(rectangle(32.53, 32.53, 2.06))
add(plastic, cut(liner, 5, 0.06, 5), 0, 15.5, 0, pi / 2)
const guide = assembly()
const slide = new Group()
const bottom = guide.clone()
bottom.rotation.x = pi
slide.add(collar.clone(), guide, bottom)
drilled(red, new RoundedBoxGeometry(32, 900, 32, 2, 2), 574, [-16, 16], lower)
box(rubber, 0, 1024, 0, 35, 5, 35, 1.3)
box(plastic, 0, 1027.5, 0, 34, 5, 34, 2)
drilled(zinc, collarBody(), lower, [-20.45, -16.55, 16.55, 20.45], lower)
const post = assembly()
ears.position.y = lower / 1000
post.add(ears)
// Through bolt, head on the front and a locking nut with a short exposed tail.
for (const s of sides) washer(zinc, 0, 0, s * 21.15, 7, 3.34, 1.4)
disc(dark, 0, 0, -2.24, 3.17, 48.6)
disc(chrome, 0, 0, 23.68, 5.7, 3.72, 6)
nut(zinc, 0, 0, -23.7, 5.9, 3.7, 3.26)
washer(dark, 0, 0, -25.82, 4, 3.23, 0.54)
lathe(
  chrome,
  0,
  0,
  0,
  [
    [0, -27.3],
    [2.76, -27.3],
    [3.14, -26.92],
    [3.14, -26.51],
    [0, -26.51],
  ],
  32,
)
const fastener = assembly()
fastener.name = 'LOWER_BOLT'
fastener.position.y = lower / 1000
post.add(fastener)
add(film, cut(rectangle(25.9, 95.9, 1.8), 0.24, 0.05, 5), 0, 0, 16.12)
const patch = assembly()
for (const y of [325, 525, 701])
  for (let side = 0; side < 4; side++) {
    const strip = patch.clone()
    strip.rotation.y = (side * pi) / 2
    strip.position.y = y / 1000
    post.add(strip)
  }
for (const s of ['L', 'R']) {
  place(post, 'POST_' + s, s === 'R')
  place(slide, 'SLIDE_' + s, s === 'R')
}
// Foot rail, welded gussets, non-slip end pads and a pair of swivel casters.
box(red, 0, 106, 0, 48, 36, 450, 2.4)
box(red, 0, 124, 0, 35, 4, 35, 1.85)
const foot = assembly()
function railEnd() {
  box(rubber, 0, 106, 226, 49, 37, 3, 1)
  box(plastic, 0, 106, 227.8, 48, 36, 3, 1.4)
  for (let k = -2; k <= 2; k++) box(rubber, 0, 106 + k * 5, 229.5, 32, 2, 1, 0.43)
  const rib = new Shape()
  rib.moveTo(15, 124)
  rib.lineTo(48, 124)
  rib.lineTo(15, 154)
  rib.closePath()
  add(red, cut(rib, 5), 0, 0, 0, 0, -pi / 2)
  for (const dx of [-2.5, 2.5]) box(red, dx, 124.4, 31, 2.4, 2.4, 28, 1.1)
  for (const x of sides) box(red, x * 2.65, 138, 16.4, 2.45, 23, 2.5, 1.14)
  return assembly()
}
const endCap = railEnd()
const backCap = endCap.clone()
backCap.rotation.y = pi
foot.add(endCap, backCap)

// Matched through-holes in the welded saddle and the caster plate. Both washers
// sit outside the stack. Reuse the screw and both plates at all four casters.
for (const [m, w, d, y, t] of [
  [red, 77.3, 65.3, 87.2, 2.4],
  [zinc, 79.3, 67.3, 84, 4],
]) {
  const plate = rectangle(w, d, 4.6)
  for (const x of [-31, 31]) for (const z of [-24, 24]) hole(plate, x, z, 3.68)
  add(m, cut(plate, t, 0.35, 8), 0, y, 0, pi / 2)
}
for (const k of sides) box(red, k * 24.2, 88.7, 0, 2.7, 2.6, 32, 1.28)
const mount = assembly()
disc(zinc, 0, 0, 83, 3, 14, 24)
washer(zinc, 0, 0, 89.05, 6.25, 3.08, 1.3, 24)
washer(zinc, 0, 0, 81.4, 5.85, 3.08, 1.2, 24)
nut(zinc, 0, 0, 78.95, 5.65, 3.7, 3.05)
disc(zinc, 0, 0, 91.6, 5.55, 3.8, 6)
disc(zinc, 0, 0, 75.9, 2.7, 0.25, 24)
const bolt = assembly()
for (const x of [-31, 31])
  for (const z of [-24, 24]) {
    const screw = bolt.clone()
    screw.position.set(x / 1000, 0, z / 1000)
    screw.rotation.x = -pi / 2
    mount.add(screw)
  }
function rollingAssembly() {
  for (const [y, r, t, m] of [
    [81, 20, 2, zinc],
    [79, 17, 2, dark],
    [76, 20, 5, chrome],
    [72, 18.5, 3, zinc],
  ])
    disc(m, -8, y, 0, r, t, 48, true)
  box(zinc, -6, 68.5, 0, 36, 5, 37, 1.8)
  for (const face of sides) {
    washer(dark, 6, 30, face * 19.1, 8.3, 4.05, 1.2)
    if (face === 1) disc(chrome, 6, 30, 22, 6.6, 4.6, 6)
    else {
      nut(zinc, 6, 30, -22, 6.8, 4.6, 4.08)
      washer(dark, 6, 30, -24.65, 5.2, 4.05, 0.7)
      disc(chrome, 6, 30, -25.4, 3.76, 1.12)
    }
    washer(plastic, 6, 30, face * 13.8, 8.7, 4.06, 2.6)
  }
  disc(dark, 6, 30, -2.5, 4, 45)
  const unit = assembly()
  unit.add(mount.clone())
  // Keep the axle, fork and brake stationary. Only the wheel turns about Z.
  const r = wheelRadius
  washer(plastic, 0, 0, 0, 19, 4.1, 23, 56)
  for (const face of sides) {
    add(chrome, new TorusGeometry(17, 0.45, 6, 44), 0, 0, face * 11.6)
    washer(dark, 0, 0, face * 11.73, 14, 4.1, 0.5)
    washer(plastic, 0, 0, face * 12.23, 8.75, 4.1, 0.54)
    for (let j = 0; j < 8; j++) {
      const a = (j * pi) / 4
      box(plastic, 11.3 * Math.cos(a), 11.3 * Math.sin(a), 12 * face, 5.6, 1.6, 1.8, 0.6, a)
    }
  }
  // 128 segments bound the change in contact height during rolling to 0.01 mm.
  lathe(
    rubber,
    0,
    0,
    0,
    [
      [19, -11],
      [26.4, -11],
      [28.5, -10.65],
      [29.6, -9.6],
      [r, -8],
      [r, -6],
      [29.45, -5.5],
      [r, -5],
      [r, 5],
      [29.45, 5.5],
      [r, 6],
      [r, 8],
      [29.6, 9.6],
      [28.5, 10.65],
      [26.4, 11],
      [19, 11],
      [19, -11],
    ],
    128,
  )
  const wheel = assembly()
  wheel.name = 'WHEEL'
  wheel.position.set(0.006, r / 1000, 0)
  unit.add(wheel)
  return unit
}
const rolling = rollingAssembly()
function caster(braked) {
  const unit = rolling.clone()
  const fork = new Shape()
  fork.moveTo(-24, 68)
  fork.lineTo(-19, 44)
  fork.lineTo(-3, 23)
  fork.absarc(6, 30, 11.4, -2.48, 0.25, false)
  fork.lineTo(10, 68)
  fork.closePath()
  hole(fork, 6, 30, 4.6)
  if (braked) hole(fork, 6, 54, 3.28)
  for (const face of sides) {
    add(zinc, cut(fork, 3.4), 0, 0, face * 16.8)
  }
  unit.add(assembly())
  if (braked) {
    // Twin stub pivots stop inside the cheeks, never passing through the tyre.
    const arm = new Shape()
    arm.moveTo(4.5, 58.7)
    arm.lineTo(32, 66)
    arm.lineTo(33, 58.6)
    arm.lineTo(7, 49.2)
    arm.absarc(6, 54, 4.9, -1.37, -4.4, true)
    arm.closePath()
    hole(arm, 6, 54, 3.25)
    for (const k of sides) {
      disc(dark, 6, 54, k * 18.9, 2.8, 9.8)
      disc(zinc, 6, 54, k * 14.45, 4.4, 1.35)
      washer(zinc, 6, 54, k * 19, 4.7, 2.87, 1, 24)
      add(dark, cut(arm, 3, 0.32, 10), 0, 0, k * 21)
      washer(zinc, 6, 54, k * 22.95, 4.86, 2.86, 0.9, 28)
      disc(chrome, 6, 54, k * 24.1, 3.65, 1.5)
      disc(dark, 6, 54, k * 24.9, 1.36, 0.23, 6)
    }
    // Shoe on the inside of the lever bridge in the released position.
    box(dark, 20.8, 60.3, 0, 6, 2.5, 40, 0.56, -0.46)
    box(rubber, 19.8, 58.28, 0, 6, 2.15, 17, 0.45, -0.46)
    box(dark, 30, 63, 0, 15, 3, 46, 0.85, 0.19)
    box(amber, 30, 65.7, 0, 16, 3.2, 43, 1.3, 0.19)
    for (let i = -2; i <= 2; i++) box(dark, 29.64 + i * 2.8, 67.38 + i * 0.54, 0, 1.25, 1.16, 35, 0.44, 0.19)
    const brake = assembly()
    brake.name = 'BRAKE'
    unit.add(brake)
  }
  return unit
}
for (const s of sides) {
  const wheel = caster(s === 1)
  wheel.position.z = s * 0.18
  wheel.name = s === 1 ? 'CASTER_FRONT' : 'CASTER_REAR'
  foot.add(wheel)
}
place(foot, 'BASE_L')
place(foot, 'BASE_R')
rig(root)(3000)

// Embed a deterministic fine-grain finish. No external images or runtime shader.
function chunk(type, data) {
  const name = Buffer.from(type)
  const header = Buffer.alloc(4),
    tail = Buffer.alloc(4)
  header.writeUInt32BE(data.length)
  tail.writeUInt32BE(crc32(Buffer.concat([name, data])))
  return Buffer.concat([header, name, data, tail])
}
// Each pattern tiles. Paint has a fine, shallow orange peel. The film has
// alternating triangular facets under a smooth clear layer, with wider cell seams.
function texture(kind) {
  const size = 128
  const normal = kind === 'peel' || kind === 'facets'
  const stride = normal ? 3 : 1
  const header = Buffer.alloc(13)
  header.writeUInt32BE(size, 0)
  header.writeUInt32BE(size, 4)
  header[8] = 8
  header[9] = normal ? 2 : 0
  const pixels = Buffer.alloc(size * (size * stride + 1))
  let seed = 96
  const noise = Float32Array.from({ length: size * size }, () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296 - 0.5
  })
  const sample = (x, y) => noise[(x & 127) + (y & 127) * size]
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const j = y * (size * stride + 1) + 1 + x * stride
      const n = sample(x, y)
      const u = (x + Math.floor(y / 2)) % 8,
        v = y % 8
      if (kind === 'peel') {
        pixels[j] = 128 + Math.round((sample(x - 1, y) - sample(x + 1, y)) * 8)
        pixels[j + 1] = 128 + Math.round((sample(x, y - 1) - sample(x, y + 1)) * 8)
        pixels[j + 2] = 255
      } else if (kind === 'facets') {
        pixels[j] = 128 + (u > v ? 5 : -5)
        pixels[j + 1] = 128 + (u + v < 8 ? 4 : -4)
        pixels[j + 2] = 255
      } else if (kind === 'film') {
        const seam = ((x + y) & 31) === 0 || ((x - y) & 31) === 0
        pixels[j] = (seam ? 207 : u === v || u + v === 7 ? 228 : 246) + Math.round(n * 6)
      } else pixels[j] = 236 + Math.round(n * 11)
    }
  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(pixels)),
    chunk('IEND', Buffer.alloc(0)),
  ])
}
// GLTFExporter only needs FileReader to concatenate its binary blobs in Node.
globalThis.FileReader = class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer()
    this.onloadend()
  }
}
const data = await new GLTFExporter().parseAsync(root, { binary: true })
const { gltf, binary } = readGlb(Buffer.from(data))
const chunks = [binary]
let length = binary.length
gltf.images = []
gltf.textures = []
function embed(kind) {
  const png = texture(kind)
  const padding = Buffer.alloc((4 - (png.length % 4)) % 4)
  const bufferView = gltf.bufferViews.push({ buffer: 0, byteOffset: length, byteLength: png.length }) - 1
  chunks.push(png, padding)
  length += png.length + padding.length
  const source = gltf.images.push({ bufferView, mimeType: 'image/png', name: kind }) - 1
  return gltf.textures.push({ source }) - 1
}
const grain = embed('grain'),
  peel = embed('peel'),
  reflector = embed('film'),
  facets = embed('facets')
for (const mat of gltf.materials) {
  if ([red.name, zinc.name, rubber.name].includes(mat.name)) {
    mat.pbrMetallicRoughness.baseColorTexture = { index: grain }
    mat.normalTexture = { index: peel, scale: mat.name === zinc.name ? 0.54 : 0.72 }
  } else if (mat.name === film.name) {
    mat.pbrMetallicRoughness.baseColorTexture = { index: reflector }
    mat.normalTexture = { index: facets, scale: 0.6 }
  }
}
gltf.buffers[0].byteLength = length
const raw = writeGlb(gltf, chunks, length)
const packed = packGlb(raw)
const output = await compressGeometry(packed)
if (!(await unpackGeometry(output)).equals(packed)) throw Error('GLB 解包比对失败')
writeFileSync(new URL('service-barrier.glb', import.meta.url), output)
console.log(raw.length, packed.length, output.length)

// Node 24. Author rigid parts in millimetres, bake in metres, share mirrored assemblies.
import { writeFileSync } from 'node:fs'
import {
  BoxGeometry,
  CylinderGeometry,
  Color,
  Euler,
  Vector3,
  Shape,
  ShapeGeometry,
  Path,
  ExtrudeGeometry,
} from 'three'
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { packGlb, writeGlb } from '../../scripts/pack-glb.mjs'
import { compressGeometry, unpackGeometry } from '../../scripts/meshopt-glb.mjs'

const doc = {
  asset: { version: '2.0', generator: 'Goldfleck / EV Charger' },
  scene: 0,
  scenes: [{ nodes: [0] }],
  nodes: [{ name: 'EV_CHARGER', children: [] }],
  meshes: [],
  accessors: [],
  materials: [],
  bufferViews: [],
  buffers: [],
}
const chunks = []
let offset = 0
function bytes(data, target) {
  const pad = (4 - (data.byteLength % 4)) % 4
  const index =
    doc.bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: data.byteLength, target }) - 1
  chunks.push(Buffer.from(data.buffer, data.byteOffset, data.byteLength), Buffer.alloc(pad))
  offset += data.byteLength + pad
  return index
}
function array(values, n) {
  const Index = n === 1 && values.every((i) => i < 65535) ? Uint16Array : Uint32Array
  const data = n === 1 ? new Index(values) : new Float32Array(values)
  const min = Array(n).fill(Infinity),
    max = Array(n).fill(-Infinity)
  data.forEach((v, i) => {
    min[i % n] = Math.min(v, min[i % n])
    max[i % n] = Math.max(v, max[i % n])
  })
  return (
    doc.accessors.push({
      bufferView: bytes(data, n === 1 ? 34963 : 34962),
      type: n === 1 ? 'SCALAR' : 'VEC' + n,
      componentType: n === 1 ? (Index === Uint16Array ? 5123 : 5125) : 5126,
      count: data.length / n,
      min,
      max,
    }) - 1
  )
}
function mat(name, colour, metallicFactor = 0.1, roughnessFactor = 0.42, lit = false) {
  const rgb = new Color(colour).toArray()
  return (
    doc.materials.push({
      name,
      pbrMetallicRoughness: {
        baseColorFactor: [...rgb, 1],
        metallicFactor,
        roughnessFactor,
      },
      emissiveFactor: lit ? rgb : undefined,
    }) - 1
  )
}

import { LatheGeometry, Vector2, TorusGeometry, BufferGeometry, Float32BufferAttribute } from 'three'
import { parked, pose, contacts, dock, gland, tail } from './layout.ts'
import { cableGeometry } from './cable.ts'

const ink = mat('Anthracite powder coat', '#303c42', 0.38, 0.46)
const black = mat('Rubber seals', '#131a20', 0.02, 0.75)
const grey = mat('Anodised frame', '#627077', 0.68, 0.36)
const steel = mat('Satin steel', '#aab5b8', 0.83, 0.39)
const nickel = mat('Socket plating', '#b4ab92', 0.82, 0.32)
const white = mat('Warm white enamel', '#e1e4dc', 0.14, 0.38)
const mint = mat('Pilot light', '#68edc5', 0.05, 0.23, true)
const accent = mat('Amber insert', '#ec8c2f', 0.18, 0.34)
const panel = mat('Smoked glass', '#152429', 0.27, 0.17)
const lcd = mat('LCD', '#102d34', 0.12, 0.27)
const lit = mat('Readout', '#e4fff9', 0.02, 0.32, true)
const tpe = mat('TPE jacket', '#1d262a', 0.02, 0.48)
const polymer = mat('Connector overmould', '#394750', 0.03, 0.58)
const pi = Math.PI
const batch = new Map()
// Index identical vertices within a finish, leaving hard normals intact.
function add(material, g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const rot = new Euler(rx, ry, rz)
  if (!batch.has(material)) batch.set(material, { vertices: new Map(), p: [], n: [], indices: [] })
  const b = batch.get(material),
    ids = []
  const { position, normal } = g.attributes
  for (let i = 0; i < position.count; i++) {
    const p = new Vector3()
      .fromBufferAttribute(position, i)
      .applyEuler(rot)
      .add(new Vector3(x, y, z))
      .multiplyScalar(0.001)
    const n = new Vector3().fromBufferAttribute(normal, i).applyEuler(rot)
    const key = [...p, ...n].map(Math.fround).join()
    if (!b.vertices.has(key)) {
      b.vertices.set(key, b.p.length / 3)
      b.p.push(...p)
      b.n.push(...n)
    }
    ids.push(b.vertices.get(key))
  }
  for (const i of g.index?.array ?? ids.keys()) b.indices.push(ids[i])
}
function finish(name, at = [0, 0, 0]) {
  const primitives = []
  for (const [material, b] of batch) {
    // Group like normals for Meshopt's delta encoder. Remap indices in
    // place, keeping triangle order and the cable's editable ring order.
    if (name !== 'CABLE') {
      const order = Array.from({ length: b.p.length / 3 }, (_, i) => i)
      // Sort each axis by normal, then by position. Repeated flat faces
      // keep short position deltas without quantizing a single coordinate.
      const n = new Float32Array(b.n)
      const p = new Float32Array(b.p)
      order.sort((i, j) => {
        for (let axis = 2; axis >= 0; axis--) {
          const a = 3 * i + axis,
            b = 3 * j + axis
          const delta = n[a] - n[b] || p[a] - p[b]
          if (delta) return delta
        }
        return 0
      })
      const inverse = []
      order.forEach((old, i) => {
        inverse[old] = i
      })
      const reorder = (values) => values.map((_, i) => values[3 * order[Math.floor(i / 3)] + (i % 3)])
      b.p = reorder(b.p)
      b.n = reorder(b.n)
      b.indices = b.indices.map((i) => inverse[i])
    }
    primitives.push({
      material,
      attributes: { POSITION: array(b.p, 3), NORMAL: array(b.n, 3) },
      indices: array(b.indices, 1),
    })
  }
  const mesh = doc.meshes.push({ name, primitives }) - 1
  const translation = [...at].map((t) => t / 1000)
  doc.nodes[0].children.push(doc.nodes.push({ mesh, name, translation }) - 1)
  batch.clear()
}
function box(m, x, y, z, w, h, d, r = 0, rx = 0, ry = 0, rz = 0) {
  add(
    m,
    r ? new RoundedBoxGeometry(w, h, d, r < 1.5 ? 1 : 2, r) : new BoxGeometry(w, h, d),
    x,
    y,
    z,
    rx,
    ry,
    rz,
  )
}
// Hexagonal flats need independent normals to catch the light separately.
function hex(top, bottom, height) {
  const g = new CylinderGeometry(top, bottom, height, 6).toNonIndexed()
  g.computeVertexNormals()
  return g
}
function disc(m, x, y, z, r, d, n = 32, rx = pi / 2, rz = 0) {
  add(m, n === 6 ? hex(r, r, d) : new CylinderGeometry(r, r, d, n), x, y, z, rx, 0, rz)
}
function ring(m, x, y, z, r, t, rx = 0, ry = 0, arc = pi * 2) {
  add(m, new TorusGeometry(r, t, 8, r < 10 ? 24 : r >= 32 ? 48 : 40, arc), x, y, z, rx, ry)
}
function plate(m, x, y, z, w, h, d, r, bevel = 0, holes = [], rx = 0, ry = 0) {
  const a = w / 2 - bevel,
    b = h / 2 - bevel,
    q = r - bevel,
    s = new Shape()
  s.moveTo(-a + q, -b)
  s.lineTo(a - q, -b)
  s.quadraticCurveTo(a, -b, a, -b + q)
  s.lineTo(a, b - q)
  s.quadraticCurveTo(a, b, a - q, b)
  s.lineTo(-a + q, b)
  s.quadraticCurveTo(-a, b, -a, b - q)
  s.lineTo(-a, -b + q)
  s.quadraticCurveTo(-a, -b, -a + q, -b)
  for (const [u, v, radius, run = 0] of holes) {
    const hole = new Path()
    const r = radius + bevel
    if (run) {
      hole.absarc(u - run / 2, v, r, -pi / 2, (-3 * pi) / 2, true)
      hole.absarc(u + run / 2, v, r, pi / 2, -pi / 2, true)
      hole.closePath()
    } else hole.absarc(u, v, r, 0, 2 * pi, true)
    s.holes.push(hole)
  }
  const g = new ExtrudeGeometry(s, {
    depth: d - 2 * bevel,
    bevelEnabled: !!bevel,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 3,
    curveSegments: 8,
  })
  g.translate(0, 0, -d / 2 + bevel)
  // Smooth the rolled edges without pulling the flat faces into the bevel.
  const cap = g.attributes.normal
  toCreasedNormals(g, pi / 5)
  for (let i = 0; i < cap.count; i++) {
    const z = cap.getZ(i)
    if (Math.abs(z) === 1) g.attributes.normal.setXYZ(i, 0, 0, z)
  }
  add(m, g, x, y, z, rx, ry)
}
function screw(x, y, z, sign = 1) {
  disc(steel, x, y, z + sign * 0.65, 3.5, 1.4, 20)
  disc(black, x, y, z + sign * 1.38, 1.65, 0.2, 6)
}
const sides = [-1, 1]
// Plinth flange, four through anchors with exposed studs and folded braces.
const anchors = sides.flatMap((s) => sides.map((t) => [s * 115, t * 91, 9]))
plate(ink, 0, 7, 0, 300, 246, 14, 22, 1, anchors, -pi / 2)
for (const [x, z] of anchors) {
  disc(grey, x, 8, z, 7.7, 16, 20, 0)
  disc(steel, x, 15.7, z, 17, 3.4, 32, 0)
  disc(black, x, 18, z, 13, 1.5, 20, 0)
  disc(steel, x, 24, z, 14.5, 11, 6, 0)
  add(steel, hex(12.4, 14.5, 2), x, 30.5, z)
  ring(grey, x, 31.5, z, 9, 0.7, pi / 2)
  disc(grey, x, 29, z, 8, 15, 20, 0)
  for (let i = 0; i < 3; i++) ring(steel, x, 32 + i * 1.8, z, 7.9, 0.55, pi / 2)
}
for (const sign of sides) {
  for (const t of sides) {
    const shape = new Shape()
    shape.moveTo(0, 0)
    shape.lineTo(58, 0)
    shape.lineTo(0, 92)
    shape.closePath()
    add(
      grey,
      new ExtrudeGeometry(shape, { depth: 6, bevelEnabled: false }),
      sign * 69.5,
      14,
      t * 30 - 3 * sign,
      0,
      sign < 0 ? pi : 0,
    )
  }
}
box(grey, 0, 20.5, 0, 146, 12, 116, 4)
for (const s of sides)
  for (const t of sides) {
    for (const edge of sides) {
      const z = t * 30 + edge * 3
      box(ink, s * 98, 15, z, 56, 3, 4, 1.4)
      box(ink, s * 70, 62, z, 4, 88, 4, 1.4)
    }
  }
finish('BASE')
box(ink, 0, 795, 0, 140, 1562, 110, 10)
box(black, 0, 1577, 0, 141, 6, 111, 3)
box(grey, 0, 1583, 0, 148, 9, 118, 4)
for (const s of sides) {
  box(grey, s * 69, 808, 34, 3, 1400, 6, 1)
  box(steel, s * 69, 808, 23, 3, 1400, 2)
}
for (const y of [1180, 1510]) {
  box(grey, 0, y, 67, 224, 80, 26, 6)
  // Stand the steel facing 2 mm proud of the cast bracket.
  box(steel, 0, y, 55, 216, 74, 6, 2)
  for (const x of [-91, 91]) {
    disc(grey, x, y, 51, 11, 2)
    disc(steel, x, y, 47, 8, 7, 6)
  }
}
finish('POST')
plate(black, 0, 434, -56, 114, 551, 3, 13, 1)
const vents = Array.from({ length: 5 }, (_, i) => [0, 242 + i * 17 - 434, 3.6, 64])
plate(grey, 0, 434, -59, 108, 544, 4, 11, 1, vents)
for (const x of sides) for (const y of sides) screw(41 * x, 434 + y * 257, -61, -1)
disc(black, 0, 646, -62, 13, 3)
ring(grey, 0, 646, -63, 12, 1.7)
disc(steel, 0, 646, -65, 10, 4)
box(black, 0, 646, -67, 2.4, 11, 1)
for (const [, v] of vents) {
  const y = 434 + v
  box(grey, 0, y + 2.8, -64, 78, 2, 11, 0.92, -0.52)
  for (const s of sides) box(grey, 37 * s, y + 1, -64, 2, 8, 8, 0.8)
}
finish('SERVICE')
// Rear heat sink, split case and rain lip.
plate(ink, 0, 1370, 107, 346, 552, 58, 44, 9)
for (const sign of sides) {
  for (let j = 0; j < 6; j++) box(grey, sign * (93 + j * 10), 1351, 74, 4, 211, 12, 1.8)
  for (let y of [1134, 1606]) screw(sign * 134, y, 78, -1)
  for (let y of [1175, 1550]) disc(steel, sign * 173, y, 116, 4, 2, 16, 0, pi / 2)
}
plate(black, 0, 1370, 137, 348, 554, 8, 43, 2)
plate(white, 0, 1370, 190, 350, 560, 104, 46, 15)
plate(grey, 0, 1370, 239, 319, 531, 8, 36, 3)
plate(white, 0, 1370, 243, 314, 526, 6, 34, 2)
for (const s of sides) for (const y of [1148, 1592]) screw(134 * s, y, 246)
// One hinge axis on the left. On the right a draw latch spans the gasket.
for (const s of sides)
  for (const y of [1225, 1510]) {
    for (const z of [116, 165]) {
      box(grey, s * 174, y, z, 5, 56, 30, 2)
      for (const dy of [-17, 17]) {
        disc(steel, s * 177, y + dy, z, 4, 2, 20, 0, pi / 2)
        disc(ink, s * 178, y + dy, z, 1.9, 0.6, 6, 0, pi / 2)
      }
    }
    if (s > 0) {
      box(ink, 179, y, 123, 7, 28, 12, 2)
      box(grey, 180, y, 161, 8, 26, 17, 2)
      disc(steel, 183, y, 156, 3, 32, 20, 0)
      for (const side of sides) box(steel, 183, y + side * 10, 139, 3, 3, 37, 1.3)
      box(grey, 185, y, 130, 6, 17, 38, 2, 0, -0.11)
      box(ink, 187, y, 117, 5, 18, 12, 2)
      continue
    }
    disc(ink, s * 179, y, 140, 4, 60, 24, 0)
    for (const dy of [-18, 0, 18]) {
      disc(grey, s * 179, y + dy, 140, 6, 17, 24, 0)
      box(grey, s * 176, y + dy, dy ? 133 : 148, 6, 16, 15, 1)
    }
  }
// Rolled drip edges, pitched back to clear the screen.
box(white, 0, 1652, 174, 354, 7, 200, 3, -0.036)
for (const s of sides) box(white, 174 * s, 1646, 174, 6, 13, 198, 2, -0.036)
box(white, 0, 1650, 271, 350, 12, 6, 2)
box(grey, 0, 1645, 266, 340, 3, 6, 1)
finish('BODY')

// Front glass, five discrete indicators, charge symbol and contactless reader.
plate(black, 0, 1483, 247, 256, 192, 4, 29, 1.8)
plate(panel, 0, 1483, 249.8, 251, 187, 3, 26, 1)
plate(lcd, 0, 1503, 251.6, 205, 83, 1, 8)
for (let i = -2; i <= 2; i++) box(i === -2 ? mint : grey, i * 30, 1560, 251.5, 23, 3, 1, 0.45)
box(black, 0, 1611, 246.5, 181, 11, 2, 1)
box(mint, 0, 1611, 248, 173, 6, 2, 1)
function digit(m, x, y, z, s, n) {
  for (const k of ['abcdef', 'bc', 'abged'][n]) {
    const [dx, dy] = { a: [0, 2], b: [1, 1], c: [1, -1], d: [0, -2], e: [-1, -1], f: [-1, 1], g: [0, 0] }[k]
    box(m, x + dx * s, y + dy * s, z, (dx ? 0.3 : 1.78) * s, (dx ? 1.78 : 0.3) * s, 1, 0.28)
  }
}
digit(lit, -17, 1503, 252.5, 11, 0)
digit(lit, 16, 1503, 252.5, 11, 2)
for (let i = 0; i < 4; i++) box(mint, 66 + i * 6, 1490 + i * 2, 252.5, 3, 5 + i * 4, 1)
const bolt = new Shape()
bolt.moveTo(-67, 1525)
for (const [x, y] of [
  [-84, 1499],
  [-73, 1499],
  [-78, 1482],
  [-60, 1507],
  [-71, 1507],
])
  bolt.lineTo(x, y)
bolt.closePath()
add(accent, new ExtrudeGeometry(bolt, { depth: 1, bevelEnabled: false }), 0, 0, 252)
for (let j = 0; j < 4; j++) {
  const r = 8 + j * 6
  add(steel, new TorusGeometry(r, 1.3, 8, 22, 1.42), -14, 1426, 251.6, 0, 0, -0.71)
}
for (let s of sides) box(grey, s * 67, 1426, 251.5, 51, 1, 1)
plate(ink, -63, 1275, 246.5, 94, 116, 2, 8)
digit(white, -82, 1287, 248, 12, 0)
digit(white, -45, 1287, 248, 12, 2)
for (let i = 0; i < 20; i++) box(steel, -99 + i * 3.7, 1241, 248, 1 + ((i * 3) % 5) * 0.42, 11, 1)
box(black, 0, 1163, 246, 205, 18, 2, 1)
for (let i = 0; i < 26; i++) box(grey, -95 + i * 7.6, 1163, 248, 3, 16, 3, 1)
finish('DISPLAY')
// Socket cup bore and four 6 mm fixes on 60 mm centres.
plate(black, dock.x, dock.y, 248, 79, 79, 4, 9)
const holes = sides.flatMap((s) => sides.map((t) => [s * 30, t * 30, 3]))
// Clear the liner even at the midpoints of the bevelled cutout's facets.
plate(ink, dock.x, dock.y, 253, 75, 75, 6, 7, 1, [...holes, [0, 0, 33]])
for (const [x, y] of holes) screw(dock.x + x, dock.y + y, 256)
function invert(g) {
  const ix = g.index.array
  for (let i = 0; i < ix.length; i += 3) [ix[i], ix[i + 2]] = [ix[i + 2], ix[i]]
  const normals = g.attributes.normal.array
  for (let i = 0; i < normals.length; i++) normals[i] *= -1
  return g
}
function sleeve(m, z, r, d, x, y, inward = false) {
  const g = new CylinderGeometry(r, r, d, 48, 1, true)
  add(m, inward ? invert(g) : g, x, y, z, pi / 2)
}
sleeve(polymer, 270, 36, 28, dock.x, dock.y)
sleeve(black, 266, 32, 36, dock.x, dock.y, true)
ring(accent, dock.x, dock.y, 284, 34, 2)
ring(black, dock.x, dock.y, 258, 36, 2)
ring(ink, dock.x, dock.y, 280, 36, 0.9)
disc(black, dock.x, dock.y, 250, 32, 1, 48)
finish('HOLSTER')
// A curved saddle carries both turns. The lip sits beyond the outer turn.
box(ink, 0, 939, 86, 96, 128, 64, 6)
for (let i = 0; i < 2; i++) {
  const arc = new Shape()
  arc.absarc(0, 0, i ? 147 : 131.5, 0.35, pi - 0.35, false)
  arc.absarc(0, 0, 120, pi - 0.35, 0.35, true)
  arc.closePath()
  add(
    i ? grey : ink,
    new ExtrudeGeometry(arc, { depth: i ? 7 : 138, bevelEnabled: false, curveSegments: 28 }),
    0,
    875,
    i ? 238 : 100,
  )
}
for (const s of sides) screw(s * 55, 990, 245)
finish('SADDLE')
for (const [y, r, d, n] of [
  [1089, 19, 20, 28],
  [1074, 20, 12, 6],
  [1064, 15, 11, 28],
  [1056, 18, 8, 6],
  [1036, 11, 35, 28],
]) {
  disc(y > 1050 ? grey : black, gland.x, y, gland.z, r, d, n, 0)
}
ring(black, gland.x, 1080, gland.z, 18.8, 1.35, pi / 2)
ring(steel, gland.x, 1066, gland.z, 15, 0.8, pi / 2)
for (let i = 0; i < 5; i++) disc(ink, gland.x, 1023 + i * 6, gland.z, 12, 2, 24, 0)
finish('GLAND')
// Type 2 connector. Local -Z is insertion, flat edge uppermost.
// Drawing 1351037, p. 4. The flat cuts 7 mm off a 63 mm circle.
// Keep the large contact row at y=0 rather than centring the cut profile.
function barrelSection(inset, recess = 0) {
  const r = 31.5 - inset
  const top = r - 7
  const pts = []
  // Add a short ramp on either side of the three latch pockets.
  // Each step is 7.5° and the arc runs from -210° to +30°.
  for (let i = -28; i <= 4; i++) {
    const angles = [(i * pi) / 24]
    const step = i - 12 * Math.round(i / 12)
    if (step === -2) angles.push(((i + 0.8) * pi) / 24)
    if (step === 1) angles.push(((i + 0.2) * pi) / 24)
    for (const a of angles) {
      const pocket = Math.abs(a - (Math.round(a / (pi / 2)) * pi) / 2) <= pi / 24 + 1e-6
      const radius = pocket ? r - recess : r
      pts.push(new Vector2(radius * Math.cos(a), radius * Math.sin(a)))
    }
  }
  // Round both shoulders tangentially from 30 degrees to the top flat.
  const x = r * Math.cos(pi / 6)
  const shoulder = new Path()
  shoulder.moveTo(x, r / 2)
  const tangent = x - (top - r / 2) / Math.sqrt(3)
  shoulder.quadraticCurveTo(tangent, top, 12, top)
  const edge = shoulder.getPoints(9).slice(1)
  return pts.concat(
    edge,
    edge
      .slice()
      .reverse()
      .map((p) => new Vector2(-p.x, p.y)),
  )
}
// [axial coordinate, radial inset, pocket depth] in millimetres.
const rimSections = [
  [0.8, 5.4],
  [0, 4.7],
  [0, 2],
  [2, 0],
  [4.8, 0],
  [5.6, 0, 1.6],
  [16.5, 0, 1.6],
  [17.3, 0],
  [34.5, 0],
]
const barrel = new BufferGeometry()
const walls = [],
  faces = []
for (const [j, [z, inset, depth]] of rimSections.entries()) {
  const row = barrelSection(inset, depth)
  const n = row.length
  row.forEach(({ x, y }, i) => {
    walls.push(x, y, z)
    if (!j) return
    const a = j * n + i,
      b = j * n + ((i + 1) % n)
    faces.push(a - n, b - n, a, a, b - n, b)
  })
}
barrel.setAttribute('position', new Float32BufferAttribute(walls, 3))
barrel.setIndex(faces)
add(black, toCreasedNormals(barrel, pi / 6))
const face = new Shape(barrelSection(5.4))
for (const [x, y, r] of contacts) {
  const bore = new Path()
  bore.absarc(-x, y, r, 0, 2 * pi, false)
  face.holes.push(bore)
}
add(tpe, invert(new ShapeGeometry(face, 24)), 0, 0, 0.8)
for (const [x, y, r] of contacts) {
  ring(polymer, -x, y, 0.85, r + 0.45, 0.45)
  sleeve(black, 6.9, r, 12.2, -x, y, true)
  disc(tpe, -x, y, 13, r, 1)
  ring(nickel, -x, y, 7, r - 0.85, 0.86)
  sleeve(nickel, 10, r - 1.7, 6, -x, y, true)
}
disc(black, 0, 0, 36, 31.5, 3, 48)
// Elliptical sections follow the angled handle, with a smaller waist below.
function loft(m, stations, start = 0, end = 2 * pi, segments = 40) {
  // Join neighbouring sections with indexed triangles and smooth the surface.
  const p = [],
    idx = [],
    n = end - start === 2 * pi ? segments : segments + 1
  for (const [j, [z, y, w, h, a, lift = 0]] of stations.entries()) {
    for (let i = 0; i < n; i++) {
      const t = start + (i * (end - start)) / segments
      // Tuck the grip patch and ends of each raised rib into the layer below.
      const extra = n === segments ? 0 : i === 0 || i === segments ? (m === polymer ? 0 : -0.35) : lift
      const vertical = (h + extra) * Math.sin(t)
      p.push((w + extra) * Math.cos(t), y + vertical * Math.cos(a), z + vertical * Math.sin(a))
      if (j && i < segments) {
        const k = j * n + i,
          l = j * n + ((i + 1) % n)
        idx.push(k - n, l - n, k, k, l - n, l)
      }
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(p, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  add(m, g)
}
const handle = [
  [37, 0, 31.2, 31.2, 0],
  [39, 0, 35, 31.5, 0],
  [43, 0, 35, 31.5, 0],
  [51, -0.4, 34, 30.8, 0],
  [81, -1, 30.5, 27.9, 0.06],
  [90.1, -0.6, 29.5, 26.5, 0.08],
  [95, -0.4, 29.1, 25.8, 0.11],
  [105, -0.6, 28.3, 24.9, 0.18],
  [116, -3, 26.5, 24.5, 0.39],
  [129, -13, 24, 24, 0.65],
  [150, -37, 22.4, 23, 0.77],
  [176, -65, 22.4, 24, pi / 4],
  [181.4, -68.6, 23.2, 23, pi / 4],
]
const collar = sectionAt(44, 0)
const shellStart = sectionAt(45.25, 0)
loft(white, [...handle.slice(0, 3), collar])
loft(polymer, [collar, shellStart])
loft(white, [shellStart, ...handle.slice(3)])
// Match the white shell's 9° intervals at both ends and along the parting line.
const grip = handle.slice(5)
loft(
  polymer,
  grip.map((section, i) => [...section, i === 0 || i === grip.length - 1 ? 0 : 0.8]),
  pi - pi / 20,
  2 * pi + pi / 20,
  22,
)
function sectionAt(z, lift) {
  const i = handle.findIndex((s) => s[0] >= z)
  const a = handle[i - 1],
    b = handle[i]
  return [...a.map((v, j) => v + ((b[j] - v) * (z - a[0])) / (b[0] - a[0])), lift]
}
// Leave a smooth central strip between each pair of ribs.
for (let i = 0; i < 7; i++) {
  const z = 133 + i * 5.8
  const rib = [
    sectionAt(z - 1.65, 0.35),
    sectionAt(z - 0.8, 1.88),
    sectionAt(z + 0.8, 1.88),
    sectionAt(z + 1.65, 0.35),
  ]
  loft(tpe, rib, pi + 0.16, 1.5 * pi - 0.1, 12)
  loft(tpe, rib, 1.5 * pi + 0.1, 2 * pi - 0.16, 12)
}
// The strain relief and cable share a centre and axis. Form the bellows
// with a continuous tapered profile, including the return at the cable.
// Keep the cable socket centred and offset the outer lip towards the
// underside, as in the side elevation. The shoulder is 46.4 mm wide.
const profile = [
  [0, -0.7],
  [8.5, -0.7],
  [9, -1.2],
  [11.2, -1.2],
  [14.3, 0],
  [14.6, 1.2],
]
for (let i = 0; i < 6; i++) {
  const d = 2 + i * 5,
    r = 14.7 + i * 1.1
  profile.push([r - 1, d], [r, d + 0.6], [r + 0.25, d + 2.6], [r - 0.9, d + 3.2])
}
profile.push([19.5, 32], [22.5, 33], [23.2, 34], [23.2, 36], [22.8, 38], [0, 38])
const relief = new LatheGeometry(
  profile.map(([r, d]) => new Vector2(r, d)),
  40,
)
const pos = relief.attributes.position
for (let i = 0; i < pos.count; i++) {
  const [r, d] = profile[i % profile.length]
  if (r > 9 && d < 32) {
    pos.setZ(i, pos.getZ(i) - 1.7 * (1 - Math.max(d, 0) / 32))
    const normal = relief.attributes.normal
    if (d > 0) normal.setY(i, normal.getY(i) - (normal.getZ(i) * 1.7) / 32)
  }
}
relief.normalizeNormals()
add(black, relief, 0, tail.y, tail.z, -pi / 4)
finish('PLUG', pose(null).root)
add(tpe, cableGeometry(parked(), 'parked'))
finish('CABLE')
doc.buffers = [{ byteLength: offset }]
const raw = writeGlb(doc, chunks, offset)
const packed = packGlb(raw)
const output = await compressGeometry(packed)
if (!(await unpackGeometry(output)).equals(packed)) throw Error('GLB 解包比对失败')
writeFileSync(new URL('ev-charger.glb', import.meta.url), output)
console.log(raw.length, packed.length, output.length)

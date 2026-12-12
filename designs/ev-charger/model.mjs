// Node 24. Author rigid parts in millimetres, bake in metres, share mirrored assemblies.
import { writeFileSync } from 'node:fs'
import { BoxGeometry, CylinderGeometry, Color, Euler, Vector3, Shape, Path, ExtrudeGeometry } from 'three'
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
  const data = n === 1 ? new Uint32Array(values) : new Float32Array(values)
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
      componentType: n === 1 ? 5125 : 5126,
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

import { TorusGeometry, BufferGeometry, Float32BufferAttribute } from 'three'
import { parked, pose, contacts, dock, gland, tail } from './layout.ts'
import { cableGeometry } from './cable.ts'

const ink = mat('Anthracite powder coat', '#303c42', 0.38, 0.46)
const black = mat('Rubber seals', '#131a20', 0.02, 0.75)
const grey = mat('Anodised frame', '#627077', 0.68, 0.36)
const steel = mat('Satin steel', '#bac1be', 0.78, 0.32)
const nickel = mat('Socket plating', '#e7dfc1', 0.84, 0.23)
const white = mat('Warm white enamel', '#ebece2', 0.21, 0.32)
const mint = mat('Pilot light', '#68edc5', 0.05, 0.23, true)
const accent = mat('Amber insert', '#ec8c2f', 0.18, 0.34)
const panel = mat('Smoked glass', '#152429', 0.27, 0.17)
const lcd = mat('LCD', '#102d34', 0.12, 0.27)
const lit = mat('Readout', '#e4fff9', 0.02, 0.32, true)
const tpe = mat('TPE jacket', '#1d262a', 0.02, 0.48)
const polymer = mat('Connector overmould', '#415159', 0.03, 0.46)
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
    const key = [...p, ...n].join()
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
function disc(m, x, y, z, r, d, n = 32, rx = pi / 2, rz = 0) {
  add(m, new CylinderGeometry(r, r, d, n), x, y, z, rx, 0, rz)
}
function ring(m, x, y, z, r, t, rx = 0, ry = 0, arc = pi * 2) {
  add(m, new TorusGeometry(r, t, 8, r < 10 ? 24 : 40, arc), x, y, z, rx, ry)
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
  for (const [u, v, radius] of holes) {
    const hole = new Path()
    hole.absarc(u, v, radius + bevel, 0, 2 * pi, true)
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
  disc(steel, x, 25, z, 14.5, 13, 6, 0)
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
      sign * 70,
      14,
      t * 30 - 3 * sign,
      0,
      sign < 0 ? pi : 0,
    )
  }
}
box(grey, 0, 20, 0, 146, 12, 116, 4)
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
  box(steel, 0, y, 57, 216, 74, 6, 2)
  for (const x of [-91, 91]) disc(steel, x, y, 51, 8, 8, 6)
}
finish('POST')
plate(black, 0, 434, -56, 114, 551, 3, 13, 1)
plate(grey, 0, 434, -59, 108, 544, 4, 11, 1.3)
for (const x of sides) for (const y of sides) screw(41 * x, 434 + y * 257, -61, -1)
disc(black, 0, 646, -62, 13, 3)
disc(steel, 0, 646, -65, 10, 4)
box(black, 0, 646, -67, 2.4, 11, 1)
for (let j = 0; j < 5; j++) {
  box(black, 0, 242 + j * 17, -61, 72, 7, 2, 1)
  box(ink, 0, 244 + j * 17, -64, 77, 8, 7, 1, -0.36)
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
for (const x of [-116, 116])
  for (const y of [1225, 1510]) {
    box(grey, Math.sign(x) * 175, y, 177, 3, 55, 20, 1)
    for (const dy of [-17, 17]) disc(ink, Math.sign(x) * 177, y + dy, 177, 3.5, 2, 6, 0, pi / 2)
  }
box(white, 0, 1650, 170, 276, 7, 193, 3)
box(grey, 0, 1646, 256, 266, 4, 12, 1)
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
plate(ink, dock.x, dock.y, 253, 75, 75, 6, 7, 1, [...holes, [0, 0, 31]])
for (const [x, y] of holes) screw(dock.x + x, dock.y + y, 256)
function sleeve(m, z, r, d, x, y) {
  const g = new CylinderGeometry(r, r, d, 48, 1, true)
  if (m === black) {
    const ix = g.index.array
    for (let i = 0; i < ix.length; i += 3) [ix[i], ix[i + 2]] = [ix[i + 2], ix[i]]
    const normals = g.attributes.normal.array
    for (let i = 0; i < normals.length; i++) normals[i] *= -1
  }
  add(m, g, x, y, z, pi / 2)
}
sleeve(polymer, 270, 36, 28, dock.x, dock.y)
sleeve(black, 266, 32, 36, dock.x, dock.y)
ring(accent, dock.x, dock.y, 284, 34, 2)
disc(black, dock.x, dock.y, 250, 32, 1)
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
  [1088, 19, 16, 28],
  [1076, 18, 13, 6],
  [1064, 15, 14, 28],
  [1056, 17, 8, 6],
  [1036, 11, 35, 28],
]) {
  disc(y > 1050 ? grey : black, gland.x, y, gland.z, r, d, n, 0)
}
for (let i = 0; i < 5; i++) disc(ink, gland.x, 1023 + i * 6, gland.z, 12, 2, 24, 0)
finish('GLAND')
// Type 2 connector. Local -Z is insertion, flat edge uppermost.
const face = new Shape()
face.moveTo(-12, 26)
face.lineTo(12, 26)
face.quadraticCurveTo(28, 26, 28, 2)
face.absarc(0, 2, 28, 0, -pi, true)
face.quadraticCurveTo(-28, 26, -12, 26)
for (const [x, y, r] of contacts) {
  const bore = new Path()
  bore.absarc(-x, y, r, 0, 2 * pi, false)
  face.holes.push(bore)
}
add(black, new ExtrudeGeometry(face, { depth: 34.5, curveSegments: 12, bevelEnabled: false }))
for (const [x, y, r] of contacts) {
  ring(polymer, -x, y, 0.5, r + 0.5, 0.5)
  disc(tpe, -x, y, 13, r, 1)
  ring(nickel, -x, y, 7, r - 0.85, 0.86)
}
for (const s of sides) box(polymer, s * 27.9, 3, 12, 1, 7, 11, 0.4)
disc(black, 0, 0, 36, 31.5, 3, 48)
// Elliptical sections follow the angled handle, with a smaller waist below.
function loft(m, stations) {
  // Join neighbouring sections with indexed triangles and smooth the surface.
  const p = [],
    idx = [],
    n = 40
  for (const [j, [z, y, w, h, a]] of stations.entries()) {
    for (let i = 0; i < n; i++) {
      const t = (i * 2 * pi) / n
      const vertical = h * Math.sin(t)
      p.push(w * Math.cos(t), y + vertical * Math.cos(a), z + vertical * Math.sin(a))
      if (j) {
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
loft(white, [
  [37, 0, 31, 31, 0],
  [40, 0, 35, 32, 0],
  [50, 0, 35, 32, 0],
  [82, 0, 32, 29, 0.06],
  [100, 0, 30, 27, 0.16],
  [114, -1, 28, 26, 0.37],
  [129, -12, 25, 25, 0.65],
  [150, -37, 23, 23, 0.77],
  [176, -65, 24, 24, 0.785],
  [181, -69, 23, 23, 0.785],
])
// Cylinder axis points along (0, -1, 1).
function boot(m, z, y, r, d) {
  disc(m, 0, y, z, r, d, 36, -pi / 4)
}
boot(black, 181, -69, 23.4, 4)
boot(polymer, 187, -75, 20, 16)
for (let j = 0; j < 6; j++) boot(black, 184 + j * 3.5, -72 - j * 3.5, 20 - j * 1.64, 3)
boot(black, 198, -86, 11, 23)
boot(polymer, tail.z, tail.y, 11, 3)
for (const s of sides) {
  for (let i = 0; i < 6; i++) box(polymer, s * 23.4, -30 - i * 5.2, 143 + i * 5.2, 3.5, 2.8, 17, 1, -pi / 4)
  disc(grey, s * 33, 0, 65, 4, 2, 16, 0, pi / 2)
  disc(black, s * 34, 0, 65, 1.7, 0.35, 6, 0, pi / 2)
}
box(polymer, 0, 30, 62, 21, 5, 32, 2, 0.05)
box(accent, 0, 32, 61, 13, 2, 22, 0.8, 0.05)
finish('PLUG', pose(null).root)
add(tpe, cableGeometry(parked()))
finish('CABLE')
doc.buffers = [{ byteLength: offset }]
const raw = writeGlb(doc, chunks, offset)
const packed = packGlb(raw)
const output = await compressGeometry(packed)
if (!(await unpackGeometry(output)).equals(packed)) throw Error('GLB 解包比对失败')
writeFileSync(new URL('ev-charger.glb', import.meta.url), output)
console.log(raw.length, packed.length, output.length)

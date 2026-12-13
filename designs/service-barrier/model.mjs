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
  Vector3,
  Vector2,
  TorusGeometry,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries, mergeVertices, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { packGlb, readGlb, writeGlb } from '../../scripts/pack-glb.mjs'
import { compressGeometry, unpackGeometry } from '../../scripts/meshopt-glb.mjs'
import { bays, link, rig, offset, lower } from './layout.ts'

const root = new Group()
root.name = 'SERVICE_BARRIER'
const pi = Math.PI
const sides = [-1, 1]
function material(name, color, metalness, roughness) {
  return new MeshStandardMaterial({ name, color, metalness, roughness })
}
const red = material('Signal red enamel', 0xb71d14, 0.28, 0.39)
const film = material('Prismatic white tape', 0xf9f6e8, 0.18, 0.33)
const zinc = material('Zinc plate', 0xb1b9bd, 0.82, 0.37)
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
    for (let i = 0; i < p.count; i++) {
      // Oblique projection avoids a flat texture along the edges of folded steel.
      uv.push((p.getX(i) + 0.51 * p.getZ(i)) / 85, (p.getY(i) + 0.73 * p.getZ(i)) / 85)
    }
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
  let g = new CylinderGeometry(r, r, h, count)
  if (count === 6) {
    g = g.toNonIndexed()
    g.computeVertexNormals()
  }
  add(m, g, x, y, z, vertical ? 0 : pi / 2)
}
function lathe(m, x, y, z, points) {
  const g = new LatheGeometry(
    points.map((pair) => new Vector2(...pair)),
    56,
  )
  add(m, toCreasedNormals(g, pi / 4), x, y, z, pi / 2)
}
function hole(shape, x, y, r) {
  const path = new Path()
  path.absarc(x, y, r, 0, 2 * pi, false)
  shape.holes.push(path)
}
function cut(shape, d, b = 0.45) {
  return toCreasedNormals(
    new ExtrudeGeometry(shape, {
      depth: d - 2 * b,
      bevelSize: b,
      bevelThickness: b,
      bevelSegments: 3,
      curveSegments: 20,
    }).translate(0, 0, -d / 2 + b),
    pi * 0.38,
  )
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
    box(film, x, 0, side * 2.61, 94, 19, 0.22, 0.1)
  }
const blade = assembly()
for (let i = 0; i < bays; i++) {
  place(blade, 'UP_' + i)
  place(blade, 'DOWN_' + i)
}

function pin(end) {
  const seat = end ? 12 : 6
  disc(dark, 0, 0, 0, 4, 2 * seat + 3)
  disc(dark, 0, 0, 0, 8, 2)
  for (const s of sides) {
    disc(zinc, 0, 0, s * (seat + 0.65), 9.8, 1.3)
    add(dark, new TorusGeometry(7.6, 0.33, 6, 40), 0, 0, s * (seat + 1.28))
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
  disc(zinc, 0, 0, -seat - 3.5, 6.6, 4.5, 6)
  disc(dark, 0, 0, -seat - 5.85, 4, 0.4)
  disc(chrome, 0, 0, -seat - 6.4, 3.3, 1)
  if (end) {
    for (const s of sides) disc(plastic, 0, 0, s * 7, 7.7, 2)
    // The last clevis carries only one blade. Pack the vacant half of the joint.
    disc(zinc, 0, 0, end * 3.5, 7.5, 5)
  }
  return assembly()
}
const rivet = pin(0),
  front = pin(1),
  rear = pin(-1)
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
    box(chrome, 20.4, y, s * 12, 2, 23, 2, 0.8)
  }
}
function sleeve(y, sliding) {
  const section = new Shape()
  section.moveTo(-20, -20)
  section.lineTo(-20, 20)
  section.lineTo(20, 20)
  section.lineTo(20, -20)
  section.closePath()
  const bore = new Path()
  bore.moveTo(-17, -17)
  bore.lineTo(17, -17)
  bore.lineTo(17, 17)
  bore.lineTo(-17, 17)
  bore.closePath()
  section.holes.push(bore)
  add(zinc, cut(section, 36), 0, y, 0, pi / 2)
  for (const s of sides) {
    if (sliding) {
      for (const k of sides) {
        box(rubber, 16.6 * k, y + s * 16.5, 0, 1.2, 4, 34, 0.24)
        box(rubber, 0, y + s * 16.5, 16.6 * k, 32, 4, 1.2, 0.24)
      }
    } else {
      disc(zinc, 0, y, s * 20.7, 7, 1.4)
      disc(chrome, 0, y, s * 23.1, 5.5, 3.5, 6)
    }
  }
  clevis(y)
}
sleeve(0, true)
const slide = assembly()
box(red, 0, 574, 0, 32, 900, 32, 2)
box(rubber, 0, 1024, 0, 35, 5, 35, 1.3)
box(plastic, 0, 1027.5, 0, 34, 5, 34, 2)
for (const s of sides) {
  for (const y of [325, 525, 701]) {
    box(film, 0, y, 16.12 * s, 26, 96, 0.24, 0.11)
    box(film, 16.12 * s, y, 0, 0.24, 96, 26, 0.11)
  }
}
sleeve(lower, false)
const post = assembly()
for (const s of ['L', 'R']) {
  place(post, 'POST_' + s, s === 'R')
  place(slide, 'SLIDE_' + s, s === 'R')
}
// Foot rail, welded gussets, non-slip end pads and a pair of swivel casters.
box(red, 0, 106, 0, 48, 36, 450, 2.4)
box(red, 0, 124, 0, 35, 4, 35, 1.85)
for (const s of sides) {
  box(rubber, 0, 106, 226 * s, 49, 37, 3, 1)
  box(plastic, 0, 106, 227.8 * s, 48, 36, 3, 1.4)
  for (let k = -2; k <= 2; k++) box(rubber, 0, 106 + k * 5, 229.5 * s, 32, 2, 1, 0.43)
  const rib = new Shape()
  rib.moveTo(15, 124)
  rib.lineTo(48, 124)
  rib.lineTo(15, 154)
  rib.closePath()
  add(red, cut(rib, 5), 0, 0, 0, 0, (-s * pi) / 2)
  for (const dx of [-2.5, 2.5]) box(red, dx, 124.4, s * 31, 2.4, 2.4, 28, 1.1)
  const z = 180 * s
  box(dark, 0, 86.8, z, 78, 2.4, 66, 0.9)
  box(zinc, 0, 84, z, 80, 4, 68, 1.4)
  for (const dx of [-31, 31])
    for (const dz of [-24, 24]) {
      disc(zinc, dx, 86.9, z + dz, 6, 1.8, 32, true)
      disc(chrome, dx, 90, z + dz, 5.3, 4.5, 6, true)
      disc(dark, dx, 81.5, z + dz, 5.5, 1, 24, true)
      disc(zinc, dx, 79, z + dz, 5, 4, 6, true)
    }
  for (const [y, r, t, m] of [
    [81, 20, 2, zinc],
    [79, 17, 2, dark],
    [76, 20, 5, chrome],
    [72, 18.5, 3, zinc],
  ])
    disc(m, -8, y, z, r, t, 48, true)
  box(zinc, -6, 68.5, z, 36, 5, 37, 1.8)
  const fork = new Shape()
  fork.moveTo(-24, 68)
  fork.lineTo(-19, 44)
  fork.lineTo(-3, 23)
  fork.absarc(6, 30, 11.4, -2.48, 0.25, false)
  fork.lineTo(10, 68)
  fork.closePath()
  hole(fork, 6, 30, 4.6)
  for (const face of sides) {
    add(zinc, cut(fork, 3.4), 0, 0, z + face * 16.8)
    disc(dark, 6, 30, z + face * 19.1, 8.3, 1.2)
    disc(chrome, 6, 30, z + face * 22, 6.6, 4.6, 6)
    disc(zinc, 6, 30, z + face * 24.8, 3.9, 1)
    disc(plastic, 6, 30, z + face * 13.8, 8.7, 2.6)
    add(chrome, new TorusGeometry(17, 0.45, 6, 44), 6, 30, z + face * 11.6)
  }
  disc(dark, 6, 30, z, 4, 43)
  disc(plastic, 6, 30, z, 20, 23)
  for (const face of sides) {
    disc(dark, 6, 30, z + face * 11.6, 14, 0.5)
    for (let j = 0; j < 8; j++) {
      const a = (j * pi) / 4
      box(plastic, 6 + 11 * Math.cos(a), 30 + 11 * Math.sin(a), z + 12 * face, 6, 1.6, 1.8, 0.6, a)
    }
  }
  lathe(rubber, 6, 30, z, [
    [19, -11],
    [27, -11],
    [29, -10.4],
    [30, -8],
    [30, -6],
    [29.45, -5.5],
    [30, -5],
    [30, 5],
    [29.45, 5.5],
    [30, 6],
    [30, 8],
    [29, 10.4],
    [27, 11],
    [19, 11],
    [19, -11],
  ])
  if (s === 1) {
    // Pivot and twin arms run outside the fork. Pedal ridges catch grazing light.
    disc(dark, 6, 54, z, 3, 47)
    for (const face of sides) {
      box(dark, 17, 56, z + face * 21, 30, 8, 3, 1.4, 0.18)
      disc(chrome, 6, 54, z + face * 23.4, 4.8, 2.2)
    }
    box(dark, 30, 60, z, 15, 4, 46, 1, 0.19)
    box(amber, 30, 62, z, 16, 4, 43, 1.4, 0.19)
    for (let i = -2; i <= 2; i++) box(dark, 30 + i * 2.8, 64 + i * 0.54, z, 1.25, 1.2, 35, 0.44, 0.19)
  }
}
const foot = assembly()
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
function grain(prism = false) {
  const size = 128
  const header = Buffer.alloc(13)
  header.writeUInt32BE(size, 0)
  header.writeUInt32BE(size, 4)
  header[8] = 8
  const pixels = Buffer.alloc(size * (size + 1))
  let seed = 96
  for (let i = 0; i < pixels.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    const x = i % (size + 1),
      y = Math.floor(i / (size + 1))
    if (x)
      pixels[i] = prism
        ? ((x + y) % 4 === 0 || (x - y) % 4 === 0 ? 218 : 242) + (seed >>> 29)
        : 232 + (seed >>> 28)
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
const png = grain(),
  foil = grain(true)
const view = gltf.bufferViews.push({ buffer: 0, byteOffset: binary.length, byteLength: png.length }) - 1
gltf.images = [{ bufferView: view, mimeType: 'image/png' }]
const padding = Buffer.alloc((4 - (png.length % 4)) % 4)
const foilView =
  gltf.bufferViews.push({
    buffer: 0,
    byteOffset: binary.length + png.length + padding.length,
    byteLength: foil.length,
  }) - 1
gltf.images.push({ bufferView: foilView, mimeType: 'image/png' })
gltf.textures = [{ source: 0 }, { source: 1 }]
for (const mat of gltf.materials) {
  if (mat.name !== chrome.name)
    mat.pbrMetallicRoughness.baseColorTexture = { index: mat.name === film.name ? 1 : 0 }
}
const length = binary.length + png.length + padding.length + foil.length
gltf.buffers[0].byteLength = length
const raw = writeGlb(gltf, [binary, png, padding, foil], length)
const packed = packGlb(raw)
const output = await compressGeometry(packed)
if (!(await unpackGeometry(output)).equals(packed)) throw Error('GLB 解包比对失败')
writeFileSync(new URL('service-barrier.glb', import.meta.url), output)
console.log(raw.length, packed.length, output.length)

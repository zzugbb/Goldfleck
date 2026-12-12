// Node 24. Author rigid parts in millimetres, bake in metres, share mirrored assemblies.
import { writeFileSync } from 'node:fs'
import { deflateSync, crc32 } from 'node:zlib'
import { BoxGeometry, CylinderGeometry, Color, Euler, Vector3 } from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { packGlb, writeGlb } from '../../scripts/pack-glb.mjs'
import { compressGeometry, unpackGeometry } from '../../scripts/meshopt-glb.mjs'
import { car, door, tracks } from './layout.ts'

const doc = {
  asset: { version: '2.0', generator: 'Goldfleck / Freight Lift' },
  scene: 0,
  scenes: [{ nodes: [0] }],
  nodes: [{ name: 'FREIGHT_LIFT', children: [] }],
  meshes: [],
  accessors: [],
  materials: [],
  images: [],
  textures: [],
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

// Tileable RGB maps, embedded in the download.
function uint(v) {
  const b = Buffer.alloc(4)
  b.writeUInt32BE(v)
  return b
}
function pngChunk(name, data) {
  const body = Buffer.concat([Buffer.from(name), data])
  return Buffer.concat([uint(data.length), body, uint(crc32(body))])
}
function texture(name, w, h, pixel) {
  const raw = Buffer.alloc((1 + w * 3) * h)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) raw.set(pixel(x, y), y * (1 + w * 3) + 1 + 3 * x)
  const png = Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    pngChunk('IHDR', Buffer.concat([uint(w), uint(h), Buffer.from([8, 2, 0, 0, 0])])),
    pngChunk('IDAT', deflateSync(raw, { level: 9 })),
    pngChunk('IEND', Buffer.alloc(0)),
  ])
  doc.images.push({ name, mimeType: 'image/png', bufferView: bytes(png) })
  return { index: doc.textures.push({ source: doc.images.length - 1 }) - 1 }
}
const sin = Math.sin
const grain = texture('Satin brush', 256, 64, (x, y) => {
  const v = Math.round(232 + 6 * sin(x * 46) + 5 * sin(x * 77 + y * 0.13) + 3 * sin(x * 3 + y * 0.7))
  return [v, v, v]
})
const ash = texture('Ash grain', 128, 256, (x, y) => {
  const t = x + 1.2 * sin((y * Math.PI) / 128) + 0.6 * sin((y * Math.PI) / 64 + x * 0.1)
  const v = Math.round(210 + 12 * sin(t * 0.53) + 14 * sin(t * 2.3) + 7 * sin(t * 25 + y))
  return [Math.min(255, v + 19), v - 7, v - 24]
})
function tread(x, y) {
  const a = Math.floor(x / 64),
    b = Math.floor(y / 64)
  const u = x - a * 64 - 32,
    v = (y - b * 64 - 32) * ((a + b) % 2 ? 1 : -1)
  return Math.min(1, Math.max(0, 1.7 - (u + v) ** 2 / 1160 - (u - v) ** 2 / 55))
}
const relief = texture('Raised lozenge', 128, 128, (x, y) => [
  128 + 85 * (tread(x - 1, y) - tread(x + 1, y)),
  128 + 85 * (tread(x, y + 1) - tread(x, y - 1)),
  248,
])
const treadColour = texture('Tread plate', 128, 128, (x, y) => {
  const c = 174 + 46 * tread(x, y) + 5 * sin(x * 55 + y * 13)
  return [c, c, c]
})
function mat(name, colour, metallicFactor = 0.1, roughnessFactor = 0.42, baseColorTexture, lit = false) {
  const rgb = new Color(colour).toArray()
  return (
    doc.materials.push({
      name,
      pbrMetallicRoughness: {
        baseColorFactor: [...rgb, 1],
        metallicFactor,
        roughnessFactor,
        baseColorTexture,
      },
      emissiveFactor: lit ? rgb : undefined,
    }) - 1
  )
}
const steel = mat('Brushed stainless', '#c6ced0', 0.76, 0.31, grain)
const satin = mat('Satin return', '#a4aeb0', 0.65, 0.42, grain)
const bright = mat('Machined edges', '#e1e3e4', 0.82, 0.24)
const zinc = mat('Galvanised framing', '#838b8c', 0.55, 0.54)
const paint = mat('Petrol enamel', '#25535a', 0.32, 0.35)
const casing = mat('Powder coated shell', '#516265', 0.36, 0.48)
const graphite = mat('Folded channel', '#293436', 0.37, 0.44)
const rubber = mat('Black gasket', '#161c1c', 0, 0.7)
const glass = mat('Smoked indicator glass', '#101719', 0.25, 0.18)
const wood = mat('Ash bumper', '#c28a51', 0.01, 0.47, ash)
const yellow = mat('Safety yellow', '#ffa918', 0.1, 0.34)
const light = mat('Diffuser', '#fff8df', 0, 0.29, undefined, true)
const led = mat('Amber segments', '#ff922e', 0, 0.25, undefined, true)
const plate = mat('Chequered steel', '#9fa4a4', 0.48, 0.54, treadColour)
doc.materials[plate].normalTexture = relief

// Batch by finish within each logical part, leaving every door leaf movable.
let batches = new Map()
function add(g, material, x, y, z, rx = 0, ry = 0, rz = 0) {
  if (!batches.has(material))
    batches.set(material, { pos: [], normal: [], uv: [], indices: [], keys: new Map() })
  const m = batches.get(material)
  const p = new Vector3(),
    n = new Vector3(),
    rot = new Euler(rx, ry, rz)
  const { position, normal } = g.attributes
  for (let i = 0; i < (g.index?.count ?? position.count); i++) {
    const j = g.index ? g.index.getX(i) : i
    p.fromBufferAttribute(position, j).applyEuler(rot)
    n.fromBufferAttribute(normal, j).applyEuler(rot)
    const a = Math.abs(n.x),
      b = Math.abs(n.y)
    let u = a > 0.7 ? p.z : p.x,
      v = b > 0.7 ? p.z : p.y
    if (material === wood) [u, v] = [p.y, a > 0.7 ? p.z : p.x]
    const tile = material === plate ? 100 : material === wood ? 160 : 500
    const xyz = [p.x + x, p.y + y, p.z + z].map((t) => t / 1000)
    const key = [...xyz, ...n, u / tile, v / tile].join()
    if (!m.keys.has(key)) {
      m.keys.set(key, m.pos.length / 3)
      m.pos.push(...xyz)
      m.normal.push(...n)
      m.uv.push(u / tile, v / tile)
    }
    m.indices.push(m.keys.get(key))
  }
}
function box(m, x, y, z, w, h, d, r = 0, rz = 0, ry = 0) {
  add(r ? new RoundedBoxGeometry(w, h, d, 1, r) : new BoxGeometry(w, h, d), m, x, y, z, 0, ry, rz)
}
function disc(m, x, y, z, r, d, count = 24) {
  add(new CylinderGeometry(r, r, d, count), m, x, y, z, Math.PI / 2)
}
function screw(x, y, z) {
  disc(bright, x, y, z + 1, 5.4, 2)
  disc(graphite, x, y, z + 2.1, 2.45, 0.3, 6)
}
function finish(name) {
  const primitives = []
  for (const [material, m] of batches) {
    primitives.push({
      material,
      indices: array(m.indices, 1),
      attributes: {
        POSITION: array(m.pos, 3),
        NORMAL: array(m.normal, 3),
        TEXCOORD_0: array(m.uv, 2),
      },
    })
  }
  batches = new Map()
  return doc.meshes.push({ name, primitives }) - 1
}
function part(name, mesh = finish(name), x = 0, y = 0, z = 0, angle = 0) {
  const node = { name, mesh, translation: [x / 1000, y / 1000, z / 1000] }
  if (angle) node.rotation = [0, sin(angle / 2), 0, Math.cos(angle / 2)]
  doc.nodes[0].children.push(doc.nodes.push(node) - 1)
}
const sides = [-1, 1]
const half = car.width / 2,
  back = -car.depth

// Separate landing and car sills with recessed running grooves and guide shoes.
for (const [name, lo, paths] of [
  ['CAR_SILL', 0, tracks.slice(0, 2)],
  ['LANDING_SILL', 160, tracks.slice(2)],
]) {
  box(graphite, 0, -39, lo + 65, 2820, 38, 130, 2)
  // Mill the narrow traction grooves below the finished plane, so the pallet
  // can rest at Y=0. Fasteners sit outside the package travel strip.
  function land(a, b, grooves) {
    box(zinc, 0, -10.5, (a + b) / 2, 2820, 19, b - a, 0.25)
    let edge = a
    for (const end of [...grooves.map(k => lo + k - 0.75), b]) {
      box(bright, 0, -0.5, (edge + end) / 2, 2820, 1, end - edge, 0.2)
      edge = end + 1.5
    }
  }
  land(lo, paths[0].z - 7, [7, 13])
  land(paths[0].z + 7, paths[1].z - 7, [59, 65, 71])
  land(paths[1].z + 7, lo + 130, [117, 123])
  for (const x of [-1280, -820, -610, 610, 820, 1280]) {
    add(new CylinderGeometry(5.2, 5.2, 0.4, 12), graphite, x, 0.2, paths[0].z - 13)
    add(new CylinderGeometry(3.8, 3.8, 0.6, 6), steel, x, 0.3, paths[0].z - 13)
  }
  part(name)
}
box(steel, 0, 1300, 0, door.leaf, 2588, door.thickness, 2)
for (const sign of sides) {
  box(satin, sign * 231, 1300, 23.25, 10, 2578, 1, 0.3)
  box(graphite, sign * 178, 2597, 0, 72, 8, 24, 1)
}
box(zinc, 0, 38, 23.5, 456, 55, 1)
for (const x of [-195, 195]) {
  box(graphite, x, 0, 0, 52, 31, 9, 1)
  disc(bright, x, 37, 25, 5.4, 2)
  disc(graphite, x, 37, 26, 2.45, 0.4, 6)
}
const panel = finish('Telescopic leaf')
for (const t of tracks)
  for (const side of sides) {
    part(t.id + (side < 0 ? '_L' : '_R'), panel, side * (door.width / 2 + door.leaf / 2), 0, t.z)
  }

// Portal, pockets, head tracks and service covers.
for (const side of sides) {
  const x = side * 1190
  box(casing, side * 1443, 1340, 145, 66, 2680, 290, 4)
  box(satin, side * 1170, 1300, 4, 540, 2600, 8, 1)
  box(graphite, x, 1300, 365, 580, 2600, 150, 4)
  box(paint, side * 1230, 1300, 448.5, 486, 2600, 17, 4)
  box(steel, side * 942, 1300, 454, 84, 2600, 28, 3)
  box(bright, side * 909, 1300, 469, 15, 2597, 3, 1)
  box(satin, side * 1230, 85, 458, 484, 170, 8, 2)
  box(graphite, side * 1439, 1299, 460, 42, 2598, 10, 2)
  for (const z of [60, 145, 230])
    for (const y of [105, 1260, 2500]) {
      add(new CylinderGeometry(9, 9, 6, 6), bright, side * 1478, y, z, 0, 0, Math.PI / 2)
    }
  for (const y of [34, 135, 2450])
    for (const dx of [-111, 165]) screw(side * (1230 + dx), y, y > 170 ? 457 : 462)
  for (const y of [0, 1, 2, 3, 4, 5, 6]) box(rubber, side * 1208, 2170 + y * 23, 458, 255, 9, 3, 1)
  // Alternating diagonal bands on replaceable corner guards.
  box(graphite, side * 1028, 620, 473, 70, 900, 37, 7)
  box(yellow, side * 1028, 620, 492, 58, 870, 3)
  for (let i = 0; i < 10; i++) {
    const g = new BoxGeometry(58, 42, 2)
    const p = g.attributes.position
    for (let j = 0; j < p.count; j++) p.setY(j, p.getY(j) + side * p.getX(j) * 0.66)
    g.computeVertexNormals()
    add(g, rubber, side * 1028, 229 + i * 87, 494.5)
  }
  for (const y of [201, 1038]) screw(side * 1028, y, 495)
}
box(graphite, 0, 2760, 220, 2952, 320, 440, 5)
box(steel, 0, 2643, 455, 1970, 86, 30, 3)
box(paint, 0, 2803, 452.5, 2950, 234, 25, 4)
box(zinc, 0, 2926, 232, 2960, 12, 472, 3)
for (const z of [39, 147, 249, 366]) box(casing, 0, 2940, z, 2830, 16, 21, 2)
for (const x of [-1410, -1000, -440, 440, 1000, 1410]) {
  for (const y of [2720, 2892]) screw(x, y, 465)
  if (Math.abs(x) > 1100) box(zinc, x, 2755, -6, 52, 256, 12, 2)
}
for (const s of sides) {
  box(casing, s * 1300, 2710, -18, 310, 208, 14, 2)
  box(graphite, s * 1200, -105, 225, 202, 15, 106, 2)
  box(casing, s * 1400, -42, 339, 140, 84, 98, 3)
}
part('PORTAL')

// Segmented floor indicators, recessed button stations and speaker grids.
function digit(m, x, y, z, value, scale) {
  for (const i of ['abcdef', 'bc', 'abged'][value]) {
    const [dx, dy, wide] = {
      a: [0, 2, 1],
      b: [1, 1, 0],
      c: [1, -1, 0],
      d: [0, -2, 1],
      e: [-1, -1, 0],
      f: [-1, 1, 0],
      g: [0, 0, 1],
    }[i]
    box(
      m,
      x + dx * scale,
      y + dy * scale,
      z,
      (wide ? 1.75 : 0.32) * scale,
      (wide ? 0.32 : 1.75) * scale,
      1.5,
      0.55,
    )
  }
}
function arrow(x, y, z, scale) {
  for (const s of sides)
    box(led, x + s * scale * 0.5, y, z, scale * 1.5, scale * 0.27, 1.8, 0.5, (-s * Math.PI) / 4)
}
box(bright, 0, 2802, 471, 370, 164, 12, 6)
box(glass, 0, 2802, 480, 352, 148, 7, 3)
digit(led, 64, 2802, 484.5, 1, 23)
arrow(-46, 2805, 484.5, 39)
part('FLOOR_DISPLAY')
function station(interior) {
  const height = interior ? 886 : 412
  box(rubber, 0, 0, 0, 174, height + 6, 10, 4)
  box(steel, 0, 0, 7, 168, height, 10, 4)
  for (const s of sides) for (const t of sides) screw(66 * s, (height / 2 - 17) * t, 12)
  const head = height / 2 - 90
  box(glass, 0, head, 14, 131, 101, 5, 2)
  digit(led, 3, head, 18, 1, 15)
  for (let row = 0; row < 4; row++)
    for (let i = -5; i <= 5; i++) disc(rubber, i * 8, head - 80 - row * 7, 12, 1.9, 1, 8)
  const buttons = interior ? [2, 1] : [0]
  for (const i of buttons) {
    const y = interior ? -270 + i * 121 : -98
    disc(rubber, 0, y, 14, 37, 5)
    disc(bright, 0, y, 17, 34, 4)
    disc(i === 2 ? graphite : led, 0, y, 20, 30, 3)
    disc(satin, 0, y, 22, 26, 3)
    if (i) digit(rubber, -2, y, 24, i, 7)
    else arrow(0, y, 24, 12)
  }
  if (interior)
    for (const s of sides) {
      const x = 37 * s
      disc(rubber, x, -270, 14, 31, 5)
      disc(bright, x, -270, 17, 28, 4)
      disc(satin, x, -270, 20, 24, 4)
      box(graphite, x, -270, 22.5, 2, 26, 1)
      for (const a of sides)
        for (const b of sides)
          box(rubber, x + a * 10, -270 + b * 4, 22.6, 11, 2.6, 1, 0, (a * b * s * Math.PI) / 4)
    }
}
station(false)
part('CALL', finish('Landing station'), 1220, 1210, 462)
station(true)
part('CONTROLS', finish('Car station'), half - 5, 1525, -303, -Math.PI / 2)

// Finished faces are at ±1080 and -2480. Leave the covers and lighting
// attached to their own walls when peeling the car open for inspection.
box(graphite, 0, -62, back / 2, 2300, 102, 2480, 5)
box(plate, 0, -5.5, back / 2, car.width, 11, car.depth, 1)
box(casing, 0, -56, back - 34, 2290, 112, 68, 4)
for (const s of sides) {
  box(zinc, s * 1115, -6, back / 2, 70, 12, 2480)
  box(casing, s * 1090, -152, back / 2, 118, 78, 2480, 4)
  for (const z of [-62, -650, -1240, -1830, -2418]) {
    box(zinc, s * 1090, -195, z, 140, 10, 95, 2)
    for (const dx of [-39, 39])
      add(new CylinderGeometry(12, 12, 10, 6), steel, s * 1090 + dx, -205, z, 0, 0, 0)
  }
}
for (const z of [-62, -650, -1240, -1830, -2418]) {
  box(zinc, 0, -152, z, 2062, 78, 78, 4)
  for (const x of [-680, 0, 680]) box(graphite, x, -193, z, 112, 4, 56, 2)
}
box(casing, 0, -78, 65, 2820, 40, 130, 3)
part('PLATFORM_BASE')
box(casing, 0, -78, 225, 2820, 40, 130, 3)
box(graphite, 0, -116, 269, 2820, 36, 42, 3)
for (const x of [-1250, -760, -270, 270, 760, 1250]) {
  box(zinc, x, -121, 203, 72, 48, 86, 3)
  add(new CylinderGeometry(10, 10, 9, 6), bright, x, -149, 201)
}
part('LANDING_BASE')

function lining(length, panels, stationSide) {
  box(casing, 0, 1375, -37, length, 2750, 54, 3)
  for (let i = 0; i < panels; i++) {
    const x = length * ((i + 0.5) / panels - 0.5)
    box(steel, x, 1375, -5, length / panels - 3, 2748, 10, 2)
    box(zinc, x, 1375, -81, 86, 2710, 34, 3)
    box(casing, x, 1375, -99, 56, 2700, 4)
    for (const y of [110, 720, 1375, 2030, 2640]) {
      disc(bright, x, y, -103, 10, 5, 6)
    }
  }
  for (const y of [56, 1354, 2688]) box(satin, 0, y, -69, length - 4, 80, 10)
  box(graphite, 0, 123, 6, length - 28, 246, 12, 3)
  box(satin, 0, 124, 14, length - 32, 227, 7, 2)
  for (let i = 0; i < panels; i++)
    for (let j = -3; j <= 3; j++) {
      box(rubber, length * ((i + 0.5) / panels - 0.5) + j * 36, 120, 18, 12, 94, 2, 1)
    }
  for (const y of [396, 1030, 1830]) {
    const short = stationSide && y > 500 ? 400 : 0
    const span = length - 176 - short,
      centre = -short / 2
    box(graphite, centre, y, 19, span, 98, 38, 6)
    box(wood, centre, y, 52.75, span, 123, 29.5, 6)
    for (let i = 0; i <= 4; i++) {
      const x = centre + (span - 90) * (i / 4 - 0.5)
      disc(zinc, x, y, 68, 14, 1)
      disc(bright, x, y, 69, 9, 2, 6)
      disc(graphite, x, y, 69.75, 4, 0.5, 6)
    }
  }
  for (const s of sides) {
    box(satin, s * (length / 2 - 24), 1375, 3, 46, 2750, 6, 2)
    for (const y of [320, 1190, 2500]) screw(s * (length / 2 - 24), y, 6)
  }
}
lining(car.width, 5, false)
for (const side of sides) {
  // Returned corner covers close the seams outside the finished car.
  box(casing, side * 1112, 1375, -32, 64, 2750, 64, 2)
  box(zinc, side * 1100, 1375, -68, 88, 2730, 8, 2)
  for (const y of [108, 715, 1375, 2035, 2642]) disc(bright, side * 1100, y, -75, 9, 6, 6)
}
part('REAR', finish('Back wall'), 0, 0, back)
for (const s of sides) {
  lining(car.depth, 6, s > 0)
  part(s > 0 ? 'RIGHT' : 'LEFT', finish('Side wall'), half * s, 0, back / 2, (-s * Math.PI) / 2)
}
box(casing, 0, 2790, back / 2 - 34, 2300, 72, 2548, 5)
for (const x of [-900, -450, 0, 450, 900]) box(zinc, x, 2854, back / 2, 60, 56, 2450, 3)
for (const z of [-89, -2391]) {
  box(graphite, 0, 2892, z, 2270, 20, 112, 3)
  for (const x of [-900, -450, 0, 450, 900])
    for (const dz of [-28, 28]) {
      add(new CylinderGeometry(14, 14, 3, 16), zinc, x, 2903, z + dz)
      add(new CylinderGeometry(10, 10, 9, 6), bright, x, 2909, z + dz)
    }
}
for (const z of [-450, -1240, -2030]) {
  box(steel, 0, 2757, z, 2154, 10, 778, 3)
  box(graphite, 0, 2753, z, 1816, 5, 252, 2)
  box(light, 0, 2752, z, 1780, 4, 215, 2)
  for (const x of [-822, 822]) box(satin, x, 2752, z, 5, 4, 222)
}
part('ROOF')

doc.buffers = [{ byteLength: offset }]
const raw = writeGlb(doc, chunks, offset)
const packed = packGlb(raw)
const output = await compressGeometry(packed)
if (!(await unpackGeometry(output)).equals(packed)) throw Error('GLB 无损解包比对失败')
writeFileSync(new URL('freight-lift.glb', import.meta.url), output)
console.log(raw.length, packed.length, output.length)

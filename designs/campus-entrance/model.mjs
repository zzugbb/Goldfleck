import {
  BoxGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Shape,
  Mesh,
  MeshStandardMaterial,
  DoubleSide,
  InstancedMesh,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { readFileSync } from 'node:fs'
import { inflateSync } from 'node:zlib'
import { saveMetalwork } from '../../scripts/metalwork-glb.mjs'
import { png } from '../../scripts/glb-surfaces.mjs'
import { group, v, shade, rng, Surface, Copies } from '../greenbelt/geometry.mjs'
import { nursery } from '../greenbelt/nursery.mjs'
import { relief } from './letters.ts'
import { beamLength, travel, wheelRadius } from './motion.ts'

const textures = {}
// Tileable bands of minerals broken up at several scales, across the whole cut face.
function granite() {
  const random = rng(907),
    n = 384
  const field = Float32Array.from({ length: n * n }, random)
  function noise(x, y, step) {
    const u = x / step,
      v = y / step,
      a = Math.floor(u),
      b = Math.floor(v)
    const at = (i, j) => field[((i + n / step) % (n / step)) + n * ((j + n / step) % (n / step))]
    const row = (j) => at(a, j) * (1 - u + a) + at(a + 1, j) * (u - a)
    return row(b) * (1 - v + b) + row(b + 1) * (v - b)
  }
  return png(n, n, 1, (x, y) => {
    const bend = 43 * noise(x, y, 96) + 11 * noise(x, y, 24) + 3 * noise(x, y, 6)
    const vein = Math.cos(((y * 5 - x * 2 + bend * 2) * Math.PI * 2) / n)
    const grain = random()
    return [
      Math.round(
        108 + grain * 62 + noise(x, y, 3) * 32 + noise(x, y, 48) * 29 + vein * 10 + (vein > 0.96 ? 12 : 0),
      ),
    ]
  })
}
function finish(name, color, roughness = 0.65, metalness = 0, amount = 0, extra = {}) {
  if (amount) {
    const random = rng(431),
      n = 192,
      field = Array.from({ length: n * n }, random)
    textures[name] = [
      png(n, n, 1, (x, y) => {
        const bands = name === 'Cedar' ? Math.floor(x / 18) : x
        const noise =
          field[bands + n * y] * 0.53 +
          random() * 0.31 +
          field[Math.floor(x / 6) + n * Math.floor(y / 6)] * 0.16
        return [Math.round(255 - amount * noise)]
      }),
      name + ' grain',
    ]
  }
  return new MeshStandardMaterial({ name, color, roughness, metalness, ...extra })
}
const stone = finish('Limestone', 0xded4c7, 0.82, 0, 55),
  sidewalk = finish('Paving', 0xd0cbc3, 0.84, 0, 74),
  ash = finish('Gneiss', 0xa39583, 0.89, 0, 0, { vertexColors: true }),
  road = finish('Asphalt', 0x5c5b5e, 0.91, 0, 94),
  turf = finish('Grass', 0x87964a, 0.91, 0, 124),
  dark = finish('Anodized', 0x383b3d, 0.34, 0.55, 21),
  steel = finish('Steel', 0xbcbdb8, 0.32, 0.75),
  brass = finish('Bronze', 0xcf904e, 0.35, 0.63),
  gold = finish('SatinBrass', 0xffbf61, 0.29, 0.49),
  rubber = finish('Gasket', 0x1e2124, 0.86),
  wood = finish('Cedar', 0xc48b52, 0.63, 0, 72),
  white = finish('Enamel', 0xfaf8ed, 0.44, 0.12),
  red = finish('Reflectors', 0xd7391d, 0.34),
  glass = finish('Glass', 0x839d9f, 0.095, 0.41, 0, { transparent: true, opacity: 0.16, side: DoubleSide }),
  light = finish('Diffuser', 0xffefd5, 0.33, 0, 0, { emissive: 0xffca83, emissiveIntensity: 0.7 }),
  screen = finish('Screen', 0x344c58, 0.26, 0.27)
textures.Gneiss = [granite(), 'Banded stone']
const root = group(null, 'CampusEntrance')
const parts = {}
function part(id, ...xyz) {
  return (parts[id] = group(root, id, ...xyz))
}
const ground = group(root, 'Plaza'),
  arch = group(root, 'Portico')
function mesh(parent, geometry, material, x, y, z, name = '') {
  const obj = new Mesh(geometry, material)
  obj.position.set(x, y, z)
  obj.name = name
  parent.add(obj)
  return obj
}
const cache = new Map()
function box(p, m, x, y, z, w, h, d, r = 0) {
  const key = [w, h, d, r].join('/')
  let g = cache.get(key)
  if (!g) {
    g = r ? new RoundedBoxGeometry(w, h, d, 1, r) : new BoxGeometry(w, h, d)
    const { position: a, normal: b, uv } = g.attributes
    for (let i = 0; i < a.count; i++)
      uv.setXY(
        i,
        Math.abs(b.getX(i)) > 0.55 ? a.getZ(i) : a.getX(i),
        Math.abs(b.getY(i)) > 0.55 ? a.getZ(i) : a.getY(i),
      )
    cache.set(key, g)
  }
  return mesh(p, g, m, x, y, z)
}
function pin(p, m, x, y, z, r, l, axis = 'z', n = 16) {
  const key = ['c', r, l, n].join('/')
  if (!cache.has(key)) cache.set(key, new CylinderGeometry(r, r, l, n))
  const o = mesh(p, cache.get(key), m, x, y, z)
  if (axis === 'z') o.rotation.x = Math.PI / 2
  if (axis === 'x') o.rotation.z = Math.PI / 2
  return o
}
// Batch fixed details locally. Keep independent transforms for the leaf, rollers and arm hubs.
function batch(node) {
  const groups = new Map()
  for (const o of [...node.children]) {
    if (o.isGroup) batch(o)
    if (!o.isMesh || o.name) continue
    const id = o.material
    if (!groups.has(id)) groups.set(id, new Map())
    const types = groups.get(id)
    if (!types.has(o.geometry)) types.set(o.geometry, [])
    types.get(o.geometry).push(o)
    node.remove(o)
    o.updateMatrix()
  }
  let i = 0
  for (const [m, types] of groups) {
    const pieces = []
    for (const [geo, objs] of types) {
      if (objs.length >= 5) {
        const instances = new InstancedMesh(geo, m, objs.length)
        instances.name = node.name + '_' + m.name + '_' + i++
        objs.forEach((o, k) => instances.setMatrixAt(k, o.matrix))
        node.add(instances)
      } else
        for (const o of objs)
          pieces.push((geo.index ? geo.toNonIndexed() : geo.clone()).applyMatrix4(o.matrix))
    }
    if (pieces.length) mesh(node, mergeGeometries(pieces), m, 0, 0, 0, node.name + '_' + m.name)
  }
}
function paving(x0, x1, z0, z1) {
  const w = x1 - x0,
    d = z1 - z0,
    x = (x1 + x0) / 2,
    z = (z1 + z0) / 2
  box(ground, sidewalk, x, 0.047, z, w, 0.094, d)
  const nx = Math.ceil(w / 0.92),
    nz = Math.ceil(d / 0.66)
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < nz; j++)
      box(
        ground,
        sidewalk,
        x0 + ((i + 0.5) * w) / nx,
        0.107,
        z0 + ((j + 0.5) * d) / nz,
        w / nx - 0.005,
        0.026,
        d / nz - 0.005,
        0.003,
      )
}
box(ground, sidewalk, 0, -0.172, 0, 22.8, 0.22, 10, 0.014)
box(ground, road, 0, -0.031, 0, 22.8, 0.062, 10)
paving(-11.4, -3.6, -5, -3.02)
// Kerb-height foundations replace the paving below the cabinets.
const motorX = 3.86,
  motorZ = 1.911,
  padWidth = 0.52,
  padDepth = 0.56
const south = motorZ + padDepth / 2,
  north = motorZ - padDepth / 2
for (const s of [-1, 1]) {
  const edge = s < 0 ? -5.03 : 11.4,
    curb = s * 3.6,
    end = s < 0 ? 4.44 : 5
  const strip = (x, z0, z1) => paving(Math.min(edge, x), Math.max(edge, x), z0, z1)
  strip(curb, -2.48, north)
  strip(s * (motorX + padWidth / 2), north, south)
  strip(curb, south, end)
}
paving(-11.4, -3.6, 4.44, 5)
paving(3.6, 11.4, -5, -3.02)
paving(4, 11.4, -3.02, -2.48)
box(ground, turf, -8.215, 0.067, -2.48 + 3.46, 6.37, 0.134, 6.92, 0.02)
for (const [x, z, w, d] of [
  [6.48, 3.22, 3.12, 2.04],
  [10.71, -1.45, 1.36, 6.64],
]) {
  box(ground, sidewalk, x, 0.178, z, w, 0.116, d, 0.035)
  box(ground, turf, x, 0.255, z, w - 0.13, 0.038, d - 0.13, 0.012)
}
for (const s of [-1, 1]) {
  box(ground, white, s * 3.44, 0.002, 0, 0.076, 0.004, 9.99)
  const a = new Shape()
  a.moveTo(-0.09, -0.81)
  for (const [x, z] of [
    [0.09, -0.81],
    [0.09, 0.17],
    [0.29, 0.14],
    [0, 0.84],
    [-0.29, 0.14],
    [-0.09, 0.17],
  ])
    a.lineTo(x, z)
  mesh(
    ground,
    new ExtrudeGeometry(a, { depth: 0.005, bevelEnabled: false }),
    white,
    1.89 * s,
    0.001,
    3.9,
  ).rotation.set(-Math.PI / 2, 0, s > 0 ? 0 : Math.PI)
}
for (const z of [-4.05, -1.61, -0.1, 4.16]) box(ground, white, 0, 0.002, z, 0.091, 0.004, 1.17)
function masonry(p, x, z, w, h, d, y = 0.12, rows = 6) {
  box(p, sidewalk, x, y + h / 2, z, w - 0.027, h - 0.004, d - 0.027)
  for (let i = 0; i < rows; i++)
    box(p, stone, x, y + ((i + 0.5) * h) / rows, z, w, h / rows - 0.009, d, 0.006)
}
for (const s of [-1, 1]) {
  const x = s * 4.25
  masonry(arch, x, 0.24, 1.06, 4.35, 1.39)
  box(arch, dark, x, 4.515, 0.24, 1.09, 0.09, 1.42, 0.009)
  for (const t of [-1, 1]) {
    const z = 0.24 + t * 0.695
    box(arch, dark, x, 2.35, z + t * 0.044, 0.164, 1.37, 0.09, 0.012)
    box(arch, light, x, 2.35, z + t * 0.103, 0.12, 1.29, 0.035, 0.009)
    box(arch, brass, x, 2.35, z + t * 0.127, 0.037, 1.34, 0.017, 0.003)
  }
}
masonry(arch, -8.09, -1.95, 6.62, 1.88, 0.29, 0.134, 3)
box(arch, dark, -8.09, 2.044, -1.95, 6.62, 0.06, 0.36, 0.009)
masonry(arch, -4.42, -1.95, 0.72, 1.88, 0.29, 0.12, 3)
box(arch, dark, -4.42, 2.03, -1.95, 0.72, 0.06, 0.36, 0.009)
masonry(arch, 4.42, -1.95, 0.72, 1.88, 0.29, 0.12, 3)
box(arch, dark, 4.42, 2.03, -1.95, 0.72, 0.06, 0.36, 0.009)
// Returns between the rear piers and the guide posts. Keep the moving leaf corridor open.
for (const s of [-1, 1]) {
  box(arch, dark, s * 3.94, 1.06, -1.95, 0.24, 1.88, 0.182, 0.008)
  for (const height of [0.35, 1.76]) box(arch, dark, s * 3.84, height, -2.226, 0.16, 0.102, 0.55, 0.007)
}
const roof = group(arch, 'Eaves', 1.43, 4.56, -0.16)
box(roof, dark, 0, 0.257, 0, 14.66, 0.346, 4.32, 0.009)
box(roof, brass, 0, 0.062, 0, 14.68, 0.052, 4.34, 0.008)
for (let j = 0; j < 28; j++) box(roof, wood, 0, 0.018, (j - 13.5) * 0.15, 14.5, 0.04, 0.135, 0.005)
// Standing-seam skin falls to a folded trough along the rear edge.
const skin = group(roof, 'StandingSeam', 0, 0.466, 0.095)
skin.rotation.x = -0.015
box(skin, dark, 0, 0, 0, 14.64, 0.012, 4.159, 0.003)
for (let i = -12; i <= 12; i++) box(skin, dark, i * 0.57, 0.021, 0, 0.032, 0.032, 4.16, 0.005)
for (const side of [-1, 1]) box(roof, dark, side * 7.335, 0.454, 0, 0.03, 0.102, 4.36, 0.005)
box(roof, dark, 0, 0.455, 2.168, 14.66, 0.097, 0.024, 0.004)
for (let i = -3; i <= 3; i++) box(roof, rubber, i * 2, 0.255, 2.161, 0.012, 0.332, 0.004)
const trough = group(roof, 'RainChannel', 0, 0.433, -2.085)
box(trough, dark, 0, 0.036, -0.085, 14.66, 0.095, 0.02, 0.003)
box(trough, dark, 0, -0.007, 0, 14.66, 0.011, 0.196)
for (const s of [-1, 1]) {
  const x = s * 4.59
  const drain = group(arch, s < 0 ? 'WestDrain' : 'EastDrain', x, 0, -0.568)
  // Perforated intake above the roof plenum and drop pipe on the column back.
  box(drain, rubber, 0, 4.995, -1.674, 0.207, 0.009, 0.135, 0.003)
  for (let i = -4; i <= 4; i++) box(drain, steel, i * 0.021, 5, -1.674, 0.01, 0.005, 0.128)
  pin(drain, dark, 0, 2.34, 0, 0.054, 4.44, 'y', 24)
  for (const y of [0.36, 1.98, 3.83, 4.48]) {
    pin(drain, steel, 0, y, 0, 0.06, 0.043, 'y', 24)
    box(drain, dark, 0, y, 0.082, 0.06, 0.041, 0.068)
    box(drain, dark, 0, y, 0.114, 0.162, 0.09, 0.012, 0.003)
    for (const side of [-1, 1]) pin(drain, steel, side * 0.06, y, 0.104, 0.01, 0.009, 'z', 6)
  }
  pin(drain, dark, 0, 0.192, 0, 0.084, 0.144, 'y', 24)
  pin(drain, steel, 0, 0.26, 0, 0.087, 0.019, 'y', 24)
}
for (const s of [-1, 1])
  for (const t of [-1, 1]) {
    box(roof, steel, s * 1.86 - 1.43, -0.01, t * 1.18, 1.24, 0.036, 0.228, 0.009)
    box(roof, light, s * 1.86 - 1.43, -0.03, t * 1.18, 1.18, 0.01, 0.177)
  }
function bollard(x, y, z) {
  box(ground, dark, x, y + 0.035, z, 0.203, 0.07, 0.203, 0.009)
  box(ground, dark, x, y + 0.347, z, 0.149, 0.56, 0.149, 0.009)
  box(ground, light, x, y + 0.771, z, 0.117, 0.288, 0.117, 0.005)
  for (const s of [-1, 1])
    for (const t of [-1, 1]) {
      box(ground, brass, x + 0.062 * s, y + 0.771, z + 0.062 * t, 0.023, 0.288, 0.023)
      pin(ground, steel, x + 0.082 * s, y + 0.072, z + 0.082 * t, 0.009, 0.009, 'y', 6)
    }
  box(ground, dark, x, y + 0.935, z, 0.155, 0.04, 0.155, 0.009)
}
for (const x of [-9.18, -6.78]) {
  const well = group(ground, x < -8 ? 'WestUplight' : 'EastUplight', x, 0.134, 4.313)
  pin(well, dark, 0, 0.017, 0, 0.112, 0.034, 'y', 32)
  pin(well, steel, 0, 0.034, 0, 0.103, 0.009, 'y', 32)
  pin(well, light, 0, 0.039, 0, 0.083, 0.006, 'y', 32)
  for (const sign of [-1, 1]) pin(well, dark, 0.094 * sign, 0.04, 0, 0.005, 0.004, 'y', 6)
}
for (const x of [-5.14, 5.01, 10.75]) bollard(x, 0.12, 4.68)

// Sawn face, broken shoulders, tapered back and a level bearing surface.
const monument = part('monument', -7.98, 0.134, 2.55)
const rock = new Surface(),
  rand = rng(779),
  count = 68
const rings = [
  [0.78, 0.816],
  [0.85, 0.816],
  [0.945, 0.669],
  [1, 0.32],
  [1.01, 0.08],
  [0.97, -0.39],
  [0.89, -0.69],
  [0.66, -0.9],
  [0.32, -1],
]
const power = (a) => Math.sign(a) * Math.abs(a) ** 0.81
for (const [k, [r, depth]] of rings.entries()) {
  for (let i = 0; i < count; i++) {
    const a = (i * Math.PI * 2) / count
    const x = power(Math.cos(a)),
      y = power(Math.sin(a))
    const grit = 0.024 * Math.sin(8 * a) + 0.02 * Math.cos(13 * a) + 0.011 * rand()
    const w = r * (1 + grit + 0.02 * rand())
    const back = k === rings.length - 1
    const px = back ? 0.88 * x : 2.74 * x * w * (1 - 0.11 * y) + 0.062 * y
    const profile = y * (y < 0 ? 1.68 : 1.51 + 0.17 * Math.cos(4 * a + 0.76) + 0.17 * x)
    const py = back
      ? 1.12 + 0.46 * y
      : Math.max(k === 0 ? 0.086 : 0, 1.04 + w * profile + 0.036 * Math.sin(9 * a) + 0.026 * rand())
    const pz = depth + (k < 2 || k === rings.length - 1 ? 0 : (rand() - 0.5) * (k === 7 ? 0.075 : 0.142))
    rock.vertex(
      v(px, py, pz),
      shade(0xffffff, k === 0 || k === rings.length - 1 ? 0.78 : 0.73 + rand() * 0.27),
      (px + pz * 0.34) / 2.75,
      (py + pz * 0.89) / 2.75,
    )
    const b = k * count + i,
      c = k * count + ((i + 1) % count)
    if (k) {
      rock.tri(b - count, b, c)
      rock.tri(b - count, c, c - count)
    }
  }
}
for (const [k, z] of [
  [0, 0.816],
  [rings.length - 1, -1.06],
]) {
  const center = rock.vertex(
    v(0, 1.12, z),
    shade(0xffffff, 0.78),
    (z * 0.34) / 2.75,
    (1.12 + z * 0.89) / 2.75,
  )
  for (let i = 0; i < count; i++) {
    const a = i + k * count,
      b = ((i + 1) % count) + k * count
    if (k) rock.tri(center, b, a)
    else rock.tri(center, a, b)
  }
}
const block = rock.mesh(monument, 'Quarried', ash, true)
const normals = block.geometry.attributes.normal
for (let i = 0; i < count; i++) normals.setXYZ(i, 0, 0, 1)
normals.setXYZ(normals.count - 2, 0, 0, 1)
for (let i = (rings.length - 1) * count; i < rings.length * count; i++) {
  const p = block.geometry.attributes.position
  normals.setXYZ(i, p.getX(i) * 0.086, (p.getY(i) - 1.12) * 0.21, -1)
}
normals.setXYZ(normals.count - 1, 0, 0, -1)
block.geometry.normalizeNormals()
mesh(
  monument,
  relief(inflateSync(readFileSync(new URL('name.bin', import.meta.url))), 1024),
  gold,
  0,
  1.24,
  0.816,
  'LETTERING',
)
const landscape = group(root, 'Planting')
const { canopies, shrubs, ground: under, grass } = nursery(null, false)
const [large, , small] = canopies.children
for (const [tree, x, y, z, size] of [
  [large, -9.13, 0.134, -0.18, 1.24],
  [small, 10.89, 0.274, -2.35, 1.23],
]) {
  tree.position.set(x, y, z)
  tree.scale.multiplyScalar(size)
  landscape.add(tree)
}
const [bush, tuft, blade, seed] = [shrubs.children[0], under.children[0], ...grass.children].map(
  (o) => new Copies(o.geometry, o.material),
)
const blooms = new Copies(new CylinderGeometry(0.026, 0.012, 0.022, 6), finish('Bloom', 0xffffff, 0.78))
const greens = [0x718629, 0x46642a, 0x93a62f, 0x627631]
function row(x, y, z, dx, dz, n, size) {
  for (let k = 0; k < n; k++) {
    const p = v(x + k * dx + rand() * 0.12, y, z + k * dz + rand() * 0.18)
    const angle = rand() * 6,
      scale = size * (0.72 + 0.46 * rand())
    bush.place(p, angle, scale, shade(greens[k % 4]))
    if (k % 3 && size < 0.72) {
      const pos = bush.geo.attributes.position
      for (let i = k; i < pos.count; i += 69) {
        const q = v().fromBufferAttribute(pos, i)
        if (q.y < 0.31) continue
        q.multiplyScalar(scale)
          .applyAxisAngle(v(0, 1, 0), angle)
          .add(p)
        blooms.place(q, i, 1, shade(k % 3 === 1 ? 0xfff6d9 : 0xecafad))
      }
    }
    for (let i = 0; i < 4; i++)
      tuft.place(
        p.clone().add(v(rand() * 0.55 - 0.275, 0, rand() * 0.4 - 0.2)),
        rand() * 6,
        0.28 + rand() * 0.32,
        shade(i ? 0xa3ae56 : 0xdccd87),
      )
  }
}
row(-10.95, 0.134, -0.93, 0.55, 0, 11, 1.12)
row(-10.8, 0.134, 0.52, 0.61, 0, 9, 1.26)
row(-10.95, 0.134, 3.93, 0.39, 0, 15, 0.53)
row(5.27, 0.274, 2.64, 0.44, 0.024, 6, 0.66)
row(5.2, 0.274, 3.63, 0.39, 0, 7, 0.52)
row(10.54, 0.274, -4.37, 0, 0.42, 5, 0.82)
row(10.54, 0.274, -1.74, 0, 0.42, 4, 0.79)
row(10.54, 0.274, 1.24, 0, 0.27, 2, 0.79)
for (const [x, y, z, size] of [
  [-10.72, 0.134, 3.96, 1.09],
  [-9.92, 0.134, 4, 0.82],
  [-5.8, 0.134, 3.99, 0.87],
  [-6.23, 0.134, 3.87, 0.61],
  [5.49, 0.274, 3.27, 0.71],
  [7.57, 0.274, 3.36, 0.65],
  [10.6, 0.274, 1.32, 0.85],
]) {
  for (let k = 0; k < 3; k++) {
    const p = v(x + rand() * 0.22, y, z + rand() * 0.1),
      a = rand() * 6,
      s = size * (1 - k * 0.14)
    blade.place(p, a, s, shade(0xdac468))
    seed.place(p, a, s)
  }
}
;[bush, tuft, blade, seed].forEach((copies, i) =>
  copies.flush(landscape, ['Azaleas', 'Sedges', 'Blades', 'Plumes'][i]),
)

blooms.flush(landscape, 'Flowers')
// Rail head at 32 mm. The rolling tyres, bearing caps and fasteners turn about Z.
const gate = part('gate', 0, 0, -2.75)
const leaf = group(gate, 'SLIDING_LEAF')
box(gate, steel, -travel / 2, 0.008, 0, 14.91, 0.016, 0.118, 0.003)
box(gate, steel, -travel / 2, 0.024, 0, 14.91, 0.016, 0.038, 0.003)
for (let i = 0; i < 37; i++)
  for (const s of [-1, 1]) pin(gate, dark, -10.88 + i * 0.4, 0.019, s * 0.044, 0.008, 0.007, 'y', 6)
for (const y of [0.313, 2.161]) box(leaf, dark, 0, y, 0, 7.3, 0.124, 0.108, 0.006)
for (const s of [-1, 1]) {
  const grip = group(leaf, s > 0 ? 'FrontPull' : 'RearPull', 3.594, 1.18, s * 0.082)
  for (const end of [-1, 1]) pin(grip, steel, 0, 0.183 * end, -s * 0.009, 0.018, 0.068)
  pin(grip, steel, 0, 0, s * 0.021, 0.013, 0.39, 'y')
  box(leaf, dark, s * 3.594, 1.237, 0, 0.112, 1.724, 0.108, 0.005)
  const wheel = group(leaf, 'WHEEL_' + (s < 0 ? 'L' : 'R'), 2.92 * s, 0.032 + wheelRadius, 0)
  pin(wheel, rubber, 0, 0, 0, wheelRadius, 0.068, 'z', 48)
  // Flanges run on either side of the 38 mm rail head.
  for (const side of [-1, 1]) pin(wheel, steel, 0, 0, side * 0.026, wheelRadius + 0.007, 0.009, 'z', 48)
  pin(wheel, steel, 0, 0, 0, 0.073, 0.078, 'z', 32)
  pin(wheel, dark, 0, 0, 0, 0.033, 0.09)
  for (const t of [-1, 1]) {
    box(leaf, dark, s * 2.92, 0.2, 0.051 * t, 0.156, 0.162, 0.012, 0.005)
    pin(leaf, steel, 2.92 * s, 0.128, 0.063 * t, 0.024, 0.014, 'z', 6)
    for (let j = 0; j < 6; j++)
      pin(
        wheel,
        dark,
        0.054 * Math.sin((j * Math.PI) / 3),
        0.054 * Math.cos((j * Math.PI) / 3),
        t * 0.041,
        0.008,
        0.006,
      )
  }
}
for (let i = -23; i <= 23; i++) box(leaf, dark, i * 0.151, 1.237, 0, 0.058, 1.724, 0.076, 0.003)
for (const x of [-4.03, -3.76, 3.76]) {
  const stop = x > 0
  for (const s of [-1, 1]) {
    box(gate, dark, x, 0.018, 0.19 * s, 0.208, 0.036, 0.15, 0.009)
    box(gate, dark, x, 1.19, 0.19 * s, 0.13, 2.31, 0.133, 0.005)
    box(gate, dark, x, 2.344, 0.19 * s, 0.156, 0.036, 0.169, 0.005)
    for (const t of [-1, 1]) pin(gate, steel, x + t * 0.079, 0.044, 0.19 * s, 0.013, 0.016, 'y', 6)
    const rollerX = x === -3.76 ? -3.58 : stop ? 3.59 : x
    box(gate, dark, (x + rollerX) / 2, 2.294, 0.092 * s, 0.102 + Math.abs(rollerX - x), 0.048, 0.144)
    const roller = group(
      gate,
      'ROLLER_' + (s > 0 ? 'F' : 'B') + '_' + Math.round(rollerX * 100),
      rollerX,
      2.166,
      0.087 * s,
    )
    pin(roller, rubber, 0, 0, 0, 0.033, 0.119, 'y', 32)
    pin(roller, steel, 0, -0.061, 0.02, 0.005, 0.004, 'y')
    pin(gate, steel, rollerX, 2.222, 0.087 * s, 0.012, 0.205, 'y')
  }
  box(gate, dark, x, 2.294, 0, 0.102, 0.048, 0.04)
  if (stop) box(gate, rubber, x - 0.024, 1.22, 0, 0.172, 1.74, 0.254, 0.009)
}
// At full travel the right edge is still held between the two west guides.
// The end stop straddles the rail. Its two bolted feet bear on the apron.
const stopFrame = group(gate, 'EndStop', -11.116, 0, 0)
box(stopFrame, dark, 0, 0.237, 0, 0.122, 0.342, 0.262, 0.008)
for (const s of [-1, 1]) {
  box(stopFrame, dark, 0, 0.046, s * 0.102, 0.122, 0.066, 0.058, 0.004)
  box(stopFrame, dark, 0, 0.009, s * 0.111, 0.196, 0.018, 0.093, 0.003)
  for (const x of [-0.079, 0.079]) pin(stopFrame, steel, x, 0.026, s * 0.111, 0.012, 0.016, 'y', 6)
}
box(gate, rubber, -11.0435, 0.308, 0, 0.027, 0.122, 0.113)
const barriers = part('barriers', 0, 0, 2.19)

box(barriers, sidewalk, 0, 0.078, -0.12, 0.607, 0.156, 2.09, 0.033)
for (const s of [-1, 1]) {
  const x = s * motorX
  box(barriers, sidewalk, x, 0.06, motorZ - barriers.position.z, padWidth, 0.12, padDepth, 0.008).name =
    s < 0 ? 'WestPlinth' : 'EastPlinth'
  const cabinet = group(barriers, s < 0 ? 'WestMotor' : 'EastMotor', x, 0.12, motorZ - barriers.position.z)
  box(cabinet, dark, 0, 0.034, 0, 0.458, 0.068, 0.456, 0.01)
  box(cabinet, dark, 0, 0.535, 0, 0.357, 0.95, 0.369, 0.025)
  box(cabinet, steel, 0, 1.035, 0, 0.367, 0.069, 0.386, 0.025)
  box(cabinet, rubber, 0, 0.456, 0.184, 0.302, 0.753, 0.01, 0.004)
  box(cabinet, dark, 0, 0.456, 0.193, 0.287, 0.737, 0.009, 0.004)
  pin(cabinet, steel, 0, 0.721, 0.205, 0.026, 0.02)
  pin(cabinet, rubber, 0, 0.721, 0.217, 0.014, 0.008)
  box(cabinet, red, 0, 0.611, 0.199, 0.105, 0.044, 0.008, 0.003)
  for (const y of [0.27, 0.645]) pin(cabinet, steel, 0.146, y, 0.198, 0.011, 0.072, 'y')
  for (let i = 0; i < 7; i++) box(cabinet, rubber, 0, 0.166 + i * 0.033, -0.186, 0.197, 0.013, 0.009, 0.003)
  for (const a of [-1, 1])
    for (const b of [-1, 1]) pin(cabinet, steel, 0.196 * a, 0.078, 0.193 * b, 0.012, 0.02, 'y', 6)
  pin(cabinet, steel, 0, 0.91, 0.211, 0.086, 0.061)
  const pivot = group(barriers, s < 0 ? 'WEST_PIVOT' : 'EAST_PIVOT', x, 1.03, 0)
  pin(pivot, dark, 0, 0, 0, 0.114, 0.09, 'z', 32)
  pin(pivot, steel, 0, 0, 0.051, 0.067, 0.015, 'z', 32)
  pin(pivot, dark, 0, 0, 0.061, 0.048, 0.009, 'z', 24)
  box(pivot, white, (-s * beamLength) / 2, 0, 0, beamLength, 0.103, 0.062, 0.014)
  box(pivot, rubber, (-s * beamLength) / 2, -0.059, 0, beamLength, 0.018, 0.043, 0.007)
  box(pivot, dark, -s * 0.137, 0, 0, 0.343, 0.145, 0.097, 0.011)
  for (const t of [-1, 1]) {
    for (let i = 0; i < 7; i++)
      box(pivot, red, -s * (0.51 + i * 0.468), 0, 0.032 * t, 0.228, 0.072, 0.003, 0.001)
    for (const a of [0.105, 0.235]) pin(pivot, steel, -s * a, 0, 0.053 * t, 0.021, 0.012, 'z', 6)
  }
  const post = s * 0.217
  box(barriers, dark, post, 0.185, 0, 0.103, 0.058, 0.227, 0.008)
  for (const t of [-1, 1]) pin(barriers, steel, post, 0.22, 0.081 * t, 0.011, 0.013, 'y', 6)
  box(barriers, dark, post, 0.577, 0, 0.075, 0.732, 0.086, 0.006)
  box(barriers, rubber, post, 0.952, 0, 0.105, 0.02, 0.132, 0.006)
  for (const t of [-1, 1]) box(barriers, steel, post, 0.981, t * 0.068, 0.092, 0.118, 0.015, 0.006)
}

const booth = part('booth', 6.37, 0.12, -0.012)
box(booth, stone, 0, 0.092, 0, 3.09, 0.184, 3.11, 0.011)
for (const s of [-1, 1]) {
  masonry(booth, s * 1.429, 0, 0.162, 0.657, 2.704, 0.184, 2)
  if (s > 0) masonry(booth, 0, 1.43, 2.702, 0.657, 0.15, 0.184, 2)
  for (const t of [-1, 1]) {
    box(booth, dark, s * 1.426, 1.622, t * 1.428, 0.149, 2.879, 0.15, 0.006)
  }
  box(booth, dark, s * 1.43, 0.857, 0, 0.205, 0.076, 2.699, 0.008)
  for (const [z, d] of [
    [-0.967, 0.777],
    [0, 1.044],
    [0.967, 0.777],
  ])
    box(booth, glass, s * 1.444, 1.88, z, 0.022, 1.97, d)
  for (const z of [-0.55, 0.55]) box(booth, dark, s * 1.443, 1.88, z, 0.119, 1.97, 0.061, 0.004)
  for (const h of [0.911, 2.85]) box(booth, rubber, s * 1.444, h, 0, 0.055, 0.032, 2.706)
}
box(booth, dark, 0, 0.858, 1.44, 2.705, 0.076, 0.195, 0.006)
for (const [x, w] of [
  [-1.112, 0.486],
  [0, 1.62],
  [1.112, 0.486],
])
  box(booth, glass, x, 1.88, 1.445, w, 1.97, 0.022)
for (const h of [0.91, 2.85]) box(booth, rubber, 0, h, 1.445, 2.708, 0.03, 0.055)
for (const x of [-0.84, 0.84]) box(booth, dark, x, 1.88, 1.444, 0.063, 1.97, 0.128, 0.004)
box(booth, wood, 0.503, 1.536, -1.429, 1.697, 2.705, 0.15)
for (let i = 0; i < 6; i++) box(booth, dark, 0.5, 0.55 + i * 0.395, -1.506, 1.685, 0.011, 0.009, 0.003)
for (let i = 0; i < 25; i++) box(booth, wood, -0.3 + i * 0.067, 1.53, -1.34, 0.052, 2.692, 0.03, 0.004)
const door = group(booth, 'ServiceDoor', -0.849, 0.184, -1.429)
for (const sign of [-1, 1]) {
  box(door, dark, sign * 0.466, 1.338, 0, 0.077, 2.676, 0.161, 0.006)
  box(door, dark, sign * 0.395, 1.114, 0, 0.059, 2.228, 0.11, 0.005)
  // Mount the lever to the free stile, with a spindle joining the escutcheons.
  const handle = group(door, sign < 0 ? 'OuterLever' : 'InnerLever', 0.395, 0.997, 0)
  pin(handle, steel, 0, 0, 0.061 * sign, 0.028, 0.014, 'z', 28)
  pin(handle, steel, 0, 0, 0.092 * sign, 0.014, 0.062)
  box(handle, steel, -0.064, 0, 0.124 * sign, 0.157, 0.029, 0.031, 0.009)
  pin(handle, steel, 0, -0.092, 0.059 * sign, 0.021, 0.013)
  pin(handle, dark, 0, -0.092, 0.067 * sign, 0.01, 0.006)
}
pin(door, dark, 0.395, 0.997, 0, 0.009, 0.111)
box(door, steel, 0, 0.008, 0, 0.85, 0.016, 0.16, 0.004)
for (const s of [-1, 1]) box(door, rubber, s * 0.426, 1.114, 0, 0.005, 2.228, 0.08)
for (const y of [0.069, 2.18]) box(door, dark, 0, y, 0, 0.736, 0.102, 0.11)
box(door, glass, 0, 1.128, 0, 0.736, 2.017, 0.019)
box(door, dark, 0, 2.267, 0, 0.855, 0.072, 0.14)
box(door, glass, 0, 2.495, 0, 0.855, 0.384, 0.019)
for (const y of [0.29, 1.09, 1.97]) {
  pin(door, steel, -0.424, y, -0.079, 0.018, 0.129, 'y')
  box(door, dark, -0.424, y, -0.066, 0.096, 0.105, 0.029, 0.004)
}
box(booth, dark, 0, 2.923, 0, 3.06, 0.117, 3.054, 0.01)
box(booth, wood, 0, 2.853, 0, 2.7, 0.03, 2.7)
box(booth, light, 0, 2.825, 0, 0.883, 0.033, 0.447, 0.014)
box(booth, dark, 0, 3.138, 0, 3.157, 0.329, 3.205, 0.022)
box(booth, steel, 0, 3.293, 0, 3.172, 0.033, 3.223, 0.006)
// Louvered infill belongs to the portico, leaving the standalone cabin with a finished roof.
const fascia = group(arch, 'Clerestory', 6.37, 3.45, -0.012)
box(fascia, dark, 0, 0.555, 0, 2.73, 1.11, 2.65, 0.024)
for (const t of [-1, 1])
  for (let j = 0; j < 11; j++)
    box(fascia, dark, 0, 0.066 + j * 0.099, t * 1.344, 2.69, 0.031, 0.063, 0.006).rotation.x = 0.28 * t
for (let j = -4; j <= 4; j++) box(booth, dark, j * 0.345, 3.32, 0, 0.031, 0.022, 3.215, 0.005)
for (const s of [-1, 1]) {
  box(booth, dark, s * 1.498, 2.928, 0, 0.087, 0.041, 3.09, 0.005)
  for (const z of [-0.55, 0.55])
    for (const y of [1.01, 2.76]) pin(booth, steel, s * 1.504, y, z, 0.009, 0.008, 'x')
}
for (const x of [-0.84, 0.84]) for (const y of [1.01, 2.76]) pin(booth, steel, x, y, 1.51, 0.009, 0.008)
const desk = group(booth, 'Reception', 0, 0.184, 0.913)
box(desk, wood, 0, 0.767, 0, 2.49, 0.059, 0.696, 0.013)
for (const s of [-1, 1]) box(desk, dark, s * 1.136, 0.372, 0, 0.066, 0.745, 0.636, 0.01)
box(desk, wood, 0, 0.463, 0.24, 2.218, 0.533, 0.041)
box(desk, dark, -0.19, 0.823, 0.05, 0.302, 0.055, 0.219, 0.014)
box(desk, dark, -0.19, 1.012, 0.05, 0.082, 0.326, 0.05)
box(desk, dark, -0.19, 1.153, -0.006, 0.649, 0.409, 0.069, 0.018)
// Rear vents and strain relief above a through-desk cable grommet.
for (let i = -8; i <= 8; i++) box(desk, rubber, -0.19 + i * 0.027, 1.307, 0.029, 0.014, 0.031, 0.003)
pin(desk, rubber, 0.013, 0.798, 0.115, 0.033, 0.008, 'y', 24)
const cord = new Surface()
cord.branch(
  [
    v(0.014, 1.052, 0.022),
    v(0.014, 1.052, 0.062),
    v(0.014, 1.037, 0.091),
    v(0.014, 1.012, 0.114),
    v(0.014, 0.968, 0.124),
    v(0.014, 0.798, 0.115),
  ],
  [0.005, 0.005, 0.005, 0.005, 0.005, 0.005],
  shade(0xffffff),
  8,
)
cord.mesh(desk, 'MonitorCable', rubber)
box(desk, screen, -0.19, 1.153, -0.043, 0.613, 0.372, 0.008)
box(desk, rubber, -0.19, 0.8135, -0.218, 0.52, 0.034, 0.146, 0.01)
for (let i = -6; i <= 6; i++)
  for (let j = -1; j <= 1; j++)
    box(desk, dark, -0.19 + i * 0.037, 0.836, -0.218 + j * 0.041, 0.033, 0.012, 0.036, 0.003)
pin(desk, steel, 0.859, 0.815, 0, 0.146, 0.037, 'y')
pin(desk, brass, 0.859, 1.13, 0, 0.016, 0.613, 'y')
pin(desk, brass, 0.748, 1.429, 0, 0.016, 0.253, 'x')
mesh(desk, new CylinderGeometry(0.052, 0.129, 0.169, 32, 1, true), white, 0.63, 1.359, 0).material = finish(
  'Porcelain',
  0xf7ead6,
  0.48,
  0,
  0,
  { side: DoubleSide },
)
pin(desk, brass, 0.63, 1.444, 0, 0.054, 0.017, 'y')
pin(desk, light, 0.63, 1.285, 0, 0.122, 0.023, 'y')
const chair = group(booth, 'Chair', -0.244, 0.184, 0.02)
pin(chair, dark, 0, 0.035, 0, 0.286, 0.07, 'y')
pin(chair, steel, 0, 0.253, 0, 0.048, 0.388, 'y')
box(chair, dark, 0, 0.472, 0, 0.564, 0.118, 0.53, 0.055)
box(chair, dark, 0, 0.808, -0.225, 0.561, 0.641, 0.118, 0.052)
for (const side of [-1, 1]) {
  box(chair, steel, side * 0.297, 0.57, 0, 0.046, 0.264, 0.046)
  box(chair, dark, side * 0.297, 0.711, 0, 0.067, 0.051, 0.382, 0.019)
}
const pedestrian = part('pedestrian', 8.935, 0.12, 0.56)
for (const s of [-1, 1]) {
  masonry(pedestrian, 0.814 * s, 0, 0.37, 2.155, 0.484, 0, 4)
  box(pedestrian, dark, 0.814 * s, 2.182, 0, 0.394, 0.054, 0.506, 0.008)
  box(pedestrian, dark, s * 0.58, 1.064, 0, 0.098, 2.128, 0.104, 0.006)
  for (const height of [0.26, 1.05, 1.89])
    pin(pedestrian, steel, s * 0.58, height, -0.053, 0.012, 0.009, 'z', 6)
  box(pedestrian, dark, s * 0.491, 1.057, 0, 0.054, 1.975, 0.081, 0.004)
  box(pedestrian, dark, 0, 1.057 + s * 0.948, 0, 0.928, 0.079, 0.079, 0.005)
  if (s === 1)
    for (const y of [0.283, 1.06, 1.877]) {
      pin(pedestrian, steel, -0.528, y, 0.065, 0.022, 0.136, 'y')
      box(pedestrian, dark, -0.528, y, 0.043, 0.114, 0.099, 0.024)
    }
  for (const y of [0.89, 1.241]) pin(pedestrian, brass, 0.409, y, 0.087 * s, 0.015, 0.101)
  pin(pedestrian, brass, 0.409, 1.063, s * 0.139, 0.018, 0.404, 'y')
}
for (let i = -6; i <= 6; i++) box(pedestrian, dark, 0.069 * i, 1.057, 0, 0.037, 1.817, 0.062, 0.004)
box(pedestrian, dark, 0.446, 1.063, 0, 0.122, 0.518, 0.09, 0.004)
pin(pedestrian, steel, 0.492, 0.934, 0.049, 0.017, 0.014)
box(pedestrian, steel, 0.544, 1.062, 0, 0.034, 0.195, 0.108, 0.004)
box(pedestrian, steel, 0.523, 1.062, 0, 0.023, 0.046, 0.022)
box(pedestrian, dark, 0.81, 1.315, 0.269, 0.143, 0.318, 0.065, 0.016)
box(pedestrian, screen, 0.81, 1.339, 0.303, 0.115, 0.193, 0.009, 0.004)
for (const s of [-1, 1]) pin(pedestrian, steel, 0.81 + s * 0.048, 1.183, 0.303, 0.005, 0.005)
pin(pedestrian, dark, 0.81, 1.392, 0.311, 0.019, 0.009, 'z', 24)
pin(pedestrian, glass, 0.81, 1.392, 0.317, 0.014, 0.005, 'z', 24)
box(pedestrian, light, 0.81, 1.209, 0.303, 0.069, 0.009, 0.009)
masonry(arch, 10.667, 0.56, 1.466, 2.074, 0.26, 0.12, 3)
box(arch, dark, 10.667, 2.224, 0.56, 1.466, 0.06, 0.318)
batch(root)
await saveMetalwork(root, 'entrance', import.meta.url, textures)
for (const [id, object] of Object.entries(parts)) {
  const local = object.clone()
  local.position.set(0, 0, 0)
  await saveMetalwork(local, id, import.meta.url, textures)
}

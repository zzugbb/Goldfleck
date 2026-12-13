import {
  BoxGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial,
  Path,
  Shape,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { createCondenser } from '../heat-rejection/condenser.ts'
import { createModel } from '../dry-cooler/model.ts'
import { yard, gate, bay, stations, pad, road, level } from './layout.ts'
import { save } from './finish.mjs'

function finish(name, color, roughness = 0.86, metalness = 0) {
  const m = new MeshStandardMaterial({ color, roughness, metalness })
  m.name = name
  return m
}
const slab = [0xbab8ae, 0xb7b6ad, 0xbebbb3, 0xb8b4aa].map((c, i) => finish('Cast slab ' + i, c))
const concrete = finish('Cast precast', 0xc7c4ba)
const curb = finish('Cast curb', 0xd5d1c5)
const bed = finish('Cast bedding', 0x988e7c)
const seal = finish('Joint sealant', 0x49473e)
const asphalt = finish('Asphalt', 0x44494c)
const white = finish('Paint white', 0xfffbed)
const ochre = finish('Paint yellow', 0xea9714, 0.71)
const dark = finish('Paint graphite', 0x303d3c)
const metal = finish('Galvanized', 0xc4c9c9, 0.38, 0.76)
const steel = finish('Steel', 0x7e8989, 0.42, 0.7)
const sides = [-1, 1]
function group(parent, name, x = 0, y = 0, z = 0) {
  const g = new Group()
  g.name = name
  g.position.set(x, y, z)
  parent?.add(g)
  return g
}
function mesh(parent, name, geom, material, x, y, z) {
  const m = new Mesh(geom, material)
  m.position.set(x, y, z)
  m.name = name
  parent.add(m)
  if (/^(Cast|Paint|Asphalt)/.test(material.name)) {
    const p = geom.attributes.position
    const uv = [],
      size = material === asphalt ? 1.13 : 1.73
    for (let i = 0; i < p.count; i++) {
      const h = y + p.getY(i)
      uv.push((x + p.getX(i) + 0.48 * h) / size, (z + p.getZ(i) + 0.79 * h) / size)
    }
    geom.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  }
  return m
}
function box(g, name, mat, x, y, z, w, h, d, r = 0) {
  return mesh(g, name, r ? new RoundedBoxGeometry(w, h, d, 2, r) : new BoxGeometry(w, h, d), mat, x, y, z)
}
function stripe(g, x, z, w, d, m = white, y = 0) {
  return box(g, 'Stripe', m, x, y + 0.001, z, w, 0.002, d)
}
const thread = new CylinderGeometry(0.00535, 0.0053, 0.00065, 28)
const root = group(null, 'COOLING_YARD')
const pavement = group(root, 'PAVEMENT')
const half = yard.width / 2,
  edge = yard.depth / 2
box(pavement, 'Subbase', bed, 0, -0.255, 0, yard.width, 0.17, yard.depth, 0.009)
box(pavement, 'Seal backing', seal, 0, -0.09, 0, yard.width - 0.012, 0.16, yard.depth - 0.012)
const cols = 4,
  rows = 5,
  w = yard.width / cols,
  d = yard.depth / rows
for (let i = 0; i < cols; i++)
  for (let j = 0; j < rows; j++) {
    const x = w * (i + 0.5) - half,
      z = d * (j + 0.5) - edge
    box(
      pavement,
      'Panel ' + i + '-' + j,
      slab[(i * 3 + j * j + j * 2) % 4],
      x,
      -0.085,
      z,
      w - 0.011,
      0.17,
      d - 0.011,
      0.006,
    )
  }
const verge = group(root, 'EDGE_STONES')
function kerbs(g, x, z, length, rot, limit = false) {
  const course = group(g, 'Course', x, 0, z)
  course.rotation.y = rot
  const count = Math.ceil(length / 0.95),
    pitch = length / count
  box(course, 'Mortar', bed, 0, -0.177, 0, length, 0.326, 0.164, 0.008)
  for (let k = 0; k < count; k++) {
    const stone = box(
      course,
      'Chamfered kerb',
      k % 3 ? curb : slab[2],
      pitch * (k + 0.5) - length / 2,
      0.035,
      0,
      pitch - 0.006,
      0.15,
      0.16,
      0.012,
    )
    if (limit) {
      const p = stone.geometry.attributes.position
      for (let i = 0; i < p.count; i++) {
        const t = (stone.position.x + p.getX(i)) / length + 0.5
        const h = p.getY(i) + 0.075
        p.setY(i, -0.075 + h * (1 - 0.74 * t))
      }
      stone.geometry.computeVertexNormals()
    }
  }
}
for (const s of sides) kerbs(verge, s * (half + 0.08), 0, yard.depth, -Math.PI / 2)
kerbs(verge, 0, -edge - 0.08, yard.width + 0.32, 0)
const throat = group(root, 'ENTRY')
const run = gate.end - gate.start,
  mid = (gate.start + gate.end) / 2
// Cross the apron without a step. The top edge matches both finished grades.
for (let i = 0; i < 4; i++) {
  const b = gate.width / 4
  const piece = box(
    throat,
    'Ramp ' + i,
    concrete,
    gate.x + (i - 1.5) * b,
    -0.085,
    mid,
    b - 0.006,
    0.17,
    run,
    0.003,
  )
  const p = piece.geometry.attributes.position
  for (let j = 0; j < p.count; j++) p.setY(j, p.getY(j) + level(mid + p.getZ(j)))
  piece.geometry.computeVertexNormals()
}
box(throat, 'Ramp bed', bed, gate.x, -0.252, mid, gate.width, 0.176, run, 0.004)
for (const s of sides) {
  const x = gate.x + (s * gate.width) / 2
  kerbs(throat, x + s * 0.082, mid, run, -Math.PI / 2, true)
}
// Each taper has recessed amber delineators on its sloping top.
for (const s of sides) {
  const x = gate.x + s * (gate.width / 2 + 0.082)
  for (let j = 0; j < 2; j++)
    for (let k = 0; k < 2; k++) {
      const t = (j + 0.32 + k * 0.36) / 2
      const z = gate.start + run * t
      const cap = group(throat, 'Reflector', x, 0.11 - 0.111 * t, z)
      cap.rotation.x = Math.atan(0.111 / run)
      box(cap, 'Cradle', steel, 0, 0.003, 0, 0.088, 0.009, 0.115, 0.003)
      box(cap, 'Lens', ochre, 0, 0.009, 0, 0.073, 0.006, 0.1, 0.002)
    }
}
const east = gate.x + gate.width / 2 + 0.164
box(throat, 'Shoulder', slab[2], (half + 0.16 + east) / 2, -0.169, mid, half + 0.16 - east, 0.342, run, 0.007)
kerbs(throat, (half + 0.16 + east) / 2, gate.end - 0.082, half + 0.16 - east, 0)
const street = group(root, 'MAIN_ROAD', 0, -gate.drop, road.z)
box(street, 'Base course', bed, 0, -0.22, 0, 11.8, 0.184, road.depth, 0.005)
box(street, 'Wearing course', asphalt, 0, -0.065, 0, 11.8, 0.13, road.depth, 0.005)
for (let i = -2; i < 3; i++) stripe(street, i * 2.38, 0, 1.18, 0.092, ochre)
stripe(street, 0, road.depth / 2 - 0.2, 11.8, 0.11)
stripe(street, 3.75, -road.depth / 2 + 0.19, 4.3, 0.11)
for (let i = 0; i < 6; i++)
  stripe(street, gate.x + ((i - 2.5) * gate.width) / 6, -road.depth / 2 + 0.19, 0.59, 0.095)
const marks = group(root, 'SERVICE_BAY', bay.x, 0, bay.z)
for (const s of sides) {
  stripe(marks, (s * bay.width) / 2, 0, 0.095, bay.depth + 0.095)
  for (const a of sides) stripe(marks, s * (bay.width / 2 - 0.395), (a * bay.depth) / 2, 0.695, 0.095)
}
for (let i = -3; i <= 3; i++) {
  const dash = stripe(marks, 1.95, i * 0.79, 0.092, 0.804, ochre)
  dash.rotation.y = 0.62
}
for (const x of [1.68, 2.22]) stripe(marks, x, 0, 0.045, 5.54, ochre)
for (const a of sides) {
  const v = stripe(marks, a * 0.29, 4.37, 0.105, 0.8)
  v.rotation.y = a * 0.82
}
stripe(marks, 0, 4.97, 0.115, 1.22)
// Stencilled markings are geometry and remain legible from either side of the yard.
function stencil(g, t, x, y, z, h, color) {
  const bars = { 0: 'abcdef', 1: 'bc', 2: 'abged', P: 'abfge' }
  const grid = {
    a: [0, -0.46],
    b: [0.25, -0.23],
    c: [0.25, 0.23],
    d: [0, 0.46],
    e: [-0.25, 0.23],
    f: [-0.25, -0.23],
    g: [0, 0],
  }
  for (const c of bars[t]) {
    const [dx, dz] = grid[c]
    stripe(g, x + dx * h, z + dz * h, (dx ? 0.104 : 0.409) * h, (dx ? 0.372 : 0.104) * h, color, y)
  }
}
stencil(marks, 'P', 0, 0, -1.94, 0.89, white)
function ring(parent, name, x, y, z, r, t, n, inner) {
  const shape = new Shape()
  for (let i = 0; i <= n; i++) {
    const a = (2 * Math.PI * i) / n
    shape[i ? 'lineTo' : 'moveTo']((r - 0.00028) * Math.cos(a), (r - 0.00028) * Math.sin(a))
  }
  const hole = new Path()
  hole.absarc(0, 0, inner + 0.00028, 0, Math.PI * 2, true)
  shape.holes.push(hole)
  const g = new ExtrudeGeometry(shape, {
    depth: t - 0.00056,
    bevelSegments: 2,
    bevelThickness: 0.00028,
    bevelSize: 0.00028,
    curveSegments: 14,
  })
  g.rotateX(-Math.PI / 2)
  mesh(parent, name, g, n === 6 ? steel : metal, x, y + 0.00028, z)
}
for (const [i, unit] of [createCondenser(), createModel()].entries()) {
  const id = '0' + (i + 1)
  const g = group(root, 'STATION_' + id, pad.x, 0, stations[i])
  const base = group(g, 'FOUNDATION_' + id)
  box(base, 'Isolation joint', seal, 0, 0.004, 0, pad.width - 0.018, 0.008, pad.depth - 0.018, 0.004)
  box(base, 'Concrete plinth', concrete, 0, 0.092, 0, pad.width, 0.176, pad.depth, 0.021)
  for (const s of sides)
    for (const a of sides) {
      stripe(base, s * 1.76, a * 1.325, 0.28, 0.09, ochre, pad.height)
      stripe(base, s * 1.855, a * 1.117, 0.09, 0.326, ochre, pad.height)
    }
  const plate = group(base, 'MARK_' + id, 0, pad.height, 1.067)
  box(plate, 'Number panel', dark, 0, 0.002, 0, 1.06, 0.004, 0.499, 0.001)
  stripe(plate, -0.456, 0, 0.065, 0.424, ochre, 0.004)
  stencil(plate, '0', -0.111, 0.004, 0, 0.321, white)
  stencil(plate, String(i + 1), 0.155, 0.004, 0, 0.321, white)
  for (const a of sides)
    for (const b of sides)
      mesh(
        plate,
        'Countersunk pin',
        new CylinderGeometry(0.009, 0.011, 0.003, 16),
        metal,
        a * 0.505,
        0.005,
        b * 0.225,
      )
  unit.root.name = 'UNIT_' + id
  unit.root.position.y = pad.height
  g.add(unit.root)
  const studs = group(base, 'ANCHORS_' + id, 0, pad.height)
  const fittings = group(base, 'FASTENERS_' + id, 0, pad.height)
  for (const { x, y, z } of unit.anchors) {
    mesh(studs, 'Stud', new CylinderGeometry(0.005, 0.005, 0.044, 28), metal, x, 0.004, z)
    ring(fittings, 'Washer', x, y, z, i ? 0.01045 : 0.012, 0.0026, 32, 0.0055)
    ring(fittings, 'Nut', x, y + 0.0026, z, 0.0097, 0.009, 6, 0.00525)
    for (let t = 0; t < 6; t++) mesh(studs, 'Thread crest', thread, steel, x, 0.0174 + t * 0.0015, z)
  }
}
root.traverse((obj) => {
  if (obj.isMesh) obj.geometry.normalizeNormals()
})
await save(root)

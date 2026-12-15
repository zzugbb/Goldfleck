import {
  BoxGeometry,
  CylinderGeometry,
  SphereGeometry,
  TorusGeometry,
  Mesh,
  MeshStandardMaterial,
  InstancedMesh,
  LatheGeometry,
  Vector2,
  Shape,
  Path,
  ExtrudeGeometry,
  BufferGeometry,
  Float32BufferAttribute,
  Vector3,
  PlaneGeometry,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { saveMetalwork } from '../../scripts/metalwork-glb.mjs'
import { png } from '../../scripts/glb-surfaces.mjs'
import { group, rng } from '../greenbelt/geometry.mjs'
import {
  floor,
  water,
  outlet,
  spacing,
  range,
  tau,
  normalHeight,
  ports,
  point,
  path,
  lift,
} from './layout.ts'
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
// Batch within each removable component.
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
      if (objs.length >= 5 || (objs.length >= 3 && geo.attributes.position.count > 400)) {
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

const textures = {}
const random = rng(1024)
function material(name, color, roughness, metalness = 0, grain = 0, options = {}) {
  if (grain) {
    const n = 256
    const field = Array.from({ length: n * n }, random)
    const stone = png(n, n, 1, (x, y) => {
      const f = (u, v) => field[(u & 255) + n * (v & 255)]
      const crystal = f(x >> 1, y >> 1)
      const specks = crystal < 0.13 ? 0.8 : crystal > 0.83 ? 0.02 : 0.36
      const v =
        metalness > 0.3
          ? f(0, y) * 0.64 + 0.36 * random()
          : specks * 0.55 + 0.27 * random() + 0.18 * f(x + 1, y)
      return [Math.round(255 - grain * v)]
    })
    textures[name] = [stone, name + ' grain']
  }
  return new MeshStandardMaterial({ name, color, roughness, metalness, ...options })
}
const granite = material('Basalt', 0x505960, 0.55, 0.05, 119),
  coping = material('PearlGranite', 0xe6dfcd, 0.63, 0.04, 91),
  bed = material('PoolTile', 0x6fa5aa, 0.31, 0.07, 86),
  joint = material('Grout', 0x2b4146, 0.76),
  black = material('Gasket', 0x14222b, 0.72),
  steel = material('BrushedInox', 0xd2d7da, 0.28, 0.78, 42),
  bright = material('Polished', 0xe6edef, 0.14, 0.85),
  bronze = material('Champagne', 0xc39458, 0.33, 0.71, 48),
  led = material('Emitter', 0xfff4cd, 0.19, 0.24, 0, { emissive: 0xffdfa2, emissiveIntensity: 0.34 }),
  lens = material('Lens', 0xc4f5ff, 0.09, 0.28, 0, { transparent: true, opacity: 0.24, depthWrite: false })
const assembly = group(null, 'Fountain'),
  basin = group(assembly, 'Basin'),
  trim = group(basin, 'Rim'),
  overflow = group(basin, 'Overflow')
// A solid plinth beneath a tiled, recessed pan. Rear wall is split around the overflow.
// Cut both drains through every layer, with pipe ends flush to the mounting plane.
const backDrain = [0, -1.626],
  bottomDrain = [3, 1.25]
const drainRadius = 0.047
const sump = group(basin, 'Collector', bottomDrain[0], floor, bottomDrain[1])
const inlets = range.map((i) => [i * spacing, 0, 0.042])
function slab(p, m, x, z, w, d, y, h, holes) {
  const shape = new Shape()
  shape
    .moveTo(-w / 2, -d / 2)
    .lineTo(w / 2, -d / 2)
    .lineTo(w / 2, d / 2)
    .lineTo(-w / 2, d / 2)
    .closePath()
  for (const [u, v, r = drainRadius] of holes) {
    const bore = new Path()
    bore.absarc(u - x, z - v, r, 0, tau, true)
    shape.holes.push(bore)
  }
  mesh(
    p,
    new ExtrudeGeometry(shape, { depth: h, bevelEnabled: false, curveSegments: 24 }),
    m,
    x,
    y,
    z,
  ).rotation.x = -Math.PI / 2
}
for (const [m, w, d, y, h] of [
  [granite, 8.64, 3.64, 0, 0.085],
  [joint, 8.598, 3.598, 0.085, 0.044],
])
  slab(basin, m, 0, 0, w, d, y, h, [backDrain, bottomDrain, ...inlets])
for (const [x, z] of inlets) {
  band(basin, steel, 0.032, 0.042, 0, floor, 0.001, 48).position.set(x, 0, z)
  // Receiver collar surrounded by the four cut tiles.
  band(basin, joint, 0.042, 0.109, floor - 0.016, 0.015, 0.001, 48).position.set(x, 0, z)
  band(basin, steel, 0.042, 0.098, floor - 0.001, 0.001, 0.0002, 48).position.set(x, 0, z)
}
// Keep the drain and its flange with the removable fitting, in local coordinates.
for (const [part, [x, z], end] of [
  [overflow, backDrain, 0.315],
  [sump, bottomDrain, floor - 0.01],
]) {
  const origin = part.position
  band(part, steel, 0.039, drainRadius, -origin.y, end, 0.001, 48).position.set(x - origin.x, 0, z - origin.z)
  band(part, steel, 0.039, 0.059, end - origin.y, 0.004, 0.001, 48).position.set(
    x - origin.x,
    0,
    z - origin.z,
  )
}
for (let a = 0; a < 16; a++)
  for (let b = 0; b < 6; b++) {
    if (b === 5 && (a === 13 || a === 14)) {
      const direction = a === 13 ? -1 : 1
      for (const sign of [-1, 1])
        box(basin, bed, 3 + direction * 0.25, floor - 0.008, 1.25 + sign * 0.177, 0.496, 0.016, 0.142, 0.002)
      box(basin, bed, 3 + direction * 0.409, floor - 0.008, 1.25, 0.178, 0.016, 0.212, 0.002)
      continue
    }
    const x = -3.75 + 0.5 * a,
      z = 0.5 * b - 1.25
    const receiver = inlets.find(([cx]) => Math.abs(x - cx) < 0.4)
    if (!receiver || Math.abs(z) > 0.3) {
      box(basin, bed, x, floor - 0.008, z, 0.496, 0.016, 0.496, 0.002)
      continue
    }
    const dx = Math.sign(x - receiver[0]),
      dz = Math.sign(z)
    const tile = new Shape()
    const w = Math.abs(x - receiver[0]) + 0.248
    const inner = dx * (x - receiver[0]) - 0.248
    tile
      .moveTo(inner, Math.sqrt(0.11 ** 2 - inner ** 2))
      .lineTo(inner, 0.498)
      .lineTo(w, 0.498)
      .lineTo(w, 0.002)
      .lineTo(Math.sqrt(0.11 ** 2 - 0.002 ** 2), 0.002)
    for (let k = 1; k < 12; k++) {
      const start = Math.asin(0.002 / 0.11),
        a = start + ((Math.acos(inner / 0.11) - start) * k) / 12
      tile.lineTo(0.11 * Math.cos(a), 0.11 * Math.sin(a))
    }
    // Local X always faces away from the supply. Rotate instead of reflecting normals.
    const geom = new ExtrudeGeometry(tile, { depth: 0.016, bevelEnabled: false })
    if (dx * dz > 0) geom.rotateX(Math.PI).translate(0, 0, 0.016)
    const cut = mesh(basin, geom, bed, receiver[0], floor - 0.016, 0)
    cut.rotation.x = -Math.PI / 2
    cut.rotation.z = dx > 0 ? 0 : Math.PI
  }
for (const sign of [-1, 1]) {
  box(trim, joint, 4.15 * sign, 0.273, 0, 0.3, 0.288, 3)
  if (sign > 0) box(trim, joint, 0, 0.273, 1.65, 8.6, 0.288, 0.3)
  else {
    for (const t of [-1, 1]) box(trim, joint, t * 2.45, 0.273, -1.65, 3.7, 0.288, 0.3)
    slab(overflow, joint, 0, -1.65, 1.2, 0.3, 0.129, 0.178, [backDrain])
    box(overflow, joint, 0, 0.362, -1.76, 1.2, 0.11, 0.08)
    box(overflow, steel, 0, 0.356, -1.516, 1.2, 0.098, 0.032, 0.002)

    for (const s of [-1, 1]) box(overflow, steel, s * 0.593, 0.362, -1.626, 0.014, 0.11, 0.188, 0.002)
    // The coping covers the trough in the assembly. Leave it open for inspection.
    slab(overflow, black, 0, -1.626, 1.172, 0.188, 0.307, 0.008, [backDrain])
    for (const z of [-1.71, -1.542]) box(overflow, steel, 0, 0.3975, z, 1.172, 0.012, 0.02, 0.001)
    for (let j = -9; j <= 9; j++) box(overflow, steel, j * 0.06, 0.407, -1.626, 0.009, 0.007, 0.188, 0.001)
    for (let i = -3; i <= 3; i++) box(overflow, steel, i * 0.15, 0.362, -1.487, 0.014, 0.11, 0.033, 0.001)
    box(overflow, steel, 0, 0.309, -1.488, 1.204, 0.012, 0.029, 0.002)
    for (const x of [-0.58, 0.58]) {
      box(overflow, steel, x, 0.359, -1.487, 0.04, 0.107, 0.027, 0.002)
      for (const y of [0.326, 0.393]) pin(overflow, bright, x, y, -1.471, 0.006, 0.005, 'z', 6)
    }
  }
  for (let j = 0; j < 8; j++) {
    const x = 1.108 * (j - 3.5)
    box(trim, granite, 1.084 * (j - 3.5), 0.241, 1.821 * sign, 1.078, 0.314, 0.048, 0.004)
    box(trim, coping, x, 0.457, 1.716 * sign, 1.102, 0.08, 0.434, 0.008)
  }
  for (let j = -1; j <= 1; j++) {
    box(trim, granite, 4.321 * sign, 0.241, 1.196 * j, 0.048, 0.314, 1.19, 0.004)
    box(trim, coping, 4.215 * sign, 0.457, 0.998 * j, 0.434, 0.08, 0.992, 0.008)
  }
  box(trim, bronze, 0, 0.407, 1.825 * sign, 8.684, 0.02, 0.046, 0.003)
  box(trim, bronze, 4.321 * sign, 0.407, 0, 0.048, 0.02, 3.604, 0.003)
}
// Floor collector: grate bridges a shallow sump, the outlet ends at the pan.
slab(sump, black, 0, 0, 0.64, 0.212, -0.016, 0.006, [[0, 0]])
for (const s of [-1, 1]) {
  box(sump, steel, 0, 0.009, 0.111 * s, 0.668, 0.018, 0.016, 0.002)
  box(sump, steel, 0.327 * s, 0.009, 0, 0.014, 0.018, 0.207, 0.002)
  box(sump, steel, 0, 0.0065, 0.058 * s, 0.644, 0.007, 0.008, 0.001)
  box(sump, steel, 0, -0.004, 0.103 * s, 0.64, 0.015, 0.006, 0.001)
  box(sump, steel, 0.317 * s, -0.003, 0, 0.006, 0.017, 0.204, 0.001)
}
for (let j = -21; j <= 21; j++) box(sump, steel, j * 0.015, 0.014, 0, 0.008, 0.009, 0.207, 0.001)
for (const x of [-0.327, 0.327]) for (const z of [-0.073, 0.073]) screw(sump, x, 0.018, z, 0.0045)

// Closed lathe profiles leave a through-bore. Keep each fitting local to its mounting face.
function ring(p, m, profile, n = 64) {
  const points = [...profile, profile[0]].map(([r, y]) => new Vector2(r, y))
  const key = 'ring' + n + ':' + profile.flat().join('/')
  if (!cache.has(key)) {
    const g = new LatheGeometry(points, n)
    g.normalizeNormals()
    cache.set(key, g)
  }
  return mesh(p, cache.get(key), m, 0, 0, 0)
}
function band(p, m, ri, ro, y, h, b = 0.001, n = 64) {
  return ring(
    p,
    m,
    [
      [ri, y],
      [ro - b, y],
      [ro, y + b],
      [ro, y + h - b],
      [ro - b, y + h],
      [ri, y + h],
    ],
    n,
  )
}
// Recess the hex socket below the face, including on the small clamps and feet.
function screw(p, x, y, z, r) {
  const key = 'socket' + r
  if (!cache.has(key)) {
    const face = new Shape()
    face.absarc(0, 0, r, 0, tau, false)
    const hex = new Path()
    for (let j = 0; j < 6; j++) {
      const a = (-tau * j) / 6
      const u = r * 0.43 * Math.cos(a),
        v = r * 0.43 * Math.sin(a)
      if (j === 0) hex.moveTo(u, v)
      else hex.lineTo(u, v)
    }
    hex.closePath()
    face.holes.push(hex)
    const head = new ExtrudeGeometry(face, {
      depth: 0.0016,
      curveSegments: 12,
      bevelSize: 0.00018,
      bevelThickness: 0.0002,
      bevelSegments: 1,
    })
    cache.set(key, head.rotateX(-Math.PI / 2))
  }
  mesh(p, cache.get(key), bright, x, y + 0.0002, z)
  pin(p, black, x, y + 0.0003, z, r * 0.46, 0.0006, 'y', 6).rotation.y = Math.PI / 6
}
const nozzle = group(null, 'Nozzle')
const capY = outlet - floor - 0.018
band(nozzle, black, 0.032, 0.095, 0, 0.005)
band(nozzle, steel, 0.032, 0.093, 0.005, 0.015, 0.002)
band(nozzle, steel, 0.032, 0.044, 0.02, 0.031, 0.002)
band(nozzle, bronze, 0.032, 0.052, 0.051, 0.03, 0.002, 8)
band(nozzle, steel, 0.032, 0.039, 0.081, 0.125)
band(nozzle, black, 0.039, 0.041, 0.181, 0.006)
band(nozzle, steel, 0.039, 0.042, 0.19, 0.008)
// Bell, face seal and perforated plate.
ring(nozzle, steel, [
  [0.032, 0.206],
  [0.04, 0.206],
  [0.043, 0.211],
  [0.069, 0.238],
  [0.072, 0.242],
  [0.072, capY - 0.013],
  [0.069, capY - 0.01],
  [0.062, capY - 0.01],
  [0.062, 0.244],
  [0.032, 0.214],
])
band(nozzle, black, 0.062, 0.069, capY - 0.01, 0.003, 0.0005)
const plate = new Shape()
plate.absarc(0, 0, 0.071, 0, tau, false)
// Fasten through the seal into the shell rim. Keep clear of both nozzle circles.
for (let i = 0; i < 5; i++) {
  const angle = (tau * i) / 5
  const x = 0.0655 * Math.cos(angle),
    z = 0.0655 * Math.sin(angle)
  const clearance = new Path()
  clearance.absarc(x, -z, 0.00225, 0, tau, true)
  plate.holes.push(clearance)
  pin(nozzle, steel, x, capY - 0.0035, z, 0.002, 0.007, 'y', 16)
  screw(nozzle, x, capY, z, 0.004)
}
for (const port of ports) {
  const { x, z, radius: r, dx, dz } = port
  const baseX = x - dx * 0.015,
    baseZ = z - dz * 0.015
  const hole = new Path()
  hole.absarc(baseX, -baseZ, r + 0.003, 0, tau, true)
  plate.holes.push(hole)
  band(nozzle, bronze, r, r + 0.003, -0.007, 0.01, 0.0004, 48).position.set(baseX, capY, baseZ)
  // Keep the foot level on the bushing while tilting the outlet.
  const slope = Math.hypot(dx, dz)
  const tube = band(nozzle, bright, r, r + 0.0019, 0, 0.015 * Math.hypot(1, slope), 0.0005, 32)
  if (slope) {
    const key = `tilt/${r}/${slope.toFixed(6)}`
    if (!cache.has(key)) {
      const geometry = tube.geometry.clone()
      const vertices = geometry.attributes.position
      const top = new Vector3(),
        axis = new Vector3(0, 0, 1)
      for (let j = 0; j < vertices.count; j++) {
        top.fromBufferAttribute(vertices, j)
        if (top.y > 0.01) top.applyAxisAngle(axis, -Math.atan(slope))
        else top.x += top.y * slope
        vertices.setXYZ(j, top.x, top.y, top.z)
      }
      geometry.computeVertexNormals()
      cache.set(key, geometry)
    }
    tube.geometry = cache.get(key)
    tube.rotation.y = -Math.atan2(dz, dx)
  }
  tube.position.set(baseX, capY + 0.003, baseZ)
}
mesh(
  nozzle,
  new ExtrudeGeometry(plate, { depth: 0.007, curveSegments: 24, bevelEnabled: false }),
  steel,
  0,
  capY - 0.007,
  0,
).rotation.x = -Math.PI / 2
for (let i = 0; i < 6; i++) {
  const a = (tau * i) / 6,
    x = 0.076 * Math.cos(a),
    z = 0.076 * Math.sin(a)
  pin(nozzle, bright, x, 0.021, z, 0.01, 0.002, 'y', 24)
  band(nozzle, steel, 0.00485, 0.0085, 0.022, 0.007, 0.00065, 6).position.set(x, 0, z)
  pin(nozzle, bright, x, 0.0265, z, 0.0042, 0.009, 'y', 24)
}
// A recessed annular luminaire with a dry central opening and a bottom cable gland.
const light = group(null, 'RingLight')
band(light, black, 0.056, 0.147, 0, 0.005)
band(light, steel, 0.056, 0.147, 0.005, 0.05, 0.004)
band(light, black, 0.058, 0.145, 0.055, 0.003, 0.0005)
band(light, bright, 0.056, 0.075, 0.058, 0.019, 0.002)
band(light, steel, 0.127, 0.149, 0.058, 0.019, 0.002)
band(light, black, 0.075, 0.127, 0.058, 0.004)
band(light, bright, 0.146, 0.148, 0.011, 0.004, 0.0005)
band(light, bright, 0.146, 0.148, 0.041, 0.004, 0.0005)
for (const radius of [0.078, 0.124]) band(light, steel, radius - 0.001, radius + 0.001, 0.062, 0.011, 0.0003)
band(light, lens, 0.075, 0.127, 0.072, 0.004)
for (let i = 0; i < 12; i++) {
  const a = (tau * i) / 12,
    x = 0.101 * Math.cos(a),
    z = 0.101 * Math.sin(a)
  pin(light, bright, x, 0.064, z, 0.019, 0.006, 'y', 32)
  pin(light, bronze, x, 0.067, z, 0.015, 0.004, 'y', 32)
  pin(light, led, x, 0.07, z, 0.012, 0.003, 'y', 32)
  for (let j = -1; j <= 1; j++)
    for (let k = -1; k <= 1; k++)
      box(light, bright, x + 0.005 * j, 0.0717, z + 0.005 * k, 0.0036, 0.0006, 0.0036, 0.00015)
  screw(light, Math.cos(a + tau / 24) * 0.138, 0.077, Math.sin(a + tau / 24) * 0.138, 0.0045)
}
for (const p of [nozzle, light, basin]) batch(p)
const stations = group(assembly, 'Stations')
for (const i of range) {
  const p = group(stations, 'Jet' + (i + 2), i * spacing, floor, 0)
  const head = nozzle.clone(),
    lamp = light.clone()
  lamp.position.y = 0.092
  p.add(head, lamp)
  const supports = group(p, 'Brackets')
  // Three standoffs support the ring from the pool bed.
  for (let k = 0; k < 3; k++) {
    const a = (k * tau) / 3,
      x = 0.126 * Math.cos(a),
      z = 0.126 * Math.sin(a)
    pin(supports, steel, x, 0.046, z, 0.009, 0.092, 'y')
    pin(supports, steel, x, 0.005, z, 0.018, 0.01, 'y')
    pin(supports, steel, x, 0.086, z, 0.014, 0.012, 'y')
    pin(supports, bronze, x, 0.076, z, 0.012, 0.008, 'y', 6)
    for (const s of [-1, 1])
      screw(supports, x + s * 0.013 * Math.sin(a), 0.01, z - s * 0.013 * Math.cos(a), 0.003)
  }
  pin(supports, steel, 0, 0.083, -0.122, 0.014, 0.018, 'y', 8)
  pin(supports, black, 0, 0.069, -0.122, 0.009, 0.012, 'y')
  pin(supports, black, 0, 0.036, -0.122, 0.005, 0.06, 'y')
  pin(supports, steel, 0, 0.009, -0.122, 0.013, 0.014, 'y', 8)
  pin(supports, black, 0, 0.002, -0.122, 0.017, 0.004, 'y')
  batch(supports)
}

// Portable still water, replaced by moving jets and the reflecting surface in the viewer.
const still = group(assembly, 'StillWater')
const aqua = material('Water', 0x21899d, 0.32, 0.045, 0, {
  transparent: true,
  opacity: 0.67,
  depthWrite: false,
})
const mist = material('Spray', 0x51b1cd, 0.23, 0.16, 0, {
  transparent: true,
  opacity: 0.83,
  depthWrite: false,
  emissive: 0x143d4d,
})
// Keep the waterline fixed at the spillway. Vary normals to catch light between impacts.
const waves = rng(547)
const sheet = new PlaneGeometry(8, 3, 80, 30)
const { position, normal } = sheet.attributes
for (let k = 0; k < position.count; k++) {
  const x = position.getX(k),
    y = position.getY(k)
  const d = Math.hypot(x - Math.round(x / spacing) * spacing, y)
  const u = 0.034 * Math.sin(x * 14 + y * 8 + 3 * Math.cos(d * 6)) + 0.068 * (waves() - 0.5)
  const v = 0.046 * Math.cos(d * 19 + x * 3) + 0.071 * (waves() - 0.5)
  normal.setXYZ(k, u, v, 1)
}
sheet.normalizeNormals()
const ripple = new TorusGeometry(0.071, 0.0035, 5, 16, tau * 0.76).rotateX(-Math.PI / 2)
const tubes = new Map()
const drop = new SphereGeometry(1, 7, 5)
const sprayRandom = rng(193)
mesh(still, sheet, aqua, 0, water, 0, 'Surface').rotation.x = -Math.PI / 2
for (const i of range) {
  const streams = group(still, 'Spray' + (i + 2), i * spacing, 0, 0)
  for (const port of ports) {
    const core = port === ports[0]
    if (core) {
      const h = lift(i, normalHeight) + water - outlet
      const profile = Array.from({ length: 41 }, (_, j) => {
        const f = j / 40
        return new Vector2(
          port.radius * (1 + 0.42 * f + 0.2 * f * Math.sin(f * 38 + i) + 0.7 * f ** 6),
          f * h * 0.985,
        )
      })
      profile.push(new Vector2(0.023, 0.994 * h), new Vector2(0.002, h))
      const column = new LatheGeometry(profile, 14)
      const vertices = column.attributes.position
      for (let k = 0; k < vertices.count; k++) {
        const t = vertices.getY(k) / h
        vertices.setX(k, vertices.getX(k) + t * 0.009 * Math.sin(t * 12 + i))
        vertices.setZ(k, vertices.getZ(k) + 0.024 * t * t)
      }
      // Close the small remaining crown with a fan instead of a ring of collapsed faces.
      const centerIndex = vertices.count
      const crown = profile.length - 1
      const coords = [...vertices.array, vertices.getX(crown), h, 0.024]
      const indices = [...column.index.array]
      for (let j = 0; j < 14; j++) {
        const a = j * profile.length + crown
        indices.push(a, a + profile.length, centerIndex)
      }
      column.setAttribute('position', new Float32BufferAttribute(coords, 3))
      column.setAttribute('uv', new Float32BufferAttribute([...column.attributes.uv.array, 0.5, 1], 2))
      column.deleteAttribute('normal')
      column.setIndex(indices)
      column.computeVertexNormals()
      mesh(streams, column, mist, 0, outlet, 0)
      for (let j = 0; j < 195; j++) {
        const f = sprayRandom(),
          a = tau * sprayRandom()
        const dist = 0.024 + (0.04 + 0.13 * f) * sprayRandom(),
          r = 0.0025 + 0.006 * sprayRandom()
        const y = water + 0.024 + (1 - f * f) * (h - 0.015)
        mesh(streams, drop, mist, dist * Math.cos(a), y, dist * Math.sin(a) + 0.024).scale.set(
          r,
          r * (1.2 + f),
          r,
        )
      }
      continue
    }
    // Within each crown the trajectories differ only by rotation about the jet.
    const key = Math.abs(i) + ':' + port.scale
    const reference = ports.find((p) => p.scale === port.scale)
    if (!tubes.has(key)) {
      const port = reference
      // Sample at equal time steps to preserve tight bends at the crown.
      const { speed, duration } = path(i, port, normalHeight)
      const side = new Vector3(port.dz, 0, -port.dx).normalize()
      const pos = [],
        uv = [],
        indices = []
      for (let k = 0; k <= 48; k++) {
        const f = k / 48
        const center = new Vector3(...point(i, port, normalHeight, f)).sub(streams.position)
        const tangent = new Vector3(port.dx * speed, speed - 9.81 * f * duration, port.dz * speed).normalize()
        const normal = tangent.cross(side)
        const radius = port.radius * (0.76 + 0.24 * Math.abs(2 * f - 1))
        for (let j = 0; j < 8; j++) {
          const offset = side
            .clone()
            .multiplyScalar(Math.cos((j * tau) / 8))
            .addScaledVector(normal, Math.sin((j * tau) / 8))
          pos.push(...offset.multiplyScalar(radius).add(center).toArray())
          uv.push(j / 8, f)
          const b = k * 8 + j,
            c = k * 8 + ((j + 1) % 8)
          if (k < 48) indices.push(b, c, b + 8, c, c + 8, b + 8)
        }
      }
      const tube = new BufferGeometry()
      tube.setAttribute('position', new Float32BufferAttribute(pos, 3))
      tube.setAttribute('uv', new Float32BufferAttribute(uv, 2))
      tube.setIndex(indices)
      tube.computeVertexNormals()

      tubes.set(key, tube)
    }
    mesh(streams, tubes.get(key), mist, 0, 0, 0).rotation.y =
      Math.atan2(reference.z, reference.x) - Math.atan2(port.z, port.x)
    const [x, , z] = point(i, port, normalHeight, 1)
    for (let k = 0; k < 7; k++) {
      const a = sprayRandom() * tau,
        d = 0.018 + 0.09 * sprayRandom(),
        r = 0.003 + 0.005 * sprayRandom()
      mesh(
        streams,
        drop,
        mist,
        x - streams.position.x + d * Math.cos(a),
        water + 0.014 + 0.077 * sprayRandom(),
        z + d * Math.sin(a),
      ).scale.set(r, 1.5 * r, r)
    }
    mesh(streams, ripple, mist, x - streams.position.x, water + 0.004, z).rotation.y = tau * sprayRandom()
  }
  batch(streams)
}
for (const [id, obj] of Object.entries({ fountain: assembly, basin, nozzle, light }))
  await saveMetalwork(obj, id, import.meta.url, textures)

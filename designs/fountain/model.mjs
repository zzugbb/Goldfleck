import {
  BoxGeometry,
  CylinderGeometry,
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
      if (objs.length >= 6) {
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
box(basin, granite, 0, 0.0425, 0, 8.64, 0.085, 3.64, 0.012)
box(basin, joint, 0, 0.107, 0, 8.598, 0.044, 3.598, 0.004)
for (let a = 0; a < 16; a++)
  for (let b = 0; b < 6; b++) {
    if (b === 5 && (a === 13 || a === 14)) {
      const direction = a === 13 ? -1 : 1
      for (const sign of [-1, 1])
        box(basin, bed, 3 + direction * 0.25, floor - 0.008, 1.25 + sign * 0.177, 0.496, 0.016, 0.142, 0.002)
      box(basin, bed, 3 + direction * 0.409, floor - 0.008, 1.25, 0.178, 0.016, 0.212, 0.002)
      continue
    }
    box(basin, bed, -3.75 + a * 0.5, floor - 0.008, 0.5 * b - 1.25, 0.496, 0.016, 0.496, 0.002)
  }
for (const sign of [-1, 1]) {
  box(trim, joint, 4.15 * sign, 0.273, 0, 0.3, 0.288, 3)
  if (sign > 0) box(trim, joint, 0, 0.273, 1.65, 8.6, 0.288, 0.3)
  else {
    for (const t of [-1, 1]) box(trim, joint, t * 2.45, 0.273, -1.65, 3.7, 0.288, 0.3)
    box(overflow, joint, 0, 0.218, -1.65, 1.2, 0.178, 0.3)
    box(overflow, joint, 0, 0.362, -1.76, 1.2, 0.11, 0.08)
    box(overflow, steel, 0, 0.356, -1.516, 1.2, 0.098, 0.032, 0.002)

    for (const s of [-1, 1]) box(overflow, steel, s * 0.593, 0.362, -1.626, 0.014, 0.11, 0.188, 0.002)
    box(overflow, steel, 0, 0.414, -1.626, 1.172, 0.006, 0.188, 0.001)
    box(overflow, black, 0, 0.311, -1.626, 1.172, 0.008, 0.188)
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
  box(trim, bronze, 0, 0.407, 1.822 * sign, 8.677, 0.02, 0.045, 0.003)
  box(trim, bronze, 4.319 * sign, 0.407, 0, 0.045, 0.02, 3.598, 0.003)
}
// Floor collector: grate bridges a shallow sump, the outlet ends at the pan.
const sump = group(basin, 'Collector', 3, floor, 1.25)
box(sump, black, 0, -0.013, 0, 0.64, 0.006, 0.212, 0.001)
for (const s of [-1, 1]) {
  box(sump, steel, 0, 0.009, 0.111 * s, 0.668, 0.018, 0.016, 0.002)
  box(sump, steel, 0.327 * s, 0.009, 0, 0.014, 0.018, 0.207, 0.002)
  box(sump, steel, 0, 0.008, 0.058 * s, 0.64, 0.005, 0.008, 0.001)
}
for (let j = -21; j <= 21; j++) box(sump, steel, j * 0.015, 0.014, 0, 0.008, 0.009, 0.207, 0.001)
for (const x of [-0.327, 0.327])
  for (const z of [-0.073, 0.073]) pin(sump, bright, x, 0.019, z, 0.004, 0.002, 'y', 8)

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
function screw(p, x, y, z, r) {
  pin(p, bright, x, y + 0.001, z, r, 0.002, 'y', 16)
  pin(p, black, x, y + 0.0021, z, r * 0.43, 0.0004, 'y', 6)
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
for (const port of ports) {
  const { x, z, radius: r, dx, dz } = port
  const baseX = x - dx * 0.015,
    baseZ = z - dz * 0.015
  const hole = new Path()
  hole.absarc(baseX, -baseZ, r + 0.003, 0, tau, true)
  plate.holes.push(hole)
  band(nozzle, bronze, r, r + 0.0031, -0.007, 0.011, 0.0004, 32).position.set(baseX, capY, baseZ)
  const tube = band(nozzle, bright, r, r + 0.0019, 0, 0.015 * Math.hypot(1, dx, dz), 0.0005, 32)
  // Position the angled lip at the jet origin.
  tube.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), new Vector3(dx, 1, dz).normalize())
  tube.position.set(baseX, capY + 0.003, baseZ)
}
mesh(
  nozzle,
  new ExtrudeGeometry(plate, { depth: 0.007, curveSegments: 14, bevelEnabled: false }),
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
  pin(nozzle, steel, x, 0.026, z, 0.0075, 0.008, 'y', 6)
}
for (let i = 0; i < 5; i++) {
  const a = (tau * i) / 5 + tau / 10
  screw(nozzle, Math.cos(a) * 0.039, capY, Math.sin(a) * 0.039, 0.004)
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
  }
  pin(supports, steel, 0, 0.081, -0.109, 0.012, 0.022, 'y', 8)
  pin(supports, black, 0, 0.039, -0.109, 0.005, 0.078, 'y')
  pin(supports, black, 0, 0.004, -0.109, 0.016, 0.008, 'y')
  batch(supports)
}

// Portable still water, replaced by moving jets and the reflecting surface in the viewer.
const still = group(assembly, 'StillWater')
const aqua = material('Water', 0x259caa, 0.14, 0.23, 0, {
  transparent: true,
  opacity: 0.67,
  depthWrite: false,
})
const mist = material('Spray', 0x66bed7, 0.16, 0.25, 0, {
  transparent: true,
  opacity: 0.83,
  depthWrite: false,
  emissive: 0x143d4d,
})
mesh(still, new PlaneGeometry(8, 3), aqua, 0, water, 0, 'Surface').rotation.x = -Math.PI / 2
for (const i of range) {
  const streams = group(still, 'Spray' + (i + 2), i * spacing, 0, 0)
  for (const port of ports) {
    const core = port === ports[0]
    if (core) {
      const h = lift(i, normalHeight) + water - outlet
      pin(streams, mist, 0, outlet + h / 2, 0, port.radius, h, 'y', 20)
      continue
    }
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
    mesh(streams, tube, mist, 0, 0, 0)
  }
  batch(streams)
}
for (const [id, obj] of Object.entries({ fountain: assembly, basin, nozzle, light }))
  await saveMetalwork(obj, id, import.meta.url, textures)

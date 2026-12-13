import {
  BoxGeometry,
  CatmullRomCurve3,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  Path,
  PlaneGeometry,
  Shape,
  TubeGeometry,
  Vector3,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { beamBottom, depth, headroom, lateral, origin, panel, posts, rows, slope } from './layout.ts'
import { save } from './finish.mjs'

function finish(name, color, roughness = 0.42, metalness = 0.64) {
  const m = new MeshStandardMaterial({ color, roughness, metalness })
  m.name = name
  return m
}
const steel = finish('Galvanized', 0xd6dfe3)
const rim = finish('Aluminium', 0xc4ced2, 0.32, 0.76)
const web = finish('Steel web', 0x748591)
const edge = finish('Edge', 0x314957, 0.39, 0.46)
const bright = finish('Fixings', 0xe2e5df, 0.29, 0.81)
const washer = finish('Washer', 0x586169, 0.54)
const concrete = finish('Pier', 0xd7d2c7, 0.91, 0)
const grout = finish('Grout', 0x99988e, 0.96, 0)
const cells = finish('Cells', 0xffffff, 0.28, 0.17)
const back = finish('Back glass', 0xd7dddc, 0.36, 0.1)
const black = finish('Junction', 0x222a30, 0.65, 0.09)
const wire = finish('Jacket', 0x16181b, 0.68, 0.07)
const amber = finish('Reflector', 0xffb32c, 0.49, 0.19)
const sides = [-1, 1]
const v = (...args) => new Vector3(...args)
function group(name, parent, x = 0, y = 0, z = 0) {
  const g = new Group()
  g.name = name
  g.position.set(x, y, z)
  parent?.add(g)
  return g
}
// Batch only within one replaceable part. Repeated copies share these meshes.
function batch(g) {
  const parts = new Map()
  for (const n of g.children.slice()) {
    if (!n.isMesh) continue
    n.updateMatrix()
    const geo = n.geometry.index ? n.geometry.toNonIndexed() : n.geometry
    geo.applyMatrix4(n.matrix)
    if (n.material === steel || n.material === concrete) {
      const { position: p, uv } = geo.attributes
      for (let i = 0; i < p.count; i++)
        uv.setXY(i, (p.getX(i) + 0.9 * p.getY(i)) / 0.48, (p.getZ(i) + 0.73 * p.getY(i)) / 0.48)
    }
    if (!parts.has(n.material)) parts.set(n.material, [])
    parts.get(n.material).push(geo)
    g.remove(n)
  }
  for (const [m, geos] of parts) g.add(new Mesh(mergeGeometries(geos), m))
  return g
}
function part(g, m, geometry, x, y, z) {
  const n = new Mesh(geometry, m)
  n.position.set(x, y, z)
  g.add(n)
  return n
}
function box(g, m, x, y, z, w, h, d, r = 0) {
  return part(g, m, r ? new RoundedBoxGeometry(w, h, d, 1, r) : new BoxGeometry(w, h, d), x, y, z)
}
function cyl(g, m, x, y, z, r, h, n = 24) {
  return part(g, m, new CylinderGeometry(r, r, h, n), x, y, z)
}
function tube(g, m, r, points) {
  const curve = new CatmullRomCurve3(points.map((p) => v(...p)))
  return part(g, m, new TubeGeometry(curve, points.length * 7, r, 16), 0, 0, 0)
}
function plate(g, m, x, y, z, w, h, d, holes) {
  const a = w / 2,
    b = d / 2
  const shape = new Shape()
  shape.moveTo(-a, -b).lineTo(a, -b).lineTo(a, b).lineTo(-a, b).closePath()
  for (const [u, t, r, l = 0] of holes) {
    const hole = new Path()
    hole.absarc(u, -t + l, r, Math.PI, 0, true)
    hole.absarc(u, -t - l, r, 0, -Math.PI, true)
    hole.closePath()
    shape.holes.push(hole)
  }
  const geom = new ExtrudeGeometry(shape, { depth: h, bevelEnabled: false, curveSegments: 12 })
  part(g, m, geom.rotateX(-Math.PI / 2), x, y, z)
}
function nut(g, x, y, z, r) {
  cyl(g, washer, x, y + r * 0.15, z, r * 1.96, 0.3 * r)
  cyl(g, bright, x, y + 0.99 * r, z, r * 1.59, r * 1.38, 6)
  cyl(g, steel, x, y + 1.42 * r, z, r, 2.84 * r)
  for (let k = 0; k < 6; k++) cyl(g, bright, x, y + (1.78 + k * 0.185) * r, z, 1.065 * r, 0.076 * r)
}
function module() {
  const g = group('MODULE')
  const { width: w, length: d, holeX, holeZ } = panel
  box(g, back, 0, 0.025, 0, w - 0.014, 0.005, d - 0.014)
  part(g, cells, new PlaneGeometry(w - 0.019, d - 0.019).rotateX(-Math.PI / 2), 0, 0.0276, 0)
  for (const s of sides) {
    const x = s * (w / 2 - 0.01425)
    plate(
      g,
      rim,
      x,
      0,
      0,
      0.0285,
      0.002,
      d - 0.024,
      sides.map((k) => [s * holeX - x, k * holeZ, 0.0045, 0.0025]),
    )
    box(g, edge, s * (w / 2 - 0.003), 0.014, 0, 0.006, 0.024, d - 0.024)
    box(g, rim, s * (w / 2 - 0.005), 0.028, 0, 0.01, 0.004, d - 0.02, 0.0007)
    box(g, rim, 0, 0.001, s * (d / 2 - 0.006), w, 0.002, 0.012)
    box(g, edge, 0, 0.014, s * (d / 2 - 0.003), w, 0.024, 0.006)
    box(g, rim, 0, 0.028, s * (d / 2 - 0.005), w, 0.004, 0.01, 0.0007)
    box(g, black, s * (w / 2 - 0.0105), 0.028, 0, 0.001, 0.001, d - 0.022)
  }
  for (const x of [-0.377, 0, 0.377]) {
    box(g, black, x, 0.012, 0, 0.088, 0.021, 0.054, 0.004)
    box(g, wire, x, -0.0005, 0, 0.084, 0.004, 0.049, 0.0018)
    for (let i = -2; i <= 2; i++) box(g, black, x + i * 0.011, -0.003, 0, 0.004, 0.001, 0.033)
  }
  for (const s of sides) {
    cyl(g, wire, s * 0.43, 0.01, 0, 0.007, 0.023).rotation.z = Math.PI / 2
    for (let i = 0; i < 4; i++)
      cyl(g, black, s * (0.424 + i * 0.004), 0.01, 0, 0.008, 0.002).rotation.z = Math.PI / 2
  }
  return batch(g)
}
function frame() {
  const g = group('FRAME')
  box(g, concrete, 0, 0.105, 0, 0.52, 0.21, 0.6, 0.012)
  box(g, grout, 0, 0.22, 0, 0.448, 0.02, 0.525, 0.004)
  const holes = sides.flatMap((s) => sides.map((k) => [s * 0.157, k * 0.194, 0.014]))
  plate(g, steel, 0, 0.23, 0, 0.418, 0.026, 0.488, holes)
  for (const [x, z] of holes) {
    cyl(g, bright, x, 0.243, z, 0.011, 0.026)
    nut(g, x, 0.256, z, 0.011)
  }
  const y = headroom(0)
  // Slope-cut post meets the cap plate across its entire width.
  const col = box(g, steel, 0, 0, 0, 0.204, 1, 0.24, 0.007)
  const p = col.geometry.attributes.position
  for (let i = 0; i < p.count; i++)
    p.setY(i, 0.256 + (p.getY(i) + 0.5) * (headroom(p.getZ(i)) - 0.022 / Math.cos(slope) - 0.256))
  col.geometry.computeVertexNormals()
  for (const k of sides) {
    box(g, edge, 0, 0.86, k * 0.12, 0.18, 0.19, 0.002, 0.001)
    for (const dy of [-0.045, 0.045]) box(g, amber, 0, 0.86 + dy, k * 0.122, 0.177, 0.042, 0.002)
    for (const s of sides) {
      const rib = new Shape()
      rib.moveTo(0, 0).lineTo(0.082, 0).lineTo(0.082, 0.026).lineTo(0.012, 0.172).lineTo(0, 0.172).closePath()
      const gusset = new ExtrudeGeometry(rib, { depth: 0.012, bevelEnabled: false })
      part(g, web, gusset, s * 0.102, 0.256, k * 0.083 - s * 0.006).rotation.y = s < 0 ? Math.PI : 0
    }
  }
  const cap = group('CAP', g, 0, y, 0)
  cap.rotation.x = -slope
  box(cap, steel, 0, -0.011, 0, 0.256, 0.022, 0.4, 0.003)
  for (const s of sides)
    for (const t of sides) {
      nut(cap, s * 0.064, 0.018, t * 0.158, 0.009)
      cyl(cap, bright, s * 0.064, -0.029, t * 0.158, 0.015, 0.014, 6)
    }
  batch(cap)
  const beam = group('BEAM', g, 0, origin.y, origin.z)
  beam.rotation.x = -slope
  const length = depth - 0.12
  for (const h of [beamBottom + 0.009, -0.139]) box(beam, steel, 0, h, depth / 2, 0.19, 0.018, length, 0.002)
  box(beam, web, 0, -0.28, depth / 2, 0.012, 0.264, length)
  for (const z of [0.075, 0.24, 0.64, depth - 0.075]) box(beam, steel, 0, -0.28, z, 0.163, 0.264, 0.012)
  batch(beam)
  return batch(g)
}
function rack(root, xs, columns, half) {
  const g = group('RAILS', root)
  const joint = group('SEAT')
  for (const s of sides) {
    nut(joint, s * 0.061, -0.122, 0, 0.007)
    cyl(joint, bright, s * 0.061, -0.154, 0, 0.012, 0.012, 6)
  }
  batch(joint)
  // Gaskets between modules keep the drainage path continuous to the low eave.
  for (const x of columns.slice(1)) box(g, edge, x - lateral / 2, 0.012, depth / 2, 0.024, 0.015, depth)
  for (const z of rows.slice(1))
    for (const x of columns) box(g, edge, x, 0.012, z - panel.length / 2 - 0.012, panel.width, 0.015, 0.024)
  for (const row of rows)
    for (const side of sides) {
      const z = row + side * panel.holeZ
      // Open channel with turned-in lips and bolted seats at every rafter.
      box(g, steel, 0, -0.126, z, half * 2, 0.008, 0.084)
      for (const s of sides) {
        box(g, steel, 0, -0.065, z + s * 0.039, half * 2, 0.114, 0.006)
        box(g, rim, 0, -0.004, z + s * 0.031, half * 2, 0.008, 0.022)
      }
      for (const x of xs) {
        const seat = joint.clone()
        seat.position.set(x, 0, z)
        g.add(seat)
      }
      for (const x of columns)
        for (const s of sides) {
          const u = x + s * panel.holeX
          // The short transverse saddle spans the channel mouth.
          box(g, washer, u, -0.011, z, 0.034, 0.006, 0.059)
          cyl(g, bright, u, -0.006, z, 0.0039, 0.033)
          cyl(g, bright, u, 0.005, z, 0.008, 0.006, 6)
          cyl(g, bright, u, -0.018, z, 0.007, 0.008, 6)
        }
    }
  batch(g)
}
// A reusable harness routes the two visible tails into the near wall of the tray.
// Both glands sit clear of the flange return, central box and suspension band.
function harness() {
  const g = group('LEADS')
  for (const s of sides) {
    tube(g, wire, 0.0035, [
      [s * 0.44, 0.01, 0],
      [s * 0.465, 0.01, 0],
      [s * 0.489, 0.001, 0.014],
      [s * 0.488, -0.03, 0.047],
      [s * 0.454, -0.068, 0.082],
      [s * 0.451, -0.074, 0.119],
      [s * 0.451, -0.074, 0.15],
    ])
    for (const [z, r, len] of [
      [0.13, 0.006, 0.02],
      [0.143, 0.009, 0.009],
      [0.153, 0.011, 0.009],
    ])
      cyl(g, black, s * 0.451, -0.074, z, r, len, 12).rotation.x = Math.PI / 2
    cyl(g, washer, s * 0.451, -0.074, 0.146, 0.01, 0.006, 6).rotation.x = Math.PI / 2
  }
  const u = 0.124
  for (const k of sides) box(g, steel, u, -0.057, 0.21 + k * 0.055, 0.034, 0.092, 0.006)
  box(g, steel, u, -0.105, 0.21, 0.034, 0.004, 0.116)
  box(g, web, u, -0.015, 0, 0.03, 0.008, 2 * (panel.holeZ - 0.042))
  return batch(g)
}
function wiring(root, outer, half, columns) {
  const g = group('WIRING', root)
  const x = -outer + 0.19
  const template = harness()
  for (const row of rows) {
    const z = row + 0.21
    box(g, edge, 0, -0.074, z, 2 * half - 0.1, 0.048, 0.105, 0.004)
    box(g, rim, 0, -0.048, z, 2 * half - 0.096, 0.004, 0.111, 0.001)
    for (const u of columns) {
      const pair = template.clone()
      pair.position.set(u, 0, row)
      g.add(pair)
    }
    box(g, edge, x, -0.126, z, 0.078, 0.056, 0.078)
    for (const s of sides) box(g, steel, x, -0.142, row + s * panel.holeZ, 0.035, 0.024, 0.037)
  }
  box(g, edge, x, -0.18, depth / 2, 0.089, 0.052, depth - 0.42, 0.004)
  batch(g)
}
function drainage(parent, xs, half) {
  const g = group('DRAIN', parent),
    outer = xs.at(-1)
  const z = origin.z - 0.053,
    y = origin.y - 0.136
  plate(g, steel, 0, y, z, half * 2, 0.005, 0.154, [[outer, 0, 0.043]])
  for (const s of sides) {
    box(g, steel, 0, y + 0.061, z + s * 0.075, 2 * half, 0.112, 0.004)
    box(g, edge, 0, y + 0.12, z + s * 0.075, 2 * half, 0.009, 0.012, 0.002)
    box(g, steel, s * (half - 0.002), y + 0.061, z, 0.004, 0.112, 0.146)
  }
  for (const post of xs) {
    const x = post - 0.068
    box(g, web, x, y - 0.012, z + 0.059, 0.038, 0.024, 0.276)
    box(g, web, x, y - 0.096, z + 0.18, 0.038, 0.148, 0.034)
  }
  // Continuous open bore through gutter outlet, offset bends and drain shoe.
  const pipeZ = -0.223
  const path = [
    [outer, y, z],
    [outer, 2.49, z],
    [outer, 2.43, z + 0.026],
    [outer, 2.22, pipeZ - 0.026],
    [outer, 2.16, pipeZ],
    [outer, 2.1, pipeZ],
    [outer, 0.21, pipeZ],
  ]
  tube(g, rim, 0.043, path)
  const bore = tube(g, web, 0.04, path).geometry
  for (let i = 0; i < bore.index.count; i += 3) {
    const a = bore.index.getX(i)
    bore.index.setX(i, bore.index.getX(i + 1))
    bore.index.setX(i + 1, a)
  }
  bore.attributes.normal.array.forEach((n, i, arr) => (arr[i] = -n))
  for (const h of [y - 0.044, 2.115, 0.275]) {
    const ring = new Shape()
    ring.absarc(0, 0, 0.049, 0, 2 * Math.PI, false)
    const hole = new Path()
    hole.absarc(0, 0, 0.04, 0, 2 * Math.PI, true)
    ring.holes.push(hole)
    part(
      g,
      steel,
      new ExtrudeGeometry(ring, { depth: 0.05, bevelEnabled: false }).rotateX(-Math.PI / 2),
      outer,
      h - 0.025,
      h > 2.5 ? z : pipeZ,
    )
  }
  for (const h of [0.5, 1.31, 2.01]) {
    plate(g, web, outer, h - 0.0135, pipeZ, 0.096, 0.027, 0.096, [[0, 0, 0.043]])
    box(g, steel, outer, h, -0.151, 0.048, 0.028, 0.062)
    for (const s of sides)
      cyl(g, bright, outer + s * 0.046, h, pipeZ, 0.005, 0.021, 6).rotation.x = Math.PI / 2
  }
  cyl(g, washer, outer, 0.221, pipeZ, 0.058, 0.022)
  batch(g)
}

const panelTemplate = module(),
  column = frame()
function canopy(single) {
  const root = group(single ? 'SINGLE_BAY' : 'SOLAR_CARPORT')
  const xs = single ? [-1.1, 1.1] : posts
  const columns = single ? [-lateral / 2, lateral / 2] : [-3, -2, -1, 0, 1, 2, 3].map((i) => i * lateral)
  const half = single ? 1.24 : 4.11
  const outer = xs.at(-1)
  for (const x of xs) {
    const frame = column.clone()
    frame.position.x = x
    root.add(frame)
  }
  const roof = group('SLOPE', root, 0, origin.y, origin.z)
  roof.rotation.x = -slope
  const modules = group('ARRAY', roof)
  for (const z of rows)
    for (const x of columns) {
      const unit = panelTemplate.clone()
      unit.position.set(x, 0, z)
      modules.add(unit)
    }
  rack(roof, xs, columns, half)
  wiring(roof, outer, half, columns)
  const drop = group('RISER', root, -outer + 0.19, 0, 0)
  box(drop, edge, 0, 1.512, 0, 0.082, 2.604, 0.072, 0.004)
  for (const y of [0.39, 1.29, 2.39]) {
    box(drop, steel, -0.066, y, 0, 0.05, 0.032, 0.042)
    box(drop, rim, 0, y, 0, 0.089, 0.033, 0.078)
  }
  batch(drop)
  drainage(root, xs, half)
  return root
}
await save(canopy(false), 'solar-carport')
await save(canopy(true), 'single-bay')
await save(panelTemplate, 'pv-module')

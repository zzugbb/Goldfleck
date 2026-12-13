import {
  BoxGeometry,
  BufferGeometry,
  Float32BufferAttribute,
  LatheGeometry,
  Vector2,
  CatmullRomCurve3,
  CurvePath,
  LineCurve3,
  QuadraticBezierCurve3,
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
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'
import { beamBottom, depth, headroom, lateral, origin, panel, posts, rows, slope } from './layout.ts'
import { save } from './finish.mjs'

function finish(name, color, roughness = 0.42, metalness = 0.64) {
  const m = new MeshStandardMaterial({ color, roughness, metalness })
  m.name = name
  return m
}
const steel = finish('Galvanized', 0xc8d0d3, 0.47, 0.7)
const rim = finish('Aluminium', 0xc4ced2, 0.32, 0.76)
const web = finish('Steel web', 0x929fa6, 0.48, 0.68)
const edge = finish('Edge', 0x314957, 0.39, 0.46)
const bright = finish('Fixings', 0xe2e5df, 0.29, 0.81)
const washer = finish('Washer', 0x586169, 0.54)
const concrete = finish('Pier', 0xd7d2c7, 0.91, 0)
const grout = finish('Grout', 0x99988e, 0.96, 0)
const cells = finish('Cells', 0xffffff, 0.207, 0.08)
const back = finish('Back glass', 0xd7dddc, 0.36, 0.1)
const black = finish('Junction', 0x30383e, 0.49, 0.1)
const wire = finish('Jacket', 0x16181b, 0.68, 0.07)
const marking = finish('Polarity', 0xadbbb9, 0.64, 0.03)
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
    if (n.material === steel || n.material === web || n.material === concrete) {
      const { position: p, normal, uv } = geo.attributes
      // Keep the grain at the same scale on the upright webs and horizontal plates.
      for (let i = 0; i < p.count; i++) {
        const x = Math.abs(normal.getX(i)),
          y = Math.abs(normal.getY(i)),
          z = Math.abs(normal.getZ(i))
        const u = x > Math.max(y, z) ? p.getZ(i) : p.getX(i)
        const t = y >= Math.max(x, z) ? p.getZ(i) : p.getY(i)
        uv.setXY(i, u / 0.48, t / 0.48)
      }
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
  const curve = Array.isArray(points) ? new CatmullRomCurve3(points.map((p) => v(...p))) : points
  const section = Array.isArray(points) ? [points.length * 7, 16] : [120, 40]
  return part(g, m, new TubeGeometry(curve, section[0], r, section[1]), 0, 0, 0)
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
function turned(g, m, x, y, z, profile, segments = 32) {
  return part(
    g,
    m,
    new LatheGeometry(
      profile.map(([r, h]) => new Vector2(r, h)),
      segments,
    ),
    x,
    y,
    z,
  )
}
function sleeve(g, m, x, y, z, inner, outer, h, bevel = 0.001) {
  turned(g, m, x, y, z, [
    [inner, 0],
    [outer - bevel, 0],
    [outer, bevel],
    [outer, h - bevel],
    [outer - bevel, h],
    [inner, h],
    [inner, 0],
  ])
}
// The thread ridge is a continuous helix. All exposed fasteners share this mesh.
function thread() {
  const pts = [],
    indices = [],
    segments = 24
  for (let i = 0; i <= segments * 5; i++) {
    const a = (i * 2 * Math.PI) / segments
    for (const [r, h] of [
      [0.97, -0.08],
      [1.045, -0.015],
      [1.045, 0.015],
      [0.97, 0.08],
    ]) {
      pts.push(r * Math.sin(a), 1.78 + (i * 0.185) / segments + h, r * Math.cos(a))
      const k = pts.length / 3 - 1
      if (i > 0 && k % 4) indices.push(k - 5, k - 1, k, k - 5, k, k - 4)
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(pts, 3))
  geometry.setAttribute('uv', new Float32BufferAttribute(new Float32Array((2 * pts.length) / 3), 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}
const ridge = thread()
const fasteners = new Map()
function nut(parent, x, y, z, r) {
  if (!fasteners.has(r)) fasteners.set(r, makeNut(r))
  const n = fasteners.get(r).clone()
  n.position.set(x, y, z)
  parent.add(n)
}
function makeNut(r) {
  const g = group('NUT')

  sleeve(g, washer, 0, 0, 0, r * 1.055, r * 1.96, 0.3 * r, r * 0.045)
  const nut = turned(
    g,
    bright,
    0,
    0,
    0,
    [
      [1.14, 0.3],
      [1.34, 0.3],
      [1.59, 0.48],
      [1.59, 1.5],
      [1.34, 1.68],
      [1.14, 1.68],
      [1.14, 0.3],
    ],
    6,
  )
  nut.geometry = toCreasedNormals(nut.geometry, Math.PI / 6)
  nut.scale.setScalar(r)
  const stud = turned(
    g,
    web,
    0,
    0,
    0,
    [
      [0.975, 0],
      [0.975, 2.75],
      [0.87, 2.84],
      [0, 2.84],
    ],
    24,
  )
  stud.scale.setScalar(r)
  part(g, bright, ridge, 0, 0, 0).scale.setScalar(r)
  return batch(g)
}
function module() {
  const g = group('MODULE')
  const { width: w, length: d, holeX, holeZ } = panel
  box(g, back, 0, 0.025, 0, w - 0.012, 0.005, d - 0.012)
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
    box(g, edge, s * (w / 2 - 0.003), 0.014, 0, 0.006, 0.024, d - 0.012)
    box(g, rim, s * (w / 2 - 0.005), 0.028, 0, 0.01, 0.004, d - 0.02, 0.0007)
    box(g, rim, 0, 0.001, s * (d / 2 - 0.006), w, 0.002, 0.012)
    box(g, edge, 0, 0.014, s * (d / 2 - 0.003), w, 0.024, 0.006)
    box(g, rim, 0, 0.028, s * (d / 2 - 0.005), w, 0.004, 0.01, 0.0007)
    box(g, black, s * (w / 2 - 0.0105), 0.028, 0, 0.001, 0.001, d - 0.022)
    box(g, black, 0, 0.028, s * (d / 2 - 0.0105), w - 0.02, 0.001, 0.001)
    box(g, rim, s * (w / 2 - 0.00825), 0.021, 0, 0.0045, 0.003, d - 0.012)
    box(g, rim, 0, 0.021, s * (d / 2 - 0.00825), w - 0.021, 0.003, 0.0045)
  }
  for (const x of [-0.377, 0, 0.377]) {
    box(g, black, x, 0.012, 0, 0.088, 0.021, 0.054, 0.004)
    box(g, wire, x, -0.0005, 0, 0.084, 0.004, 0.049, 0.0018)
    for (let i = -2; i <= 2; i++) box(g, black, x + i * 0.009, -0.003, 0, 0.004, 0.001, 0.033, 0.00045)
    for (const k of sides) {
      box(g, black, x + k * 0.033, 0.001, 0, 0.012, 0.005, 0.013, 0.001)
      box(g, wire, x + k * 0.033, -0.0028, 0, 0.012, 0.0006, 0.015, 0.0002)
    }
    if (x) {
      const stamp = x - Math.sign(x) * 0.032
      box(g, marking, stamp, -0.0032, 0, 0.008, 0.0002, 0.0015)
      if (x > 0) box(g, marking, stamp, -0.00332, 0, 0.0015, 0.0002, 0.008)
    }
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
    cyl(g, bright, x, 0.198, z, 0.011, 0.116)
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
      for (const sign of sides) {
        const seam = k * 0.083 + sign * 0.006
        cyl(g, web, s * 0.143, 0.256, seam, 0.0038, 0.082, 10).rotation.z = Math.PI / 2
        cyl(g, web, s * 0.102, 0.342, seam, 0.0038, 0.172, 10)
      }
    }
  }
  const cap = group('CAP', g, 0, y, 0)
  cap.rotation.x = -slope
  const capHoles = sides.flatMap((s) => sides.map((t) => [s * 0.064, t * 0.158, 0.0105]))
  // Both plates share the same bolt axes, expressed in their own slope coordinates.
  // 10 mm overhang beyond the post leaves 7 mm to the vertical cable duct.
  plate(cap, steel, 0, -0.022, 0, 0.224, 0.022, 0.4, capHoles)
  for (const [x, z] of capHoles) {
    nut(cap, x, 0.018, z, 0.009)
    cyl(cap, bright, x, -0.002, z, 0.009, 0.04)
    cyl(cap, bright, x, -0.029, z, 0.015, 0.014, 6)
  }
  batch(cap)
  const beam = group('BEAM', g, 0, origin.y, origin.z)
  beam.rotation.x = -slope
  const length = depth - 0.12
  const seatZ = (-origin.z + beamBottom * Math.sin(slope)) / Math.cos(slope)
  const bottomHoles = capHoles.map(([x, z, r]) => [x, z + seatZ - depth / 2, r])
  const topHoles = rows.flatMap((row) =>
    sides.flatMap((k) => sides.map((s) => [s * 0.061, row + k * panel.holeZ - depth / 2, 0.008])),
  )
  plate(beam, steel, 0, beamBottom, depth / 2, 0.19, 0.018, length, bottomHoles)
  plate(beam, steel, 0, -0.148, depth / 2, 0.19, 0.018, length, topHoles)
  box(beam, web, 0, -0.28, depth / 2, 0.012, 0.264, length)
  for (const z of [0.075, 0.17, 0.64, depth - 0.075]) box(beam, steel, 0, -0.28, z, 0.163, 0.264, 0.012)
  batch(beam)
  return batch(g)
}
function rack(root, xs, columns, half) {
  const g = group('RAILS', root)
  const joint = group('SEAT')
  for (const s of sides) {
    nut(joint, s * 0.061, -0.122, 0, 0.007)
    cyl(joint, bright, s * 0.061, -0.135, 0, 0.007, 0.026)
    cyl(joint, bright, s * 0.061, -0.154, 0, 0.012, 0.012, 6)
  }
  batch(joint)
  // Share the small saddle across all four slots of each module.
  const saddle = group('SADDLE')
  plate(saddle, washer, 0, -0.014, 0, 0.034, 0.006, 0.059, [[0, 0, 0.0043]])
  cyl(saddle, bright, 0, -0.006, 0, 0.0039, 0.033)
  cyl(saddle, bright, 0, 0.005, 0, 0.008, 0.006, 6)
  cyl(saddle, bright, 0, -0.018, 0, 0.007, 0.008, 6)
  batch(saddle)
  // Gaskets between modules keep the drainage path continuous to the low eave.
  for (const x of columns.slice(1)) box(g, edge, x - lateral / 2, 0.012, depth / 2, 0.024, 0.015, depth)
  for (const z of rows.slice(1))
    for (const x of columns) box(g, edge, x, 0.012, z - panel.length / 2 - 0.012, panel.width, 0.015, 0.024)
  for (const row of rows)
    for (const side of sides) {
      const z = row + side * panel.holeZ
      // Open channel with turned-in lips and bolted seats at every rafter.
      plate(
        g,
        steel,
        0,
        -0.13,
        z,
        half * 2,
        0.008,
        0.084,
        xs.flatMap((x) => sides.map((s) => [x + s * 0.061, 0, 0.008])),
      )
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
          const fastener = saddle.clone()
          fastener.position.set(u, 0, z)
          g.add(fastener)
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
  for (const k of sides) box(g, steel, u, -0.0585, 0.21 + k * 0.056, 0.034, 0.079, 0.006)
  box(g, steel, u, -0.1, 0.21, 0.034, 0.004, 0.118)
  box(g, web, u, -0.015, 0, 0.03, 0.008, 2 * (panel.holeZ - 0.042))
  return batch(g)
}
function wiring(root, outer, half, columns) {
  const g = group('WIRING', root)
  const x = -outer + 0.16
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
    const x = post - 0.069
    box(g, web, x, y - 0.008, z + 0.025, 0.032, 0.016, 0.21, 0.002)
    // A folded bracket returns under the eave and meets the end stiffener.
    box(g, web, x, y - 0.068, z + 0.121, 0.032, 0.104, 0.018, 0.001)
    const tab = box(g, web, x, y - 0.111, 0, 0.032, 0.018, 1)
    const p = tab.geometry.attributes.position
    for (let i = 0; i < p.count; i++) {
      const h = y - 0.111 + p.getY(i)
      const stop = origin.z + (0.069 - (h - origin.y) * Math.sin(slope)) / Math.cos(slope)
      p.setZ(i, p.getZ(i) > 0 ? stop : z + 0.13)
    }
    tab.geometry.computeVertexNormals()
    cyl(g, bright, x, y - 0.111, z + 0.106, 0.009, 0.012, 6).rotation.x = Math.PI / 2
  }
  // Open bore and two tangent bends. The shoe lands behind the entire plinth.
  const pipeZ = -0.414
  const point = (h, t) => v(outer, h, t)
  const path = new CurvePath()
  path.add(new LineCurve3(point(y, z), point(2.49, z)))
  path.add(new QuadraticBezierCurve3(point(2.49, z), point(2.43, z), point(2.39, z + 0.037)))
  path.add(new QuadraticBezierCurve3(point(2.39, z + 0.037), point(2.35, pipeZ), point(2.29, pipeZ)))
  path.add(new LineCurve3(point(2.29, pipeZ), point(0, pipeZ)))
  tube(g, rim, 0.043, path)
  const bore = tube(g, web, 0.04, path).geometry
  for (let i = 0; i < bore.index.count; i += 3) {
    const a = bore.index.getX(i)
    bore.index.setX(i, bore.index.getX(i + 1))
    bore.index.setX(i + 1, a)
  }
  bore.attributes.normal.array.forEach((n, i, arr) => (arr[i] = -n))
  turned(
    g,
    rim,
    outer,
    y,
    z,
    [
      [0.04, 0],
      [0.043, 0],
      [0.043, 0.005],
      [0.057, 0.005],
      [0.055, 0.008],
      [0.04, 0.008],
      [0.04, 0],
    ],
    40,
  )
  for (const h of [y - 0.044, 2.22, 0.135]) {
    sleeve(g, steel, outer, h - 0.025, h > 2.5 ? z : pipeZ, 0.043, 0.049, 0.05, 0.002)
    sleeve(g, washer, outer, h - 0.028, h > 2.5 ? z : pipeZ, 0.043, 0.048, 0.004)
  }
  for (const h of [0.5, 1.31, 2.01]) {
    sleeve(g, washer, outer, h - 0.015, pipeZ, 0.043, 0.046, 0.03)
    sleeve(g, steel, outer, h - 0.013, pipeZ, 0.046, 0.049, 0.026)
    for (const s of sides) {
      box(g, steel, outer + s * 0.055, h, pipeZ, 0.018, 0.026, 0.012, 0.002)
      cyl(g, bright, outer + s * 0.056, h, pipeZ - 0.01, 0.006, 0.008, 6).rotation.x = Math.PI / 2
      cyl(g, web, outer + s * 0.056, h, pipeZ + 0.01, 0.005, 0.008, 6).rotation.x = Math.PI / 2
    }
    box(g, web, outer, h, -0.247, 0.036, 0.025, 0.237, 0.002)
    box(g, steel, outer, h, -0.125, 0.048, 0.086, 0.01, 0.001)
    for (const k of sides)
      cyl(g, bright, outer, h + k * 0.03, -0.134, 0.007, 0.008, 6).rotation.x = Math.PI / 2
    box(g, steel, outer, h, -0.365, 0.024, 0.026, 0.006)
  }
  sleeve(g, washer, outer, 0, pipeZ, 0.043, 0.07, 0.014, 0.003)
  sleeve(g, steel, outer, 0.014, pipeZ, 0.043, 0.057, 0.05, 0.003)
  sleeve(g, black, outer, 0.064, pipeZ, 0.043, 0.049, 0.006)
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
  const drop = group('RISER', root, -outer + 0.16, 0, 0)
  // Entry boot rests on the baseplate. The upper adapter meets the sloping trunk.
  box(drop, black, 0, 0.266, 0, 0.092, 0.02, 0.088, 0.003)
  box(drop, edge, 0, 1.515, 0, 0.082, 2.478, 0.072, 0.003)
  const adapter = box(drop, web, 0, 0, 0, 0.087, 1, 0.079)
  const vertices = adapter.geometry.attributes.position
  for (let i = 0; i < vertices.count; i++) {
    const top = origin.y - 0.206 / Math.cos(slope) + (vertices.getZ(i) - origin.z) * Math.tan(slope)
    vertices.setY(i, vertices.getY(i) > 0 ? top : 2.754)
  }
  adapter.geometry.computeVertexNormals()
  box(drop, rim, 0, 2.753, 0, 0.091, 0.008, 0.082, 0.001)
  box(drop, web, 0.0415, 1.515, 0, 0.002, 2.478, 0.063)
  for (const y of [0.39, 1.29, 2.39]) {
    box(drop, steel, -0.051, y, 0, 0.014, 0.032, 0.042)
    box(drop, rim, 0, y, 0, 0.089, 0.033, 0.078)
  }
  batch(drop)
  drainage(root, xs, half)
  return root
}
await save(canopy(false), 'solar-carport')
await save(canopy(true), 'single-bay')
await save(panelTemplate, 'pv-module')

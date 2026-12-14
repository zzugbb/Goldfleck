import {
  CatmullRomCurve3,
  CubicBezierCurve3,
  TubeGeometry,
  Vector3,
  Mesh,
  Group,
  MeshStandardMaterial,
  Shape,
  Path,
  ExtrudeGeometry,
  LatheGeometry,
  Vector2,
  CylinderGeometry,
  BoxGeometry,
  PlaneGeometry,
  BufferGeometry,
  Float32BufferAttribute,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'
import { saveMetalwork } from '../../scripts/metalwork-glb.mjs'
import { png } from '../../scripts/glb-surfaces.mjs'
import { unit, lines, rad, drainProfile } from './layout.ts'
import { plate } from './plate.mjs'
const pi = Math.PI
const signs = [-1, 1]
const mat = (name, color, roughness, metalness) =>
  new MeshStandardMaterial({ name, color, roughness, metalness })
const edge = mat('Satin', 0x9eacac, 0.34, 0.68)
const seal = mat('EPDM', 0x242e31, 0.83, 0)
const zinc = mat('Galvanized', 0xbfc6c6, 0.54, 0.67)
const nut = mat('Bright steel', 0xbec4c6, 0.29, 0.83)
const dataPlate = mat('Unit ID', 0xffffff, 0.46, 0.18)
function inscription(parent, m, x, y, z, w, h) {
  const geo = new PlaneGeometry(w, h)
  const uv = geo.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i))
  return add(parent, m, geo, x, y, z)
}
function group(name, parent) {
  const obj = new Group()
  obj.name = name
  parent?.add(obj)
  return obj
}
function add(g, m, geo, x, y, z) {
  const part = new Mesh(geo, m)
  part.position.set(x, y, z)
  g.add(part)
  return part
}
function box(g, m, x, y, z, w, h, d, r = 0) {
  return add(g, m, r ? new RoundedBoxGeometry(w, h, d, 2, r) : new BoxGeometry(w, h, d), x, y, z)
}
function cylinder(g, m, x, y, z, r, h, axis = 'y', segments = 20) {
  const c = add(g, m, new CylinderGeometry(r, r, h, segments), x, y, z)
  if (axis === 'z') c.rotation.x = pi / 2
  if (axis === 'x') c.rotation.z = pi / 2
}
function polygon(points, hole = false) {
  const p = hole ? new Path() : new Shape()
  p.moveTo(...points[0])
  for (const [x, y] of points.slice(1)) p.lineTo(x, y)
  return p.closePath()
}
function rect(w, h, hole = false, dx = 0, dy = 0) {
  const x = w / 2,
    y = h / 2
  return polygon(
    [
      [-x, -y],
      [x, -y],
      [x, y],
      [-x, y],
    ].map(([u, v]) => [u + dx, v + dy]),
    hole,
  )
}
function drill(shape, x, y, r) {
  const p = new Path()
  p.absarc(x, y, r, 0, 2 * pi, true)
  shape.holes.push(p)
}
function extrude(g, m, shape, x, y, z, depth, bevel = 0) {
  const geo = new ExtrudeGeometry(shape, {
    depth: depth - 2 * bevel,
    curveSegments: shape.userData?.segments ?? 8,
    bevelEnabled: !!bevel,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
  })
  return add(g, m, geo, x, y, z + bevel)
}
function washer(g, m, x, y, z, r, outer, h, axis = 'z') {
  const t = Math.min(0.28, h / 4)
  const p = [
    [r, 0],
    [outer - t, 0],
    [outer, t],
    [outer, h - t],
    [outer - t, h],
    [r, h],
    [r, 0],
  ]
  const a = add(
    g,
    m,
    new LatheGeometry(
      p.map((v) => new Vector2(...v)),
      28,
    ),
    x,
    y,
    z,
  )
  if (axis === 'z') a.rotation.x = pi / 2
}
function fastener() {
  const g = group('SCREW'),
    x = 0,
    y = 0,
    z = 0
  washer(g, edge, x, y, z, 2.5, 5, 1)
  const head = new Shape()
  head.absarc(0, 0, 3.8, 0, 2 * pi, false)
  head.holes.push(
    polygon(
      [
        [-0.55, -0.55],
        [-0.55, -2.3],
        [0.55, -2.3],
        [0.55, -0.55],
        [2.3, -0.55],
        [2.3, 0.55],
        [0.55, 0.55],
        [0.55, 2.3],
        [-0.55, 2.3],
        [-0.55, 0.55],
        [-2.3, 0.55],
        [-2.3, -0.55],
      ],
      true,
    ),
  )
  extrude(g, nut, head, x, y, z + 1, 2.6, 0.22)
  cylinder(g, seal, x, y, z + 1, 2.5, 0.6, 'z')
  return batch(g)
}
// Merge by material within each selectable subassembly. Generate physical-scale UVs.
function batch(g) {
  const bins = new Map()
  for (const obj of [...g.children]) {
    if (!obj.isMesh) continue
    obj.updateMatrix()
    const geo = obj.geometry.index ? obj.geometry.toNonIndexed() : obj.geometry
    geo.applyMatrix4(obj.matrix)
    const { position: p, normal: n, uv } = geo.attributes
    const period = obj.material === abs ? 67 : 230
    if (obj.material !== dataPlate)
      for (let i = 0; i < p.count; i++) {
        const side = Math.abs(n.getX(i)) > 0.65,
          horizontal = Math.abs(n.getY(i)) > 0.65
        uv.setXY(i, (side ? p.getZ(i) : p.getX(i)) / period, (horizontal ? p.getZ(i) : p.getY(i)) / period)
      }
    if (!bins.has(obj.material)) bins.set(obj.material, [])
    bins.get(obj.material).push(geo)
    g.remove(obj)
  }
  for (const [m, geos] of bins) add(g, m, mergeGeometries(geos), 0, 0, 0)
  return g
}

function instance(parent, template, x = 0, y = 0, z = 0) {
  const copy = template.clone()
  copy.position.set(x, y, z)
  parent.add(copy)
  return copy
}
function screw(g, x, y, z, axis = 'z', sign = 1) {
  const a = instance(g, screwHead, x, y, z)
  if (axis === 'x') a.rotation.y = (sign * pi) / 2
  if (axis === 'y') a.rotation.x = (-sign * pi) / 2
  if (axis === 'z' && sign < 0) a.rotation.y = pi
}
const abs = mat('Porcelain ABS', 0xebece8, 0.31, 0.015)
const casework = mat('Moulding', 0xd5dad7, 0.39, 0.02)
const liner = mat('Air guide', 0x354448, 0.64, 0.03)
const mesh = mat('Nylon', 0x426064, 0.57, 0)
const frame = mat('Filter frame', 0x94b4ae, 0.4, 0.05)
const fin = mat('Hydrophilic fins', 0x699ca5, 0.32, 0.54)
const cu = mat('Copper', 0xc47749, 0.305, 0.74)
const brass = mat('Brass', 0xd4a15c, 0.32, 0.76)
const glass = mat('Smoked lens', 0x1b3233, 0.14, 0.18)
const tape = mat('Jacket', 0xd2cdc1, 0.72, 0)
const indicator = mat('Indicator', 0x577571, 0.19, 0.04)
const screwHead = fastener()
const enamel = mat('Motor enamel', 0x617578, 0.39, 0.25)
const bushing = mat('Bearing bronze', 0xad8054, 0.36, 0.64)
const felt = mat('Foam gasket', 0x46575b, 0.82, 0.02)
function section(g, m, x, length, points, bevel = 0, holes = []) {
  // Local shape axes are -Z and Y. The extrusion runs along +X.
  const shape = points instanceof Shape ? points.clone() : polygon(points.map(([y, z]) => [-z, y]))
  shape.userData = points.userData
  for (const [y, z, r] of holes) drill(shape, -z, y, r)
  const obj = extrude(g, m, shape, 0, 0, 0, length, bevel)
  obj.position.set(x + bevel, 0, 0)
  obj.rotation.y = pi / 2
  return obj
}
function tube(g, m, r, points, n = 32) {
  const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p)))
  return add(g, m, new TubeGeometry(curve, n, r, 20, false), 0, 0, 0)
}
// Sweep the same section through straight runs and bends. Each station
// carries the tangent angle, so the two adjoining spans share a single rim.
function pipeWall(g, material, stations, z, inner, outer) {
  const positions = [],
    normals = [],
    indices = []
  const count = 40
  function rim([x, y, a], radius, radial, axial) {
    const start = positions.length / 3
    for (let i = 0; i < count; i++) {
      const t = (i * 2 * pi) / count
      const nx = -Math.sin(a) * Math.sin(t),
        ny = Math.cos(a) * Math.sin(t),
        nz = Math.cos(t)
      positions.push(x + nx * radius, y + ny * radius, z + nz * radius)
      normals.push(radial * nx + axial * Math.cos(a), radial * ny + axial * Math.sin(a), radial * nz)
    }
    return start
  }
  function join(from, to) {
    for (let i = 0; i < count; i++) {
      const j = (i + 1) % count
      indices.push(from + i, to + i, from + j, from + j, to + i, to + j)
    }
  }
  let outside, inside
  for (const station of stations) {
    const next = rim(station, outer, 1, 0),
      bore = rim(station, inner, -1, 0)
    if (outside !== undefined) {
      join(outside, next)
      join(bore, inside)
    }
    outside = next
    inside = bore
  }
  // Duplicate the lip vertices for flat end normals.
  const a = stations[0],
    b = stations.at(-1)
  join(rim(a, inner, 0, -1), rim(a, outer, 0, -1))
  join(rim(b, outer, 0, 1), rim(b, inner, 0, 1))
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3))
  geometry.setAttribute('uv', new Float32BufferAttribute(new Float32Array((positions.length / 3) * 2), 2))
  geometry.setIndex(indices)
  add(g, material, geometry, 0, 0, 0)
}
function ring(g, m, x, y, z, r, outer, length, axis = 'x') {
  const lip = Math.min(0.5, (outer - r) * 0.4, length * 0.32)
  const part = add(
    g,
    m,
    new LatheGeometry(
      [
        [r, 0],
        [outer - lip, 0],
        [outer, lip],
        [outer, length - lip],
        [outer - lip, length],
        [r, length],
        [r, 0],
      ].map((p) => new Vector2(...p)),
      40,
    ),
    x,
    y,
    z,
  )
  if (axis === 'x') part.rotation.z = -pi / 2
  if (axis === 'z') part.rotation.x = pi / 2
  return part
}
function flare(g, x, y, z, r, across, length) {
  const hex = polygon(
    Array.from({ length: 6 }, (_, i) => [Math.cos((i * pi) / 3) * across, Math.sin((i * pi) / 3) * across]),
  )
  drill(hex, 0, 0, r - 0.7)
  const part = extrude(g, brass, hex, 0, 0, 0, length, 0.55)
  part.rotation.y = pi / 2
  part.position.set(x + 0.55, y, z)
}
function bracket() {
  const g = group('WALL_PLATE')
  const s = polygon([
    [-486, 133],
    [486, 133],
    [486, -115],
    [386, -115],
    [386, -25],
    [188, -25],
    [188, -76],
    [-188, -76],
    [-188, -25],
    [-386, -25],
    [-386, -115],
    [-486, -115],
  ])
  for (const a of signs) {
    for (const x of [118, 225, 314, 445]) {
      const cx = x * a
      const slot = new Path()
      slot.absarc(cx + 7.5, 105, 5.5, -pi / 2, pi / 2, false)
      slot.absarc(cx - 7.5, 105, 5.5, pi / 2, (3 * pi) / 2, false)
      s.holes.push(slot.closePath())
      drill(s, cx, 74, 3)
    }
    for (const x of [415, 456]) for (const y of [-86, -54, 7, 44]) drill(s, x * a, y, 4.2)
    for (const x of [66, 312]) s.holes.push(rect(102, 49, true, x * a, 21))
    for (const x of [198, 418]) {
      box(g, zinc, x * a, 132, 7, 56, 2, 10)
      box(g, zinc, x * a, 138, 11, 56, 12, 2, 0.6)
      box(g, zinc, x * a, 62, 3.3, 119, 4, 2.6, 1)
    }
    box(g, zinc, 436 * a, -115, 8, 64, 2, 12)
    box(g, zinc, 436 * a, -120, 13, 64, 8, 2)
  }
  for (let i = -6; i <= 6; i++) box(g, zinc, i * 12, -51, 2.5, 1, i % 5 ? 5 : 12, 1)
  extrude(g, zinc, s, 0, 0, 0, 2, 0.25)
  return batch(g)
}
function chassis(parent) {
  const g = group('CHASSIS', parent)
  box(g, casework, 0, -3, 18, 1122, 312, 6, 2)
  for (const a of signs) {
    for (const x of [198, 418]) {
      box(g, casework, x * a, 146, 10, 61, 4, 10, 1)
      box(g, casework, x * a, 139.5, 7.5, 61, 9, 3, 1)
    }
    box(g, liner, a * 436, -125, 11, 67, 2, 8)
    for (let i = 0; i < 6; i++) box(g, casework, a * (146 + 36 * i), 10, 13, 3, 202, 4, 1)

    box(g, liner, 528 * a, -151, 10, 63, 13, 10, 2)
  }
  for (const y of [-149, 149]) box(g, casework, 0, y, 13, 1114, 3, 4, 1)
  // Scroll and lower return lip
  section(
    g,
    liner,
    -502,
    946,
    [
      [10, 28],
      [-49, 29],
      [-86, 48],
      [-110, 84],
      [-153, 119],
      [-157, 114],
      [-110, 75],
      [-88, 42],
      [-50, 23],
      [10, 23],
    ],
    1,
  )
  box(g, casework, 0, -160, 66, 1122, 8, 102, 3)
  for (const x of [-470, -26, 410]) {
    box(g, casework, x, -153, 91, 49, 8, 20, 2)
    for (const d of signs) box(g, casework, x + 19 * d, -151, 100, 3, 12, 21, 1)
  }
  for (const a of signs) {
    box(g, casework, a * 534, 5, 9, 42, 230, 12, 4)
    for (const y of [-70, 70]) box(g, liner, a * 534, y, 2, 30, 27, 4, 1.8)
  }
  for (let i = 0; i < 6; i++) box(g, casework, 0, -99 + i * 30, 12, 207, 3, 6, 1)
  for (const x of [-353, 353])
    for (const y of [-70, -95]) {
      ring(g, casework, x, y, 5, 3, 9, 10, 'z')
      screw(g, x, y, 5, 'z', -1)
    }
  // Tie the scroll, pan, motor cradle and bearing to the moulded back.
  for (const x of [-476, 409]) box(g, liner, x, -33, 24, 18, 45, 7, 1)
  for (const x of [-514, 486]) {
    const y = -65.72 - ((x + 519) * 10) / 1011
    box(g, casework, x, -82, 108, 7, 7, 176, 1)
    box(g, casework, x, (y - 82) / 2, 191, 7, y + 82, 10, 1).rotation.z = -Math.atan(10 / 1011)
    box(g, casework, x, -74, 27, 7, 18, 12, 1)
  }
  box(g, casework, 511, 92, 31.5, 30, 71, 21, 2)
  for (const x of [-463, -32, 415]) {
    box(g, liner, x, -164, 39, 41, 1, 12, 0.5)
    box(g, casework, x, -164.35, 40, 33, 1.3, 8, 0.5)
  }
  const top = group('INTAKE', parent)
  for (const z of [35, 231]) box(top, abs, 0, 158, z, 1122, 10, 35, 4)
  for (let k = 0; k < 9; k++) box(top, casework, 0, 158, 55 + k * 20.5, 1042, 9, 3, 1.4)
  const rib = group('INTAKE_RIB')
  box(rib, abs, 0, 0, 0, 4, 6, 171, 1.6)
  batch(rib)
  for (let i = -10; i <= 10; i++) instance(top, rib, 52 * i, 162, 137)
  for (const s of signs) box(top, abs, s * 540, 158, 131, 42, 10, 172, 3)
  // The top grille stays clipped to the back when the front is removed.
  for (const x of [-526, 526]) box(top, casework, x, 149, 26, 26, 10, 10, 1)
  const trim = group('BEZEL', parent)
  for (const a of signs) {
    const skin = group(a < 0 ? 'LEFT_CHEEK' : 'RIGHT_CHEEK', trim)
    // The bevel reduces a cutout. Allow for it before adding the through sleeve.
    const ports = a < 0 ? lines.map((p) => [p.y, 70, p.outer + 0.35]) : [[drainProfile.wallY, 196, 14.5]]
    const holes = ports.map(([y, z, r]) => [y, z, r + 3.5])
    const side = new Shape()
    side.moveTo(-21, 146)
    side.quadraticCurveTo(-21, 162, -46, 162)
    side.lineTo(-234, 162)
    side.quadraticCurveTo(-255, 162, -255, 143)
    side.bezierCurveTo(-256, 43, -254, -50, -242, -80)
    side.bezierCurveTo(-230, -110, -162, -161, -111, -161)
    side.lineTo(-39, -161)
    side.quadraticCurveTo(-21, -161, -21, -142)
    side.closePath()
    side.userData = { segments: 12 }
    // A recessed, slotted side intake with a dark inner baffle.
    for (let i = 0; i < 5; i++) {
      const y = 113 - i * 7
      const slot = new Path()
      slot.absarc(-202, y, 2.55, pi / 2, pi * 1.5, false)
      slot.absarc(-156, y, 2.55, -pi / 2, pi / 2, false)
      side.holes.push(slot.closePath())
    }
    // Keep flat faces separate from the 22.5° bevels around the slots.
    for (const piece of [
      section(skin, abs, a < 0 ? -580 : 564, 16, side, 1, holes),
      section(skin, casework, a < 0 ? -564 : 561, 3, side, 0.65, holes),
    ])
      piece.geometry = toCreasedNormals(piece.geometry, rad(18))
    box(skin, liner, 560 * a, 99, 179, 2, 42, 64, 1)
    for (const [y, z, r] of ports) {
      ring(skin, liner, a < 0 ? -580 : 561, y, z, r, r + 3.5, 19)
      ring(skin, seal, a < 0 ? -581 : 579, y, z, r + 0.05, r + 5.4, 2)
    }
    for (const y of [129, -127]) screw(skin, a * 580, y, 53, 'x', a)
    batch(skin)
  }
  // Lower fascia, receiver, and frame jambs
  box(trim, abs, 0, -82, 245, 1122, 26, 20, 6)
  box(trim, casework, 0, -68, 253, 1122, 9, 17, 3)
  box(trim, liner, 0, -64, 257, 1117, 2, 7, 1)
  box(trim, casework, 0, -68, 239, 1122, 8, 12, 2)
  for (const x of [-516, -30, 456]) {
    screw(trim, x, -67, 261.5)
    ring(trim, casework, x, -67, 261.5, 5.2, 5.9, 3.3, 'z')
  }
  box(trim, glass, 479, -82, 254, 123, 13, 4, 2)
  for (let i = 0; i < 3; i++) cylinder(trim, indicator, 512 - i * 15, -82, 256, 2.2, 1, 'z')
  box(trim, abs, -541, 43, 236, 42, 213, 27, 5)
  box(trim, abs, 510, 43, 238, 102, 213, 23, 5)
  for (const x of [-541, 510]) for (const y of [-44, 125]) screw(trim, x, y, 249.5)
  inscription(trim, dataPlate, 510, 60, 249.7, 80, 40)
  const grille = group('GRILLE')
  box(grille, casework, 0, 0, 0, 64, 1.7, 1, 0.45)
  batch(grille)
  for (let i = 0; i < 8; i++) instance(trim, grille, 509, -7 - 4 * i, 250)
  box(trim, casework, -30, 136, 237, 979, 28, 17, 3)
  // End seals continue the reveal around the service opening.
  for (const x of [-518, 457]) box(trim, liner, x, 30, 229, 3, 173, 4, 1)
  for (const x of [-511, -30, 451]) box(trim, casework, x, 29, 227, 11, 188, 9, 2)
  // The two stationary ears straddle the moving barrel.
  for (const x of [-420, 360]) {
    for (const d of signs) {
      const cx = x + d * 18
      box(trim, casework, cx, 143, 250, 11, 14, 18, 2)
      ring(trim, casework, cx - 5.5, 149, 262, 3, 5.6, 11)
      cylinder(trim, nut, x + d * 24.5, 149, 262, 4.1, 2, 'x', 32)
    }
    cylinder(trim, edge, x, 149, 262, 3, 48, 'x', 36)
  }
  // The removable right fairing follows the discharge opening, leaving the
  // drive cavity behind it. Neither bearing is attached to this cover.
  section(
    trim,
    casework,
    481,
    80,
    [
      [-96, 231],
      [-140, 158],
      [-150, 141],
      [-164, 135],
      [-164, 118],
      [-163, 118],
      [-163, 133],
      [-148, 139],
      [-138, 156],
      [-96, 225],
    ],
    0.4,
  )
  for (const x of [-510, -30, 450]) {
    box(trim, casework, x, -60.5, 236, 17, 7, 12, 1)
  }
  for (const x of [-420, 360]) box(trim, casework, x, 140, 241, 64, 10, 14, 2)
  // Filter feet and top stops share the same clear opening as the screen tabs.
  for (const cx of [-275, 215]) {
    for (const dx of [-180, 180]) {
      box(trim, casework, cx + dx, -60.5, 235, 24, 7, 12, 1)
      box(trim, casework, cx + dx, 125, 235, 26, 6, 17, 1)
    }
  }
  batch(top)
  batch(g)
  batch(trim)
}

function outlet(parent) {
  const frame = group('OUTLET', parent)
  const [, y, z] = unit.vane
  // End lands, lined pivots and ties into the bottom of the chassis.
  for (const [x, w] of [
    [-561, 28],
    [473, 8],
  ]) {
    section(
      frame,
      casework,
      x,
      w,
      [
        [-96, 118],
        [-96, 231],
        [-140, 158],
        [-150, 141],
        [-161.8, 135],
        [-161.8, 118],
      ],
      0.7,
      [[y, z, 3.55]],
    )
    ring(frame, liner, x < 0 ? -541 : x, y, z, 2.6, 3.45, 8)
    box(frame, casework, x + w / 2, -152, 114.5, w - 1, 8, 9, 1)
    box(frame, casework, x + w / 2, -118, 115, w - 2, 61, 7, 1)
  }
  const guide = group('GUIDE')
  box(guide, liner, -2.7, -12, -16, 2, 25, 39, 0.9).rotation.y = 0.17
  cylinder(guide, liner, 0, 0, 0, 2.1, 16)
  batch(guide)
  for (let i = 0; i < 21; i++) instance(frame, guide, -510 + i * 48, -95, 173)
  box(frame, liner, -30, -94, 172, 1007, 5, 13, 1)
  for (const x of [-532, 472]) box(frame, liner, x, -95, 176, 6, 6, 26, 1)
  section(
    frame,
    liner,
    -533,
    1006,
    [
      [-94, 159],
      [-94, 234],
      [-89, 234],
      [-89, 159],
    ],
    1,
  )
  batch(frame)
  const drive = group('VANE_DRIVE', frame)
  // The small geared actuator sits to the right of the fixed socket.
  // The output hub and shaft turn together. The can and cable stay fixed.
  section(
    drive,
    casework,
    481,
    16,
    [
      [-108, 123],
      [-108, 141],
      [-129, 149],
      [-146, 134],
      [-151, 128],
      [-151, 122],
      [-147, 118],
      [-119, 118],
    ],
    1.2,
  )
  box(drive, casework, 489, -151, 126, 15, 7, 10, 1)
  ring(drive, casework, 481, y, z, 2.7, 4.2, 8)
  ring(drive, liner, 489, y, z, 3.2, 4.2, 3)
  cylinder(drive, enamel, 507, -125, 133, 14.5, 20, 'x', 48)
  ring(drive, edge, 497, -125, 133, 14.3, 15.25, 2)
  ring(drive, edge, 515, -125, 133, 14.3, 15, 2.5)
  cylinder(drive, edge, 517.5, -125, 133, 8, 1.5, 'x', 40)
  for (const [yy, zz] of [
    [-103, 130],
    [-145, 126],
  ]) {
    box(drive, casework, 489.25, yy, zz, 16.5, 12, 14, 2)
    screw(drive, 497.5, yy, zz, 'x')
  }
  box(drive, casework, 513, -125, 150, 10, 10, 9, 1.5)
  box(drive, liner, 514, -125, 155, 7, 6, 3, 1)
  tube(drive, seal, 1.85, [
    [514, -125, 155],
    [517, -124, 160],
    [540, -119, 163],
    [548, -102, 163],
    [548, -69, 163],
    [550, -29, 164],
    [545, 1, 164],
    [544, 23, 164],
  ])
  box(drive, casework, 544, 21, 164, 11, 7, 10, 1)
  ring(drive, liner, 544, 16, 164, 2, 4, 2, 'y')
  batch(drive)
}
function panel(parent) {
  const g = group('LID', parent)
  g.position.set(...unit.panel)
  const crown = (y) => 14 + 7 * Math.sin((pi * (11 - y)) / 220)
  const curve = Array.from({ length: 33 }, (_, i) => {
    const y = 11 - (220 * i) / 32
    return [y, crown(y)]
  })
  // Continue the same moulding over the service screws, keeping the receiver clear.
  const front = [...curve, [-221.2, 12.7]]
  const face = section(g, abs, -560, 1120, [...front, ...front.map(([y, z]) => [y, z - 6]).reverse()], 2)
  face.geometry = toCreasedNormals(face.geometry, rad(18))
  box(g, abs, 0, 10, 5.75, 1114, 3, 9.5, 1)
  box(g, casework, 0, -207, 3, 1113, 3, 14, 1)
  for (const s of signs) {
    section(
      g,
      abs,
      s < 0 ? -560 : 556,
      4,
      [
        ...curve.map(([y, z]) => [y, z - 6]),
        [-220, 6.8],
        [-220, 3],
        [-209, 2],
        [-204, -6],
        [-35, -5],
        [0, 0],
        [11, 3],
      ],
      0.65,
    )
    box(g, casework, s * 475, -202, 3, 28, 10, 17, 2)
    box(g, liner, s * 475, -204, -6, 21, 3, 2, 0.9)
  }
  for (const x of [-420, 360]) {
    ring(g, casework, x - 11.4, 0, 0, 3.25, 6, 22.8)
    box(g, casework, x, 0, 7, 22, 8, 5, 1)
    for (const d of signs) box(g, casework, x + 8 * d, -6, 7, 3, 13, 6, 1)
  }
  // Reinforcement ribs along the underside, tied into the two side returns.
  for (const [y, z] of [
    [-26, 8],
    [-183, 7.7],
  ])
    box(g, casework, 0, y, z, 1114, 2.2, 4, 0.85)
  // Seat each stroke on the curved front without exceeding the casing depth.
  for (let i = -2; i <= 2; i++) {
    const mark = box(g, edge, i * 7, -55, 0, 4, 14 - Math.abs(i) * 3, 1.1, 0.48)
    mark.geometry.rotateZ(-0.26)
    const p = mark.geometry.attributes.position
    for (let j = 0; j < p.count; j++) {
      p.setZ(j, p.getZ(j) + crown(mark.position.y + p.getY(j)) + 2.22)
    }
    mark.geometry = toCreasedNormals(mark.geometry, rad(35))
  }
  return batch(g)
}
function filter() {
  const g = group('SCREEN')
  for (let x = -240; x <= 240; x += 60) box(g, frame, x, 30, 235, x % 240 ? 3 : 7, 172, 7, 1.25)
  for (let y = -54; y <= 114; y += 56) box(g, frame, 0, y, 235, 479, y === -54 || y === 114 ? 6 : 3, 7, 1.25)
  // Continuous woven polymer strands, grouped into reusable bays.
  const cell = group('WEAVE')
  for (let i = 0; i < 30; i++) box(cell, mesh, 1 + i * 2, 28, 0.26, 0.57, 56, 0.54)
  for (let i = 0; i < 28; i++) box(cell, mesh, 30, 1 + i * 2, -0.26, 60, 0.56, 0.54)
  batch(cell)
  for (let i = 0; i < 8; i++) for (let j = 0; j < 3; j++) instance(g, cell, -240 + 60 * i, -54 + j * 56, 235)
  for (const s of signs) box(g, frame, s * 32, -50, 242, 6, 13, 11, 2)
  box(g, frame, 0, -47, 247, 69, 7, 4, 1.7)
  for (let i = -4; i <= 4; i++) box(g, mesh, i * 4, -47, 249, 1, 4, 0.6, 0.25)
  for (const x of [-180, 180]) box(g, frame, x, 118.35, 235, 19, 6.7, 5, 1)
  return batch(g)
}
function flap(parent) {
  const g = group('VANE', parent)
  g.position.set(...unit.vane)
  g.rotation.x = -rad(28)
  section(
    g,
    abs,
    -501,
    1002,
    [
      [-3, 0],
      [-2, 35],
      [2, 85],
      [2, 119],
      [5, 119],
      [6, 87],
      [2, 36],
      [1, 0],
    ],
    1,
  )
  for (const x of [-496, 496]) box(g, casework, x, 2, 21, 4, 8, 38, 2)
  for (const x of [-260, 0, 260]) box(g, casework, x, 2, 22, 3, 5, 40, 1)
  cylinder(g, casework, 0, 0, 0, 4, 1004, 'x')
  cylinder(g, nut, 4, 0, 0, 2.5, 1030, 'x', 32)
  // The steel shaft ends at X = 489 inside the drive socket.
  cylinder(g, bushing, 521, 0, 0, 3, 4, 'x', 40)
  batch(g)
}
function core(parent) {
  const g = group('EVAPORATOR', parent)
  // Folded fin pack and hairpin returns. The end of each pass feeds the next.
  const fins = group('FIN_BANK')
  const contour = [
    [-45, 182],
    [89, 151],
    [111, 118],
    [90, 53],
    [110, 41],
    [137, 119],
    [107, 173],
    [-41, 208],
  ]
  for (let i = 0; i < 24; i++) section(fins, fin, i * 2, 0.48, contour)
  batch(fins)
  for (let i = 0; i < 20; i++) instance(g, fins, -509 + i * 48)
  for (const x of [-512, 451]) {
    section(g, edge, x, 2, contour, 0.45)
    // Fixing tabs on the rear return of the fin pack.
    box(g, edge, x + 1, 108, 32, 13, 17, 22, 1)
    screw(g, x + 1, 112, 43)
  }
  const rows = [
    [-31, 193],
    [-8, 188],
    [15, 183],
    [38, 178],
    [61, 173],
    [84, 167],
    [106, 155],
    [121, 133],
    [121, 112],
    [114, 92],
    [107, 72],
    [100, 52],
  ]
  for (const [i, [y, z]] of rows.entries()) {
    cylinder(g, cu, -30, y, z, 4.5, 974, 'x', 24)
    for (const x of [-514, 453]) ring(g, cu, x, y, z, 4.5, 6, 2)
    if (!i) continue
    const [py, pz] = rows[i - 1],
      sign = i % 2 ? 1 : -1
    const x = -30 + sign * 487
    const pts = Array.from({ length: 13 }, (_, j) => {
      const t = (1 - Math.cos((j * pi) / 12)) / 2
      return [x + sign * 13 * Math.sin((j * pi) / 12), py + (y - py) * t, pz + (z - pz) * t]
    })
    tube(g, cu, 4.5, pts)
  }
  batch(g)
  const conn = group('STUBS', parent)
  for (const { name, y, r, outer } of lines) {
    const start = name === 'GAS' ? rows.at(-1) : rows[0]
    const p = group(name + '_TAIL', conn)
    const pass = new CubicBezierCurve3(
      new Vector3(-517, ...start),
      new Vector3(-549, ...start),
      new Vector3(-526, y, 70),
      new Vector3(-555, y, 70),
    )
    add(p, cu, new TubeGeometry(pass, 48, 4.5, 20), 0, 0, 0)
    // Brazed transition between the coil pass and the two different line sizes.
    const neck = new LatheGeometry(
      [
        [r, 0],
        [r, 2],
        [4.5, 7],
        [4.5, 9],
      ].map((v) => new Vector2(...v)),
      40,
    )
    add(p, cu, neck, -564, y, 70).rotation.z = -pi / 2
    ring(p, cu, -588, y, 70, r - 0.85, r, 24)
    ring(p, seal, -587, y, 70, r, outer, 28)
    ring(p, brass, -589, y, 70, r - 0.8, r + 2, 2.2)
    flare(p, -598, y, 70, r, r + 6, 9)
    ring(p, brass, -603, y, 70, r - 0.85, r + 4, 5)
    batch(p)
  }
  const rotor = group('CROSS_FLOW', parent)
  rotor.position.set(-30, -23, 106)
  const bank = group('IMPELLER')
  for (let j = 0; j < 35; j++) {
    const blade = section(bank, liner, 0, 94, [
      [39, 0],
      [46, 1.4],
      [52, 5],
      [52, 6.3],
      [46, 2.7],
      [39, 1.2],
    ])
    blade.rotation.x = (j * 2 * pi) / 35
  }
  cylinder(bank, liner, 1, 0, 0, 53, 2, 'x', 64)
  batch(bank)
  for (let j = 0; j < 10; j++) instance(rotor, bank, -470 + j * 94, 0, 0).rotation.x = j * 0.035
  cylinder(rotor, liner, 470, 0, 0, 53, 2, 'x', 64)
  cylinder(rotor, edge, 5, 0, 0, 6, 998, 'x', 32)
  for (const x of [-471, 471]) cylinder(rotor, seal, x, 0, 0, 15, 12, 'x')
  batch(rotor)
  const motor = group('FAN_MOTOR', parent)
  // Split bearing seats around the shaft, with rubber isolators and bronze sleeves.
  for (const x of [-516, 461]) {
    box(motor, casework, x, -24, 60, 14, 65, 54, 5)
    box(motor, casework, x, -24, 27, 14, 44, 12, 2)
    ring(motor, seal, x - 7, -23, 106, 11, 23, 14)
    ring(motor, bushing, x - 7, -23, 106, 6.2, 11, 14)
  }
  const drive = group('MOTOR_CAN', motor)
  cylinder(drive, enamel, 510, -23, 106, 43, 72, 'x', 64)
  ring(drive, bushing, 468, -23, 106, 6.1, 9, 6)
  for (const x of [480, 539]) ring(drive, casework, x - 4, -23, 106, 42.6, 45, 8)
  // Steel mounting strap and two fastened feet on the motor bed.
  ring(drive, edge, 497, -23, 106, 43, 45.2, 12)
  for (const y of [-61, 15]) {
    box(drive, casework, 503, y, 48, 28, 13, 54, 3)
    box(drive, edge, 503, y, 76, 14, 16, 4, 1)
    screw(drive, 503, y, 78)
  }
  ring(drive, edge, 546, -23, 106, 15, 40, 1.8)
  cylinder(drive, liner, 548, -23, 106, 15, 4, 'x', 40)
  cylinder(drive, nut, 550, -23, 106, 8, 2, 'x', 36)
  for (let i = 0; i < 3; i++) {
    const a = (i * 2 * pi) / 3
    screw(drive, 547.8, -23 + 30 * Math.sin(a), 106 + 30 * Math.cos(a), 'x')
  }
  ring(drive, liner, 515, -11, 146, 3.3, 6, 6, 'z')
  batch(drive)
  box(motor, casework, 518, 83, 128, 77, 117, 172, 8)
  const servicePlate = rect(70, 109)
  for (let i = 0; i < 6; i++) {
    const slot = new Path(),
      y = -20 + i * 6
    slot.absarc(19, y, 1.6, -pi / 2, pi / 2, false)
    slot.absarc(-19, y, 1.6, pi / 2, (3 * pi) / 2, false)
    servicePlate.holes.push(slot.closePath())
  }
  extrude(motor, edge, servicePlate, 518, 84, 214, 4, 0.5)
  box(motor, liner, 518, 79, 214.2, 47, 38, 0.4)
  for (const y of [42, 126]) screw(motor, 518, y, 218)
  tube(motor, seal, 3.2, [
    [515, -11, 146],
    [515, -11, 154],
    [515, 1, 163],
    [515, 12, 166],
    [516, 30, 168],
  ])
  box(motor, liner, 516, 25, 168, 17, 6, 14, 2)
  batch(motor)
}
function drain(parent) {
  const g = group('DRAIN', parent)
  const tray = group('PAN', g)
  // The pan falls 10 mm to the socket. Its opening is below the leading edge of the coil.
  section(
    tray,
    casework,
    -519,
    1011,
    [
      [-44, 171],
      [-65, 171],
      [-65, 221],
      [-44, 221],
      [-44, 218],
      [-62, 218],
      [-62, 174],
      [-44, 174],
    ],
    0.7,
  ).rotateOnWorldAxis(new Vector3(0, 0, 1), -Math.atan(10 / 1011))
  box(tray, casework, -520, -54, 196, 3, 21, 50, 1)
  section(
    tray,
    casework,
    491,
    4,
    [
      [-51, 171],
      [-80, 171],
      [-80, 221],
      [-51, 221],
    ],
    0.6,
    [[-66, 196, 8.8]],
  )
  ring(tray, casework, 495, -66, 196, 8, 11, 29)
  batch(tray)
  const hose = group('HOSE', g)
  // Straight fall, quarter bend, open drain tail
  const { startX: start, turnX, radius, cy, alpha, slope } = drainProfile
  const arc = drainProfile.arc.map(([x, y, a]) => [x, y, -a])
  pipeWall(hose, tape, [[start, -66, 0], ...arc, [678, -285, -pi / 2]], 196, 8, 12)
  // A moulded cuff seats around the spigot and overlaps the first rib.
  ring(hose, casework, 511, -66, 196, 11, 13, 14)
  ring(hose, casework, 513, -66, 196, 12.9, 13.6, 2)
  const corrugation = group('RIB')
  ring(corrugation, casework, 0, 0, 0, 11.7, 13.3, 2.2)
  batch(corrugation)
  for (let i = 0; i < 19; i++)
    instance(hose, corrugation, 525 + i * 5.8, -66 - (1 + i * 5.8) * slope, 196).rotation.z =
      -Math.atan(slope)
  for (let i = 0; i < 28; i++) instance(hose, corrugation, 678, -120 - i * 5.7, 196).rotation.z = -pi / 2
  ring(hose, casework, 678, -301, 196, 8, 13.5, 16, 'y')
  // The flexible ribs follow the bend as well as both straight lengths.
  for (let j = 1; j <= 11; j++) {
    const a = alpha + (j * (pi / 2 - alpha)) / 12
    instance(hose, corrugation, turnX + radius * Math.sin(a), cy + radius * Math.cos(a), 196).rotation.z = -a
  }
  batch(hose)
}
function pipes() {
  const g = group('LINE_SET')
  for (const { name, y, r, x, outer } of lines) {
    const p = group(name, g)
    const elbow = 65
    const end = x + elbow
    flare(p, -623, y, 70, r, r + 7, 20)
    ring(p, brass, -628, y, 70, r - 0.85, r + 4, 5)
    const arc = Array.from({ length: 33 }, (_, i) => {
      const a = (i * pi) / 64
      return [end - elbow * Math.cos(a), y + elbow * (1 - Math.sin(a)), a - pi / 2]
    })
    pipeWall(p, cu, [[x, 306, -pi / 2], ...arc, [-628, y, 0]], 70, r - 0.85, r)
    pipeWall(p, seal, [[x, 291, -pi / 2], ...arc, [-641, y, 0]], 70, r, outer)
    const wrap = outer + 0.9
    const collar = group('WRAP')
    ring(collar, tape, 0, 0, 0, outer - 0.2, wrap, 16.97, 'y')
    batch(collar)
    for (let i = 0; i < 8; i++) instance(p, collar, x, 132 + i * 17, 70)
    const band = group('BAND')
    ring(band, tape, 0, 0, 0, outer - 0.2, wrap, 10.98)
    batch(band)
    for (let i = 0; i < (name === 'GAS' ? 5 : 11); i++) instance(p, band, end + i * 11, y, 70)
    ring(p, liner, x, 285, 70, outer, outer + 1.5, 6, 'y')
    batch(p)
  }
  const support = group('SADDLE', g)
  const s = rect(194, 35)
  for (const x of [-85, 85]) drill(s, x, 0, 4)
  extrude(support, zinc, s, -800, 201, 0, 3, 0.55)
  for (const { x, outer } of lines) {
    const end = 70 - outer - 3.1
    box(support, zinc, x, 201, (3 + end) / 2, 21, 21, end - 3, 2)
    ring(support, edge, x, 190, 70, outer + 0.86, outer + 3.5, 22, 'y')
    for (const a of signs) {
      box(support, zinc, x + a * (outer + 8), 201, 70, 12, 21, 4, 1)
      screw(support, x + a * (outer + 8), 201, 72)
    }
  }
  batch(support)
  return g
}
const indoor = group('INDOOR')
chassis(indoor)
panel(indoor)
const screen = filter()
instance(indoor, screen, -275).name = 'FILTER_L'
instance(indoor, screen, 215).name = 'FILTER_R'
outlet(indoor)
flap(indoor)
core(indoor)
drain(indoor)
const platePart = bracket(),
  lineSet = pipes()
const full = group('WALL_AC')
full.add(indoor.clone(), platePart.clone(), lineSet.clone())
// Only the assembled asset carries the exposed mounting hardware.
const anchors = group('WALL_FIXINGS', full)
for (const x of [-445, -225, 225, 445]) {
  washer(anchors, zinc, x, 105, 2, 2.5, 9, 1.4)
  screw(anchors, x, 105, 3.4)
}
for (const x of [-885, -715]) {
  washer(anchors, zinc, x, 201, 3, 2.5, 7, 1.4)
  screw(anchors, x, 201, 4.4)
}
batch(anchors)
// The service unions are insulated in the installed state. Keep the jacket
// removable and leave both standalone mating faces exposed for assembly.
const covers = group('JOINT_COVERS', full)
for (const { y, outer } of lines) {
  ring(covers, felt, -641, y, 70, 14.4, outer, 54)
  ring(covers, tape, -641, y, 70, outer, outer + 1.4, 54)
  for (const x of [-641, -591]) ring(covers, liner, x, y, 70, outer + 1.35, outer + 2.2, 4)
  box(covers, tape, -614, y, 70 + outer + 1.3, 42, 4, 1.5, 0.65)
}
batch(covers)
let seed = 31
const grain = png(128, 128, 1, () => [247 + ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) >>> 29)])
const converted = new Set()
for (const [root, id] of [
  [indoor, 'indoor-unit'],
  [platePart, 'wall-plate'],
  [lineSet, 'line-set'],
  [full, 'wall-ac'],
]) {
  root.traverse((n) => {
    n.position.multiplyScalar(0.001)
    if (n.isMesh && !converted.has(n.geometry)) {
      n.geometry.scale(0.001, 0.001, 0.001)
      converted.add(n.geometry)
    }
  })
  await saveMetalwork(root, id, import.meta.url, {
    'Porcelain ABS': [grain, 'Fine mould grain'],
    'Unit ID': [plate, 'Unit dimensions'],
  })
}

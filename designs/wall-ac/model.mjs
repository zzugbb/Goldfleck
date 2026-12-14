import {
  CatmullRomCurve3,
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
  TorusGeometry,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { saveMetalwork } from '../../scripts/metalwork-glb.mjs'
import { png } from '../../scripts/glb-surfaces.mjs'
import { unit, lines, rad } from './layout.ts'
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
const fin = mat('Hydrophilic fins', 0x50939d, 0.38, 0.61)
const cu = mat('Copper', 0xc47749, 0.305, 0.74)
const brass = mat('Brass', 0xd4a15c, 0.32, 0.76)
const glass = mat('Smoked lens', 0x1b3233, 0.14, 0.18)
const tape = mat('Jacket', 0xd2cdc1, 0.72, 0)
const lit = mat('Indicator', 0x60ecb7, 0.2, 0.04)
lit.emissive.setHex(0x2fa375)
const screwHead = fastener()
function section(g, m, x, length, points, bevel = 0, holes = []) {
  // Local shape axes are -Z and Y. The extrusion runs along +X.
  const shape = polygon(points.map(([y, z]) => [-z, y]))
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
function bend(g, m, x, y, z, r, t, start, span) {
  const part = add(g, m, new TorusGeometry(r, t, 24, 32, span), x, y, z)
  part.rotation.z = start
  return part
}
function ring(g, m, x, y, z, r, outer, length, axis = 'x') {
  const part = add(
    g,
    m,
    new LatheGeometry(
      [
        [r, 0],
        [outer - 0.5, 0],
        [outer, 0.5],
        [outer, length - 0.5],
        [outer - 0.5, length],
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
  box(g, casework, 0, 0, 18, 1130, 318, 6, 2)
  for (const a of signs) {
    for (const x of [198, 418]) {
      box(g, casework, x * a, 146, 10, 61, 4, 10, 1)
      box(g, casework, x * a, 139.5, 7.5, 61, 9, 3, 1)
    }
    box(g, liner, a * 436, -125, 11, 67, 2, 8)
    for (let i = 0; i < 6; i++) box(g, casework, a * (146 + 36 * i), 10, 13, 3, 202, 4, 1)

    box(g, liner, 528 * a, -151, 10, 63, 13, 10, 2)
  }
  for (const y of [-149, 155]) box(g, casework, 0, y, 13, 1114, 3, 4, 1)
  // Scroll and lower return lip
  section(
    g,
    liner,
    -533,
    1006,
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
  box(g, casework, 0, -160, 66, 1130, 8, 102, 3)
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
    box(g, casework, x, -72, 109, 6, 10, 178, 2)
    box(g, casework, x, -54, 171, 6, 32, 7, 2)
  }
  box(g, casework, 511, 92, 32, 30, 71, 24, 2)
  for (const x of [-463, -32, 415]) {
    box(g, liner, x, -164, 39, 41, 1, 12, 0.5)
    box(g, casework, x, -164.35, 40, 33, 1.3, 8, 0.5)
  }
  const top = group('INTAKE', parent)
  for (const z of [35, 231]) box(top, abs, 0, 158, z, 1132, 10, 35, 4)
  for (let k = 0; k < 9; k++) box(top, casework, 0, 158, 55 + k * 20.5, 1042, 9, 3, 1.4)
  for (let i = -10; i <= 10; i++) box(top, abs, 52 * i, 162, 137, 4, 6, 171, 1.6)
  for (const s of signs) box(top, abs, s * 543, 158, 131, 46, 10, 172, 3)
  const trim = group('BEZEL', parent)
  for (const a of signs) {
    const skin = group(a < 0 ? 'LEFT_CHEEK' : 'RIGHT_CHEEK', trim)
    const holes = a < 0 ? lines.map((p) => [p.y, 70, p.outer + 1]) : [[-69, 196, 15]]
    const side = [
      [160, 20],
      [162, 50],
      [162, 241],
      [158, 254],
      [123, 257],
      [-42, 254],
      [-83, 244],
      [-110, 223],
      [-150, 151],
      [-161, 112],
      [-161, 31],
      [-155, 20],
    ]
    section(skin, abs, a < 0 ? -580 : 564, 16, side, 2.5, holes)
    section(skin, casework, a < 0 ? -564 : 561, 3, side, 1, holes)
    for (const [y, z, r] of holes) {
      ring(skin, liner, a < 0 ? -580 : 561, y, z, r - 1, r + 0.7, 19)
      ring(skin, liner, a < 0 ? -581 : 579, y, z, r - 1, r + 3, 2)
    }
    for (const y of [129, -127]) screw(skin, a * 580, y, 53, 'x', a)
    for (let i = 0; i < 5; i++) box(skin, liner, a * 580, 114 - i * 6, 185, 0.5, 2, 53, 0.22)
    batch(skin)
  }
  // Lower fascia, receiver, and frame jambs
  box(trim, abs, 0, -82, 245, 1126, 26, 20, 6)
  box(trim, casework, 0, -68, 243, 1126, 8, 15, 2)
  for (const x of [-516, -30, 456]) screw(trim, x, -68, 250.5)
  box(trim, glass, 479, -82, 254, 123, 13, 4, 2)
  for (let i = 0; i < 3; i++) cylinder(trim, i ? mesh : lit, 512 - i * 15, -82, 256, 2.2, 1, 'z')
  box(trim, abs, -541, 43, 236, 42, 213, 27, 5)
  box(trim, abs, 510, 43, 234, 102, 213, 31, 5)
  for (const x of [-541, 510]) for (const y of [-44, 125]) screw(trim, x, y, 249.5)
  inscription(trim, dataPlate, 510, 60, 249.7, 80, 40)
  for (let i = 0; i < 8; i++) box(trim, casework, 509, -7 - 4 * i, 250, 64, 1.7, 1, 0.45)
  box(trim, casework, -30, 136, 237, 979, 28, 17, 3)
  for (const x of [-511, -30, 451]) box(trim, casework, x, 29, 227, 11, 188, 9, 2)
  for (const x of [-420, 360]) {
    for (const d of signs) box(trim, casework, x + d * 18, 144, 252, 12, 15, 22, 3)
    cylinder(trim, edge, x, 149, 262, 3, 50, 'x')
  }
  // End lands and sockets for the discharge flap
  for (const x of [-547, 517]) {
    const w = x < 0 ? 28 : 88
    section(
      trim,
      casework,
      x - w / 2,
      w,
      [
        [-96, 106],
        [-96, 233],
        [-147, 151],
        [-161, 109],
      ],
      1,
    )
    box(trim, casework, x, -152, 121, w, 19, 20, 3)
  }
  for (let i = 0; i < 21; i++) {
    const x = -510 + i * 48
    box(trim, liner, x, -107, 157, 2, 25, 39, 0.9).rotation.y = 0.17
    cylinder(trim, liner, x, -95, 173, 2.1, 16)
  }
  box(trim, liner, -30, -94, 172, 1007, 5, 13, 1)
  section(
    trim,
    liner,
    -533,
    1006,
    [
      [-94, 159],
      [-94, 236],
      [-89, 236],
      [-89, 159],
    ],
    1,
  )
  for (const x of [-510, -30, 450]) {
    box(trim, casework, x, -60.5, 230, 17, 6, 16, 1)
  }
  for (const x of [-420, 360]) box(trim, casework, x, 140, 241, 64, 10, 14, 2)
  batch(top)
  batch(g)
  batch(trim)
}
function panel(parent) {
  const g = group('LID', parent)
  g.position.set(...unit.panel)
  const curve = Array.from({ length: 33 }, (_, i) => {
    const t = i / 32
    return [11 - 220 * t, 9 + 12 * Math.sin(pi * t)]
  })
  section(g, abs, -566, 1132, [...curve, ...curve.map(([y, z]) => [y, z - 6]).reverse()], 2)
  for (const s of signs) {
    section(
      g,
      abs,
      s < 0 ? -565 : 561,
      4,
      [...curve.map(([y, z]) => [y, z - 8]), [-209, -6], [-35, -3], [11, -4]],
      0.65,
    )
    box(g, casework, s * 475, -202, -1, 28, 10, 9, 2)
    box(g, liner, s * 475, -204, -6, 21, 3, 2, 0.9)
  }
  for (const x of [-420, 360]) {
    cylinder(g, casework, x, 0, 0, 6, 23, 'x')
    box(g, casework, x, 1, 4, 22, 10, 7, 2)
  }
  for (let i = -2; i <= 2; i++)
    box(g, edge, i * 7, -99, 22.4, 4, 14 - Math.abs(i) * 3, 1.2, 0.55).rotation.z = -0.26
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
  cylinder(g, casework, 0, 0, 0, 4, 1004, 'x')
  cylinder(g, nut, 0, 0, 0, 2.5, 1022, 'x')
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
  for (const x of [-512, 451]) section(g, edge, x, 2, contour, 0.45)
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
    tube(p, cu, 4.5, [
      [-517, ...start],
      [-532, ...start],
      [-546, y + 22, 79],
      [-550, y, 70],
      [-564, y, 70],
    ])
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
  cylinder(rotor, edge, 0, 0, 0, 6, 1014, 'x')
  for (const x of [-471, 471]) cylinder(rotor, seal, x, 0, 0, 15, 17, 'x')
  batch(rotor)
  const motor = group('FAN_MOTOR', parent)
  for (const x of [-514, 463]) {
    box(motor, casework, x, -24, 59, 17, 65, 77, 6)
    cylinder(motor, seal, x, -23, 106, 23, 16, 'x', 40)
  }
  cylinder(motor, edge, 509, -23, 106, 43, 73, 'x', 64)
  for (const x of [481, 539]) cylinder(motor, casework, x, -23, 106, 45, 9, 'x', 64)
  box(motor, casework, 518, 83, 128, 77, 117, 172, 8)
  box(motor, edge, 518, 84, 216, 72, 111, 4, 1)
  for (const y of [42, 126]) screw(motor, 518, y, 218)
  tube(motor, seal, 3.2, [
    [515, -11, 146],
    [515, 1, 163],
    [515, 12, 166],
    [516, 30, 168],
  ])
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
    [[-66, 196, 8]],
  )
  ring(tray, casework, 495, -66, 196, 8, 11, 29)
  batch(tray)
  const hose = group('HOSE', g)
  // Straight fall, quarter bend, open drain tail
  const start = 524
  const slope = 6.25 / (634 - start)
  ring(hose, tape, start, -66, 196, 8, 12, Math.hypot(634 - start, 6.25)).rotation.z =
    -pi / 2 - Math.atan(slope)
  bend(hose, tape, 634, -116.25, 196, 44, 12, 0, pi / 2)
  const bore = bend(hose, liner, 634, -116.25, 196, 44, 8, 0, pi / 2)
  const indices = bore.geometry.index.array
  for (let i = 0; i < indices.length; i += 3) [indices[i], indices[i + 1]] = [indices[i + 1], indices[i]]
  bore.geometry.attributes.normal.array.forEach((v, i, a) => (a[i] = -v))
  ring(hose, tape, 678, -285, 196, 8, 12, 168.75, 'y')
  const corrugation = group('RIB')
  ring(corrugation, casework, 0, 0, 0, 11.7, 13.3, 2.2)
  batch(corrugation)
  for (let i = 0; i < 19; i++)
    instance(hose, corrugation, 525 + i * 5.8, -66 - (1 + i * 5.8) * slope, 196).rotation.z =
      -Math.atan(slope)
  for (let i = 0; i < 28; i++) instance(hose, corrugation, 678, -120 - i * 5.7, 196).rotation.z = -pi / 2
  ring(hose, casework, 678, -301, 196, 8, 13.5, 16, 'y')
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
    ring(p, cu, end, y, 70, r - 0.85, r, -628 - end)
    bend(p, cu, end, y + elbow, 70, elbow, r, pi, pi / 2)
    ring(p, cu, x, y + elbow, 70, r - 0.85, r, 306 - y - elbow, 'y')
    ring(p, seal, end, y, 70, r, outer, -641 - end)
    bend(p, seal, end, y + elbow, 70, elbow, outer, pi, pi / 2)
    ring(p, seal, x, y + elbow, 70, r, outer, 291 - y - elbow, 'y')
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
    box(support, zinc, x, 201, (3 + 70 - outer) / 2, 21, 21, 70 - outer - 1, 2)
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
flap(indoor)
core(indoor)
drain(indoor)
const platePart = bracket(),
  lineSet = pipes()
const full = group('WALL_AC')
full.add(indoor.clone(), platePart.clone(), lineSet.clone())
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

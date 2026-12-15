import {
  AnimationClip,
  BoxGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Shape,
  Path,
  PlaneGeometry,
  TubeGeometry,
  CubicBezierCurve3,
  Vector3,
  Mesh,
  MeshStandardMaterial,
  InstancedMesh,
  Group,
  QuaternionKeyframeTrack,
  Quaternion,
  VectorKeyframeTrack,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { saveMetalwork } from '../../scripts/metalwork-glb.mjs'
import { png } from '../../scripts/glb-surfaces.mjs'
import { badge } from './plates.mjs'
import { rng } from '../greenbelt/geometry.mjs'
import {
  cabinets,
  center,
  hasDrawers,
  bay,
  tiers,
  circuit,
  leaf,
  radians,
  stroke,
  swing,
  front,
  portZ,
  meterY,
} from './layout.ts'

// Work in millimetres. Bake units into vertices and transforms before exporting.
const maps = {},
  random = rng(113),
  both = [-1, 1],
  cache = new Map()
function material(name, color, roughness = 0.42, metalness = 0.35, grain = 0) {
  if (grain) maps[name] = [png(128, 128, 1, () => [255 - Math.floor(random() * grain)]), name + ' coating']
  return new MeshStandardMaterial({ name, color, roughness, metalness })
}
const skin = material('Basalt enamel', 0x354955, 0.39, 0.43, 22),
  rim = material('Blue black', 0x212c37, 0.4, 0.44, 14),
  black = material('Polyamide', 0x121b22, 0.6, 0.03),
  seal = material('Rubber', 0x090f14, 0.83, 0),
  steel = material('Galvanized', 0xb3c0c7, 0.45, 0.58),
  silver = material('Nickel', 0xd4dbdc, 0.26, 0.77),
  shell = material('Mist powder coat', 0xd2d7d5, 0.41, 0.28, 13),
  orange = material('Safety orange', 0xff691a, 0.36, 0.19),
  red = material('Vermilion', 0xc63321, 0.44, 0.11),
  copper = material('Contacts', 0xdca75c, 0.26, 0.74),
  glass = material('Display', 0x0e2833, 0.19, 0.28),
  led = material('Jade', 0x45e5bc, 0.23, 0.18)
led.emissive.setHex(0x13af82)
function group(p, name, x = 0, y = 0, z = 0) {
  const node = new Group()
  node.name = name
  node.position.set(x, y, z)
  p?.add(node)
  return node
}
function cached(key, create) {
  if (!cache.has(key)) cache.set(key, create())
  return cache.get(key)
}
function mesh(p, m, g, x, y, z) {
  const o = new Mesh(g, m)
  o.position.set(x, y, z)
  p.add(o)
  return o
}
function box(p, m, x, y, z, w, h, d, r = 0) {
  return mesh(
    p,
    m,
    cached([w, h, d, r].join(), () =>
      r
        ? new RoundedBoxGeometry(w, h, d, 1, Math.min(r, 0.43 * Math.min(w, h, d)))
        : new BoxGeometry(w, h, d),
    ),
    x,
    y,
    z,
  )
}
function pin(p, m, x, y, z, r, d, axis = 'z', n = 20) {
  const g = cached(['c', r, d, n].join(), () => new CylinderGeometry(r, r, d, n))
  const o = mesh(p, m, g, x, y, z)
  if (axis === 'x') o.rotation.z = -Math.PI / 2
  if (axis === 'z') o.rotation.x = Math.PI / 2
  return o
}
function sleeve(p, m, x, y, z, len = 33, outer = 8, inner = 4.1, axis = 'y') {
  const geo = cached(['sleeve', len, outer, inner].join(), () => {
    const shape = new Shape(),
      hole = new Path()
    for (const [path, r] of [
      [shape, outer],
      [hole, inner],
    ]) {
      for (let i = 0; i < 24; i++) {
        const a = (i * Math.PI) / 12
        path[i ? 'lineTo' : 'moveTo'](r * Math.cos(a), r * Math.sin(a))
      }
      path.closePath()
    }
    shape.holes.push(hole)
    return new ExtrudeGeometry(shape, { depth: len, curveSegments: 12, bevelEnabled: false }).translate(
      0,
      0,
      -len / 2,
    )
  })
  const ring = mesh(p, m, geo, x, y, z)
  if (axis === 'y') ring.rotation.x = -Math.PI / 2
  // All collars in one hardware batch use the same geometry and finish.
  ring.name = 'Collar' + outer + 'x' + inner + 'x' + len
}
function bolt(p, x, y, z, axis = 'z', sign = 1) {
  const head = cached('cap', () => {
    const shape = new Shape(),
      hole = new Path()
    for (const [s, r] of [
      [shape, 5],
      [hole, 2.2],
    ]) {
      for (let i = 0; i < 6; i++)
        s[i ? 'lineTo' : 'moveTo'](r * Math.cos((i * Math.PI) / 3), r * Math.sin((i * Math.PI) / 3))
      s.closePath()
    }
    shape.holes.push(hole)
    return new ExtrudeGeometry(shape, {
      depth: 3,
      bevelSize: 0.24,
      bevelThickness: 0.24,
      bevelSegments: 1,
    }).translate(0, 0, 1.22)
  })
  const cap = mesh(p, silver, head, x, y, z)
  if (axis === 'x') cap.rotation.y = (sign * Math.PI) / 2
  else if (axis === 'y') cap.rotation.x = (-sign * Math.PI) / 2
  else if (sign < 0) cap.rotation.y = Math.PI
  cap.name = 'SocketHead'
  const offset = cap.position
    .clone()
    .add(new Vector3(0, 0, sign * 0.5).applyAxisAngle(new Vector3(0, 1, 0), axis === 'x' ? Math.PI / 2 : 0))
  if (axis === 'y') offset.set(x, y + sign * 0.5, z)
  pin(p, rim, ...offset.toArray(), 6.2, 1, axis, 16).name = 'Washer'
}
function tag(p, text, x, y, z, w, style = 'rack') {
  const key = style + text
  const h = style === 'screen' ? 90 : style === 'key' ? 128 : 32
  const m = cached('ink' + key, () => {
    maps[key] = badge(text, style)
    return material(key, 0xffffff, 0.55, 0.05)
  })
  const g = cached('label' + w + 'x' + h, () => {
    const g = new PlaneGeometry(w, (w * h) / 128),
      uv = g.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i))
    return g
  })
  return mesh(p, m, g, x, y, z)
}
// Batch within each separately selectable assembly. Clones retain shared meshes.
function finish(p) {
  const batches = new Map(),
    hardware = new Map()
  for (const o of [...p.children]) {
    if (!o.isMesh) continue
    if (o.name === 'SocketHead' || o.name === 'Washer' || o.name.startsWith('Collar')) {
      o.position.multiplyScalar(0.001)
      o.updateMatrix()
      const parts = hardware.get(o.name) ?? []
      parts.push(o)
      hardware.set(o.name, parts)
      p.remove(o)
      continue
    } else if (o.name) continue
    o.updateMatrix()
    const list = batches.get(o.material) ?? []
    list.push((o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(o.matrix))
    batches.set(o.material, list)
    p.remove(o)
  }
  for (const [name, parts] of hardware) {
    const { geometry, material } = parts[0]
    const batch = new InstancedMesh(geometry, material, parts.length)
    batch.name = p.name + name
    parts.forEach((o, i) => batch.setMatrixAt(i, o.matrix))
    p.add(batch)
  }
  for (const [m, list] of batches) mesh(p, m, mergeGeometries(list), 0, 0, 0)
  return p
}
// Real through-slots in the sheet. Each perforated section has its own return edges.
function vent(p, m, x, y, z, cols, rows, dx, dy, w, h, d) {
  const g = cached(['vent', cols, rows, dx, dy, w, h, d].join(), () => {
    const a = (cols * dx) / 2,
      b = (rows * dy) / 2
    const s = new Shape().moveTo(-a, -b).lineTo(a, -b).lineTo(a, b).lineTo(-a, b).closePath()
    for (let i = 0; i < cols; i++)
      for (let j = 0; j < rows; j++) {
        const u = -a + dx * (i + 0.5),
          v = -b + dy * (j + 0.5),
          r = h / 2,
          t = (w - h) / 2
        const cut = new Path().moveTo(u - t, v + r).lineTo(u + t, v + r)
        cut.absarc(u + t, v, r, Math.PI / 2, -Math.PI / 2, true)
        cut.lineTo(u - t, v - r).absarc(u - t, v, r, -Math.PI / 2, Math.PI / 2, true)
        s.holes.push(cut.closePath())
      }
    return new ExtrudeGeometry(s, { depth: d, curveSegments: 2, bevelEnabled: false })
  })
  const item = mesh(p, m, g, x, y, z)
  item.name = p.name + 'Vent' + p.children.length
  return item
}
const porcelain = material('Insulator', 0x66392e, 0.43, 0.07)
const face = material('Pearl enamel', 0xb3c1c3, 0.38, 0.3, 13)
const darkTeal = material('Petrol blue', 0x12545c, 0.35, 0.32, 15)
const yellow = material('Amber', 0xffbf45, 0.35, 0.1)
const root = group(null, 'Switchboard')
function cable(p, m, r, ...pts) {
  const curve = new CubicBezierCurve3(...pts.map((v) => new Vector3(...v)))
  mesh(p, m, new TubeGeometry(curve, 28, r, 12, false), 0, 0, 0)
}
function lock(p, x, y, z) {
  pin(p, rim, x, y, z + 2, 14, 4)
  pin(p, silver, x, y, z + 5, 10, 4)
  pin(p, black, x, y, z + 7.5, 5, 1, 'z', 6)
  box(p, silver, x, y, z + 8.5, 5, 2, 1)
}
function pilot(p, x, y, z, m) {
  pin(p, black, x, y, z + 3, 14, 6)
  pin(p, silver, x, y, z + 7, 12, 3)
  pin(p, m, x, y, z + 9, 10, 4)
  pin(p, m, x, y, z + 11.4, 8, 1)
}
// Pressed louvres have a shaded lower reveal, even in a straight-on view.
function louvre(p, x, y, w) {
  box(p, skin, x, y - 1, front + 0.55, w - 5, 5, 1.1, 0.45)
  box(p, face, x, y + 1.3, front + 1.9, w, 4.2, 3.8, 1.2)
}
function meter() {
  const p = group(null, 'Meter')
  box(p, black, 0, 0, -35, 90, 90, 70, 3)
  box(p, rim, 0, 0, 6, 96, 96, 12, 3)
  box(p, black, 0, 2, 12.8, 88, 82, 2, 2)
  box(p, glass, 0, 8, 14, 78, 55, 2, 1)
  tag(p, 'LCD', 0, 8, 15.1, 75, 'screen')
  for (let j = 0; j < 4; j++) {
    const x = -30 + j * 20
    box(p, j === 3 ? darkTeal : skin, x, -30, 15, 17, 10, 4, 1.6)
    box(p, shell, x, -30, 17.2, 7, 1.1, 0.4)
  }
  for (const s of both) {
    box(p, silver, s * 47, 0, -14, 4, 37, 23, 1)
    box(p, silver, s * 50, 0, -3, 8, 37, 2, 0.7)
    bolt(p, 49 * s, 0, -14, 'x', s)
    for (const y of [-31, -26, 26, 31]) box(p, rim, 45.5 * s, y, -39, 1, 2, 46)
    const h = s === -1 ? 6 : 5
    box(p, darkTeal, 0, 29 * s, -78, 81, 18, 16, 1)
    for (let k = 0; k < h; k++) {
      const x = (k - (h - 1) / 2) * 13
      // Separate screw faces and wire entries on the top and bottom edges.
      sleeve(p, black, x, s * 38.75, -78, 1.5, 4.4, 3.1)
      pin(p, rim, x, s * 38.15, -78, 3, 0.3, 'y', 16)
      pin(p, black, x, 29 * s, -86.5, 5, 1)
      pin(p, silver, x, 29 * s, -87.5, 3.6, 1.2)
      box(p, rim, x, 29 * s, -88.3, 5, 0.85, 0.4)
    }
  }
  box(p, skin, 19, 0, -74, 40, 18, 8, 1)
  box(p, seal, 26, 0, -79, 16, 12, 2)
  for (const s of both) {
    box(p, silver, 26 + s * 8.5, 0, -80, 1, 14, 4)
    box(p, silver, 26, s * 6.5, -80, 16, 1, 4)
  }
  for (let j = 0; j < 8; j++) box(p, copper, 20.75 + 1.5 * j, -3, -80.4, 0.7, 4, 0.8)
  tag(p, 'M / 01', -21, 0, -70.1, 23, 'paper').rotation.y = Math.PI
  return finish(p)
}
const meterUnit = meter()
function fascia(p, spare, w, x) {
  // Four sheet edges around an actual 92 mm opening.
  const left = x - w / 2,
    right = x + w / 2,
    c = x - 106,
    y = meterY
  for (const s of both) {
    const a = s === -1 ? left : c + 46,
      b = s === -1 ? c - 46 : right
    box(p, shell, (a + b) / 2, y, 419, b - a, 514, 2)
    box(p, shell, c, y + s * 151.5, 419, 92, 211, 2)
    box(p, shell, x + s * (w / 2 - 1), y, 408, 2, 510, 20)
    box(p, shell, x, y + s * 256, 408, w, 2, 20)
    lock(p, x + s * (w / 2 - 35), y + 192, front)
  }

  for (let k = 0; k < 3; k++) {
    const u = x + 20 + 65 * k
    pilot(p, u, y + 22, front, [red, spare ? skin : led, yellow][k])
    tag(p, ['R', 'G', 'Y'][k], u, y - 12, 420.2, 40, 'paper')
  }
  tag(p, 'AC / 3', c, y + 81, 420.2, 108, 'paper')
  box(p, rim, x + 85, y - 65, 421, 150, 38, 2, 2)

  for (const s of both) for (let k = 0; k < 5; k++) louvre(p, x + s * 128, y - 172 + k * 10, 169)
}
function breaker(p, x, y, z) {
  // Recessed breaker fascia with a separate trip unit, push buttons and folding grip.
  box(p, skin, x, y, z + 4, 444, 324, 8, 8)
  box(p, black, x, y, z + 13, 412, 292, 22, 7)
  box(p, rim, x, y, z + 25, 389, 264, 10, 6)
  box(p, face, x - 116, y, z + 32, 110, 236, 6, 3)
  box(p, glass, x - 116, y + 56, z + 36, 87, 76, 3, 2)
  tag(p, 'LCD', x - 116, y + 56, z + 38, 83, 'screen')
  for (const dx of [-28, 0, 28])
    for (const dy of [-45, -82]) {
      pin(p, black, x - 116 + dx, y + dy, z + 36, 10, 4)
      box(p, shell, x - 116 + dx, y + dy, z + 38.2, 2, 8, 0.5)
    }
  for (const [dx, m, t] of [
    [-14, red, 'O'],
    [50, darkTeal, 'I'],
  ]) {
    box(p, m, x + dx, y + 55, z + 35, 52, 49, 12, 4)
    tag(p, t, x + dx, y + 55, z + 41.2, 31, 'key')
  }
  box(p, black, x + 20, y - 23, z + 33, 110, 34, 6, 2)
  tag(p, 'O  /  I', x + 20, y - 23, z + 36.2, 96, 'paper')
  box(p, silver, x + 20, y - 88, z + 32, 112, 4, 4)
  box(p, skin, x + 127, y, z + 37, 65, 224, 16, 5)
  for (const s of both) box(p, black, x + 127, y + s * 76, z + 50, 44, 23, 15, 4)
  box(p, black, x + 127, y, z + 59, 45, 165, 18, 6)
  for (let j = -6; j <= 6; j++) box(p, skin, x + 127, y + j * 9, z + 68, 32, 3, 2, 1)
  for (const s of both) for (const t of both) bolt(p, x + 206 * s, y + 145 * t, z + 8)
}
function handle(p, x, y, z) {
  pin(p, black, x, y, z + 4, 61, 8, 'z', 40)
  pin(p, skin, x, y, z + 11, 54, 7, 'z', 40)
  for (let k = -4; k <= 4; k++) {
    const a = (k * Math.PI) / 8
    box(p, k === 0 ? orange : shell, x + 47 * Math.sin(a), y + 47 * Math.cos(a), z + 15, 3, 8, 1).rotation.z =
      -a
  }
  pin(p, black, x, y, z + 22, 37, 18, 'z', 32)
  pin(p, rim, x, y, z + 36, 25, 18, 'z', 32)
  box(p, black, x, y, z + 54, 32, 106, 36, 7)
  box(p, orange, x, y + 35, z + 72, 20, 20, 2, 1)
  for (let j = -3; j <= 1; j++) box(p, rim, x, y + 10 * j, z + 72, 19, 4, 2, 1)
}
function drawer() {
  const p = group(null, 'Drawer')
  // The slide plane is 168 mm below the face centre.
  box(p, steel, 0, -164, 133, 510, 8, 518, 1.5)
  box(p, steel, 0, -16, -123, 510, 288, 6, 1)
  box(p, skin, 0, 0, 399, 576, 384, 14, 4)
  box(p, shell, 0, 0, 413, 590, 394, 14, 4)
  for (const s of both) {
    const x = 251 * s
    box(p, steel, x, -54, 136, 8, 212, 512, 2)
    box(p, steel, x, 54, 136, 18, 5, 512, 1)
    for (const y of [-121, -93]) box(p, rim, 258.5 * s, y, 120, 7, 9, 423, 1)
    for (const z of [-83, 340]) for (const y of [-138, 23]) bolt(p, s * 255, y, z, 'x', s)
    box(p, steel, x, 83, 374, 8, 53, 36, 1)
    box(p, steel, 235 * s, 83, 389, 24, 53, 6, 1)
    bolt(p, 235 * s, 83, 386, 'z', -1)
    box(p, rim, 250 * s, 0, 424, 40, 212, 8, 3)
    for (const y of [-80, 80]) {
      box(p, black, 250 * s, y, 450, 24, 23, 46, 5)
      bolt(p, 250 * s, y + 15 * Math.sign(y), 428)
    }
    box(p, black, 250 * s, 0, 478, 25, 181, 24, 7)
    for (let j = -6; j <= 6; j++) box(p, skin, 250 * s, 9 * j, 490, 15, 3, 1.6, 0.6)
    lock(p, 258 * s, 162, 420)
    lock(p, 258 * s, -162, 420)
  }
  handle(p, 76, 4, front)
  pilot(p, -157, 4, 420, red)
  tag(p, 'O  /  I', -125, -34, 420.2, 113, 'paper')
  box(p, rim, -122, 90, 421, 170, 45, 2, 2)
  tag(p, 'O', 76, 84, 420.2, 26, 'key')
  tag(p, 'I', 157, 4, 420.2, 26, 'key')
  for (let j = 0; j < 4; j++) for (const s of both) louvre(p, s * 106, -137 + j * 11, 159)
  // Open steel bucket, shaft coupler, control contact block and two covered pole banks.
  box(p, rim, 76, -141, 100, 216, 38, 305, 4)
  for (const t of both) for (const z of [-36, 236]) bolt(p, 76 + 99 * t, -122, z, 'y')
  for (const t of both) {
    for (const z of [-68, 346]) bolt(p, 221 * t, -158, z, 'y')
    box(p, steel, t * 221, -159, 139, 19, 2, 440, 0.8)
  }
  box(p, black, 76, -54, 110, 185, 136, 266, 5)
  box(p, skin, 76, 4, 176, 162, 104, 160, 4)
  for (const t of both) for (const z of [112, 238]) bolt(p, 76 + t * 62, 56, z, 'y')
  for (let j = 0; j < 6; j++) box(p, black, 76, 57, 129 + 13 * j, 81, 2, 6, 0.7)
  tag(p, '3P / MCC', 76, 56.25, 215, 83, 'paper').rotation.x = -Math.PI / 2
  pin(p, black, 76, 4, 263, 33, 14)
  box(p, silver, 76, 4, 331, 13, 13, 122, 1)
  pin(p, rim, 76, 4, 381, 23, 22)
  for (let j = 0; j < 3; j++) {
    const x = 24 + j * 52
    for (const k of [0, 1]) {
      const y = 80 - k * 148
      box(p, porcelain, x, y, -141, 40, 51, 30, 3)
      for (const s of both) box(p, copper, x + 6 * s, y, -166, 5, 28, 20, 1)
      const end = k === 0 ? 35 : -98
      const stop = k === 0 ? 12 : -23
      pin(p, rim, x, y, -114, 13, 12)
      pin(p, black, x, end, stop - 8, 13, 16)
      pin(p, silver, x, end, stop - 14, 13.5, 3)
      cable(p, k === 0 ? black : skin, 9, [x, y, -110], [x, y, -76], [x, end, -76], [x, end, stop - 15])
    }
    box(p, rim, x, 25, 46, 46, 62, 68, 3)
    bolt(p, x, 56, 46, 'y')
  }
  box(p, steel, -136, -149, 130, 150, 22, 48, 1)
  for (let j = 0; j < 9; j++) {
    const x = -201 + j * 16
    box(p, j === 1 ? darkTeal : face, x, -111, 130, 15, 54, 46, 1)
    for (const z of [118, 142]) {
      pin(p, black, x, -83, z, 5, 2, 'y')
      pin(p, silver, x, -81.6, z, 3.6, 0.8, 'y')
      box(p, rim, x, -81, z, 4.6, 0.4, 0.9)
    }
  }
  for (const [j, x] of [-157, -94].entries()) {
    pin(p, rim, x, 4, 372, 13, 40)
    const target = -201 + 32 * j
    pin(p, black, target, -104, 158, 6, 10)
    pin(p, skin, x, 4, 346, 7, 12)
    cable(p, j ? darkTeal : rim, 4, [x, 4, 341], [x, 4, 224], [target, -104, 225], [target, -104, 162])
  }
  box(p, black, -135, -14, -136, 117, 44, 20, 2)
  box(p, skin, -135, -14, -106, 117, 44, 28, 2)
  for (let j = 0; j < 6; j++) {
    const x = -169 + 15 * j
    const target = -169 + 16 * j
    pin(p, black, x, -12, -88, 5, 8)
    pin(p, black, target, -104, 103, 5, 8)
    cable(
      p,
      j % 2 === 0 ? skin : darkTeal,
      3,
      [x, -12, -85],
      [x, -12, 10],
      [target, -104, 20],
      [target, -104, 100],
    )
  }
  for (const s of both) for (const y of [-98, 95]) bolt(p, 225 * s, y, -126, 'z', -1)
  for (let j = 0; j < 10; j++) {
    const a = -180 + 10 * j
    pin(p, copper, a, -14, -146.5, 3.5, 1)
    pin(p, silver, a, -14, -152, 2, 10)
  }
  for (const s of both) {
    for (const v of [-29, 1]) bolt(p, -135 + 49 * s, v, -146, 'z', -1)
    box(p, skin, -135, -14 + 13 * s, -152, 79, 3, 12, 0.8)
  }
  return finish(p)
}
const bucket = drawer()
function rack(p, x, y) {
  // Stationary shelf, return flanges and recessed contact guard.
  box(p, steel, x, y - 173, 92, 534, 10, 584, 2)
  for (const s of both) {
    box(p, steel, x + s * 270, y - 162, 92, 6, 32, 584, 1)
    box(p, rim, x + s * 265, y - 147, 92, 5, 32, 584, 1)
    // Twin tracks capture the runners. The lower side bolts pass beneath them.
    box(p, steel, x + s * 268, y - 106, 135, 10, 50, 470, 1)
    for (const v of [-129, -85]) box(p, steel, x + s * 260.5, y + v, 135, 5, 4, 470, 0.8)
    box(p, skin, x + s * 260.5, y - 107, 135, 5, 16, 470, 1)
    for (const z of [-68, 57, 201, 336]) {
      pin(p, silver, x + s * 257.5, y - 107, z, 5, 1, 'x', 16)
      box(p, rim, x + s * 256.85, y - 107, z, 0.3, 1.1, 6)
    }
    for (const v of [-121, -93]) box(p, black, x + s * 260, y + v, -96, 6, 11, 8, 0.8)
    for (const z of [-170, 340]) bolt(p, x + s * 270, y - 146, z, 'y')
  }
  box(p, rim, x, y, -208, 534, 328, 16, 2)
  for (const s of both) {
    box(p, steel, x + s * 247, y - 83, -193, 28, 170, 14, 1)
    for (const v of [-133, -26]) bolt(p, x + s * 247, y + v, -186)
    for (const v of [-143, 139]) bolt(p, x + s * 205, y + v, -200)
  }
  tag(p, '3P', x + 76, y + 135, -199.8, 58, 'paper')
  tag(p, 'AUX', x - 135, y + 42, -199.8, 68, 'paper')
  for (const v of [80, -68])
    for (const dx of [24, 76, 128]) {
      box(p, black, x + dx, y + v, -194, 44, 55, 12, 2)
      box(p, copper, x + dx, y + v, -173, 7, 25, 30, 1)
      for (const s of both) box(p, porcelain, x + dx + 20 * s, y + v, -174, 5, 46, 28, 1)
    }
  box(p, skin, x - 135, y - 14, -180, 119, 44, 40, 2)
  for (let j = 0; j < 10; j++) {
    const a = x - 180 + 10 * j
    sleeve(p, black, a, y - 14, -154, 12, 4.4, 3.25, 'z')
    sleeve(p, copper, a, y - 14, -155, 10, 3.25, 2.15, 'z')
  }
}
function entry(p, x) {
  // Blanked gland plate, removable cover caps and corner fixings.
  box(p, seal, x, 2181, portZ, 272, 2, 260, 1)
  box(p, steel, x, 2184, portZ, 266, 4, 254, 1)
  for (const s of both)
    for (const t of both) {
      bolt(p, x + s * 119, 2186, portZ + t * 112, 'y')
      pin(p, black, x + s * 51, 2190, portZ + t * 49, 39, 8, 'y', 8)
      pin(p, steel, x + s * 51, 2196, portZ + t * 49, 33, 4, 'y', 32)
      pin(p, rim, x + s * 51, 2199, portZ + t * 49, 27, 2, 'y', 32)
    }
}
function serviceDoor(parent, p, i) {
  const { pivot, sign, length, bottom, top } = leaf(i)
  const y = (top + bottom) / 2,
    h = top - bottom
  const d = group(parent, cabinets[i].id + 'Door', pivot, y, front + 3)
  // Dark perimeter seal behind the folded leaf, clear of the hinge knuckles.
  for (const side of both) {
    box(p, rim, pivot - (sign * length) / 2 + side * (length / 2 - 7), y, 389, 25, h - 6, 8, 1)
    box(p, rim, pivot - (sign * length) / 2, y + side * (h / 2 - 6), 389, length - 40, 11, 8, 1)
  }
  // Full-height returns tie the two seal strips to the compartment side walls.
  if (hasDrawers(i)) {
    for (const a of [pivot, pivot - length]) box(p, skin, a, y, 346, 16, h - 6, 78, 1)
  } else {
    for (const side of both) box(p, skin, side * (cabinets[i].width / 2 - 27), y, 380, 22, h - 14, 10, 1)
  }
  const u = (-sign * length) / 2
  box(d, hasDrawers(i) ? face : shell, u, 0, -9, length - 18, h - 6, 12, 3)
  for (const s of both) {
    box(d, rim, u + s * (length / 2 - 18), 0, -22, 8, h - 28, 14, 1)
    box(d, rim, u, s * (h / 2 - 14), -22, length - 39, 9, 14, 1)
  }
  for (const v of h > 800 ? [-660, 0, 660] : [-196, 196]) {
    pin(p, silver, pivot, y + v, 423, 4, 106, 'y')
    for (const s of both) {
      sleeve(p, skin, pivot, y + v + s * 35, 423)
      box(p, skin, pivot, y + v + s * 35, 403, 15, 30, 32, 2)
      box(p, rim, pivot, y + v + s * 35, 377, 16, 30, 20, 2)
      pin(p, silver, pivot, y + v + s * 52.5, 423, 6, 2, 'y')
    }
    sleeve(d, silver, 0, v, 0)
    box(d, skin, -sign * 12, v, -4, 15, 30, 8, 1)
    bolt(d, -sign * 25, v, -3)
    if (v !== 0) {
      const a = -sign * (length - 43)
      lock(d, a, v, -3)
      pin(d, silver, a, v, -18.5, 11, 7, 'z', 6)
      box(d, skin, a + sign * 7, v, -23.5, 32, 14, 3, 1)
      pin(d, silver, a, v, -27, 6, 4, 'z', 6)
    }
  }
  const pull = -sign * (length - 54)
  box(d, rim, pull, 0, 1, 36, 193, 8, 3)
  for (const s of both) box(d, black, pull, 65 * s, 15, 20, 22, 30, 4)
  box(d, skin, pull, 0, 28, 22, 157, 16, 5)
  for (const s of both) {
    bolt(d, pull, s * 65, -15, 'z', -1)
    const a = u + s * (length / 2 - 85)
    box(d, steel, a, 0, -16, 24, h - 115, 2, 0.8)
    box(d, rim, a, 0, -22, 12, h - 180, 10, 1.5)
    for (const t of both) bolt(d, a, t * (h / 2 - 73), -17, 'z', -1)
  }
  pin(d, silver, pull, -83, 6, 8, 4)
  box(d, black, pull, -83, 8.3, 2, 9, 1)
  tag(d, hasDrawers(i) ? 'CABLE' : 'SERVICE', u, h / 2 - 120, -2.8, 125, 'paper')
  if (!hasDrawers(i)) {
    for (let k = 0; k < 6; k++) {
      box(d, face, u, -116 + 14 * k, -1, 234, 9, 4, 1)
      box(d, rim, u, -119 + 14 * k, 1.2, 228, 2, 1)
    }
  }
  finish(d)
}
function cableLugs(p, u) {
  for (let k = 0; k < 3; k++) {
    const a = u + 51 * (k - 1)
    pin(p, black, a, 1893, 175, 21, 36, 'y', 8)
    pin(p, steel, a, 1870, 175, 17, 11, 'y')
    cable(p, rim, 13, [a, 1866, 175], [a, 1350, 175], [a, 1370, 175], [a, 988, 175])
    for (const y of [1772, 1375, 1100]) {
      box(p, steel, a, y, 151, 43, 30, 22, 2)
      box(p, black, a, y, 193.5, 48, 30, 11, 2)
      for (const side of both) box(p, black, a + 18 * side, y, 175, 10, 30, 26, 1)
      for (const s of both) bolt(p, a + 17 * s, y, 199)
    }
    box(p, black, a, 980, 175, 35, 34, 35, 3)
    box(p, copper, a, 908, 175, 34, 112, 8, 2)
    bolt(p, a, 925, 179)
    bolt(p, a, 876, 179)
    pin(p, porcelain, a, 903, 98, 20, 130)
    box(p, silver, a, 903, 167, 33, 70, 8, 2)
    for (const z of [57, 78, 99, 120]) pin(p, porcelain, a, 903, z, 24, 6)
    tag(p, 'L' + (k + 1), a, 949, 179.15, 32, 'paper')
    pin(p, rim, a, 1004, 175, 15, 14, 'y')
  }
}
function cableBay(p, i, x, w) {
  // Independent cable space. The rear bulkhead screens the common bus zone.
  box(p, steel, x, 1110, 27, w, 1720, 12, 2)
  for (const y of [281, 1918]) {
    box(p, steel, x, y, 177, w, 15, 288, 1)
    for (const t of both) bolt(p, x + t * (w / 2 - 24), y, 321)
  }
  for (const side of both) {
    box(p, skin, x + side * (w / 2 + 5), 1110, 164, 10, 1720, 286, 1)
  }
  // A return and cross-member carry the cable chamber to the internal divider.
  box(p, skin, x, 1954, 170, w, 32, 297, 2)
  box(p, skin, x, 1932, 175, w - 36, 14, 134, 2)
  repeat(p, 'CableLugs', 0, (lugs) => cableLugs(lugs, 0), x + 17)

  for (const y of [1772, 1375, 1100]) {
    box(p, steel, x, y, 133, w - 8, 36, 14, 1)
    for (const s of both) {
      box(p, steel, x + s * (w / 2 - 12), y, 79, 16, 36, 94, 2)
      bolt(p, x + s * (w / 2 - 16), y, 140)
    }
  }
  box(p, skin, x, 716, 55, w - 26, 76, 44, 3)
  for (let k = -4; k <= 4; k++) {
    const a = x + k * 22
    box(p, k % 3 === 0 ? darkTeal : face, a, 716, 96, 21, 60, 38, 2)
    for (const t of both) pin(p, black, a, 716 + t * 16, 116, 6, 2)
  }
  box(p, skin, x, 448, 92, 142, 183, 118, 4)
  for (const t of both) bolt(p, x + t * 46, 510, 151)
  for (const [j, offset] of [-44, 0].entries()) {
    const a = x + offset,
      b = x - 24 + j * 48
    pin(p, rim, a, 680, 96, 8, 12, 'y')
    pin(p, black, b, 546.5, 112, 11, 14, 'y', 8)
    pin(p, silver, b, 556, 112, 8, 5, 'y')
    cable(p, j ? darkTeal : black, 5, [a, 675, 96], [a, 628, 96], [b, 605, 112], [b, 558, 112])
  }
  tag(p, circuit(i, 1), x, 428, 151.2, 105)
}
function enclosure(p, w) {
  const v = w / 2
  // Plinth sits on two rubber runners. A recessed sole leaves the front flanges clear.
  box(p, skin, 0, 60, 0, w, 96, 962, 4)
  box(p, rim, 0, 9, 0, w - 172, 6, 897, 2)
  for (const z of [-362, 362]) {
    box(p, black, 0, 5, z, w - 172, 2, 42, 1)
    for (const t of both) bolt(p, t * (v - 108), 6, z + 48, 'y', -1)
  }
  for (const s of both) {
    box(p, seal, s * (v - 46), 6, 0, 78, 12, 968, 2)
    box(p, rim, 0, 56, s * 488, w - 12, 86, 14, 2)
    for (const t of both) {
      bolt(p, t * (v - 42), 56, s * 495, 'z', s)
      box(p, black, t * (v - 118), 54, s * 497.5, 91, 39, 5, 1)
    }
  }
  box(p, rim, 0, 114, -40, w - 4, 12, 904, 2)
  box(p, rim, 0, 2166, -40, w - 4, 28, 904, 3)
  for (const s of both) {
    for (const z of [-457, 350]) {
      box(p, skin, s * (v - 17), 1136, z, 20, 2032, 40, 2)
    }
    box(p, face, s * (v - 6), 1136, -46, 9, 2032, 886, 2)
    for (const y of [187, 2088]) {
      box(p, skin, s * (v - 1.2), y, -45, 1, 28, 184, 0.45)
      box(p, rim, s * (v - 0.6), y, -45, 0.6, 16, 166, 0.22)
    }
    for (const z of [-331, 241]) box(p, shell, s * (v - 1), 1130, z, 1, 1610, 14, 0.41)
    for (const z of [-448, 335])
      for (const y of [182, 832, 1440, 2094]) {
        box(p, rim, s * (v - 1.4), y, z, 2, 10, 10, 1)
      }
    for (const y of [180, 840, 1450, 2104]) box(p, steel, s * (v - 18), y, -54, 18, 25, 777, 1)
  }
  for (const y of [623, 1639]) {
    box(p, skin, 0, y, -479, w - 26, 1015, 10, 2)
    box(p, face, 0, y, -489, w - 36, 1008, 10, 3)
    for (const s of both) {
      for (const dy of [-459, 0, 459]) bolt(p, s * (v - 51), y + dy, -494, 'z', -1)
      box(p, shell, s * (v - 103), y, -495, 19, 824, 2, 1)
    }
    for (const t of both)
      for (let k = 0; k < 7; k++) {
        const h = y + 302 * t + k * 16
        box(p, shell, 0, h, -496, 324, 11, 4, 2)
        box(p, rim, 0, h - 4, -498, 314, 3, 1, 0.4)
      }
  }
  for (const z of [-414, 332]) for (const t of both) bolt(p, t * (v - 38), 2180, z, 'y')
  for (const z of [-342, 187]) {
    box(p, skin, 0, 2181, z, w - 34, 2, 13, 0.8)
  }
  for (const y of [185, 2061]) {
    box(p, skin, 0, y, 374, w - 22, y === 185 ? 130 : 182, 36, 1)
    for (const x of [-1, 1]) box(p, face, x * (v - 51), y, 405, 80, y === 185 ? 124 : 174, 26, 2)
  }
  box(p, rim, 0, 185, 403, w - 185, 121, 22, 1)
  vent(p, face, 0, 185, 414, 9, 7, (w - 184) / 9, 17, (w - 184) / 9 - 9, 9, 4)
  box(p, darkTeal, 0, 2061, 405, w - 182, 174, 26, 2)
  box(p, orange, 0, 1978, 419, w - 186, 6, 2)

  for (const s of both) for (const y of [185, 2061]) bolt(p, s * (v - 51), y, 418)
}
function lineBay(p, i) {
  const w = cabinets[i].width
  box(p, steel, 0, 550, -114, w - 65, 594, 10, 2)
  for (const y of [267, 831]) box(p, skin, 0, y, 133, w - 55, 24, 489, 1)
  for (const s of both) box(p, rim, s * (w / 2 - 33), 550, 134, 27, 545, 482, 1)
  if (i === 4) {
    for (const y of [423, 622]) {
      box(p, steel, 0, y, -92, w - 105, 48, 34, 1)
      for (const t of both) bolt(p, t * 211, y, -75)
      for (let k = -4; k <= 4; k++) {
        const x = 42 * k
        box(p, face, x, y, -42, 40, 71, 66, 3)
        box(p, rim, x, y, -8, 23, 14, 2, 1)
        for (const t of both) pin(p, silver, x, y + t * 21, -8, 6, 3)
      }
    }
    return
  }
  for (let k = -1; k <= 1; k++) {
    const x = k * 137
    for (const y of [365, 678]) {
      pin(p, porcelain, x, y, -42, 40, 134)
      for (let j = 0; j < 4; j++) pin(p, porcelain, x, y, -87 + j * 24, 46, 10)
      box(p, silver, x, y, 34, 92, 68, 18, 3)
    }
    box(p, copper, x, 558, 49, 68, 518, 12, 2)
    box(p, rim, x, 810, 49, 98, 18, 42, 3)
    box(p, black, x, 794, 49, 80, 14, 26, 2)
    for (const y of [365, 678]) for (const dy of [-16, 16]) bolt(p, x, y + dy, 55)
    for (let j = 0; j < 2; j++) {
      const u = x + (j - 0.5) * 34
      cable(p, black, 13, [u, 444, 85], [u, 352, 85], [u, 355, 247], [u, 279, 247])
      box(p, copper, u, 471, 64, 29, 78, 18, 2)
      pin(p, rim, u, 440, 84, 15, 36, 'y')
      bolt(p, u, 490, 73)
      pin(p, black, u, 293, 247, 16, 28, 'y', 8)
    }
    tag(p, 'L' + (k + 2), x, 748, 55.2, 61, 'paper')
  }
}
// Share fixed assemblies between sections without baking any cabinet offsets.
const common = new Map()
function repeat(parent, name, key, build, x = 0) {
  const id = name + key
  if (!common.has(id)) {
    const unit = group(null, name)
    build(unit)
    common.set(id, finish(unit))
  }
  const copy = common.get(id).clone()
  copy.position.x = x
  copy.name = parent.name + name
  parent.add(copy)
  return copy
}
const chassis = new Map()
const deck = group(null, 'Cradle')
rack(deck, 0, 0)
finish(deck)
for (const [i, c] of cabinets.entries()) {
  const id = c.id,
    w = c.width,
    x = bay(i)
  const unit = group(root, id, center(i))
  const body = group(unit, id + 'Frame')

  repeat(body, 'Shell', w, (b) => enclosure(b, w))
  repeat(body, 'Gland', 0, (b) => entry(b, 0), c.port - center(i))
  const panelWidth = hasDrawers(i) ? 590 : w - 32
  repeat(body, 'Fascia', panelWidth, (b) => fascia(b, i === 4, panelWidth, 0), x)
  const m = meterUnit.clone()
  m.name = id + 'Meter'
  m.position.set(x - 106, meterY, front)
  body.add(m)
  tag(body, c.code, x + 85, meterY - 65, 422.2, 144)
  tag(body, id.slice(0, 2) + '-' + id.slice(2), 0, 2065, 418.2, 267)
  if (hasDrawers(i)) {
    const u = 600 - w / 2
    box(body, skin, u, 1110, 86, 14, 1720, 600, 2)
    box(body, skin, u + 12, 1110, 163, 10, 1720, 288, 1)
    box(body, skin, x, 1450, 85, 568, 6, 600, 1)
    for (const t of both) box(body, skin, x + 275 * t, 1700, 387, 29, 506, 22, 2)
    box(body, skin, x, 1934, 381, 538, 32, 34, 2)
    for (const s of both) box(body, rim, x + 282 * s, 850, 84, 18, 1200, 600, 1)
    box(body, skin, x, 850, -224, 544, 1200, 16, 1)

    for (const [j, y] of tiers.entries()) {
      const frame = deck.clone()
      frame.position.set(x, y, 0)
      frame.name = id + 'Tray' + j
      unit.add(frame)
      const d = bucket.clone()
      d.name = id + 'Drawer' + j
      d.position.set(x, y, 0)
      const lens = group(d, id + 'Lamp' + j)
      pilot(lens, -94, 4, 420, j === 1 ? led : skin)
      finish(lens)
      tag(d, circuit(i, j), -122, 90, 422.2, 160)
      unit.add(d)
    }
    cableBay(body, i, 300, w - 644)
  } else {
    for (const t of both) box(body, skin, t * (w / 2 - 37), 1402, 383, 39, 1108, 30, 2)
    box(body, shell, 0, 1150, 405, w - 32, 594, 30, 4)
    if (i < 2) repeat(body, 'Breaker', 0, (b) => breaker(b, 0, 1150, 420))
    else
      for (const y of [989, 1150, 1311]) {
        box(body, face, 0, y, 422, w - 98, 152, 4, 2)
        for (const s of both) bolt(body, s * 217, y, 424)
        tag(body, 'SPARE', 0, y, 424.2, 104, 'paper')
      }
    for (const s of both) for (const t of both) lock(body, s * (w / 2 - 59), 1150 + 235 * t, 420)
    repeat(body, 'Lower', w, (b) => lineBay(b, i))
  }
  serviceDoor(unit, body, i)
  finish(body)
  chassis.set(id, unit)
}
const metric = new Set()
root.traverse((o) => {
  o.position.multiplyScalar(0.001)
  if (o.isMesh && !metric.has(o.geometry)) {
    metric.add(o.geometry)
    o.geometry.scale(0.001, 0.001, 0.001)
  }
})
function clip(i) {
  const id = cabinets[i].id
  const open = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), radians(i, swing)).toArray()
  const tracks = [
    new QuaternionKeyframeTrack(
      id + 'Door.quaternion',
      [0, 1, 2, 3],
      [0, 0, 0, 1, ...open, ...open, 0, 0, 0, 1],
    ),
  ]
  if (hasDrawers(i)) {
    const d = chassis.get(id).getObjectByName(id + 'Drawer1')
    const v = d.position.toArray(),
      end = [v[0], v[1], stroke / 1000]
    tracks.push(new VectorKeyframeTrack(id + 'Drawer1.position', [0, 1, 2, 3], [...v, ...end, ...end, ...v]))
  }
  return new AnimationClip('Inspect' + id, 3, tracks)
}
const save = (p, name, clips = []) => saveMetalwork(p, name, import.meta.url, maps, clips)
await save(root, 'switchboard', [clip(2)])
for (const [id, node, i] of [
  ['incomer', 'LV01', 0],
  ['feeder', 'LV03', 2],
  ['drawer', 'LV03Drawer1'],
  ['meter', 'LV03Meter'],
]) {
  const part = root.getObjectByName(node).clone()
  part.position.set(0, 0, 0)
  await save(part, id, i === undefined ? [] : [clip(i)])
}

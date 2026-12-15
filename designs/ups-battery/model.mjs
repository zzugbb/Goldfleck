import {
  AnimationClip,
  BoxGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Shape,
  Path,
  PlaneGeometry,
  TubeGeometry,
  CatmullRomCurve3,
  Vector3,
  Mesh,
  MeshStandardMaterial,
  InstancedMesh,
  Group,
  QuaternionKeyframeTrack,
  Quaternion,
  VectorKeyframeTrack,
  Matrix4,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { saveMetalwork } from '../../scripts/metalwork-glb.mjs'
import { png } from '../../scripts/glb-surfaces.mjs'
import { badge } from '../roof-ac/plates.mjs'
import { rng } from '../greenbelt/geometry.mjs'
import { width, height, levels, base, slot, pivot, grip, angle, travel, rowCount } from './layout.ts'

// Work in millimetres. Bake units into vertices and transforms before exporting.
const maps = {},
  random = rng(113),
  both = [-1, 1],
  cache = new Map()
function material(name, color, roughness = 0.42, metalness = 0.35, grain = 0) {
  if (grain) maps[name] = [png(128, 128, 1, () => [255 - Math.floor(random() * grain)]), name + ' coating']
  return new MeshStandardMaterial({ name, color, roughness, metalness })
}
const skin = material('Basalt enamel', 0x394453, 0.39, 0.43, 22),
  rim = material('Blue black', 0x212c37, 0.4, 0.44, 14),
  black = material('Polyamide', 0x121b22, 0.6, 0.03),
  seal = material('Rubber', 0x090f14, 0.83, 0),
  steel = material('Galvanized', 0xb3c0c7, 0.45, 0.58),
  silver = material('Nickel', 0xd4dbdc, 0.26, 0.77),
  shell = material('Mist powder coat', 0xd2d8d8, 0.38, 0.35, 23),
  orange = material('Safety orange', 0xff691a, 0.36, 0.19),
  red = material('DC positive', 0xc63321, 0.44, 0.11),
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
function sleeve(p, m, x, y, z, len = 33) {
  const geo = cached('sleeve' + len, () => {
    const shape = new Shape(),
      hole = new Path()
    for (const [path, r] of [
      [shape, 8],
      [hole, 4.1],
    ]) {
      for (let i = 0; i < 24; i++) {
        const a = (i * Math.PI) / 12
        path[i ? 'lineTo' : 'moveTo'](r * Math.cos(a), r * Math.sin(a))
      }
      path.closePath()
    }
    shape.holes.push(hole)
    return new ExtrudeGeometry(shape, { depth: len, curveSegments: 12, bevelEnabled: false })
      .translate(0, 0, -len / 2)
      .rotateX(-Math.PI / 2)
  })
  mesh(p, m, geo, x, y, z)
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
  const offset = cap.position
    .clone()
    .add(new Vector3(0, 0, sign * 0.5).applyAxisAngle(new Vector3(0, 1, 0), axis === 'x' ? Math.PI / 2 : 0))
  if (axis === 'y') offset.set(x, y + sign * 0.5, z)
  pin(p, rim, ...offset.toArray(), 6.2, 1, axis, 16)
}
function wire(p, m, r, points) {
  const curve = new CatmullRomCurve3(points.map((v) => new Vector3(...v)))
  mesh(p, m, new TubeGeometry(curve, 32, r, 12, false), 0, 0, 0)
}
function tag(p, text, x, y, z, w) {
  const m = cached('ink' + text, () => {
    maps[text] = badge(text)
    return material(text, 0xffffff, 0.55, 0.05)
  })
  const g = cached('label' + w, () => {
    const g = new PlaneGeometry(w, (w * 30) / 112),
      uv = g.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i))
    return g
  })
  return mesh(p, m, g, x, y, z)
}
// Batch within each separately selectable assembly. Clones retain shared meshes.
function finish(p) {
  const batches = new Map()
  for (const o of [...p.children]) {
    if (!o.isMesh || o.name) continue
    o.updateMatrix()
    const list = batches.get(o.material) ?? []
    list.push((o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(o.matrix))
    batches.set(o.material, list)
    p.remove(o)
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
const root = group(null, 'BatteryCabinet'),
  frame = group(root, 'Frame'),
  rear = group(root, 'RearPanel')
const sidePanels = group(root, 'SidePanels'),
  deck = group(root, 'Management'),
  leaf = group(root, 'Door', pivot[0], 0, pivot[1])
// Leave the lid and feet as the reference planes. Panels are recessed into the corner posts.
box(frame, rim, 0, 82, -25, width, 54, 764, 4)
box(frame, skin, 0, 82, 362, 590, 52, 10, 2)
vent(frame, rim, 0, 82, 367, 13, 3, 40, 14, 33, 7, 2)
box(frame, skin, 0, height - 15, -25, width, 14, 770, 4)
box(frame, black, 0, 112, -25, 590, 6, 754)
for (const sign of both) {
  const x = sign * 269
  for (const z of [-374, 323]) {
    box(frame, rim, x, 120, z, 54, 10, 54, 2)
    box(frame, rim, x, 1076.5, z, 52, 1903, 52, 2)
    pin(frame, seal, x, 4, z, 25, 8, 'y')
    pin(frame, silver, x, 12, z, 24, 8, 'y')
    pin(frame, steel, x, 35.5, z, 10, 39, 'y')
    for (const y of [22, 49.5]) pin(frame, silver, x, y, z, 17, 11, 'y', 6)
    for (let j = 0; j < 7; j++) pin(frame, silver, x, 29 + 2.2 * j, z, 10.8, 0.9, 'y')
    for (const dx of [-18, 18]) for (const dz of [-18, 18]) bolt(frame, x + dx, 55, z + dz, 'y', -1)
  }
  box(frame, black, sign * 267, 1072, 353, 56, 1912, 8, 1)
  for (const y of [172, 565, 1040, 1515, 1960]) bolt(frame, sign * 265, y, 357)
  for (const y of [448, 1404]) {
    box(sidePanels, black, sign * 290, y + 145, -25, 8, 955, 650, 2)
    box(sidePanels, skin, sign * 294, y + 145, -25, 10, 950, 644, 3)
    for (const z of [-320, 270])
      for (const dy of [-395, 395]) bolt(sidePanels, sign * 286, y + 145 + dy, z, 'x', -sign)
    for (const z of [-240, 190]) {
      box(sidePanels, rim, sign * 299.4, y + 524, z, 1, 37, 82, 1)
      box(sidePanels, black, sign * 299.87, y + 528, z, 0.26, 19, 68, 0.6)
    }
  }
}
box(frame, skin, 0, 2046, 153, 594, 8, 394, 3)
box(frame, skin, 0, 2021, 0, 470, 14, 502, 2)
box(frame, rim, 0, 2018, 354, 478, 20, 12, 2)
box(frame, rim, 0, 120, 352, 478, 10, 10, 1)
for (const s of both)
  for (const z of [252, -312]) {
    box(frame, steel, s * 266, 2026, z, 38, 4, 38, 1)
    for (const x of [253, 279]) bolt(frame, s * x, 2024, z, 'y', -1)
  }
for (const y of [579, 1535]) {
  for (const sign of both) box(rear, skin, sign * 257, y + 14, -410.75, 54, 950, 19.5, 2)
  box(rear, skin, 0, y + 14, -412.25, 460, 460, 16.5, 1)
  for (const sign of both) box(rear, skin, 0, y + 14 + sign * 432.5, -412.25, 460, 85, 16.5, 1)
  for (const x of [-261, 261]) for (const off of [-445, 0, 445]) bolt(rear, x, y + off + 14, -420.5, 'z', -1)
  for (const off of [-310, 310]) {
    vent(rear, rim, 0, y + 14 + off, -417, 10, 10, 46, 16, 38, 10, 2)
    for (let j = 0; j < 9; j++) box(rear, rim, 0, y + off - 54 + 17 * j, -421, 462, 11, 8, 1.5)
  }
}
for (const x of [-126, 126]) {
  box(frame, rim, x, 2045, -198, 226, 6, 278, 1)
  box(frame, black, x, 2048.5, -198, 196, 1, 246)
  for (let i = 0; i < 4; i++)
    for (const s of both) {
      const z = -279 + 54 * i
      pin(frame, skin, x + 46 * s, 2049.35, z, 22, 0.7, 'y')
      pin(frame, rim, x + 46 * s, 2049.85, z, 18, 0.3, 'y')
    }
}
// The knuckles alternate along a single fixed axis. Coordinates below are relative to the pin.
for (const y of [236, 1025, 1814]) {
  const x = pivot[0],
    z = pivot[1]
  pin(frame, silver, x, y, z, 3.8, 112, 'y')
  for (const s of both) {
    sleeve(frame, rim, x, y + 35 * s, z)
    pin(frame, silver, x, y + 53 * s, z, 7, 3, 'y')
    box(frame, skin, x, y + 35 * s, z - 24, 14, 30, 34, 2)
    bolt(frame, x - 7, y + 35 * s, z - 23, 'x', -1)
    sleeve(frame, silver, x, y + 17.5 * s, z, 1.8)
  }
  sleeve(leaf, skin, 0, y, 0)
  box(leaf, skin, 11, y, -4, 12, 30, 8, 2)
  for (const dy of [-9, 9]) bolt(leaf, 25, y + dy, -2)
}
for (const x of [38, 546]) {
  box(leaf, skin, x, 1070, -17.5, 50, 1900, 31, 3)
  box(leaf, black, x, 1070, -33, 46, 1870, 2, 1)
  for (const y of [151, 603, 1050, 1497, 1989]) bolt(leaf, x, y, -34, 'z', -1)
}
// Six banks of ventilation, with solid transverse ribs at each break.
for (let i = 0; i < 6; i++) {
  const y = 165 + i * 255
  box(leaf, skin, 292, y - 15, -17.5, 458, 30, 31, 2)
  vent(leaf, rim, 292, y + 112.5, -10, 11, 15, 458 / 11, 15, 34, 9, 3)
}
box(leaf, skin, 292, 127.5, -17.5, 458, 15, 31, 2)
box(leaf, skin, 292, 1699.5, -17.5, 458, 69, 31, 2)
box(leaf, skin, 292, 1902, -17.5, 458, 56, 31, 2)
for (const x of [104, 480]) box(leaf, skin, x, 1804, -17.5, 82, 140, 31, 2)
box(leaf, skin, 292, 1975, -17.5, 458, 90, 31, 2)

vent(leaf, skin, 292, 1804, -10, 7, 10, 42, 14, 35, 8, 2)
tag(leaf, 'DC / LI', 170, 1976, -1.7, 162)
box(leaf, orange, 292, 1930, -1, 458, 6, 2)
box(leaf, black, 535, 1070, 2, 39, 224, 8, 3)
for (const y of [994, 1146]) box(leaf, rim, 535, y, 14, 22, 26, 18, 4)
box(leaf, skin, 535, 1070, 21, 22, 176, 12, 4)
pin(leaf, silver, 535, 974, 8, 8, 4)
box(leaf, black, 535, 974, 10.2, 2, 9, 0.5)
box(leaf, rim, 535, 1070, -34, 31, 99, 6, 2)
box(leaf, silver, 550, 1070, -37, 42, 19, 3, 1)
// Shelf and blind-mate landing block. The guide lips sit outside the 436 mm chassis.
const tray = group(null, 'Carrier')
for (const s of both) {
  box(tray, steel, s * 233, -7, -12, 18, 30, 650, 1.3)
  box(tray, steel, s * 210, -4, -12, 28, 8, 650, 1)
  box(tray, rim, s * 233, -8, -338, 18, 20, 4, 1)
  box(tray, rim, s * 237, 0, 316, 12, 37, 6, 1)
  bolt(tray, s * 237, 0, 319)
  for (const z of [-326, 306]) {
    box(tray, steel, s * 242.5, -8, z, 1, 28, 20)
    bolt(tray, s * 224, -15, z, 'x', -s)
  }
}
box(tray, rim, 0, 65, -344, 486, 112, 12, 3)
for (const s of both) {
  box(tray, steel, 232 * s, 33, -325, 19, 50, 26, 2)
  for (const y of [32, 100]) bolt(tray, 210 * s, y, -338)
  for (const y of [36, 94]) bolt(tray, 73 * s, y, -338)
  box(tray, black, 82 * s, 65, -356, 80, 82, 12, 2)
}
for (const x of [-154, 154, 0]) {
  const power = x !== 0
  box(tray, black, x, 65, -333.5, 60, 56, 9, 3)
  if (power) pin(tray, copper, x, 65, -328.5, 9, 1)
  else for (let i = -2; i <= 2; i++) for (const y of [60, 70]) pin(tray, copper, i * 5, y, -328.5, 1.9, 1)
  for (const s of both) {
    box(tray, power ? orange : skin, x + s * 21, 65, -322.5, 7, 44, 13, 1)
    box(tray, power ? orange : skin, x, 65 + s * 19, -322.5, 36, 6, 13, 1)
  }
}
finish(tray)
const cell = group(null, 'Module')
// Folded case, cover joint, captive screws and side pressings.
box(cell, steel, 0, 65, -11, 436, 130, 598, 3)
box(cell, rim, 0, 130.5, -11, 433, 1, 594)
box(cell, shell, 0, 132.5, -11, 436, 3, 598, 1)
for (const s of both) {
  for (const z of [-281, -75, 125, 259]) bolt(cell, 199 * s, 134, z, 'y')
  for (const y of [28, 100]) box(cell, shell, 219 * s, y, -17, 2, 13, 452, 1)
  box(cell, rim, s * 154, 65, -312, 47, 45, 4, 2)
  box(cell, black, s * 154, 65, -320, 31, 29, 12, 2)
  pin(cell, copper, s * 154, 65, -327, 8, 2)
}
box(cell, black, 0, 65, -318, 30, 29, 16, 2)
for (let i = -2; i <= 2; i++) for (const y of [60, 70]) pin(cell, copper, i * 5, y, -327, 1.45, 2)
box(cell, rim, 0, 67, 289, 434, 130, 2)
box(cell, shell, 0, 67, 296, 442, 130, 12, 3)
for (const s of both) {
  for (let j = 0; j < 3; j++) box(cell, rim, s * 120, 134.6, -212 + 148 * j, 8, 1.2, 100, 0.5)
  for (const z of [-273, 251]) for (const y of [24, 106]) bolt(cell, 218 * s, y, z, 'x', s)
}
for (const s of both) {
  const x = s * 191
  box(cell, rim, x, 66, 304, 48, 121, 5, 2)
  for (const y of [24, 108]) {
    box(cell, orange, x, y, 321, 22, 20, 31, 4)
    bolt(cell, x + 16 * s, y, 306.5)
  }
  box(cell, orange, x, 66, grip - 12, 22, 103, 21, 6)
  box(cell, black, x, 66, grip - 11.5, 23, 54, 22, 5)
  for (let j = -3; j <= 3; j++) box(cell, rim, x, 66 + 6 * j, grip - 0.4, 14, 2, 0.8, 0.31)
}
box(cell, black, 0, 43, 303, 299, 52, 2, 1)
vent(cell, shell, 0, 43, 304, 9, 5, 33, 10, 27, 5, 2)
tag(cell, 'LI / DC', -94, 99, 302.25, 100)
for (const [i, m] of [led, black, black].entries()) {
  pin(cell, rim, 94 + 19 * i, 100, 303, 6, 2)
  pin(cell, m, 94 + 19 * i, 100, 305, 4, 2)
}

tag(cell, 'LI / ION', 0, 134.25, 160, 121).rotation.x = -Math.PI / 2
finish(cell)
for (let i = 0; i < levels; i++) {
  const add = (o) => {
    const c = o.clone()
    c.position.y = base(i)
    c.name += slot(i)
    root.add(c)
  }
  add(cell)
  add(tray)
  tag(frame, slot(i), 264, base(i) + 65, 357.2, 48)
}
// Upper power and monitoring cassette with two protected outlets and a signal line.
box(deck, rim, 0, 75, -20, 480, 150, 610, 3)
box(deck, shell, 0, 75, 290, 486, 149, 10, 2)
for (const s of both) for (const y of [18, 132]) bolt(deck, 228 * s, y, 295)
box(deck, black, -92, 75, 299, 182, 112, 8, 4)
for (const y of [46, 75, 104]) {
  pin(deck, rim, -202, y, 296.5, 8, 3)
  pin(deck, y === 104 ? led : black, -202, y, 299, 5, 2)
}
for (const s of both) {
  for (const z of [-238, 205]) bolt(deck, 211 * s, 330, z, 'y')
  for (const y of [40, 110]) for (const z of [-236, -154, 180, 240]) bolt(deck, 240 * s, y, z, 'x', s)
}
for (let i = 0; i < 5; i++) box(deck, skin, -51 + i * 8, 99, 305, 5, 8 + i * 3, 1)
box(deck, glass, -92, 75, 303.5, 166, 96, 2, 1)
tag(deck, 'DC / 10', -114, 99, 304.7, 93)
for (let i = 0; i < 10; i++) box(deck, led, -154 + i * 14, 57, 305, 10, 18, 1, 0.45)
for (const [x, m] of [
  [66, red],
  [134, black],
]) {
  box(deck, rim, x, 70, 299, 54, 58, 8, 4)
  pin(deck, m, x, 70, 311, 21, 16)
  pin(deck, silver, x, 70, 320, 16, 5, 'z', 8)
  pin(deck, orange, x, 70, 328, 14, 12)
  wire(deck, orange, 8, [
    [x, 70, 330],
    [x, 73, 340],
    [x, 94, 346],
    [x, 155, 346],
    [x, 191, 310],
    [x, 212, 241],
    [x, 264, 241],
  ])
  pin(deck, rim, x, 255, 241, 16, 18, 'y', 8)
  pin(deck, silver, x, 266, 241, 18, 4, 'y')
}
box(deck, black, 196, 73, 305, 24, 29, 20, 2)
box(deck, skin, 196, 73, 319, 16, 18, 11, 1)
wire(deck, black, 4, [
  [196, 73, 324],
  [196, 73, 340],
  [196, 113, 344],
  [196, 179, 330],
  [196, 215, 249],
  [196, 242, 241],
  [196, 266, 241],
])
pin(deck, steel, 196, 259, 241, 10, 18, 'y', 6)
box(deck, skin, 0, 279, 0, 480, 22, 554, 3)
box(deck, rim, 0, 310, 0, 480, 40, 554, 2)
for (const s of both) {
  box(deck, steel, 238 * s, 209, -35, 4, 118, 448)
  for (const z of [-227, -92, 43, 178]) bolt(deck, s * 240, 243, z, 'x', s)
  box(deck, rim, 241 * s, 161, 277, 4, 26, 45)
  box(deck, skin, s * 238, 209, 232.5, 4, 118, 87, 1)
  if (s === 1) box(deck, rim, 0, 209, -256, 472, 118, 6, 1)
  box(deck, rim, 241 * s, 75, -322, 4, 136, 54)
}
finish(deck)
deck.position.y = 1678
// Shrouded distribution spine behind the landing blocks.
for (const s of both) {
  box(frame, skin, 82 * s, 953, -379, 78, 1560, 34, 3)
  box(frame, black, 82 * s, 1707, -343.5, 62, 54, 37, 2)
  for (const y of [230, 980, 1580]) box(frame, steel, 82 * s, y, -397, 80, 16, 2)
}
for (const p of [frame, rear, sidePanels, leaf]) finish(p)
const metric = new Set()
root.traverse((o) => {
  o.position.multiplyScalar(0.001)
  if (o.isMesh && !metric.has(o.geometry)) {
    metric.add(o.geometry)
    o.geometry.scale(0.001, 0.001, 0.001)
  }
})
const turn = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), angle(90))
const clip = new AnimationClip('Inspect06', 2, [
  new QuaternionKeyframeTrack('Door.quaternion', [0, 1], [0, 0, 0, 1, ...turn.toArray()]),
  new VectorKeyframeTrack(
    'Module06.position',
    [1, 2],
    [0, base(5) / 1000, 0, 0, base(5) / 1000, travel / 1000],
  ),
])
const save = (p, name, clips = []) => saveMetalwork(p, name, import.meta.url, maps, clips)
await save(root, 'battery-cabinet', [clip])
// Extract only from the converted assembly, including unbatched child transforms.
for (const [node, id] of [
  ['Module06', 'battery-module'],
  ['Carrier06', 'carrier'],
  ['Management', 'management'],
]) {
  const part = root.getObjectByName(node).clone()
  part.position.set(0, 0, 0)
  part.name = part.name.replace(/\d+$/, '')
  await save(part, id)
}
// Keep the bank's static footprint compact without baking eight copies into buffers.
const bank = group(null, 'BatteryBank'),
  copies = new Map()
root.updateMatrixWorld()
root.traverse((o) => {
  if (!o.isMesh) return
  const matrices = copies.get(o.geometry) ?? []
  for (let i = 0; i < rowCount; i++)
    matrices.push(
      new Matrix4().makeTranslation(((i - (rowCount - 1) / 2) * width) / 1000, 0, 0).multiply(o.matrixWorld),
    )
  copies.set(o.geometry, matrices)
})
root.traverse((o) => {
  if (!o.isMesh || !copies.has(o.geometry)) return
  const matrices = copies.get(o.geometry),
    inst = new InstancedMesh(o.geometry, o.material, matrices.length)
  matrices.forEach((m, i) => inst.setMatrixAt(i, m))
  inst.name = o.parent.name.replace(/\d+$/, '') + '_' + bank.children.length
  bank.add(inst)
  copies.delete(o.geometry)
})
await save(bank, 'battery-bank')

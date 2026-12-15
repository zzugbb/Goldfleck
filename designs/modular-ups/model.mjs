import {
  Matrix4,
  TorusGeometry,
  AnimationClip,
  BoxGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Shape,
  Path,
  PlaneGeometry,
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
import { levels, base, num, angle, travel, pivot, fans, plugs, pins, signals, ports } from './layout.ts'

// Work in millimetres. Bake units into vertices and transforms before exporting.
const maps = {},
  random = rng(113),
  both = [-1, 1],
  cache = new Map()
function material(name, color, roughness = 0.42, metalness = 0.35, grain = 0) {
  if (grain) maps[name] = [png(128, 128, 1, () => [255 - Math.floor(random() * grain)]), name + ' coating']
  return new MeshStandardMaterial({ name, color, roughness, metalness })
}
const skin = material('Basalt enamel', 0x384755, 0.39, 0.43, 22),
  rim = material('Blue black', 0x212c37, 0.4, 0.44, 14),
  black = material('Polyamide', 0x121b22, 0.6, 0.03),
  seal = material('Rubber', 0x090f14, 0.83, 0),
  steel = material('Galvanized', 0xb3c0c7, 0.45, 0.58),
  silver = material('Nickel', 0xd4dbdc, 0.26, 0.77),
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
  const h = style === 'screen' ? 72 : 32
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
    if (
      o.name === 'SocketHead' ||
      o.name === 'Washer' ||
      o.name.startsWith('Collar') ||
      o.name.startsWith('Batch')
    ) {
      o.position.multiplyScalar(0.001)
      o.updateMatrix()
      const id = o.name + '_' + o.material.name
      const parts = hardware.get(id) ?? []
      parts.push(o)
      hardware.set(id, parts)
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

// Panel bores and rectangular openings use local XY offsets. Z starts at the rear skin.
function bored(p, m, x, y, z, w, h, d, holes, corner = 0) {
  const shape = new Shape()
  const a = w / 2,
    b = h / 2
  if (corner) {
    const r = corner
    shape
      .moveTo(-a + r, -b)
      .lineTo(a - r, -b)
      .quadraticCurveTo(a, -b, a, -b + r)
      .lineTo(a, b - r)
      .quadraticCurveTo(a, b, a - r, b)
      .lineTo(-a + r, b)
      .quadraticCurveTo(-a, b, -a, b - r)
      .lineTo(-a, -b + r)
      .quadraticCurveTo(-a, -b, -a + r, -b)
  } else shape.moveTo(-a, -b).lineTo(a, -b).lineTo(a, b).lineTo(-a, b)
  shape.closePath()
  for (const [u, v, r, height] of holes) {
    const hole = new Path()
    if (height) {
      const left = u - r / 2,
        right = u + r / 2,
        bottom = v - height / 2,
        top = v + height / 2
      hole.moveTo(left, bottom).lineTo(left, top).lineTo(right, top).lineTo(right, bottom)
    } else {
      const count = r > 35 ? 64 : 20
      for (let i = 0; i < count; i++) {
        const a = (i * 2 * Math.PI) / count
        hole[i ? 'lineTo' : 'moveTo'](u + r * Math.cos(a), v + r * Math.sin(a))
      }
    }
    shape.holes.push(hole.closePath())
  }
  return mesh(p, m, new ExtrudeGeometry(shape, { depth: d, bevelEnabled: false, curveSegments: 5 }), x, y, z)
}
const graphite = material('Graphite', 0x27333d, 0.37, 0.42, 18)
const teal = material('Anodized', 0x217479, 0.34, 0.53)
const blade = material('Impeller', 0x647480, 0.41, 0.49)
const warm = material('Ceramic', 0x704133, 0.48, 0.05)
const root = group(null, 'ModularUPS')
function screw(p, x, y, z, axis = 'z', sign = 1) {
  const v = new Vector3(x, y, z)
  v[axis] += sign * 0.85
  pin(p, silver, ...v.toArray(), 3.45, 1.7, axis, 16).name = 'BatchScrew'
  v[axis] += sign * 0.91
  const o = box(p, black, ...v.toArray(), 4.4, 0.85, 0.14)
  if (axis === 'x') o.rotation.y = Math.PI / 2
  if (axis === 'y') o.rotation.x = Math.PI / 2
  o.name = 'BatchSlot'
}
function ring(p, m, x, y, z, r, t) {
  const geo = cached('wire' + r + '_' + t, () => new TorusGeometry(r, t, 6, 40))
  mesh(p, m, geo, x, y, z)
}
// One 3D pressed panel for each repeating pitch, with hexagonal through holes.
function grille(p, m, x, y, z, cols, rows, dx, dy, r, d) {
  const key = ['mesh', cols, dx, dy, r, d].join('_')
  const g = cached(key, () => {
    const a = (cols * dx) / 2,
      b = dy / 2
    const outline = new Shape().moveTo(-a, -b).lineTo(a, -b).lineTo(a, b).lineTo(-a, b).closePath()
    for (let i = 0; i < cols; i++) {
      const hole = new Path()
      for (let j = 0; j < 6; j++) {
        const u = [1, 0.5, -0.5, -1, -0.5, 0.5][j],
          v = [0, 1, 1, 0, -1, -1][j]
        hole[j ? 'lineTo' : 'moveTo']((i + 0.5) * dx - a + r * u, (r * v * Math.sqrt(3)) / 2)
      }
      outline.holes.push(hole.closePath())
    }
    return new ExtrudeGeometry(outline, { depth: d, bevelEnabled: false })
  })
  for (let j = 0; j < rows; j++) mesh(p, m, g, x, y + (j - (rows - 1) / 2) * dy, z).name = 'Batch' + key
}
// Fan flange at Z=408. The rotor is behind the wire cage and clear of the motor stays.
function buildFan() {
  const f = group(null, 'Fan')
  bored(f, black, 0, 0, 3, 101, 101, 26, [[0, 0, 47]], 6)
  for (const z of [0, 29]) bored(f, graphite, 0, 0, z, 104, 104, 3, [[0, 0, 47]], 6)
  for (let j = 0; j < 4; j++) {
    const a = Math.PI / 4 + (j * Math.PI) / 2
    box(f, graphite, 32 * Math.cos(a), 32 * Math.sin(a), 3, 36, 7, 5, 1).rotation.z = a
    const u = Math.sign(Math.cos(a)) * 44,
      v = Math.sign(Math.sin(a)) * 44
    pin(f, rim, u, v, 35, 5, 6)
    screw(f, u, v, 38)
    box(f, blade, 35.5 * Math.cos(a), 35.5 * Math.sin(a), 36, 52, 2.6, 2.4, 0.8).rotation.z = a
  }
  pin(f, rim, 0, 0, 16, 18, 31, 'z', 40)
  pin(f, graphite, 0, 0, 0, 15, 1, 'z', 32)
  tag(f, 'DC FAN', 0, 0, -0.65, 24, 'paper').rotation.y = Math.PI
  pin(f, black, 0, 0, 31.5, 16, 2, 'z', 32)
  ring(f, blade, 0, 0, 32.6, 13, 0.75)
  pin(f, skin, 0, 0, 33, 8, 1.4)
  for (let j = 0; j < 7; j++) {
    const a = (j * Math.PI * 2) / 7
    const g = cached('fin', () => {
      const path = new Shape()
        .moveTo(15, -6)
        .quadraticCurveTo(28, -11, 44, 1)
        .quadraticCurveTo(45, 11, 40, 19)
        .quadraticCurveTo(32, 7, 15, 5)
        .closePath()
      return new ExtrudeGeometry(path, {
        depth: 2.8,
        bevelEnabled: true,
        bevelSegments: 1,
        bevelSize: 0.44,
        bevelThickness: 0.44,
        curveSegments: 7,
      }).rotateX(0.43)
    })
    mesh(f, blade, g, 0, 0, 16).rotation.z = a
  }
  for (const r of [10, 16, 22, 28, 34, 40, 46]) ring(f, silver, 0, 0, 37.9, r, 1.04)
  return finish(f)
}
const fan = buildFan()
const cell = group(null, 'Power')
// The cassette sits on two rails. The front flange projects beyond the runners.
box(cell, steel, 0, 3, 36, 442, 6, 732, 1.5)
box(cell, steel, 0, 124, 36, 442, 4, 732, 1.5)
// Three straight channels pass over the electronics enclosure, between heat sink fins.
const ventY = 102
const vents = fans.map((x) => [x, ventY - 64, 96, 26])
bored(cell, graphite, 0, 64, -320, 428, 116, 700, vents)
for (const x of fans) {
  for (let j = -5; j <= 5; j++) {
    box(cell, blade, x + j * 8, 99, 30, 1.5, 20, 700).name = 'BatchFin'
  }
}
for (const s of both) {
  box(cell, steel, s * 218, 64, 36, 6, 116, 732, 1)
  for (const y of [33, 97]) box(cell, skin, s * 221.6, y, 37, 1.2, 7, 532, 0.5)
  for (const z of [-304, -90, 129, 378]) {
    for (const y of [15, 113]) screw(cell, s * 221, y, z, 'x', s)
    screw(cell, s * 205, 126, z, 'y')
  }
  for (const x of [63, 127]) box(cell, steel, s * x, 127.4, 14, 11, 2.8, 542, 1)
  for (const z of [-255, 275]) screw(cell, s * 180, 0, z, 'y', -1)
}
bored(
  cell,
  skin,
  0,
  64,
  402,
  482,
  128,
  6,
  fans.map((x) => [x, 0, 47]),
)
bored(
  cell,
  black,
  0,
  64,
  408,
  334,
  110,
  1,
  fans.map((x) => [x, 0, 47]),
)
for (const [i, x] of fans.entries()) {
  const copy = fan.clone()
  copy.position.set(x, 64, 409)
  copy.name = 'Fan' + num(i)
  cell.add(copy)
}
for (const s of both) {
  const x = s * 195
  box(cell, black, x, 64, 411, 28, 118, 6, 2)
  for (const y of [22, 106]) {
    box(cell, skin, x, y, 434, 16, 16, 42, 3)
    bolt(cell, 231 * s, y, 408)
  }
  box(cell, black, x, 64, 457, 17, 100, 18, 5)
  for (let j = -4; j <= 4; j++) box(cell, skin, x, 64 + j * 6, 466, 12, 2, 1.2, 0.5)
  box(cell, orange, x, 99, 466, 11, 7, 1.2, 0.5)
}
for (const [j, m] of [led, black, red].entries()) {
  pin(cell, black, 225, 85 - 20 * j, 410, 6, 4)
  pin(cell, m, 225, 85 - 20 * j, 412.5, 4.3, 1.5)
}
tag(cell, 'PM / 3U', -224, 64, 408.3, 72, 'paper').rotation.z = Math.PI / 2
tag(cell, 'POWER UNIT', 0.5, 126.15, 320, 111, 'paper').rotation.x = -Math.PI / 2
// A recessed exhaust and separate power and signal banks on the blind side.
bored(cell, skin, 0, 64, -330, 430, 116, 10, vents, 2)
for (const x of fans) grille(cell, rim, x, ventY, -332, 10, 3, 10, 9, 4.1, 2)
for (const s of both) {
  for (const y of [16, 111]) screw(cell, 206 * s, y, -330, 'z', -1)
  pin(cell, rim, s * 200, 56, -334, 12, 8)
  pin(cell, silver, s * 200, 56, -360, 6, 44)
  pin(cell, black, s * 200, 56, -383, 4.6, 2)
}
for (const [j, x] of plugs.entries()) {
  box(cell, rim, x, 49, -336, 82, 58, 12, 3)
  box(cell, j === 3 ? teal : warm, x, 49, -343, 76, 38, 4, 1)
  if (j === 3) {
    for (const [dx, dy] of signals) {
      pin(cell, black, x + dx, 49 + dy, -347, 3, 4).name = 'BatchSignalBase'
      pin(cell, copper, x + dx, 49 + dy, -359, 1.4, 20).name = 'BatchSignal'
    }
  } else
    for (const dx of pins) {
      pin(cell, black, x + dx, 49, -347, 8.7, 4)
      pin(cell, copper, x + dx, 49, -359, 5.5, 20)
      pin(cell, silver, x + dx, 49, -370, 4.7, 2)
    }
  for (const s of both) screw(cell, x + 31 * s, 25, -342, 'z', -1)
  tag(cell, ['AC IN', 'AC OUT', 'BAT', 'CTRL'][j], x, 73, -342.3, 34, 'paper').rotation.y = Math.PI
}
finish(cell)
const tray = group(null, 'Guide')
for (const s of both) {
  // Folded rails fasten to the front and rear uprights, with a low-friction bearing strip.
  box(tray, steel, s * 216, -5, 36, 40, 6, 732, 1)
  box(tray, rim, s * 208, -1, 33, 20, 2, 722, 0.5)
  box(tray, steel, s * 232, 27, 31, 8, 58, 722, 1)
  // Both captive screws seat in the return flange on the fixed runner.
  bored(
    tray,
    steel,
    234 * s,
    56,
    392,
    20,
    116,
    10,
    [22, 106].map((y) => [-3 * s, y - 56, 3.8]),
    1.5,
  )
  for (const y of [22, 106]) sleeve(tray, rim, 231 * s, y, 397, 10, 3.7, 2.6, 'z')
  for (const z of [-295, 367]) {
    box(tray, steel, s * 240, 27, z, 8, 58, 50, 1)
    for (const y of [12, 42]) screw(tray, s * 228, y, z, 'x', -s)
  }
  box(tray, steel, s * 229, 46, -363, 14, 108, 66, 1)
  bolt(tray, s * 229, 78, -330)
  box(tray, skin, s * 226, 49, -402, 20, 114, 12, 2)
  sleeve(tray, skin, s * 200, 56, -402, 12, 13, 7, 'z')
}
// Rear plenum, separate from the closed electrical couplers below it.
bored(
  tray,
  rim,
  0,
  53,
  -424,
  488,
  122,
  16,
  fans.map((x) => [x, 47, 96, 22]),
  2,
)
for (const s of both) {
  for (const y of [4, 93]) bolt(tray, s * 170, y, -424, 'z', -1)
  sleeve(tray, black, s * 200, 56, -377, 38, 12, 7, 'z')
  sleeve(tray, silver, s * 200, 56, -378, 36, 7, 6.4, 'z')
}
for (const [j, x] of plugs.entries()) {
  box(tray, skin, x, 49, -429, 78, 64, 10, 2).name = 'BatchReceptacle'
  box(tray, j === 3 ? teal : black, x, 49, -441, 62, 46, 14, 2).name = 'BatchPlug'
  box(tray, rim, x, 49, -449, 58, 42, 2, 0.8).name = 'BatchCouplingFace'
  for (const t of both) screw(tray, x + 34 * t, 77, -434, 'z', -1)
  // Polarizing key on the covered connection to the fixed rear bus.
  box(tray, rim, x, 75, -441, 18, 6, 14, 1).name = 'BatchKey'
  box(tray, skin, x, 49, -394, 84, 76, 28, 2)
  if (j === 3) {
    bored(
      tray,
      teal,
      x,
      49,
      -380,
      80,
      44,
      28,
      signals.map(([dx, dy]) => [dx, dy, 3.2]),
    )
    for (const [dx, dy] of signals) sleeve(tray, copper, x + dx, 49 + dy, -367, 26, 3, 1.8, 'z')
  } else {
    bored(
      tray,
      black,
      x,
      49,
      -380,
      80,
      44,
      28,
      pins.map((dx) => [dx, 0, 8.5]),
    )
    for (const dx of pins) sleeve(tray, copper, x + dx, 49, -367, 26, 8.3, 5.9, 'z')
  }
  for (const s of both) bolt(tray, x + 30 * s, 80, -380)
  tag(tray, ['AC IN', 'AC OUT', 'BAT', 'CTRL'][j], x, 1, -407.8, 44, 'paper')
}
finish(tray)
for (let i = 0; i < levels; i++) {
  for (const template of [cell, tray]) {
    const child = template.clone()
    child.name += num(i)
    child.position.y = base(i)
    root.add(child)
  }
}
const frame = group(root, 'Frame'),
  sides = group(root, 'Covers'),
  rear = group(root, 'Rear')
const roof = group(root, 'Roof'),
  monitor = group(root, 'Monitor'),
  control = group(root, 'Control')
const door = group(root, 'Door', pivot[0], 0, pivot[1])
// Levelling pads, socket bolts and the folded plinth.
box(frame, rim, 0, 84, -19, 792, 82, 1070, 4)
box(frame, skin, 0, 133, -19, 800, 16, 1072, 2)
for (const s of both) {
  for (const t of both) {
    const x = s * 338,
      z = t * 470 - 19
    pin(frame, seal, x, 6, z, 42, 12, 'y', 32)
    pin(frame, steel, x, 16, z, 39, 8, 'y', 32)
    pin(frame, silver, x, 31, z, 12, 24, 'y')
    pin(frame, skin, x, 36, z, 22, 14, 'y', 6)
    pin(frame, silver, x, 23, z, 19, 6, 'y', 6)
    bolt(frame, x, 43, z - t * 58, 'y', -1)
  }
  const grips = [340, 1820]
  bored(
    sides,
    graphite,
    s * 383,
    1107,
    -20,
    1068,
    1932,
    16,
    grips.map((y) => [-s * 2, y - 1107, 174, 26]),
    2,
  ).rotation.y = (s * Math.PI) / 2
  for (const z of [-521, 475]) box(frame, rim, s * 359, 1107, z, 48, 1932, 76, 2)
  for (const z of [-438, 365]) {
    const end = z < 0 ? -483 : 437
    for (const y of [175, 850, 1500, 2021])
      box(frame, rim, s * 358, y, (z + end) / 2 + (z < 0 ? -11 : 11), 34, 36, Math.abs(end - z) - 22, 2)
    box(frame, skin, s * 259, 1107, z, 30, 1932, 74, 2)
    if (z < 0) box(frame, skin, s * 259, 1107, -339, 30, 1932, 124, 2)
    for (const y of [175, 850, 1500, 2021]) {
      box(frame, steel, s * 328.5, y, z, 109, 46, 44, 2)
      for (const u of [295, 325]) bolt(frame, u * s, y, z + 22)
    }
  }
  box(frame, graphite, s * 304.5, 1107, 459, 61, 1932, 88, 3)
  box(frame, rim, s * 276, 1107, 505, 4, 1932, 4, 1)
  box(frame, skin, s * 259, 904, 418, 30, 1526, 6, 1)
  box(frame, rim, s * 301, 1603, 410, 54, 98, 10, 1)
  box(frame, skin, s * 259, 1107, 408.5, 30, 1932, 13, 1)
  box(frame, skin, s * 305, 1107, 505, 46, 1932, 4, 1)
  for (const y of [199, 671, 1239, 1602]) bolt(frame, s * 305, y, 507)
  for (let i = 0; i < levels; i++) {
    const y = base(i) + 64
    if (s === 1) tag(frame, num(i), s * 305, y, 507.2, 44, 'paper')
    else box(frame, teal, s * 305, y, 508, 30, 4, 2, 0.6)
  }
  for (const z of [-500, 463]) {
    box(sides, skin, s * 399.5, 1094, z, 1, 1770, 18, 0.3)
    for (const y of [185, 591, 1057, 1606, 2024]) box(sides, black, s * 399.5, y, z + 30, 1, 12, 12, 0.45)
  }
  for (const y of grips) {
    box(sides, black, s * 382, y, -18, 2, 36, 193, 1)
    bored(sides, rim, s * 399, y, -18, 193, 36, 1, [[0, 0, 174, 26]], 3).rotation.y = (s * Math.PI) / 2
    box(sides, blade, s * 397, y + 9, -18, 6, 8, 174, 1)
  }
  box(frame, skin, 0, 84, s * 539 - 19, 780, 72, 8, 2)
  for (const x of [-355, 355]) bolt(frame, x, 84, s * 543 - 19, 'z', s)
  for (const x of [-227, 227]) box(frame, black, x, 84, s * 545 - 19, 107, 43, 4, 2)
}
box(frame, rim, 0, 186, 36, 488, 90, 732, 2)
bored(frame, graphite, 0, 187, 402, 481, 88, 16, [[0, 0, 378, 51]], 2)
for (const s of both) bolt(frame, s * 222, 187, 418)
for (const y of [175, 187, 199]) box(frame, rim, 0, y, 410, 378, 2, 13).rotation.x = -0.29
grille(frame, skin, 0, 187, 418, 32, 5, 12, 11, 5, 2)
box(frame, graphite, 0, 1457, 0, 488, 146, 804, 2)
bored(frame, rim, 0, 1457, 402, 480, 140, 56, [[0, 0, 404, 104]], 2)
for (let i = -3; i <= 3; i++) box(frame, skin, 0, 1457 + i * 12, 428, 404, 2, 36).rotation.x = -0.22
grille(frame, blade, 0, 1457, 458, 34, 9, 12, 12, 5, 2)
for (const x of [-224, 224]) for (const y of [1409, 1505]) bolt(frame, x, y, 458)
for (const s of both) {
  box(frame, rim, s * 210, 1107, -458, 60, 1932, 68, 1)
  box(frame, skin, s * 242, 1107, -467, 4, 1932, 16, 2)
  box(frame, graphite, s * 323, 1107, -565.5, 132, 1932, 13, 2)
  for (const y of [195, 612, 1099, 1586, 2014]) screw(frame, s * 357, y, -572, 'z', -1)
}
for (const y of [624, 1590]) {
  for (const s of both) {
    box(rear, rim, s * 251, y, -561, 12, 964, 18, 1)
    box(rear, rim, 0, y + s * 460, -561.25, 490, 44, 18.5, 1)
  }
  grille(rear, graphite, 0, y, -570.5, 35, 73, 14, 12, 6, 3)
  for (const s of both) for (const t of both) bolt(rear, s * 220, y + t * 460, -570.5, 'z', -1)
  tag(rear, 'EXHAUST', 0, y + 460, -570.7, 114, 'paper').rotation.y = Math.PI
}
// Duct exits line up with the module openings, not the four transverse door braces.
const outlets = []
for (let i = 0; i < levels; i++) {
  const y = base(i)
  for (const x of fans) outlets.push([x, y + 100 - 1107, 96, 22])
  for (const x of plugs) {
    // The front half stays on the guide. The receiving half belongs to the rear assembly.
    box(rear, black, x, y + 49, -464, 72, 60, 28, 2).name = 'BatchCoupler'
    box(rear, skin, x, y + 49, -485, 80, 70, 14, 1).name = 'BatchBoot'
  }
}
bored(rear, black, 0, 1107, -508, 605, 1932, 16, outlets, 1)
for (const y of [195, 993, 1751, 2020]) {
  box(rear, skin, 0, y, -530, 600, 36, 44, 1)
}
// Top gland plates. The bank has an independent DC entry at the last bay.
box(roof, graphite, 0, 2079, -27, 800, 12, 1086, 2)
for (const z of [-496, 442]) {
  box(roof, skin, 0, 2087, z, 776, 4, 26, 1)
  for (const s of both) bolt(roof, s * 350, 2089, z, 'y')
}
function gland(p, x, z, dc) {
  box(p, seal, x, 2086, z, dc ? 206 : 320, 2, 218, 0.8)
  box(p, steel, x, 2089, z, dc ? 200 : 314, 4, 212, 1)
  for (const t of both) for (const s of both) bolt(p, x + s * (dc ? 86 : 144), 2091, z + t * 91, 'y')
  for (const u of dc ? [-43, 43] : [-92, 0, 92])
    for (const v of [-1, 1]) {
      pin(p, black, x + u, 2093.5, z + v * 39, 32, 5, 'y', 8)
      pin(p, silver, x + u, 2097, z + v * 39, 27, 2, 'y', 32)
      pin(p, rim, x + u, 2099, z + v * 39, 23, 2, 'y', 32)
    }
  if (dc) tag(p, 'BAT DC', x, 2091.2, z + 88, 84, 'paper').rotation.x = -Math.PI / 2
}
gland(roof, 0, -160, false)
// Controller cassette, two small front-access cards and a communications bay.
box(control, steel, 0, 62, -62, 482, 124, 716, 3)
box(control, rim, 0, 62, 301, 488, 126, 10, 2)
for (const s of both) {
  box(control, skin, s * 241, 61, -70, 6, 116, 634, 1)
  for (const z of [-350, 246]) bolt(control, s * 198, 124, z, 'y')
  for (const y of [18, 106]) bolt(control, s * 229, y, 306)
}
for (let i = 0; i < 2; i++) {
  const a = i * 147 - 136
  box(control, graphite, a, 62, 310, 140, 105, 8, 2)
  tag(control, 'CTRL ' + (i ? 'B' : 'A'), a, 95, 314.2, 82)
  for (const s of both) {
    screw(control, a + s * 59, 96, 314)
    box(control, black, a + s * 49, 35, 325, 10, 12, 22, 2)
    for (let j = 0; j < 3; j++) {
      const x = a + s * (18 + j * 14)
      pin(control, rim, x, 68, 316, 5, 4)
      pin(control, j === 0 ? led : seal, x, 68, 319, 3.4, 2)
    }
  }
  box(control, blade, a, 35, 338, 108, 12, 12, 3)
}
box(control, teal, 151, 62, 310, 126, 105, 8, 2)
for (const x of [113, 151, 189]) {
  // Recessed jack, latch notch, spring contacts and two indicator windows.
  bored(control, silver, x, 73, 314, 26, 22, 13, [[0, 0, 23, 19]], 1.5)
  box(control, black, x, 73, 314.5, 23, 19, 1)
  box(control, black, x, 66.5, 321, 23, 6, 12)
  for (const s of both) {
    box(control, black, x + s * 10, 74, 321, 3, 9, 12)
    box(control, black, x + s * 7.5, 80.5, 321, 8, 4, 12)
    box(control, s < 0 && x === 113 ? led : rim, x + s * 8, 80.5, 327.25, 4.5, 2, 0.5, 0.2)
  }
  for (let j = 0; j < 8; j++)
    box(control, copper, x - 7 + j * 2, 70.5, 320, 0.84, 0.55, 10.4).rotation.x = 0.25
}
for (const [j, label] of ['NET', 'COM1', 'COM2'].entries())
  tag(control, label, 113 + j * 38, 96, 314.2, 32, 'paper')
for (const s of both) for (const y of [19, 105]) screw(control, 151 + s * 54, y, 314)
tag(control, 'NET / COM', 151, 40, 314.2, 94)
for (let j = 0; j < 4; j++) {
  const x = -168 + j * 112
  box(control, rim, x, 62, -424, 94, 56, 8, 2)
  for (let k = 0; k < 10; k++) pin(control, copper, x - 36 + k * 8, 62, -432, 2, 8)
}
finish(control)
control.position.set(0, 1540, 96)
// Backplane and captive sockets behind the control cassette.
box(frame, rim, 0, 1602, -391, 488, 124, 66, 2)
for (let j = 0; j < 4; j++) {
  const x = -168 + j * 112
  bored(
    frame,
    black,
    x,
    1602,
    -358,
    96,
    60,
    24,
    Array.from({ length: 10 }, (_, i) => [i * 8 - 36, 0, 3.45]),
  )
  for (let k = 0; k < 10; k++) sleeve(frame, copper, x - 36 + k * 8, 1602, -347, 22, 3.3, 2.4, 'z')
}
for (const s of both) {
  box(frame, steel, s * 221, 1535.5, -8, 46, 9, 800, 1)
  box(frame, rim, s * 210, 1457, -413, 60, 136, 22, 1)
}
// Enclosed upper compartment, with formed side ribs and a bolted access skin.
box(frame, skin, 0, 1873, -4, 480, 394, 840, 3)
for (const s of both) {
  box(frame, graphite, s * 242, 1873, -6, 4, 382, 812, 1)
  for (const y of [1720, 1868, 2018]) {
    box(frame, rim, s * 245, y, -12, 2, 14, 486, 1)
    for (const z of [-242, 218]) bolt(frame, s * 246, y, z, 'x', s)
  }
  for (const z of [-298, 307]) for (const y of [1700, 2044]) screw(frame, s * 244, y, z, 'x', s)
}
// Fixed fascia keeps display cabling inside the cabinet, clear of the swinging leaf.
box(monitor, rim, 0, 1870, 467, 542, 406, 102, 3)
box(monitor, skin, 0, 1870, 523, 666, 400, 10, 3)
box(monitor, black, 0, 1842, 535, 336, 214, 14, 6)
box(monitor, glass, 0, 1842, 544, 306, 179, 5, 4)
tag(monitor, 'HMI', 0, 1842, 547, 292, 'screen')
box(monitor, rim, 0, 1714, 531, 337, 12, 6, 2)
box(monitor, led, 0, 1714, 536, 312, 5, 4, 1)
for (const s of both) {
  box(monitor, graphite, s * 356, 1870, 522, 46, 402, 16, 2)
  for (const y of [1700, 2031]) bolt(monitor, s * 356, y, 530)
  for (let k = 0; k < 9; k++) {
    const y = 1778 + k * 16
    box(monitor, black, s * 247, y, 529, 91, 9, 2, 1)
    box(monitor, blade, s * 247, y + 4, 531, 94, 4, 6, 1)
  }
}
tag(monitor, 'MODULAR UPS', -216, 2007, 528.3, 183)
box(monitor, teal, 0, 2061, 529, 666, 6, 2)
// Door coordinates are relative to the hinge. All moving hardware clears both end posts.
for (const s of both) {
  box(door, skin, 365 + s * 314, 899, -13, 84, 1518, 24, 3)
  box(door, graphite, 365 + s * 282, 899, -26.5, 18, 1442, 3, 1)
  box(door, skin, 365, 899 + s * 728, -13, 544, 62, 24, 2)
  box(door, rim, 365, 899 + s * 693, -12, 544, 8, 17, 1)
}
grille(door, graphite, 365, 899, -11, 34, 106, 16, 13, 7.1, 2.5)
for (const y of [255, 897, 1539]) {
  pin(frame, silver, pivot[0], y, pivot[1], 4, 108, 'y')
  for (const s of both) {
    const v = y + s * 35
    sleeve(frame, black, pivot[0], v, 548)
    box(frame, skin, pivot[0], v, 525, 15, 30, 33, 1)
    pin(frame, silver, pivot[0], y + s * 53, 548, 6, 3, 'y')
  }
  sleeve(door, silver, 0, y, 0)
  box(door, skin, 16, y, -3, 22, 29, 6, 1)
  screw(door, 26, y, 0)
}
box(door, rim, 682, 898, 3, 47, 282, 8, 3)
for (const s of both) {
  box(door, black, 682, 898 + s * 91, 12, 23, 28, 26, 3)
  if (s > 0) bolt(door, 682, 898 + s * 123, 7)
  bolt(door, 682, 898 + s * 91, -25, 'z', -1)
}
box(door, black, 682, 898, 19, 26, 207, 16, 4)
pin(door, silver, 682, 775, 11, 8, 7)
box(door, seal, 682, 775, 15, 2, 9, 1)
for (const y of [345, 1450]) {
  pin(door, black, 681, y, 1, 13, 4)
  pin(door, silver, 681, y, 4, 10, 3)
  pin(door, seal, 681, y, 6, 5, 1.5, 'z', 6)
  pin(door, silver, 681, y, -29, 10, 8, 'z', 6)
  box(door, rim, 692, y, -33.9, 35, 13, 1.8, 1)
}
for (const b of [frame, sides, rear, roof, monitor, door]) finish(b)
function landing(index) {
  const p = group(null, 'Landing')
  tag(p, ports[index].label, 0, 2091.2, -72, 94, 'paper').rotation.x = -Math.PI / 2
  const front = group(p, 'Circuit')
  tag(front, ports[index].label, 220, 2007, 528.25, 148, 'paper')
  finish(front)
  if (index === 4) gland(p, -230, 220, true)
  return finish(p)
}
const labels = ports.slice(0, 5).map((_, i) => landing(i))
root.add(labels[2])
const metric = new Set()
function meters(p) {
  p.traverse((o) => {
    o.position.multiplyScalar(0.001)
    if (o.isMesh && !metric.has(o.geometry)) {
      metric.add(o.geometry)
      o.geometry.scale(0.001, 0.001, 0.001)
    }
  })
}
meters(root)
labels.forEach((n, i) => {
  if (i !== 2) meters(n)
})
const open = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), angle(90)).toArray()
const shut = [0, 0, 0, 1]
const y = base(4) / 1000,
  rest = [0, y, 0],
  out = [0, y, travel / 1000]
const clip = new AnimationClip('Inspect05', 5, [
  new QuaternionKeyframeTrack('Door.quaternion', [0, 1, 4, 5], [...shut, ...open, ...open, ...shut]),
  new VectorKeyframeTrack('Power05.position', [1, 2, 3, 4], [...rest, ...out, ...out, ...rest]),
])
const save = (p, name, clips = []) => saveMetalwork(p, name, import.meta.url, maps, clips)
await save(root, 'ups-cabinet', [clip])
for (const [node, name] of [
  ['Power05', 'power-module'],
  ['Guide05', 'module-guide'],
  ['Control', 'controller'],
  ['Fan01', 'cooling-fan'],
]) {
  const part = root.getObjectByName(node).clone()
  part.position.set(0, 0, 0)
  await save(part, name)
}
// Static bank: retain named bays and landing plates, instance identical parts within each bay.
root.remove(labels[2])
root.updateMatrixWorld()
const bank = group(null, 'UPSBank'),
  batches = new Map()
root.traverse((o) => {
  if (!o.isMesh) return
  const key = o.geometry.uuid + o.material.uuid
  const record = batches.get(key) ?? { source: o, transforms: [] }
  for (let j = 0; j < (o.isInstancedMesh ? o.count : 1); j++) {
    const m = new Matrix4()
    if (o.isInstancedMesh) o.getMatrixAt(j, m)
    record.transforms.push(m.premultiply(o.matrixWorld))
  }
  batches.set(key, record)
})
const body = group(null, 'Cabinet')
for (const { source, transforms } of batches.values()) {
  const batch = new InstancedMesh(source.geometry, source.material, transforms.length)
  transforms.forEach((m, i) => batch.setMatrixAt(i, m))
  batch.name = 'Panel' + body.children.length
  body.add(batch)
}
for (const [i, l] of labels.entries()) {
  const unit = body.clone()
  unit.name = 'UPS' + num(i)
  unit.position.x = ports[i].x / 1000
  unit.add(l)
  bank.add(unit)
}
await save(bank, 'ups-bank')

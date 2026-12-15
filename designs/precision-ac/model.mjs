import {
  BufferGeometry,
  Float32BufferAttribute,
  LatheGeometry,
  Vector2,
  TubeGeometry,
  CubicBezierCurve3,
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
import {
  width,
  depth,
  height,
  supply,
  pivot,
  bladeEnd,
  back,
  travel,
  drain,
  rows,
  pipes,
  angle,
  parts,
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
const skin = material('Basalt enamel', 0x384755, 0.39, 0.43, 22),
  rim = material('Blue black', 0x212c37, 0.4, 0.44, 14),
  black = material('Polyamide', 0x121b22, 0.6, 0.03),
  seal = material('Rubber', 0x090f14, 0.83, 0),
  steel = material('Galvanized', 0xb3c0c7, 0.45, 0.58),
  silver = material('Nickel', 0xd4dbdc, 0.26, 0.77),
  orange = material('Safety orange', 0xff691a, 0.36, 0.19),
  red = material('Vermilion', 0xc63321, 0.44, 0.11),
  copper = material('Brass unions', 0xdca75c, 0.26, 0.74),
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
    // Sweep annular sectors explicitly. This avoids collinear triangles at the
    // triangulation bridge of two concentric polygons.
    const count = outer > 100 ? 96 : 32
    const pos = [],
      uv = []
    const v = (i, r, z) => [
      r * Math.cos((i * 2 * Math.PI) / count),
      r * Math.sin((i * 2 * Math.PI) / count),
      (z * len) / 2,
    ]
    function quad(a, b, c, d) {
      pos.push(...a, ...b, ...c, ...a, ...c, ...d)
      uv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1)
    }
    for (let i = 0; i < count; i++) {
      const j = i + 1
      const a = v(i, outer, -1),
        b = v(j, outer, -1),
        c = v(j, outer, 1),
        d = v(i, outer, 1)
      const e = v(i, inner, -1),
        f = v(j, inner, -1),
        g = v(j, inner, 1),
        h = v(i, inner, 1)
      quad(a, b, c, d)
      quad(h, g, f, e)
      quad(d, c, g, h)
      quad(e, f, b, a)
    }
    const geo = new BufferGeometry()
    geo.setAttribute('position', new Float32BufferAttribute(pos, 3))
    geo.setAttribute('uv', new Float32BufferAttribute(uv, 2))
    geo.computeVertexNormals()
    return geo
  })
  const ring = mesh(p, m, geo, x, y, z)
  if (axis === 'y') ring.rotation.x = -Math.PI / 2
  if (axis === 'x') ring.rotation.y = Math.PI / 2
  // All collars in one hardware batch use the same geometry and finish.
  ring.name = 'Collar' + outer + 'x' + inner + 'x' + len
}
function union(p, x, y, z, length, acrossFlats, bore) {
  const r = acrossFlats / Math.sqrt(3)
  const geo = cached('hex' + [length, acrossFlats, bore].join(), () => {
    const outline = new Shape(),
      hole = new Path()
    for (const [path, n, radius] of [
      [outline, 6, r],
      [hole, 32, bore + 0.5],
    ]) {
      for (let j = 0; j < n; j++) {
        const a = (2 * Math.PI * j) / n
        path[j ? 'lineTo' : 'moveTo'](radius * Math.cos(a), radius * Math.sin(a))
      }
      path.closePath()
    }
    outline.holes.push(hole)
    return new ExtrudeGeometry(outline, {
      depth: length - 1,
      bevelSize: 0.5,
      bevelThickness: 0.5,
      bevelSegments: 1,
    }).translate(0, 0, 0.5 - length / 2)
  })
  const nut = mesh(p, copper, geo, x, y, z)
  nut.rotation.y = half
  nut.name = 'BatchHex' + [length, acrossFlats, bore].join('x')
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
      const count = r > 35 ? 64 : r < 10 ? 12 : 24
      for (let i = 0; i < count; i++) {
        const a = (i * 2 * Math.PI) / count
        hole[i ? 'lineTo' : 'moveTo'](u + r * Math.cos(a), v + r * Math.sin(a))
      }
    }
    shape.holes.push(hole.closePath())
  }
  return mesh(p, m, new ExtrudeGeometry(shape, { depth: d, bevelEnabled: false, curveSegments: 5 }), x, y, z)
}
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
const frost = material('Pearl powder coat', 0xd3ddde, 0.47, 0.32, 19),
  trim = material('Glacier enamel', 0x83969f, 0.4, 0.43, 21),
  alu = material('Brushed aluminium', 0xb3c4ca, 0.37, 0.68),
  fin = material('Hydrophilic fins', 0x5e98ae, 0.38, 0.53),
  teal = material('Petrol', 0x007e86, 0.33, 0.39, 12),
  tube = material('Drawn copper', 0xdb8051, 0.31, 0.68),
  blue = material('Chilled supply', 0x138ad3, 0.33, 0.28),
  textile = material('Coated fabric', 0x364652, 0.76, 0.05, 38),
  media = material('Filter fibre', 0xd6c29e, 0.88, 0, 48)
const root = group(null, 'PrecisionAC')
const half = Math.PI / 2
function panelX(p, m, x, y, z, d, h, t, holes, corner) {
  const o = bored(
    p,
    m,
    x,
    y,
    z,
    d,
    h,
    t,
    holes.map(([a, b, ...r]) => [-a, b, ...r]),
    corner,
  )
  o.rotation.y = half
  return o
}
function panelY(p, m, x, y, z, w, d, t, holes, corner) {
  const o = bored(
    p,
    m,
    x,
    y,
    z,
    w,
    d,
    t,
    holes.map(([a, b, ...r]) => [a, -b, ...r]),
    corner,
  )
  o.rotation.x = -half
  return o
}
function bend(p, m, r, ...points) {
  const curve = new CubicBezierCurve3(...points.map((a) => new Vector3(...a)))
  mesh(p, m, new TubeGeometry(curve, 24, r, 16, false), 0, 0, 0)
}
function turned(p, m, path) {
  const pts = path.map(([x, y]) => new Vector2(x, y))
  mesh(p, m, new LatheGeometry(pts, 72), 0, 0, 0)
}
function handle(p, m, x, y, z) {
  for (const sign of both) {
    box(p, m, x, y + 44 * sign, z + 16, 15, 14, 32, 3)
    box(p, black, x, y + 44 * sign, z + 2, 20, 19, 4, 2)
    screw(p, x, y + 44 * sign, z + 32)
  }
  box(p, m, x, y, z + 30, 15, 79, 14, 4)
}
// Four continuous pleated V pockets. A folded strip in plan is extruded vertically.
function filter() {
  const p = group(root, 'Filter', -95, 450, 64)
  const q = group(p, 'Pleats')
  for (let j = 0; j < 8; j++) {
    const pitch = 86,
      dx = j * pitch - 344
    const path = []
    for (let i = 0; i <= 32; i++) {
      const t = i / 32
      path.push([dx + pitch * t, (j % 2 ? 26 : 236) + (j % 2 ? 210 : -210) * t])
    }
    // Pleat depth along X. Keep endpoints within each moulded spine.
    const zig = path.map(([x, z], i) => [x + (i % 2 ? -1 : 1) * Math.min(5.6, i * 1.9, (32 - i) * 1.9), z])
    const outline = new Shape()
    for (const [i, [x, z]] of [...zig, ...zig.map(([x, z]) => [x + 1.4, z]).reverse()].entries())
      outline[i ? 'lineTo' : 'moveTo'](x, -z)
    outline.closePath()
    const strip = new ExtrudeGeometry(outline, { depth: 552, bevelEnabled: false })
    const uv = strip.attributes.uv
    for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) / 96, uv.getY(k) / 96)
    mesh(q, media, strip, 0, 24, 0).rotation.x = -half
  }
  finish(q)
  const lid = group(p, 'FilterLid')
  box(p, trim, 0, 17, 130, 706, 14, 232, 2)
  box(lid, trim, 0, 583, 130, 706, 14, 232, 2)
  for (const x of [-345, -172, 0, 172, 345]) for (const z of [30, 230]) screw(lid, x, 590, z, 'y')
  finish(lid)
  for (const x of [-350, 350]) box(p, alu, x, 5, 130, 32, 10, 232, 1)
  for (const x of [-349, 349]) box(p, skin, x, 300, 130, 8, 552, 232, 2)
  for (const z of [0, 246]) {
    bored(p, skin, 0, 300, z, 740, 600, 14, [[0, 0, 684, 546]], 6)
    bored(p, seal, 0, 300, z === 0 ? -3 : 260, 732, 592, 3, [[0, 0, 714, 574]], 5)
    for (const x of [-310, -144, 144, 310])
      for (const y of [19, 581]) screw(p, x, y, z ? 260 : 0, 'z', z ? 1 : -1)
  }
  for (let i = 0; i <= 8; i++) {
    const x = -344 + 86 * i
    box(p, teal, x, 300, i % 2 ? 18 : 241, 16, 552, i % 2 ? 19 : 14, 2)
    if (i % 2 === 0) box(p, trim, x, 300, 252, 10, 550, 10, 1)
  }
  for (const y of [148, 300, 452]) {
    box(p, alu, 0, y, 14, 700, 4, 4, 1)
    box(p, alu, 0, y, 250, 690, 4, 4, 1)
  }
  for (const x of [-318, -202, -141, -77, 77, 141, 202, 318])
    pin(p, trim, x, 300, 248, 1.15, 552, 'y', 8).name = 'BatchWire'
  for (const x of [-257, 257]) {
    box(p, skin, x, 300, 253, 32, 552, 14, 2)
    handle(p, orange, x, 300, 260)
  }
  tag(p, 'V4 / CW', 0, 580, 260.3, 57, 'paper')
  // A directional mark on each runner is visible when the filter is drawn out.
  for (const x of [-353, 353]) {
    const sign = Math.sign(x)
    tag(p, 'AIR', x + sign * 0.3, 498, 142, 66, 'paper').rotation.y = sign * half
    box(p, teal, x + sign * 0.45, 468, 141, 0.9, 5, 63)
    for (const k of both) box(p, teal, x + sign * 0.45, 468 + 6 * k, 117, 0.9, 5, 19).rotation.x = k * 0.72
  }
  finish(p)
}
function coil() {
  const p = group(root, 'Coil')
  const zset = [-108, -36],
    left = -442,
    right = 252
  const holes = rows.flatMap((y) => zset.map((z) => [z + 72, y - 751, 9.6]))
  const stack = group(p, 'FinPack')
  const plate = panelX(stack, fin, -424, 751, -72, 144, 590, 1, holes)
  // Turn over the inlet and discharge edges. The folds stop before the first tube.
  const lip = new BoxGeometry(3.4, 590, 0.65).toNonIndexed()
  const fold = lip.clone().rotateY(-0.72).translate(-70.9, 0, 1.44)
  const opposite = lip.rotateY(0.72).translate(70.9, 0, 1.44)
  plate.geometry = mergeGeometries([plate.geometry, fold, opposite])
  for (let i = 0; i < 98; i++) {
    const o = i ? plate.clone() : plate
    o.position.x = -424 + i * 6.75
    o.name = 'BatchFin'
    if (i) stack.add(o)
  }
  finish(stack)
  for (const x of [-435, 242]) {
    panelX(p, alu, x, 751, -72, 148, 592, 3, holes)
    for (const z of [-147, 3]) {
      box(p, alu, x + (x < 0 ? 10 : -7), 751, z, 20, 590, 4, 1)
      for (const y of [480, 750, 1022])
        screw(p, x + (x < 0 ? 10 : -7), y, z + (z > 0 ? 2 : -2), 'z', Math.sign(z))
    }
  }
  box(p, alu, -95, 1050, -72, 700, 8, 150, 2)
  panelY(
    p,
    alu,
    -95,
    448,
    -72,
    700,
    150,
    8,
    Array.from({ length: 12 }, (_, i) => [-275 + 50 * i, 0, 32, 114]),
  )
  for (const [i, y] of rows.entries()) {
    for (const z of zset) {
      pin(p, tube, (right + left) / 2, y, z, 9.2, right - left, 'x', 24).name = 'BatchTube'
      if (i === rows.length - 1) continue
      // Every return has the same pitch. Rotate a single bend to the opposite end.
      const bend = cached('returnBend', () => {
        const pitch = rows[1] - rows[0],
          k = (2 * pitch) / 3
        return new TubeGeometry(
          new CubicBezierCurve3(
            new Vector3(),
            new Vector3(k, 0, 0),
            new Vector3(k, pitch, 0),
            new Vector3(0, pitch, 0),
          ),
          24,
          9.2,
          24,
          false,
        )
      })
      const o = mesh(p, tube, bend, i % 2 ? right : left, y, z)
      if (i % 2 === 0) o.rotation.y = Math.PI
      o.name = 'BatchReturn'
    }
  }
  for (const y of pipes) {
    for (const z of zset) pin(p, tube, 262, y, z, 9.2, 20, 'x')
    pin(p, tube, 272, y, -72, 16, 106)
    for (const z of [-123, -21]) pin(p, copper, 272, y, z, 17, 6)
    sleeve(p, tube, 291, y, -36, 38, 20, 14, 'x')
    union(p, 296, y, -36, 15, 46, 20)
  }
  finish(p)
}
function tray() {
  const p = group(root, 'Tray')
  // Floor falls 12 mm across the clear width. Side sheets lap over its edges.
  const floor = box(p, steel, -66, drain[1] - 10, -20, 826.1, 4, 324)
  floor.rotation.z = -Math.atan2(12, 826)
  for (const z of [-184, 144]) {
    const s = new Shape().moveTo(-479, 399).lineTo(347, 387).lineTo(347, 444).lineTo(-479, 444).closePath()
    mesh(p, steel, new ExtrudeGeometry(s, { depth: 4, bevelEnabled: false }), 0, 0, z - 2)
    box(p, alu, -66, 446, z, 836, 4, 11, 1)
  }
  box(p, steel, -481, 421.5, -20, 4, 45, 332)
  panelX(p, steel, 347, 415.5, -20, 332, 57, 4, [[drain[2] + 20, drain[1] - 415.5, 14]])
  for (const x of [-481, 349]) box(p, alu, x, 446, -20, 8, 4, 318, 1)
  sleeve(p, silver, 363, drain[1], drain[2], 24, 19, 14, 'x')
  sleeve(p, seal, 353, 405, 110, 4, 23, 19, 'x')
  for (const x of [-395, 205]) {
    box(p, alu, x, 446, -20, 30, 4, 317, 1)
    for (const dx of [-13, 13]) box(p, alu, x + dx, 438, -20, 4, 12, 325, 1)
    screw(p, x, 439, 146)
  }
  for (const z of [-180, 140]) box(p, steel, -66, 439, z, 825, 10, 4, 1)
  for (const z of [82, 138]) bolt(p, 351, 405, z, 'x')
  finish(p)
}
function water() {
  const p = group(root, 'Water')
  for (const [i, y] of pipes.entries()) {
    const m = i ? red : blue
    const q = group(p, i ? 'Return' : 'Supply', 0, y, -36)
    sleeve(q, tube, 416, 0, 0, 212, 20, 15, 'x')
    for (const x of [330, 452, 499]) {
      sleeve(q, copper, x, 0, 0, 26, 29, 20, 'x')
      if (x !== 452) union(q, x, 0, 0, 16, 59, 29)
      for (const s of both) sleeve(q, silver, x + s * 10, 0, 0, 4, 30, 29, 'x')
    }
    sleeve(q, m, 475, 0, 0, 20, 23, 20, 'x')
    sleeve(q, silver, 516, 0, 0, 8, 22, 20, 'x')
    sleeve(q, copper, 391, 0, 0, 86, 32, 20, 'x')
    for (const x of [360, 422]) sleeve(q, copper, x, 0, 0, 10, 36, 32, 'x')
    pin(q, copper, 391, 0, 44, 20, 42)
    pin(q, silver, 391, 0, 71, 15, 12, 'z', 6)
    for (const x of [347, 435]) sleeve(q, seal, x, 0, 0, 2, 24, 20, 'x')
    for (const x of [360, 422])
      for (const k of both) {
        pin(q, copper, x, k * 21, 30, 6.5, 12)
        bolt(q, x, k * 21, 36)
      }
    for (const dz of [-7, 7]) sleeve(q, black, 391, 0, 44 + dz, 2, 21, 20, 'z')
    pin(q, skin, 391, 0, 85, 10, 16)
    box(q, m, 391, 0, 98, 26, 158, 11, 5)
    bolt(q, 391, 0, 103.5)

    tag(q, i ? 'CHWR' : 'CHWS', 391, i ? -49 : 49, 104, 35, 'paper').rotation.z = half
    finish(q)
  }
  // Pipe clips and a folded mounting channel connect the two valve assemblies.
  box(p, trim, 452, 732, -92, 46, 710, 6, 2)
  for (const y of pipes) {
    sleeve(p, alu, 452, y, -36, 12, 34, 29, 'x')
    box(p, alu, 452, y, -79, 18, 22, 22, 2)
    for (const dy of [-47, 47]) bolt(p, 452, y + dy, -89)
  }
  box(p, steel, 452, 380, -110, 46, 6, 42, 1)
  for (const x of [441, 463]) bolt(p, x, 383, -113, 'y')
  sleeve(p, trim, (375 + drain[0]) / 2, 405, 110, drain[0] - 375, 19, 14, 'x')
  for (const x of [389, 475, 513]) sleeve(p, silver, x, 405, 110, 16, 22, 19, 'x')
  sleeve(p, teal, 436, 405, 110, 60, 21, 19, 'x')
  sleeve(p, alu, 475, 405, 110, 12, 26, 22, 'x')
  box(p, trim, 479, 405, 80, 40, 16, 12, 2)
  box(p, trim, 490, 390, 80, 18, 16, 14, 2)
  bolt(p, 490, 413, 80, 'y')
  finish(p)
}
filter()
coil()
tray()
water()
// Backward curved centrifugal wheel with a stationary bell, spider and EC drive.
function fan() {
  const f = group(root, 'Fan', -75, 1290, -62)
  panelY(f, skin, 0, 0, 0, 604, 604, 9, [[0, 0, 167]], 12)
  turned(f, alu, [
    [180, 9],
    [180, 14],
    [161, 14],
    [142, 24],
    [132, 41],
    [132, 62],
    [127, 62],
    [127, 40],
    [136, 21],
    [158, 9],
    [180, 9],
  ])
  for (let j = 0; j < 12; j++) {
    const a = (j * Math.PI) / 6
    bolt(f, 171 * Math.cos(a), 14, 171 * Math.sin(a), 'y')
  }
  const rotor = group(f, 'Impeller')
  sleeve(rotor, teal, 0, 75, 0, 12, 257, 137)
  sleeve(rotor, alu, 0, 66, 0, 6, 144, 137)
  sleeve(rotor, rim, 0, 78, 0, 5, 260, 257)
  pin(rotor, trim, 0, 259, 0, 257, 6, 'y', 80)
  pin(rotor, rim, 0, 245, 0, 98, 22, 'y', 60)
  pin(rotor, skin, 0, 226, 0, 82, 16, 'y', 60)
  pin(rotor, trim, 0, 216, 0, 38, 4, 'y', 48)
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3
    bolt(rotor, 63 * Math.cos(a), 218, 63 * Math.sin(a), 'y', -1)
  }
  sleeve(rotor, alu, 0, 259, 0, 6, 260, 257, 'y')
  for (let i = 0; i < 9; i++) {
    const a = (i * 2 * Math.PI) / 9
    const s = new Shape()
      .moveTo(129, 57)
      .bezierCurveTo(183, 49, 215, 8, 237, -80)
      .lineTo(243, -77)
      .bezierCurveTo(222, 12, 187, 55, 132, 63)
      .closePath()
    const g = cached('swept', () =>
      new ExtrudeGeometry(s, { depth: 175, bevelEnabled: false, curveSegments: 20 }).rotateX(-half),
    )
    const blade = mesh(rotor, skin, g, 0, 81, 0)
    blade.rotation.y = a
    blade.name = 'BatchVane'
    for (const y of [69, 262])
      for (const [x, z] of [
        [156, -53],
        [227, 40],
      ]) {
        screw(
          rotor,
          x * Math.cos(a) + z * Math.sin(a),
          y,
          z * Math.cos(a) - x * Math.sin(a),
          'y',
          y === 69 ? -1 : 1,
        )
      }
  }
  finish(rotor)
  const spider = group(f, 'Spider')
  for (const x of [-277, 277])
    for (const z of [-277, 277]) {
      box(spider, alu, x, 14, z, 44, 10, 44, 4)
      box(spider, trim, x, 185, z, 24, 332, 24, 2)
      for (const d of [-16, 16]) bolt(spider, x + d, 19, z + d, 'y')
    }
  for (const z of [-277, 277]) box(spider, trim, 0, 362, z, 594, 22, 32, 3)
  for (const x of [-70, 70]) {
    box(spider, alu, x, 362, 0, 32, 22, 522, 3)
    for (const z of [-270, 270]) {
      box(spider, alu, x, 376, z, 32, 6, 54, 2)
      bolt(spider, x, 379, z, 'y')
    }
  }
  pin(spider, rim, 0, 308, 0, 100, 84, 'y', 60)
  pin(spider, black, 0, 264, 0, 38, 4, 'y', 40)
  for (let i = 0; i < 36; i++) {
    const a = (i * Math.PI) / 18
    box(spider, skin, 104 * Math.sin(a), 309, 104 * Math.cos(a), 6, 68, 10, 1).rotation.y = a
  }
  pin(spider, skin, 0, 350, 0, 113, 2, 'y', 60)
  for (const x of [-70, 70]) for (const z of [-57, 57]) bolt(spider, x, 373, z, 'y')
  box(spider, black, 126, 310, 0, 51, 66, 81, 6)
  box(spider, trim, 152.75, 310, 0, 2.5, 56, 75, 1)
  for (const z of [-26, 26]) for (const y of [289, 331]) screw(spider, 154, y, z, 'x')
  sleeve(spider, black, 126, 310, 54, 27, 12, 6, 'z')
  for (const z of [46, 60]) sleeve(spider, trim, 126, 310, z, 6, 14, 12, 'z')
  tag(spider, 'EC / 09', 0, 351.3, 0, 74, 'paper').rotation.x = -half
  finish(spider)
  finish(f)
}
const flangeHoles = []
for (const side of both) {
  for (let i = -2; i <= 2; i++) flangeHoles.push([i * 139, side * 228, 5.5])
  for (let i = -1; i <= 1; i++) flangeHoles.push([side * 308, i * 180, 5.5])
}
function roof() {
  const c = group(root, 'Cuff', 0, height)
  const [w, d] = supply
  for (const s of both) {
    const y = s < 0 ? 0 : 150
    panelY(c, alu, 0, y, 0, w + 68, d + 68, 10, [[0, 0, w, d], ...flangeHoles], 9)
    panelY(c, trim, 0, s < 0 ? 10 : 124, 0, 590, 430, 26, [[0, 0, w, d]])
    panelY(c, silver, 0, s < 0 ? 15 : 131, 0, 600, 440, 14, [[0, 0, 590, 430]])
    for (const x of [-250, -125, 0, 125, 250])
      for (const sign of both) screw(c, x, s < 0 ? 22 : 138, sign * 220, 'z', sign)
    for (const z of [-160, 0, 160])
      for (const sign of both) screw(c, sign * 300, s < 0 ? 22 : 138, z, 'x', sign)
  }
  // Shared corner positions across all the fabric folds. Cap only the two ends.
  const pos = [],
    uv = []
  function face(a, b, c, d) {
    pos.push(...a, ...b, ...c, ...a, ...c, ...d)
    uv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1)
  }
  function corner(i, j, outer) {
    const fold = [0, 4, 6, 4, 0, 1, 0, 3, 6, 3, 0, 1][j % 12] + outer
    const [x, z] = [
      [1, 1],
      [-1, 1],
      [-1, -1],
      [1, -1],
    ][i]
    return [x * (w / 2 + fold), 36 + (j * 88) / 24, z * (d / 2 + fold)]
  }
  for (let i = 0; i < 4; i++) {
    const k = (i + 1) % 4
    for (let j = 0; j < 24; j++) {
      const a = corner(i, j, 5),
        b = corner(k, j, 5),
        c = corner(k, j + 1, 5),
        e = corner(i, j + 1, 5)
      const f = corner(i, j, 0),
        g = corner(k, j, 0),
        h = corner(k, j + 1, 0),
        l = corner(i, j + 1, 0)
      face(a, e, c, b)
      face(f, g, h, l)
      if (j === 0) face(a, b, g, f)
      if (j === 23) face(e, l, h, c)
    }
  }
  const cloth = new BufferGeometry()
  cloth.setAttribute('position', new Float32BufferAttribute(pos, 3))
  cloth.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  cloth.computeVertexNormals()
  mesh(c, textile, cloth, 0, 0, 0)
  finish(c)
}
fan()
roof()
function louvre() {
  const p = group(root, 'Door', pivot[0], 0, pivot[1])
  const mid = 414
  // Eight millimetres in front of the knuckle axis, the rear return is 31 mm deep.
  bored(
    p,
    frost,
    mid,
    664,
    back,
    bladeEnd - 17,
    1000,
    39,
    [
      [0, 86, 712, 592],
      [246, -376, 129, 47],
    ],
    6,
  )
  bored(p, rim, mid, 750, back, 712, 592, 32, [[0, 0, 684, 558]], 4)
  for (let j = 0; j < 23; j++) {
    const y = 486 + j * 24
    box(p, skin, mid, y, -14, 684, 5, 32, 2).rotation.x = 0.61
    box(p, trim, mid, y - 9, -0.5, 684, 5, 4, 1)
  }
  for (const x of [211, 414, 617]) box(p, rim, x, 750, -28, 6, 558, 6, 1)
  for (const y of [227, 422, 1081]) {
    box(p, trim, mid, y, back - 3, 674, 24, 6, 2)
    for (const x of [92, 731]) screw(p, x, y, back - 6, 'z', -1)
  }
  for (const y of [338, 1106]) {
    pin(p, skin, 765, y, 10, 19, 4)
    pin(p, silver, 765, y, 13, 12, 2)
    box(p, rim, 765, y, 14.5, 3, 14, 1)
    pin(p, skin, 765, y, back - 3, 12, 6)
  }
  bored(p, skin, 660, 288, 8, 147, 62, 5, [[0, 0, 125, 43]], 6)
  box(p, black, 660, 288, back + 2, 129, 47, 4, 2)
  bored(p, skin, 660, 288, back + 4, 129, 47, 35, [[0, 0, 125, 43]])
  box(p, trim, 660, 303, 3, 125, 13, 13, 3)
  for (const x of [592, 728]) screw(p, x, 288, 13)
  tag(p, 'RETURN', mid, 1103, 8.4, 96, 'rack')
  for (const x of [78, 728]) for (const y of [185, 1143]) screw(p, x, y, 8)
  const h = group(root, 'Hinges')
  for (const y of [251, 704, 1090]) {
    pin(h, silver, pivot[0], y, pivot[1], 5.8, 124, 'y')
    for (const sign of both) {
      sleeve(h, rim, pivot[0], y + sign * 44, 408, 32, 11, 6)
      box(h, rim, -524, y + sign * 44, 395, 20, 30, 34, 2)
      bolt(h, -524, y + sign * 44, 412)
    }
    sleeve(p, skin, 0, y, 0, 52, 11, 6)
    box(p, skin, 20, y, 10, 38, 45, 5, 1)
    for (const sign of both) screw(p, 30, y + sign * 12, 12.5)
  }
  finish(p)
  finish(h)
}
louvre()
function shell() {
  const frame = group(root, 'Chassis'),
    shell = group(root, 'Shell'),
    side = group(root, 'RightCover'),
    front = group(root, 'Fascia')
  const hmi = group(root, 'Control'),
    bulk = group(root, 'Partitions')
  // Foundation. Recessed channels and isolator pads leave the centre clear.
  for (const s of both) {
    for (const z of [-326, 326]) {
      const studs = [-40, 40].flatMap((x) => both.map((t) => [x, t * 34, 8]))
      panelY(frame, seal, s * 431, 0, z, 116, 101, 12, studs, 4)
      box(frame, alu, s * 431, 16, z, 122, 8, 108, 2)
      for (const [x, v] of studs) bolt(frame, s * 431 + x, 12, z + v, 'y', -1)
    }
    box(frame, rim, s * 431, 55, 0, 134, 70, 792, 4)
    for (const z of [-320, 0, 320]) bolt(frame, s * 498, 56, z, 'x', s)
    box(frame, skin, 0, 62, 389 * s, 728, 55, 16, 2)
    for (const x of [-340, -170, 0, 170, 340]) screw(frame, x, 62, 397 * s, 'z', s)
  }
  box(frame, skin, 0, 107, 0, width, 34, depth, 5)
  box(frame, trim, 0, 127, -11, 960, 6, 762, 2)
  for (const s of both) {
    for (const z of [351, -375]) {
      box(frame, skin, s * 500, 970, z, 40, 1692, 44, 3)
      for (const y of [159, 900, 1780]) {
        if (z < 0 && s < 0 && y === 900) continue
        bolt(frame, s * 480, y, z, 'x', -s)
      }
    }
    // Stiffeners and fixed cradles under pan.
    box(frame, trim, s * 495, 364, -11, 24, 36, 684, 3)
    box(frame, trim, s * 496, 1268, -12, 30, 26, 682, 2)
  }
  for (const z of [64, -124]) {
    box(frame, skin, 0, 365, z, 966, 24, 34, 2)
    const wedge = new Shape()
      .moveTo(-476, 377)
      .lineTo(344, 377)
      .lineTo(344, 387)
      .lineTo(-476, 399)
      .closePath()
    mesh(frame, seal, new ExtrudeGeometry(wedge, { depth: 30, bevelEnabled: false }), 0, 0, z - 15)
  }
  for (const x of [-445, 255]) {
    box(frame, alu, x, 436, 252, 44, 26, 202, 2)
    box(frame, seal, x, 449.5, 252, 42, 1, 202)
    box(frame, skin, x, 398, 267, 28, 50, 34, 1)
    box(frame, trim, x, 1058, 196, 42, 12, 312, 2)
  }
  box(frame, skin, 0, 361, 268, 966, 24, 46, 2)

  // Front aperture and internal bulkhead. Air turns upwards only behind the coil.
  bored(frame, skin, -95, 665, 353, 770, 1000, 16, [[0, 85, 748, 609]], 4)
  // Frame the active fin area, outside the copper return bends. The flexible
  // gasket lands on the rear filter flange at Z = 61 and clears its fasteners.
  for (const x of [-471, 281]) box(bulk, trim, x, 750, 183, 8, 600, 340, 1)
  bored(bulk, trim, -95, 750, 8, 752, 600, 5, [[0, 0, 658, 560]], 3)
  bored(bulk, seal, -95, 750, 13, 730, 590, 48, [[0, 0, 716, 576]], 4)
  for (const x of [-425, 235]) {
    bored(
      bulk,
      seal,
      x,
      750,
      5,
      20,
      560,
      3,
      [-270, 0, 272].map((y) => [0, y, 4]),
    )
    for (const y of [480, 750, 1022]) screw(bulk, x, y, 13)
  }
  for (const y of [463, 1039]) box(bulk, seal, -95, y, 5.5, 640, 14, 5, 1)
  box(bulk, skin, -95, 1071, 168, 770, 14, 370, 2)
  box(bulk, seal, -95, 1059, -7, 700, 10, 20, 1)
  // Close the dry lower bay without obstructing the pan or its support rails.
  box(bulk, trim, -95, 434, 252, 646, 32, 202, 2)
  // Bridge above the tray without crossing the two channel flanges.
  box(bulk, trim, -95, 449, 79.5, 732, 2, 143, 0.5)
  for (const x of [-420.5, 230.5]) box(bulk, seal, x, 440, 252, 5, 20, 202, 1)
  // Rear return plenum. Folded ends land on the side baffles.
  for (const x of [-474, 301]) {
    box(bulk, skin, x, 864.5, -271, 12, 833, 250, 2)
    box(bulk, trim, x + (x < 0 ? 15 : -15), 750, -149, 18, 600, 5, 1)
  }
  box(bulk, skin, -86, 437, -289.5, 774, 10, 207, 2)
  // Floor of pressure chamber, four legs of the fan land around the bell.
  panelY(frame, trim, 0, 1281, -9.5, 960, 767, 9, [[-75, -52.5, 173]], 4)
  box(frame, skin, 0, 1151, 372, 960, 21, 6, 1)
  for (const sign of both) {
    box(frame, skin, 496 * sign, 1285, 0, 32, 8, 658, 1)
    box(frame, skin, sign * 472, 1507, 364, 16, 392, 19, 1)
  }

  for (const x of [-352, 202]) for (const z of [-339, 215]) bolt(frame, x, 1281, z, 'y', -1)
  panelY(frame, skin, 0, 1816, 0, width, depth, 24, [[0, 0, ...supply]], 7)
  const fasteners = group(root, 'RoofFixings')
  for (const [x, z] of flangeHoles) {
    pin(fasteners, silver, x, 1845, z, 5, 10, 'y')
    bolt(fasteners, x, 1850, z, 'y')
  }
  for (const x of [-480, 480]) for (const z of [-372, 0, 372]) screw(fasteners, x, 1840, z, 'y')
  for (const s of both) {
    const wall = s > 0 ? side : shell
    const holes = [...pipes.map((y) => [-36, y, 35]), [110, 405, 27]]
    for (const [a, b] of [
      [126, 1170],
      [1174, 1814],
    ]) {
      const y = (a + b) / 2
      panelX(
        wall,
        frost,
        s > 0 ? 520 : -538,
        y,
        -22,
        768,
        b - a,
        18,
        s < 0 ? [] : a === 126 ? holes.map(([z, h, r]) => [z + 22, h - y, r]) : [[321, 1420 - y, 26]],
        5,
      )
      for (const z of [-375, 333]) for (const v of [a + 29, y, b - 29]) screw(wall, s * 538, v, z, 'x', s)
      for (const z of [-310, 240]) box(wall, trim, s * 516, y, z, 8, b - a - 124, 26, 2)
    }
    for (const [z, y, r] of s === 1 ? holes : []) {
      sleeve(wall, black, 529, y, z, 18, r, r - 3, 'x')
      sleeve(wall, rim, 518, y, z, 4, r + 7, r - 3, 'x')
      const label = tag(
        wall,
        y === 405 ? 'DRAIN' : y === 490 ? 'CHWS' : 'CHWR',
        538.4,
        y + 55,
        z,
        86,
        'paper',
      )
      label.rotation.y = half
    }
    if (s > 0) {
      sleeve(wall, skin, 529, 1420, 299, 18, 26, 20, 'x')
      sleeve(wall, silver, 533, 1420, 299, 6, 20, 16, 'x')
      pin(wall, seal, 527, 1420, 299, 19.9, 6, 'x', 32)
      tag(wall, 'QF-25', 538.4, 1469, 299, 79, 'paper').rotation.y = half
      sleeve(hmi, black, 489.5, 1420, 299, 61, 19, 14, 'x')
      for (const x of [469, 510]) sleeve(hmi, trim, x, 1420, 299, 9, 22, 19, 'x')
    }
    for (const [y, dy] of [
      [640, 960],
      [1494, 522],
    ]) {
      for (const z of [-336, 248]) box(wall, trim, s * 538.25, y, z, 0.5, dy, 1.6)
    }
    // Corner caps
    box(wall, trim, s * 530, 990, 368, 20, 1652, 10, 3)
    bored(
      shell,
      frost,
      s * 269,
      970,
      -423,
      535,
      1688,
      16,
      [
        [0, 241 - 970, 134, 30],
        [0, 1598 - 970, 134, 30],
      ],
      4,
    )
    for (const y of [160, 610, 1172, 1778]) for (const x of [27, 492]) screw(shell, s * x, y, -423, 'z', -1)
    for (const y of [410, 870, 1360, 1700]) box(shell, trim, s * 244, y, -403, 450, 8, 8, 1)
  }
  box(shell, skin, 0, 970, -400, 37, 1692, 14, 1)
  tag(shell, 'CW / 02', -415, 1738, -423.4, 123, 'paper').rotation.y = Math.PI
  for (const x of [-269, 269]) {
    for (const y of [241, 1598]) {
      // Rear service pull, recessed behind a gasketed bezel.
      bored(shell, skin, x, y, -424.8, 158, 46, 1.8, [[0, 0, 134, 30]], 6)
      box(shell, black, x, y, -399, 146, 42, 2, 1)
      for (const dy of [-17, 17]) box(shell, trim, x, y + dy, -403.5, 140, 4, 7, 1)
      for (const dx of [-69, 69]) box(shell, trim, x + dx, y, -403.5, 4, 30, 7, 1)
      box(shell, alu, x, y + 9, -419, 134, 10, 8, 2)
    }
  }
  // Facade, floating shadow gaps between access leaves backed by folded rails.
  box(frame, skin, 0, 142, 399, width, 36, 51, 4)
  box(frame, teal, 0, 162, 397, 1070, 4, 44, 1)
  box(frame, skin, -111, 1169, 397, 852, 8, 46, 1)
  box(frame, trim, -537, 666, 387, 6, 998, 24, 2)
  box(frame, skin, -515, 666, 375.5, 38, 998, 5, 1)
  box(frame, skin, 311, 664.5, 390, 12, 1001, 36, 2)
  for (const y of [338, 1106]) {
    // Mating blocks behind the recessed locking cams, clear of the sweep.
    box(frame, trim, 281, y, 365, 62, 10, 10, 1)
    box(frame, rim, 311, y, 371, 10, 24, 6, 1)
    pin(frame, seal, 256, y, 370.5, 9, 1)
  }
  box(front, frost, -112, 1466, 397, 854, 586, 46, 6)
  box(front, skin, 0, 1789, 399, width, 54, 50, 4)
  box(front, teal, 0, 1760, 400, width - 4, 4, 44, 1)
  for (const y of [1207, 1724]) for (const x of [-502, 279]) bolt(front, x, y, 420)
  tag(front, 'CW / 02', -392, 1656, 420.4, 193)
  for (const y of [1207, 1724]) box(front, trim, 279, y, 369, 62, 32, 10, 2)
  for (const x of [-442, 283]) {
    box(front, skin, x, 1466, 369, 20, 256, 10, 2)
  }

  for (const y of [1237, 1530]) box(front, trim, -105, y, 369, 716, 26, 10, 2)
  bored(
    hmi,
    skin,
    429,
    961,
    376,
    222,
    1592,
    44,
    Array.from({ length: 8 }, (_, i) => [0, 464 + 15 * i - 961, 144, 8]),
    6,
  )
  box(hmi, black, 429, 517, 374, 154, 140, 2, 1)
  for (const x of [354, 504]) box(hmi, rim, x, 517, 375.5, 4, 138, 1)
  box(hmi, rim, 429, 1486, 421, 197, 163, 4, 6)
  box(hmi, glass, 429, 1495, 423.5, 176, 100, 1, 1)
  tag(hmi, 'Climate', 429, 1495, 424.3, 170, 'screen')
  for (let i = 0; i < 4; i++) {
    pin(hmi, i === 0 ? led : trim, 355 + i * 18, 1424, 424, 4, 2)
  }
  for (const [i, x] of [449, 474, 499].entries()) {
    box(hmi, trim, x, 1424, 423.9, 19, 13, 1.8, 1)
    if (i === 2) tag(hmi, 'OK', x, 1424, 424.95, 16, 'paper')
    else
      for (const k of both)
        box(hmi, black, x + k * 2, 1424, 424.91, 5, 1.1, 0.1).rotation.z = k * (i === 0 ? 1 : -1) * 0.65
  }
  tag(hmi, 'QF-25', 429, 1337, 420.4, 86, 'paper')
  for (const y of [282, 1114, 1696]) {
    pin(hmi, black, 485, y, 421, 14, 2)
    pin(hmi, silver, 485, y, 423, 9, 2)
    box(hmi, rim, 485, y, 424.4, 11, 2, 0.8)
  }
  for (let i = 0; i < 8; i++) {
    box(hmi, trim, 429, 468 + 15 * i, 422, 148, 3, 4, 1)
  }
  // Control enclosure and fan harness, terminated at two glands.
  box(hmi, trim, 398, 1448, 299, 122, 298, 154, 5)
  box(hmi, skin, 398, 1448, 217, 114, 275, 10, 3)
  for (const x of [354, 442]) for (const y of [1327, 1569]) screw(hmi, x, y, 212, 'z', -1)
  sleeve(hmi, black, 323, 1580, 263, 28, 12, 6, 'x')
  const lead = group(hmi, 'FanHarness')
  bend(lead, black, 5, [51, 1600, 5.5], [51, 1600, 176], [109, 1580, 263], [309, 1580, 263])
  finish(lead)
  for (const p of [frame, shell, side, front, hmi, bulk, fasteners]) finish(p)
}
shell()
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

const open = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), angle(90)).toArray()
const shut = [0, 0, 0, 1],
  rest = root.getObjectByName('Filter').position.toArray(),
  out = [rest[0], rest[1], rest[2] + travel / 1000]
// Positive Y rotation, with the trailing ends of the vanes swept towards +Z.
const phases = [0, 1, 2, 3, 4]
const slowTurn = new AnimationClip('ImpellerStudy', 4, [
  new QuaternionKeyframeTrack(
    'Impeller.quaternion',
    phases,
    phases.flatMap((i) => new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), i * half).toArray()),
  ),
])
const clip = new AnimationClip('FilterAccess', 5, [
  new QuaternionKeyframeTrack('Door.quaternion', [0, 1.2, 3.8, 5], [...shut, ...open, ...open, ...shut]),
  new VectorKeyframeTrack('Filter.position', [1.2, 2, 3, 3.8], [...rest, ...out, ...out, ...rest]),
])
await saveMetalwork(root, 'precision-ac', import.meta.url, maps, [clip, slowTurn])
for (const [node, name] of parts) {
  const part = root.getObjectByName(node).clone()
  part.position.set(0, 0, 0)
  await saveMetalwork(part, name, import.meta.url, maps, node === 'Fan' ? [slowTurn] : [])
}

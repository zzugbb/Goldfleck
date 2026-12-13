import {
  BoxGeometry,
  BufferGeometry,
  LatheGeometry,
  Vector2,
  CylinderGeometry,
  TubeGeometry,
  CatmullRomCurve3,
  Vector3,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial,
  Path,
  Shape,
} from 'three'
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { createCondenser } from '../heat-rejection/condenser.ts'
import { createModel } from '../dry-cooler/model.ts'
import { yard, gate, bay, stations, pad, road, level } from './layout.ts'
import { save } from './finish.mjs'

function finish(name, color, roughness = 0.86, metalness = 0) {
  const m = new MeshStandardMaterial({ color, roughness, metalness })
  m.name = name
  return m
}
const slab = [0xb2afa5, 0xb5b3aa, 0xbcb8b0, 0xb3afa7].map((c, i) => finish('Cast slab ' + i, c))
const concrete = finish('Cast precast', 0xc7c4ba)
const curb = finish('Cast curb', 0xd5d1c5)
const bed = finish('Cast bedding', 0x988e7c)
const seal = finish('Joint sealant', 0x49473e)
const asphalt = finish('Asphalt', 0x515558)
const white = finish('Paint white', 0xfffbed)
const ochre = finish('Paint yellow', 0xea9714, 0.71)
const dark = finish('Paint graphite', 0x303d3c)
const laneYellow = finish('Paint yellow road', 0xffbe3c, 0.74)
const laneWhite = finish('Paint white road', 0xfffdee, 0.74)
const lens = finish('Amber lens', 0xec7a0e, 0.25, 0.14)
const prism = finish('Lens ribs', 0xffbc47, 0.23, 0.19)
const metal = finish('Galvanized', 0xc4c9c9, 0.38, 0.76)
const steel = finish('Steel', 0x7e8989, 0.42, 0.7)
const sides = [-1, 1]
function group(parent, name, x = 0, y = 0, z = 0) {
  const g = new Group()
  g.name = name
  g.position.set(x, y, z)
  parent?.add(g)
  return g
}
function mesh(parent, name, geom, material, x, y, z, projection) {
  const m = new Mesh(geom, material)
  m.position.set(x, y, z)
  m.name = name
  parent.add(m)
  if (/^(Cast|Paint|Asphalt)/.test(material.name)) {
    const p = geom.attributes.position
    const uv = [],
      size = material === asphalt || material.name.endsWith(' road') ? 0.57 : material === bed ? 1.35 : 0.695
    for (let i = 0; i < p.count; i++) {
      const h = projection ? 0 : material.name.startsWith('Paint') ? y - 0.00065 : y + p.getY(i)
      uv.push(
        ((projection?.x ?? x) + p.getX(i) + 0.94 * h) / size,
        ((projection?.z ?? z) + p.getZ(i) + 0.97 * h) / size,
      )
    }
    geom.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  }
  return m
}
function box(g, name, mat, x, y, z, w, h, d, r = 0) {
  return mesh(g, name, r ? new RoundedBoxGeometry(w, h, d, 2, r) : new BoxGeometry(w, h, d), mat, x, y, z)
}
function stripe(g, x, z, w, d, m = white, y = 0) {
  return box(g, 'Stripe', m, x, y + 0.00065, z, w, 0.0013, d)
}
// One continuous helical profile rather than a stack of separate rings.
// Heights are relative to the finished foundation, including the embedded end.
function threadedRod() {
  const vertices = [],
    indices = [],
    uv = []
  const slices = 36,
    pitch = 0.0015,
    steps = 54
  for (let j = 0; j <= steps; j++) {
    const h = 0.0125 + (j * pitch) / 6
    for (let i = 0; i <= slices; i++) {
      const a = (i / slices) * Math.PI * 2
      const phase = (i / slices - j / 6 + steps) % 1
      const flank = Math.min(1, Math.max(0, (Math.abs(phase - 0.5) - 0.085) / 0.33))
      const r = Math.min(0.00435 + 0.00065 * flank, 0.00415 + (0.026 - h))
      vertices.push(r * Math.sin(a), h, r * Math.cos(a))
      uv.push(i / slices, j / steps)
      if (j && i) {
        const k = j * (slices + 1) + i
        indices.push(k - slices - 2, k - slices - 1, k, k - slices - 2, k, k - 1)
      }
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(vertices, 3))
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  g.setIndex(indices)
  g.computeVertexNormals()
  const section = [
    [0, -0.106],
    [0.005, -0.106],
    [0.005, 0.0125],
    [0.00434, 0.0125],
    [0.00434, 0.0255],
    [0.00415, 0.026],
    [0, 0.026],
  ]
  const spindle = new LatheGeometry(
    section.map(([r, y]) => new Vector2(r, y)),
    slices,
  )
  return mergeGeometries([spindle, g])
}
const studGeometry = threadedRod()

// Local detailing of the yard sample. Support profiles are illustrative.
// Tie each folded leg to the rail and close the intake perimeter without
// covering the slotted lifting holes or the mounting plates.
function condenserFrame({ root, anchors }) {
  const zinc = root.getObjectByName('Galvanized base rail').material
  for (const { x, z } of anchors) {
    const s = Math.sign(z)
    box(root, 'Leg seat web', zinc, x, 0.499, s * 0.5275, 0.106, 0.075, 0.004, 0.001)
    box(root, 'Leg seat flange', zinc, x, 0.459, s * 0.55, 0.114, 0.005, 0.049, 0.001)
    for (const k of sides) {
      box(root, 'Leg seat return', zinc, x + k * 0.055, 0.4985, s * 0.552, 0.004, 0.074, 0.052, 0.001)
    }
  }
  for (const s of sides) {
    box(root, 'Intake side rail', zinc, -0.09, 0.465, s * 0.522, 2.364, 0.006, 0.104, 0.001)
    box(root, 'Intake side fold', zinc, -0.09, 0.479, s * 0.475, 2.36, 0.03, 0.004, 0.001)
  }
  for (const x of [-1.264, 1.084]) box(root, 'Intake end rail', zinc, x, 0.509, 0, 0.023, 0.078, 0.961, 0.002)
  // Flat passages run across the fin bank. Batch the repeated section.
  const passages = []
  for (let j = -14; j <= 14; j++) {
    passages.push(new BoxGeometry(2.334, 0.038, 0.002).translate(-0.09, 0.511, j * 0.032))
  }
  mesh(root, 'Flat coil passages', mergeGeometries(passages), zinc, 0, 0, 0)
  for (const fan of root.children.filter((n) => n.name === 'Direct-drive EC fan')) {
    const motor = fan.children.find((n) => n.geometry?.type === 'CylinderGeometry' && n.position.y < 0)
    motor.name = 'EC motor'
    box(fan, 'Motor support rail', zinc, 0, -0.071, 0, 0.061, 0.032, 1.14, 0.003)
    mesh(fan, 'Motor saddle', new CylinderGeometry(0.094, 0.094, 0.007, 40), steel, 0, -0.056, 0)
    for (const s of sides) {
      box(fan, 'Motor end bracket', zinc, 0, -0.071, s * 0.574, 0.101, 0.091, 0.008, 0.002)
      mesh(fan, 'Motor fixing', new CylinderGeometry(0.0055, 0.0055, 0.005, 6), steel, 0, -0.05, s * 0.088)
    }
  }
}

// Form the 4 mm sheet around a 3 mm inside radius. The straight portions
// end at the tangencies. Keep the slot and the upright's lifting hole fixed.
function foldedFoot(root, part) {
  const { position: p, geometry, material } = part
  const s = Math.sign(p.z)
  const web = 0.03,
    radius = 0.003,
    wall = 0.004
  const start = web - radius,
    rise = radius + wall
  const arc = (shape, r) => shape.absarc(start, rise, r, -Math.PI / 2, 0, false)
  // Profile coordinates are outward distance from the anchor and height.
  function across(shape, width) {
    return new ExtrudeGeometry(shape, { depth: width, bevelEnabled: false, curveSegments: 6 })
      .translate(0, 0, -width / 2)
      .rotateY((-s * Math.PI) / 2)
  }
  if (part.name === 'Folded leg return') {
    const shape = new Shape()
    shape.moveTo(-web, wall)
    shape.lineTo(start, wall)
    arc(shape, radius)
    // Relieve the return at the bracket, leaving the outside wall intact.
    shape.lineTo(web, 0.4565)
    const relief = web - wall - 0.001
    shape.lineTo(relief, 0.4565)
    shape.lineTo(relief, 0.532)
    shape.lineTo(-web, 0.532)
    shape.closePath()
    part.geometry = across(shape, wall)
    p.set(p.x, 0, s * 0.4995)
  } else if (part.name === 'Slotted folded leg upright') {
    const a = geometry.attributes.position
    for (let i = 0; i < a.count; i++) if (a.getY(i) + p.y < rise) a.setY(i, rise - p.y)
    p.z = s * (0.4995 + web) + (s < 0 ? -wall : 0)
  } else if (part.name === 'Obround anchor slot') {
    // The base is rotated -90° about X, so local Y runs opposite world Z.
    const a = geometry.attributes.position
    for (let i = 0; i < a.count; i++) if (-s * a.getY(i) > start) a.setY(i, -s * start)
    const bend = new Shape()
    arc(bend, rise)
    bend.lineTo(web, rise)
    bend.absarc(start, rise, radius, 0, -Math.PI / 2, true)
    bend.closePath()
    const g = across(bend, 0.093)
    // Smooth only the cylindrical skins. Keep the cut faces square.
    const normals = g.attributes.normal,
      vertices = g.attributes.position
    for (let i = 0; i < vertices.count; i++) {
      const ny = normals.getY(i),
        nz = normals.getZ(i)
      if (Math.abs(ny) < 1e-5 || Math.abs(nz) < 1e-5) continue
      const y = vertices.getY(i) - rise,
        z = vertices.getZ(i) - s * start
      const k = Math.sign(ny * y + nz * z) / Math.hypot(y, z)
      normals.setXYZ(i, 0, k * y, k * z)
    }
    mesh(root, 'Foot bend', g, material, p.x, 0, p.z)
  }
}

// Terminate both 108 mm wings at the tangencies of a single formed corner.
// Keep the free ends rounded and the lifting holes in the source coordinates.
function dryLegCorners(root) {
  const half = 0.054,
    thickness = 0.004,
    outer = 0.006
  const bottom = 0.005,
    top = 0.544,
    height = (top - bottom) / 2
  for (const wing of [...root.children]) {
    const alongX = wing.name === 'Long wing of folded leg with lifting hole'
    if (!alongX && wing.name !== 'Short wing of folded leg with lifting hole') continue
    const { x, z } = wing.position
    const sx = Math.sign(x),
      sz = Math.sign(z)
    // Local +X on the short wing points toward world -Z.
    const towardCorner = alongX ? sx : -sz
    const free = -towardCorner * half,
      tangent = towardCorner * (half - outer)
    const r = 0.005
    const profile = new Shape()
    profile.moveTo(tangent, -height)
    profile.lineTo(free + towardCorner * r, -height)
    profile.quadraticCurveTo(free, -height, free, -height + r)
    profile.lineTo(free, height - r)
    profile.quadraticCurveTo(free, height, free + towardCorner * r, height)
    profile.lineTo(tangent, height)
    profile.closePath()
    const hole = new Path()
    hole.absarc(0, 0.393 - wing.position.y, 0.013, 0, 2 * Math.PI, true)
    profile.holes.push(hole)
    wing.geometry = toCreasedNormals(
      new ExtrudeGeometry(profile, { depth: thickness, bevelEnabled: false, curveSegments: 26 }),
      Math.PI / 6,
    )

    if (!alongX) continue
    const inner = outer - thickness
    const section = [
      [inner, bottom],
      [outer, bottom],
      [outer, top],
      [inner, top],
      [inner, bottom],
    ]
    const turn = new LatheGeometry(
      section.map(([a, b]) => new Vector2(a, b)),
      16,
      Math.atan2(sx, sz) - Math.PI / 4,
      Math.PI / 2,
    )
    // Continue the grain along the column at the same scale as the wings.
    const { uv, position } = turn.attributes
    for (let i = 0; i < uv.count; i++)
      uv.setXY(i, tangent + (uv.getX(i) * outer * Math.PI) / 2, position.getY(i) - wing.position.y)
    // The radial skins are cylindrical. Keep both rims flat, without
    // interpolating the cap normals across the full height of the column.
    mesh(
      root,
      'Leg heel bend',
      toCreasedNormals(turn, Math.PI / 6),
      wing.material,
      x + sx * (half - outer),
      0,
      z + (sz > 0 ? thickness : 0) - sz * outer,
    )
  }
}

// The source equipment is shared with other works. Refine only the copies
// exported for this site, keeping their factory hole centres and dimensions.
function dressUnit(unit, dry) {
  const { root } = unit
  if (!dry) {
    for (const n of [...root.children]) {
      const p = n.position
      const side = Math.sign(p.z)
      foldedFoot(root, n)
      if (n.name === 'Galvanized base rail') n.scale.x = 2.492 / 2.5
      if (!n.name && Math.abs(p.y - 0.503) < 0.00001 && Math.abs(Math.abs(p.z) - 0.5405) < 0.00001)
        p.z = side * (0.4995 + 0.035)
    }
    condenserFrame(unit)
    // Close the two reveals between the existing cover, enclosure and bottom.
    const cabinet = root.getObjectByName('Weatherproof electrical cabinet')
    box(root, 'Cover weather seal', seal, 1.326, 0.642, -0.13, 0.007, 0.249, 0.85, 0.002)
    box(root, 'Cabinet lower fold', cabinet.material, 1.243, 0.506, -0.13, 0.159, 0.024, 0.873, 0.003)
    // The original pipe ends are open single surfaces. Retain their centres
    // and outside diameters and turn the walls back into the bores.
    for (const [name, { position, diameter }] of Object.entries(unit.ports)) {
      const pipe = root.getObjectByName(name)
      const { points } = pipe.geometry.parameters.path
      // Pin the first 100 mm straight and coaxial with the turned bore.
      const path = new CatmullRomCurve3([
        position,
        position.clone().add(new Vector3(0, 0.1, 0)),
        ...points.slice(1),
      ])
      pipe.geometry = new TubeGeometry(path, 48, diameter / 2, 32, false)
      const end = points.at(-1)
      const r = diameter / 2
      const collar = [
        [r - 0.0005, 0],
        [r + 0.005, 0],
        [r + 0.005, 0.004],
        [r + 0.004, 0.006],
        [r - 0.0005, 0.006],
        [r - 0.0005, 0],
      ]
      mesh(
        root,
        'Tube collar',
        new LatheGeometry(
          collar.map(([a, h]) => new Vector2(a, h)),
          32,
        ).rotateZ(-Math.PI / 2),
        seal,
        1.163,
        end.y,
        end.z,
      )
      const profile = [
        [r, 0],
        [r - 0.0003, -0.00025],
        [r - 0.001, -0.00025],
        [r - 0.0012, 0],
        [r - 0.0012, 0.072],
      ]
      const copper = root.getObjectByName('hot-gas-in').material
      const { x, y, z } = position
      mesh(
        root,
        'Copper lip',
        new LatheGeometry(
          profile.reverse().map(([a, h]) => new Vector2(a, h)),
          32,
        ),
        copper,
        x,
        y,
        z,
      )
      mesh(root, 'Bore shade', new CylinderGeometry(r - 0.0011, r - 0.0011, 0.001, 32), seal, x, y + 0.071, z)
    }
    for (const point of Object.values(unit.electrical)) {
      mesh(
        root,
        'Entry blank',
        new CylinderGeometry(0.013, 0.012, 0.004, 24),
        steel,
        point.x,
        point.y - 0.0006,
        point.z,
      )
    }
    for (const s of sides)
      for (const z of [-0.29, 0.03]) {
        const x = s > 0 ? 1.3375 : -1.3375
        mesh(
          root,
          'Cover fastener',
          new CylinderGeometry(0.006, 0.006, 0.003, 16).rotateZ(Math.PI / 2),
          steel,
          x,
          0.747,
          z,
        )
      }
    for (const s of sides)
      for (const x of [-0.71, 0.53])
        for (const k of sides) {
          mesh(
            root,
            'Service latch',
            new CylinderGeometry(0.007, 0.007, 0.004, 20).rotateX(Math.PI / 2),
            steel,
            x + k * 0.193,
            0.619,
            s * 0.5888,
          )
          box(root, 'Latch slot', seal, x + k * 0.193, 0.619, s * 0.5908, 0.008, 0.0015, 0.00035, 0.0001)
        }
  } else {
    dryLegCorners(root)
    root.traverse((n) => {
      if (n.name === 'Motor support between end panel and divider') n.scale.y = 0.024 / 0.026
    })
    // The apron is recessed one millimetre behind the upper door.
    for (const n of root.children) {
      const { x, y, z } = n.position
      if (!n.name && x < 0 && Math.abs(y - 0.475) < 1e-6 && Math.abs(Math.abs(z) - 0.49) < 1e-6) {
        n.name = 'Apron fixing'
        n.position.x += 0.001
      }
    }
    for (const { x, y, z } of Object.values(unit.electrical))
      mesh(root, 'Knockout sleeve', new CylinderGeometry(0.0108, 0.0108, 0.02, 24), steel, x, y + 0.01, z)
    // At the closed ends of both spun copper stubs, the lathe collapses a
    // ring onto its axis. Supply the outer and inner pole normals explicitly.
    root.traverse((n) => {
      if (n.name !== 'Factory spun-shut copper connection') return
      const { position, normal } = n.geometry.attributes
      for (let k = 0; k < position.count; k++) {
        if (position.getX(k) === 0 && position.getZ(k) === 0)
          normal.setXYZ(k, 0, position.getY(k) > 0 ? 1 : -1, 0)
      }
    })
    // Fix the access cover clear of the pipe collars.
    for (const z of [-0.498, 0.498])
      for (const y of [0.61, 0.919]) {
        mesh(
          root,
          'Access washer',
          new CylinderGeometry(0.008, 0.008, 0.002, 20).rotateZ(Math.PI / 2),
          steel,
          -1.1625,
          y,
          z,
        )
        mesh(
          root,
          'Access fixing',
          new CylinderGeometry(0.005, 0.005, 0.0028, 6).rotateZ(Math.PI / 2),
          metal,
          -1.1646,
          y,
          z,
        )
      }
  }
  // Spread the local metal grain consistently across long side panels.
  const zinc = new Map()
  const footPlate = finish('Zinc foot plate', 0x899797, 0.64, 0.68)
  root.traverse((n) => {
    if (/^(Obround anchor slot|Equal-arm L-shaped foot|Foot bend)/.test(n.name)) n.material = footPlate
    if (!n.isMesh || n.material.metalness < 0.6 || n.material.map) return
    if (!/panel|rail|cabinet|folded|leg|foot|anchor slot|fan deck/i.test(n.name)) return
    if (!zinc.has(n.material)) {
      const mat = n.material.clone()
      mat.name = 'Zinc ' + mat.color.getHexString()
      zinc.set(n.material, mat)
    }
    n.material = zinc.get(n.material)
    const g = n.geometry,
      p = g.attributes.position
    const uv = []
    const scale = /leg|foot|anchor slot/i.test(n.name) ? 0.23 : 1
    for (let k = 0; k < p.count; k++)
      uv.push(
        (p.getX(k) + 0.73 * p.getZ(k)) / (0.32 * scale),
        (p.getY(k) + 0.94 * p.getZ(k)) / (0.39 * scale),
      )
    g.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  })
}

const root = group(null, 'COOLING_YARD')
const pavement = group(root, 'PAVEMENT')
const half = yard.width / 2,
  edge = yard.depth / 2
box(pavement, 'Subbase', bed, 0, -0.255, 0, yard.width, 0.17, yard.depth, 0.009)
box(pavement, 'Seal backing', seal, 0, -0.085, 0, yard.width - 0.012, 0.15, yard.depth - 0.012)
const cols = 4,
  rows = 5,
  w = yard.width / cols,
  d = yard.depth / rows
for (let i = 0; i < cols; i++)
  for (let j = 0; j < rows; j++) {
    const x = w * (i + 0.5) - half,
      z = d * (j + 0.5) - edge
    box(
      pavement,
      'Panel ' + i + '-' + j,
      slab[(i * 3 + j * j + j * 2) % 4],
      x,
      -0.085,
      z,
      w - 0.011,
      0.17,
      d - 0.011,
      0.006,
    )
  }
const verge = group(root, 'EDGE_STONES')
function kerbs(g, x, z, length, rot, limit = false) {
  const course = group(g, 'Course', x, 0, z)
  course.rotation.y = rot
  const count = Math.ceil(length / 0.95),
    pitch = length / count
  // Recess the bed 3 mm on each side. A flush bedding face flickers
  // against the stone wherever the two courses overlap vertically.
  box(course, 'Mortar', bed, 0, -0.177, 0, length, 0.326, 0.158, 0.006)
  for (let k = 0; k < count; k++) {
    const stone = box(
      course,
      'Chamfered kerb',
      k % 3 ? curb : slab[2],
      pitch * (k + 0.5) - length / 2,
      0.035,
      0,
      pitch - 0.006,
      0.15,
      0.164,
      0.012,
    )
    if (limit) {
      const p = stone.geometry.attributes.position
      for (let i = 0; i < p.count; i++) {
        const t = (stone.position.x + p.getX(i)) / length + 0.5
        const h = p.getY(i) + 0.075
        p.setY(i, -0.075 + h * (1 - 0.74 * t))
      }
      stone.geometry.computeVertexNormals()
    }
  }
}
for (const s of sides) kerbs(verge, s * (half + 0.082), 0, yard.depth, -Math.PI / 2)
kerbs(verge, 0, -edge - 0.082, yard.width + 0.328, 0)
const throat = group(root, 'ENTRY')
const run = gate.end - gate.start,
  mid = (gate.start + gate.end) / 2
// Cross the apron without a step. The top edge matches both finished grades.
for (let i = 0; i < 4; i++) {
  const b = gate.width / 4
  const piece = box(
    throat,
    'Ramp ' + i,
    concrete,
    gate.x + (i - 1.5) * b,
    -0.085,
    mid,
    b - 0.006,
    0.17,
    run,
    0.003,
  )
  const p = piece.geometry.attributes.position
  for (let j = 0; j < p.count; j++) p.setY(j, p.getY(j) + level(mid + p.getZ(j)))
  piece.geometry.computeVertexNormals()
}
// Sloped bedding and a recessed, continuous joint seal below the ramp edges.
for (const [name, mat, y, h] of [
  ['Ramp bed', bed, -0.255, 0.17],
  ['Backing', seal, -0.084, 0.155],
]) {
  const inset = mat === seal ? 0.012 : 0
  const layer = box(throat, name, mat, gate.x, y, mid, gate.width - inset, h, run - inset, 0.002)
  const p = layer.geometry.attributes.position
  for (let j = 0; j < p.count; j++) {
    if (name === 'Backing' || p.getY(j) > 0) p.setY(j, p.getY(j) + level(mid + p.getZ(j)))
  }
  layer.geometry.computeVertexNormals()
}
for (const z of [gate.start, gate.end]) {
  box(throat, 'Flush joint seal', seal, gate.x, level(z) - 0.008, z, gate.width - 0.004, 0.009, 0.019, 0.0015)
}
for (const s of sides) {
  const x = gate.x + (s * gate.width) / 2
  kerbs(throat, x + s * 0.082, mid, run, -Math.PI / 2, true)
}
// Each taper has recessed amber delineators on its sloping top.
for (const s of sides) {
  const x = gate.x + s * (gate.width / 2 + 0.082)
  for (let j = 0; j < 2; j++)
    for (let k = 0; k < 2; k++) {
      const t = (j + 0.32 + k * 0.36) / 2
      const z = gate.start + run * t
      const cap = group(throat, 'Reflector', x, 0.11 - 0.111 * t, z)
      cap.rotation.x = Math.atan(0.111 / run)
      box(cap, 'Cradle', steel, 0, 0.002, 0, 0.105, 0.007, 0.149, 0.003)
      box(cap, 'Perimeter gasket', seal, 0, 0.0055, 0, 0.089, 0.003, 0.113, 0.0014)
      for (const sign of sides) {
        mesh(cap, 'Socket', new CylinderGeometry(0.0054, 0.0068, 0.0028, 24), metal, 0, 0.006, sign * 0.065)
        mesh(
          cap,
          'Socket insert',
          new CylinderGeometry(0.0027, 0.0027, 0.0005, 6),
          seal,
          0,
          0.0074,
          sign * 0.065,
        )
      }
      box(cap, 'Lens', lens, 0, 0.009, 0, 0.08, 0.006, 0.103, 0.0025)
      const rib = new CylinderGeometry(0.00155, 0.00155, 0.072, 5).rotateZ(Math.PI / 2)
      for (let n = -8; n <= 8; n++) mesh(cap, 'Flute', rib, prism, 0, 0.012, n * 0.0055)
    }
}
kerbs(throat, half + 0.082, mid - 0.082, run - 0.164, -Math.PI / 2)
const east = gate.x + gate.width / 2 + 0.164
box(throat, 'Shoulder', slab[2], (half + east) / 2, -0.17, mid - 0.082, half - east, 0.34, run - 0.164, 0.007)
kerbs(throat, (half + 0.164 + east) / 2, gate.end - 0.082, half + 0.164 - east, 0)
const street = group(root, 'MAIN_ROAD', 0, -gate.drop, road.z)
box(street, 'Base course', bed, 0, -0.22, 0, 11.8, 0.184, road.depth, 0.005)
box(street, 'Wearing course', asphalt, 0, -0.065, 0, 11.8, 0.13, road.depth, 0.005)
for (let i = -2; i < 3; i++) stripe(street, i * 2.38, 0, 1.18, 0.092, laneYellow)
stripe(street, 0, road.depth / 2 - 0.2, 11.8, 0.11, laneWhite)
stripe(street, 3.75, -road.depth / 2 + 0.19, 4.3, 0.11, laneWhite)
for (let i = 0; i < 6; i++)
  stripe(street, gate.x + ((i - 2.5) * gate.width) / 6, -road.depth / 2 + 0.19, 0.59, 0.095, laneWhite)
// Trim paint to each finished slab. A stripe is still one selectable object
// even where a recessed expansion joint divides the paint film.
function clip(poly, axis, boundary, sign) {
  const result = []
  let prev = poly.at(-1)
  for (const next of poly) {
    const a = (prev[axis] - boundary) * sign,
      b = (next[axis] - boundary) * sign
    if (a * b < 0) {
      const t = a / (a - b)
      result.push(prev.map((v, i) => v + t * (next[i] - v)))
    }
    if (b >= 0) result.push(next)
    prev = next
  }
  return result
}
function marking(name, poly, color) {
  const paint = group(marks, name)
  for (let i = 0; i < cols; i++)
    for (let j = 0; j < rows; j++) {
      const x = i * w - half - bay.x,
        z = j * d - edge - bay.z
      let part = poly
      for (const [axis, edge, sign] of [
        [0, x, 1],
        [0, x + w, -1],
        [1, z, 1],
        [1, z + d, -1],
      ]) {
        part = clip(part, axis, edge + sign * 0.0115, sign)
      }
      if (part.length < 3) continue
      const outline = new Shape()
      part.forEach(([u, v], k) => outline[k ? 'lineTo' : 'moveTo'](u, -v))
      outline.closePath()
      const strip = new ExtrudeGeometry(outline, { depth: 0.0012, bevelEnabled: false }).rotateX(-Math.PI / 2)
      // Project the paint at the same coordinates as the supporting slab.
      mesh(paint, 'Paint film', strip, color, 0, 0, 0, bay)
    }
  return paint
}
function line(name, x, z, b, l, color = white) {
  return marking(
    name,
    [
      [-1, -1],
      [-1, 1],
      [1, 1],
      [1, -1],
    ].map(([u, v]) => [x + (u * b) / 2, z + (v * l) / 2]),
    color,
  )
}
const marks = group(root, 'SERVICE_BAY', bay.x, 0, bay.z)
for (const s of sides) {
  const side = line('Parking side', (s * bay.width) / 2, 0, 0.095, bay.depth + 0.095)
  // Keep the stripe origin at its centre for layout/measurement clients.
  side.position.x = (s * bay.width) / 2
  for (const m of side.children) m.position.x -= side.position.x
  for (const a of sides) line('Corner', s * (bay.width / 2 - 0.395), (a * bay.depth) / 2, 0.695, 0.095)
}
const rail = 0.045,
  left = 1.68 + rail / 2,
  right = 2.22 - rail / 2
for (const x of [1.68, 2.22]) line('Hatch edge', x, 0, rail, 5.54, ochre)
for (let i = -3; i <= 3; i++) {
  const z = i * 0.79
  marking(
    'Hatch',
    [
      [left, z - 0.385],
      [left, z - 0.235],
      [right, z + 0.385],
      [right, z + 0.235],
    ],
    ochre,
  )
}
marking(
  'Reverse arrow',
  [
    [0, 3.99],
    [0.593, 4.54],
    [0.515, 4.627],
    [0.06, 4.206],
    [0.06, 5.58],
    [-0.06, 5.58],
    [-0.06, 4.206],
    [-0.515, 4.627],
    [-0.593, 4.54],
  ],
  white,
)
// Separate the strokes from the stem before clipping so their
// disconnected ends stay separate, leaving the stencil bridge open.
line('Parking letter stem', -0.245, -1.94, 0.13, 0.9)
for (const [start, end] of [
  [-2.39, -2.269],
  [-1.988, -1.87],
]) {
  line('Parking letter bar', -0.099, (start + end) / 2, 0.162, end - start)
}
marking(
  'Parking letter bowl',
  [
    [0.02, -2.39],
    [0.208, -2.39],
    [0.33, -2.274],
    [0.33, -1.984],
    [0.211, -1.87],
    [0.02, -1.87],
    [0.02, -1.988],
    [0.159, -1.988],
    [0.2, -2.035],
    [0.2, -2.226],
    [0.159, -2.269],
    [0.02, -2.269],
  ],
  white,
)
// Stencilled markings are geometry and remain legible from either side of the yard.
function stencil(g, t, x, y, z, h, color) {
  const bars = { 0: 'abcdef', 1: 'bc', 2: 'abged' }
  const grid = {
    a: [0, -0.46],
    b: [0.25, -0.23],
    c: [0.25, 0.23],
    d: [0, 0.46],
    e: [-0.25, 0.23],
    f: [-0.25, -0.23],
    g: [0, 0],
  }
  for (const c of bars[t]) {
    const [dx, dz] = grid[c]
    stripe(g, x + dx * h, z + dz * h, (dx ? 0.104 : 0.46) * h, (dx ? 0.344 : 0.104) * h, color, y)
  }
}

function ring(parent, name, x, y, z, r, t, n, inner) {
  const shape = new Shape()
  for (let i = 0; i < n; i++) {
    const a = (2 * Math.PI * i) / n
    shape[i ? 'lineTo' : 'moveTo']((r - 0.00028) * Math.cos(a), (r - 0.00028) * Math.sin(a))
  }
  shape.closePath()
  const hole = new Path()
  hole.absarc(0, 0, inner + 0.00028, 0, Math.PI * 2, true)
  shape.holes.push(hole)
  const g = new ExtrudeGeometry(shape, {
    depth: t - 0.00056,
    bevelSegments: 2,
    bevelThickness: 0.00028,
    bevelSize: 0.00028,
    curveSegments: 14,
  })
  g.rotateX(-Math.PI / 2)
  mesh(parent, name, g, n === 6 ? steel : metal, x, y + 0.00028, z)
}
for (const [i, unit] of [createCondenser(), createModel()].entries()) {
  dressUnit(unit, i === 1)
  const id = '0' + (i + 1)
  const g = group(root, 'STATION_' + id, pad.x, 0, stations[i])
  const base = group(g, 'FOUNDATION_' + id)
  box(base, 'Isolation joint', seal, 0, 0.004, 0, pad.width - 0.018, 0.008, pad.depth - 0.018, 0.004)
  box(base, 'Concrete plinth', concrete, 0, 0.092, 0, pad.width, 0.176, pad.depth, 0.021)
  for (const s of sides)
    for (const a of sides) {
      stripe(base, s * 1.76, a * 1.325, 0.28, 0.09, ochre, pad.height)
      stripe(base, s * 1.855, a * 1.117, 0.09, 0.326, ochre, pad.height)
    }
  const plate = group(base, 'MARK_' + id, 0, pad.height, 1.067)
  box(plate, 'Number panel', dark, 0, 0.002, 0, 1.06, 0.004, 0.499, 0.001)
  stripe(plate, -0.456, 0, 0.065, 0.424, ochre, 0.004)
  stencil(plate, '0', -0.111, 0.004, 0, 0.321, white)
  stencil(plate, String(i + 1), 0.155, 0.004, 0, 0.321, white)
  for (const a of sides)
    for (const b of sides)
      mesh(
        plate,
        'Countersunk pin',
        new CylinderGeometry(0.009, 0.011, 0.003, 16),
        metal,
        a * 0.505,
        0.005,
        b * 0.225,
      )
  unit.root.name = 'UNIT_' + id
  unit.root.position.y = pad.height
  g.add(unit.root)
  const studs = group(base, 'ANCHORS_' + id, 0, pad.height)
  const fittings = group(base, 'FASTENERS_' + id, 0, pad.height)
  for (const { x, y, z } of unit.anchors) {
    mesh(studs, 'Stud', studGeometry, steel, x, 0, z)
    ring(fittings, 'Washer', x, y, z, i ? 0.01045 : 0.014, 0.0026, 32, 0.0055)
    ring(fittings, 'Nut', x, y + 0.0026, z, 0.0097, 0.009, 6, 0.00525)
  }
}
root.traverse((obj) => {
  if (obj.isMesh) obj.geometry.normalizeNormals()
})
await save(root)

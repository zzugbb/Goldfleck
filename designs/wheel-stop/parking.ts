// Presentation geometry only. The downloadable item is the unmounted stop.
import {
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group,
  LatheGeometry,
  Line,
  LineBasicMaterial,
  Mesh,
  MeshStandardMaterial,
  Path,
  QuadraticBezierCurve3,
  Raycaster,
  RepeatWrapping,
  Shape,
  ShapeGeometry,
  SRGBColorSpace,
  Vector2,
  Vector3,
} from 'three'
import profile from './profile.json' with { type: 'json' }
import { bay, parkingAt, setbackRange, vehicle } from './layout.ts'

const material = (color: string, roughness = 0.82, metalness = 0) =>
  new MeshStandardMaterial({ color, roughness, metalness })

function piece(group: Group, geometry: BufferGeometry, finish: MeshStandardMaterial, x = 0, y = 0, z = 0) {
  const mesh = new Mesh(geometry, finish)
  mesh.position.set(x, y, z)
  mesh.castShadow = mesh.receiveShadow = true
  group.add(mesh)
  return mesh
}

function edge(group: Group, points: Vector3[], color: string) {
  const line = new Line(new BufferGeometry().setFromPoints(points), new LineBasicMaterial({ color }))
  group.add(line)
  return line
}

// Metrically tiled asphalt and precast aggregate, generated for this sample.
function aggregate(color: string, contrast: number) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const ctx = canvas.getContext('2d')!
  const image = ctx.createImageData(128, 128)
  let seed = 83117
  for (let i = 0; i < image.data.length; i += 4) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    const v = 224 + contrast * ((seed / 4294967296) * 2 - 1)
    image.data.set([v, v, v, 255], i)
  }
  ctx.putImageData(image, 0, 0)
  const map = new CanvasTexture(canvas)
  map.wrapS = map.wrapT = RepeatWrapping
  map.colorSpace = SRGBColorSpace
  const mat = material(color, 0.94)
  mat.map = map
  return mat
}

function slab(
  group: Group,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  mat: MeshStandardMaterial,
) {
  const geometry = new BoxGeometry(w, h, d)
  const { position, normal, uv } = geometry.attributes
  for (let i = 0; i < position.count; i++) {
    // One tile spans 0.42 m, including on the exposed edge of the cut plane.
    const a = Math.abs(normal.getX(i)) > 0.5 ? position.getZ(i) + z : position.getX(i) + x
    const b = Math.abs(normal.getY(i)) > 0.5 ? position.getZ(i) + z : position.getY(i) + y
    uv.setXY(i, a / 0.42, b / 0.42)
  }
  return piece(group, geometry, mat, x, y, z)
}

function buildGround() {
  const group = new Group()
  const width = bay.width + 0.38
  const asphalt = aggregate('#595c59', 30)
  const base = material('#73726a')
  const painted = material('#eae5d8', 0.95)
  slab(group, width, 0.1, bay.depth, 0, -0.05, bay.depth / 2, asphalt)
  const curbWidth = 0.15
  const bedHeight = bay.curbHeight - 0.032
  slab(
    group,
    width,
    bedHeight + 0.1,
    bay.walkWidth - curbWidth,
    0,
    (bedHeight - 0.1) / 2,
    -(bay.walkWidth + curbWidth) / 2,
    base,
  )
  for (const side of [-1, 1]) {
    slab(group, 0.075, 0.0012, bay.depth - 0.09, (side * bay.width) / 2, 0.0006, bay.depth / 2, painted)
  }
  const concrete = aggregate('#bbb8ae', 15)
  const paving = aggregate('#c9c6b9', 11)
  const curbRun = width / 4
  for (let i = 0; i < 4; i++) {
    const x = -width / 2 + i * curbRun + 0.002
    // Extrude an eased curb nose across the parking bay. Local (u,v) maps
    // to world (−Z,Y); the top of the walk starts flush with the curb.
    const section = new Shape()
    section.moveTo(0, -0.1)
    section.lineTo(0, bay.curbHeight - 0.012)
    section.quadraticCurveTo(0, bay.curbHeight, 0.012, bay.curbHeight)
    section.lineTo(curbWidth, bay.curbHeight)
    section.lineTo(curbWidth, -0.1)
    section.closePath()
    const geom = new ExtrudeGeometry(section, { depth: curbRun - 0.004, bevelEnabled: false, curveSegments: 4 })
    geom.rotateY(Math.PI / 2)
    piece(group, geom, concrete, x, 0, 0)
  }
  const depth = (bay.walkWidth - curbWidth) / 3
  for (let row = 0; row < 3; row++) {
    const stagger = row % 2 === 0 ? 0 : 0.5
    for (let column = -1; column < 4; column++) {
      const left = Math.max(0, (column + stagger) * curbRun)
      const right = Math.min(width, (column + 1 + stagger) * curbRun)
      if (right <= left) continue
      slab(
        group,
        right - left - 0.004,
        0.032,
        depth - 0.004,
        -width / 2 + (left + right) / 2,
        bay.curbHeight - 0.016,
        -curbWidth - depth * (row + 0.5),
        paving,
      )
    }
  }
  return group
}

function wheel() {
  const group = new Group()
  const r = vehicle.wheelRadius
  const h = vehicle.tireWidth / 2
  // Independent shoulders, five tread ribs and four circumferential grooves.
  // The outer tread lands lie exactly on the circle used by parkingAt().
  const section = [
    [0.19, -0.056],
    [0.199, -0.078],
    [0.22, -h + 0.001],
    [0.246, -h],
    [0.275, -h + 0.002],
    [0.3, -h + 0.008],
    [0.313, -0.084],
    [r, -vehicle.treadHalfWidth],
  ]
  for (const y of [-0.051, -0.022, 0.022, 0.051]) {
    section.push([r, y - 0.003], [r - 0.005, y - 0.002], [r - 0.005, y + 0.002], [r, y + 0.003])
  }
  section.push(
    [r, vehicle.treadHalfWidth],
    [0.313, 0.084],
    [0.3, h - 0.008],
    [0.275, h - 0.002],
    [0.246, h],
    [0.22, h - 0.001],
    [0.199, 0.078],
    [0.19, 0.056],
    [0.19, -0.056],
  )
  function turn(points: number[][], mat: MeshStandardMaterial) {
    const geom = new LatheGeometry(
      points.map(([radius, axial]) => new Vector2(radius, axial)),
      192,
    )
    geom.rotateZ(-Math.PI / 2)
    return piece(group, geom, mat)
  }
  turn(section, material('#282a29', 0.79)).name = 'tire-tread'
  const bead = material('#323331', 0.71)
  // Thin raised moulding lines wrap the sidewall outside the rim.
  for (const radius of [0.213, 0.226, 0.275]) {
    const axis = radius === 0.213 ? 0.0915 : radius === 0.275 ? h - 0.002 : h - 0.0006
    turn(
      [
        [radius - 0.0009, axis],
        [radius - 0.0002, axis + 0.001],
        [radius + 0.0008, axis],
      ],
      bead,
    )
  }
  const alloy = material('#858984', 0.38, 0.75),
    dark = material('#484c49', 0.5, 0.66)
  turn(
    [
      [0.18, -0.068],
      [0.181, 0.07],
      [0.186, 0.075],
      [0.195, 0.075],
      [0.201, 0.08],
      [0.204, 0.08],
      [0.203, 0.072],
      [0.198, 0.065],
      [0.195, -0.068],
      [0.18, -0.068],
    ],
    alloy,
  )
  const face = new Shape()
  face.absarc(0, 0, 0.182, 0, Math.PI * 2, false)
  for (let i = 0; i < 10; i++) {
    const angle = (i * Math.PI) / 5
    const hole = new Path()
    hole.absellipse(
      Math.cos(angle) * 0.14,
      Math.sin(angle) * 0.14,
      0.026,
      0.017,
      0,
      Math.PI * 2,
      true,
      angle + Math.PI / 2,
    )
    face.holes.push(hole)
  }
  const stamped = new ExtrudeGeometry(face, {
    depth: 0.005,
    bevelEnabled: true,
    bevelSize: 0.0017,
    bevelThickness: 0.0015,
    bevelSegments: 2,
    curveSegments: 12,
  })
  stamped.rotateY(Math.PI / 2)
  piece(group, stamped, dark, 0.048)
  const hub = new CylinderGeometry(0.058, 0.072, 0.025, 48)
  hub.rotateZ(-Math.PI / 2)
  piece(group, hub, alloy, 0.065)
  const nut = new CylinderGeometry(0.011, 0.012, 0.012, 6)
  nut.rotateZ(-Math.PI / 2)
  for (let i = 0; i < 5; i++) {
    const angle = (i * Math.PI * 2) / 5
    piece(group, nut, alloy, 0.061, 0.084 * Math.cos(angle), 0.084 * Math.sin(angle))
  }
  return group
}

function frontAxle() {
  const axle = new Group()
  const right = wheel()
  right.position.set(vehicle.wheelX, vehicle.wheelRadius, 0)
  const left = right.clone()
  left.position.x = -vehicle.wheelX
  left.rotation.y = Math.PI
  axle.add(right, left)

  // A partial vehicle outline; its nose is the bumper datum, not an
  // assumed rectangular vehicle footprint or a second downloadable car.
  const nose = -vehicle.frontOverhang
  const y = vehicle.bumperHeight
  const outlineColor = '#56716f'
  const half = vehicle.bodyWidth / 2
  const frontArc = (level: number) => {
    const points = [new Vector3(-half, level, nose + 0.23)]
    const bend = (a: Vector3, b: Vector3, c: Vector3) => new QuadraticBezierCurve3(a, b, c).getPoints(12)
    points.push(
      ...bend(points[0], new Vector3(-half, level, nose + 0.03), new Vector3(-half * 0.57, level, nose + 0.012)).slice(
        1,
      ),
    )
    points.push(...bend(points.at(-1)!, new Vector3(-half * 0.3, level, nose), new Vector3(0, level, nose)).slice(1))
    return [
      ...points,
      ...points
        .slice(0, -1)
        .reverse()
        .map((p) => new Vector3(-p.x, p.y, p.z)),
    ]
  }
  const high = frontArc(y),
    low = frontArc(y - 0.12)
  edge(axle, high, outlineColor)
  edge(axle, low, outlineColor)
  const fascia: number[] = []
  for (let i = 1; i < high.length; i++) {
    for (const p of [high[i - 1], low[i - 1], low[i], high[i - 1], low[i], high[i]]) fascia.push(p.x, p.y, p.z)
  }
  const skin = material('#abb9b4', 0.68)
  skin.transparent = true
  skin.opacity = 0.34
  skin.depthWrite = false
  skin.side = DoubleSide
  const strip = new BufferGeometry()
  strip.setAttribute('position', new Float32BufferAttribute(fascia, 3))
  strip.computeVertexNormals()
  const band = piece(axle, strip, skin)
  band.castShadow = false
  for (const side of [-1, 1]) {
    const x = side * half
    const points = [
      new Vector3(x, y - 0.12, nose + 0.23),
      new Vector3(x, 0.205, nose + 0.3),
      new Vector3(x, 0.205, -0.35),
    ]
    for (let i = 0; i <= 32; i++) {
      const a = Math.PI * (1 - i / 32)
      points.push(new Vector3(x, vehicle.wheelRadius + 0.35 * Math.sin(a), 0.35 * Math.cos(a)))
    }
    points.push(new Vector3(x, 0.205, 0.37), new Vector3(x, 0.205, 0.52))
    edge(axle, points, outlineColor)
    edge(
      axle,
      [
        new Vector3(x, y, nose + 0.23),
        new Vector3(x, 0.64, nose + 0.36),
        new Vector3(x, 0.735, -0.05),
        new Vector3(x, 0.72, 0.52),
      ],
      outlineColor,
    )
  }
  // The plan also shows the full sample footprint. Keep the functional
  // nose curve identical to the side elevation and the numerical datum.
  const plan = new Group()
  const footprint = new Shape()
  const rear = nose + vehicle.bodyLength
  footprint.moveTo(high[0].x, -high[0].z)
  for (const p of high.slice(1)) footprint.lineTo(p.x, -p.z)
  footprint.lineTo(half, -(rear - 0.35))
  footprint.quadraticCurveTo(half, -rear, half * 0.6, -rear)
  footprint.lineTo(-half * 0.6, -rear)
  footprint.quadraticCurveTo(-half, -rear, -half, -(rear - 0.35))
  footprint.closePath()
  const outline = footprint.getPoints(20).map((p) => new Vector3(p.x, y + 0.002, -p.y))
  edge(plan, outline, '#405451')
  const planFill = material('#b3c4bf', 1)
  planFill.transparent = true
  planFill.opacity = 0.22
  planFill.depthWrite = false
  const plane = new ShapeGeometry(footprint, 20)
  plane.rotateX(-Math.PI / 2)
  const tint = piece(plan, plane, planFill, 0, y + 0.001, 0)
  tint.castShadow = false
  tint.raycast = () => {} // The overlaid plan tint must not intercept picks on the visible stop.
  axle.add(plan)
  return { axle, plan }
}

export function parkingScene() {
  const group = buildGround()
  const groundSurfaces = group.children.slice()
  const plumb = new Raycaster(new Vector3(), new Vector3(0, -1, 0))
  const { axle, plan: footprint } = frontAxle()
  const plugs = new Group()
  const plugMat = material('#303030', 0.81)
  const head = profile.mouthRadiusMm / 1000 - 0.0005,
    shank = profile.counterboreRadiusMm / 1000 - 0.00015
  const cap = new LatheGeometry(
    [
      new Vector2(0, -0.0031),
      new Vector2(shank, -0.0031),
      new Vector2(shank, -0.0011),
      new Vector2(head, -0.0002),
      new Vector2(head - 0.00035, -0.0001),
      new Vector2(0, -0.0001),
    ],
    48,
  )
  for (const x of profile.fixingXMm) piece(plugs, cap, plugMat, x / 1000, 0.1, 0)
  group.add(axle, plugs)
  let span: Line, front: Line
  const spanMat = new LineBasicMaterial({ color: '#346b60', depthTest: false, transparent: true, opacity: 0.96 })
  const foreMat = new LineBasicMaterial({ color: '#b77925', depthTest: false, transparent: true, opacity: 0.96 })
  function update(setback: number, plan: boolean) {
    const state = parkingAt(setback)
    axle.position.z = state.axleZ
    footprint.visible = plan
    plugs.position.z = setback
    const x = plan ? 0.98 : 1.12
    const y = plan ? bay.curbHeight + 0.017 : bay.curbHeight + 0.13
    const limit = Math.min(0, state.bumperZ)
    function ruler(from: number, to: number) {
      const tick = 0.042
      const a = plan ? new Vector3(tick, 0, 0) : new Vector3(0, tick, 0)
      const p = new Vector3(x, y, from),
        q = new Vector3(x, y, to)
      return [p.clone().sub(a), p.clone().add(a), p, q, q.clone().add(a), q.clone().sub(a)]
    }
    const spanPoints = ruler(-bay.walkWidth, limit)
    if (!span) {
      span = new Line(new BufferGeometry().setFromPoints(spanPoints), spanMat)
      span.name = 'walk-clear-width'
      span.renderOrder = 4
      span.raycast = () => {}
      group.add(span)
      front = new Line(new BufferGeometry(), foreMat)
      front.name = 'bumper-projection'
      front.renderOrder = 4
      front.raycast = () => {}
      group.add(front)
    } else {
      span.geometry.dispose()
      span.geometry = new BufferGeometry().setFromPoints(spanPoints)
    }
    let datum: Vector3[]
    if (plan) {
      datum = [new Vector3(-0.93, y, state.bumperZ), new Vector3(x, y, state.bumperZ)]
    } else {
      // Carry the nose datum sideways at constant height, then drop it to
      // the actual paving, rounded curb lip or asphalt beneath this station.
      const witness = new Vector3(x, vehicle.bumperHeight, state.bumperZ)
      group.updateWorldMatrix(true, true)
      plumb.ray.origin.copy(witness)
      const surface = plumb.intersectObjects(groundSurfaces, false)[0]
      datum = [new Vector3(0, vehicle.bumperHeight, state.bumperZ), witness, surface.point]
    }
    front.geometry.dispose()
    front.geometry = new BufferGeometry().setFromPoints(datum)
    return new Vector3(x, y, (-bay.walkWidth + limit) / 2)
  }
  update(setbackRange.initial, true)
  return { group, axle, plugs, update }
}

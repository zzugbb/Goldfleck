import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  TorusGeometry,
  Shape,
  Path,
  ShapeGeometry,
  LatheGeometry,
  Vector2,
  ExtrudeGeometry,
  type BufferGeometry,
} from 'three'
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { vehicle, bay, socket } from './layout.ts'

// Original context model. A cut paint line and a contrasting walking strip
// keep the exact outside edge legible from ground level and overhead.
export function parking() {
  const lot = new Group(),
    car = new Group()
  lot.add(car)
  const material = (color: string, metalness = 0.13, roughness = 0.58) =>
    new MeshStandardMaterial({ color, metalness, roughness })
  const pavement = material('#858787'),
    ivory = material('#ece8db'),
    green = material('#638e87'),
    yellow = material('#deb06a')
  const paint = material('#829da6', 0.42, 0.29),
    rubber = material('#202529'),
    glass = material('#243742', 0.43, 0.18),
    rim = material('#c9d0cf', 0.75, 0.34),
    red = material('#af3325')
  let parent = lot
  function add(
    g: BufferGeometry,
    m: MeshStandardMaterial,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    const mesh = new Mesh(g, m)
    mesh.position.set(x, y, z)
    mesh.rotation.set(rx, ry, rz)
    parent.add(mesh)
    return mesh
  }
  function box(
    m: MeshStandardMaterial,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    r = 0,
    rx = 0,
  ) {
    return add(r ? new RoundedBoxGeometry(w, h, d, 3, r) : new BoxGeometry(w, h, d), m, x, y, z, rx)
  }
  const mid = (bay.start + bay.end) / 2
  box(pavement, 600, -72, 2580, 3960, 144, 6220, 14)
  box(green, -880, 0, mid, 960, 1, 5100)
  for (let j = 0; j < 10; j++) box(ivory, -1260, 1, 780 + j * 505, 78, 2, 210)
  box(yellow, bay.left + 28, 1, mid, 56, 2, 5100)
  box(ivory, bay.right - 28, 1, mid, 56, 2, 5100)
  for (const z of [bay.start + 27, bay.end - 27]) box(ivory, 1000, 1, z, 2688, 2, 54)
  for (let i = 0; i < 4; i++) box(i % 2 ? rubber : yellow, -865 + 965 * i, 0, 450, 950, 1, 48)
  box(ivory, 0, 0, 0, 470, 1, 410)
  parent = car
  const { front, width, length, portZ, portY } = vehicle
  const half = width / 2
  // Side silhouette with wheel openings and a recessed lower skirt.
  const body = new Shape()
  body.moveTo(0, 320)
  body.quadraticCurveTo(0, 193, 160, 180)
  for (const axle of [860 - 48, 3540 - 48]) {
    body.lineTo(axle - 395, 180)
    body.lineTo(axle - 395, 320)
    body.absarc(axle, 320, 395, Math.PI, 0, true)
    body.lineTo(axle + 395, 180)
  }
  body.lineTo(length - 213, 195)
  body.quadraticCurveTo(length - 96, 214, length - 96, 345)
  body.lineTo(length - 96, 794)
  body.quadraticCurveTo(length - 96, 936, length - 213, 960)
  body.lineTo(3360, 1010)
  body.lineTo(1300, 970)
  body.lineTo(214, 776)
  body.quadraticCurveTo(0, 746, 0, 575)
  body.closePath()
  const shell = new ExtrudeGeometry(body, {
    depth: width - 96,
    bevelSize: 48,
    bevelThickness: 48,
    bevelSegments: 7,
    curveSegments: 24,
  })
  // Leave the grille and tail lights proud of the rounded body. Overall
  // length includes these fittings, which define the measured extremes.
  const scale = (length - 12) / length
  const start = front + 6 + 48 * scale
  // Replace only the flat near cap. Cutting the extrusion itself would also
  // open the far side and apply the 48 mm body bevel to the inlet.
  const indices = []
  const depth = shell.attributes.position
  for (let i = 0; i < depth.count; i += 3) {
    if ([i, i + 1, i + 2].some((j) => depth.getZ(j) !== width - 48)) indices.push(i, i + 1, i + 2)
  }
  add(
    toCreasedNormals(shell.setIndex(indices), Math.PI / 6).scale(scale, 1, 1),
    paint,
    half - 48,
    0,
    start,
    0,
    -Math.PI / 2,
  )
  const hole = new Path()
  hole.absellipse((portZ - start) / scale, portY, 36 / scale, 36, 0, 2 * Math.PI, true)
  body.holes.push(hole)
  add(new ShapeGeometry(body, 24).scale(scale, 1, 1), paint, -half, 0, start, 0, -Math.PI / 2)

  const cab = new Shape()
  cab.moveTo(0, 944)
  cab.lineTo(614, 1430)
  cab.quadraticCurveTo(666, 1474, 795, 1474)
  cab.lineTo(1790, 1474)
  cab.quadraticCurveTo(1990, 1470, 2050, 1400)
  cab.lineTo(2680, 997)
  cab.closePath()
  add(
    toCreasedNormals(
      new ExtrudeGeometry(cab, { depth: 1320, bevelThickness: 76, bevelSize: 75, bevelSegments: 6 }),
      Math.PI / 6,
    ),
    glass,
    660,
    0,
    front + 1230,
    0,
    -Math.PI / 2,
  )
  // Wrap one continuous pressed frame around the glazing. Its lower edge
  // enters the shoulder of the body and its upper flange meets the roof.
  const frame = new Shape()
  // Sweep the same curved profile across the roof and each side rail.
  function roofLine(path: Shape) {
    path.lineTo(1790, 1487)
    path.quadraticCurveTo(1870, 1551, 2025, 1551)
    path.lineTo(3020, 1551)
    path.quadraticCurveTo(3175, 1551, 3335, 1465)
  }
  frame.moveTo(1190, 968)
  roofLine(frame)
  frame.lineTo(3950, 1020)
  frame.lineTo(3950, 988)
  frame.lineTo(1190, 960)
  frame.closePath()
  const window = new Path()
  window.moveTo(1420, 1045)
  window.lineTo(1850, 1405)
  window.quadraticCurveTo(1910, 1464, 2030, 1464)
  window.lineTo(3020, 1464)
  window.quadraticCurveTo(3170, 1464, 3260, 1393)
  window.lineTo(3700, 1100)
  window.quadraticCurveTo(3725, 1080, 3695, 1079)
  window.lineTo(1420, 1045)
  frame.holes.push(window)
  const rail = toCreasedNormals(
    new ExtrudeGeometry(frame, {
      depth: 103,
      bevelThickness: 8,
      bevelSize: 8,
      bevelSegments: 4,
    }),
    Math.PI / 6,
  )
  const roof = new Shape()
  roof.moveTo(1790, 1420)
  roofLine(roof)
  roof.lineTo(3335, 1420)
  roof.closePath()
  add(
    toCreasedNormals(
      new ExtrudeGeometry(roof, {
        depth: 1266,
        bevelThickness: 8,
        bevelSize: 8,
        bevelSegments: 4,
      }),
      Math.PI / 6,
    ),
    paint,
    633,
    0,
    front,
    0,
    -Math.PI / 2,
  )
  // The bonnet shut lines follow the pitch of the pressed body.
  box(rubber, 0, 827.5, front + 282, 1164, 3.5, 6, 1, -0.177)
  box(rubber, 0, 996.5, front + 1225, 1190, 7, 12, 3, -0.177)
  // Close the through-cut arches behind both wheels, leaving the tread
  // clear of the liner. Follow the same axle centres as the wheel meshes.
  const well = new Shape()
  well.moveTo(-357, 182)
  well.lineTo(-357, 320)
  well.absarc(0, 320, 357, Math.PI, 0, true)
  well.lineTo(357, 182)
  well.closePath()
  const liner = new ExtrudeGeometry(well, { depth: 1310, bevelEnabled: false, curveSegments: 32 })
  for (const axle of [860, 3540]) {
    add(liner, rubber, 655, 0, front + axle, 0, -Math.PI / 2)
    add(new CylinderGeometry(85, 85, 1360, 24), rubber, 0, 320, front + axle, 0, 0, Math.PI / 2)
  }
  box(rubber, 0, 379, front + 12, 1180, 171, 20, 9)
  for (let i = 0; i < 4; i++) box(rim, 0, 317 + i * 41, front + 2, 1020, 6, 4)
  box(rubber, 0, 646, front + length - 7, 500, 166, 10, 4)
  box(glass, 0, 759, front + length - 9, 760, 39, 13, 6)
  box(red, 0, 892, front + length - 9, 442, 16, 14, 5)
  box(ivory, 0, 646, front + length - 4, 466, 134, 6, 2)
  box(rubber, 0, 356, front + length - 9, 1330, 72, 12, 5)
  box(rubber, 0, 242, front + length - 18, 1480, 66, 28, 11)
  box(rubber, 0, 529, front + 8, 503, 155, 12, 5)
  box(ivory, 0, 529, front + 4, 468, 124, 7, 3)
  box(rubber, 0, 220, front + 41, 1480, 48, 78, 18)
  box(glass, 0, 656, front + 10, 807, 26, 12, 4)
  for (const sign of [-1, 1]) {
    add(rail, paint, sign < 0 ? -636 : 739, 0, front, 0, -Math.PI / 2)
    box(rubber, sign * 740, 1252, front + 2420, 12, 435, 94, 5)
    box(rubber, sign * 582, 912, front + 754, 5, 4, 960, 1.8, -Math.atan(194 / (1086 * scale)))
    box(rubber, sign * 634, 1557, front + 2520, 10, 5, 995, 2)
    box(glass, sign * 558, 635, front + 10, 422, 101, 18, 8)
    box(ivory, sign * 558, 663, front + 3, 376, 13, 5, 2)
    for (const dx of [-80, 35, 150]) box(ivory, sign * (558 + dx), 625, front + 4, 91, 26, 8, 3)
    box(rubber, sign * 691, 385, front + 10, 104, 158, 16, 7)
    box(ivory, sign * 701, 394, front + 5, 14, 109, 8, 3)
    box(rubber, sign * 580, 704, front + length - 14, 410, 125, 19, 8)
    box(red, sign * 580, 704, front + length - 12, 388, 108, 20, 9)
    box(ivory, sign * 486, 686, front + length - 2, 176, 22, 4, 2)
    for (let i = 0; i < 4; i++) box(rubber, sign * (620 + i * 37), 701, front + length - 1, 6, 81, 2, 1)
    box(red, sign * 633, 399, front + length - 7, 144, 25, 12, 5)
    box(rubber, sign * 710, 521, front + length - 8, 6, 262, 9, 2)
    box(rubber, sign * half, 232, front + 2200, 18, 58, 1900, 8)
    box(rubber, sign * half, 626, front + 1470, 3, 699, 5)
    box(rubber, sign * half, 635, front + 2420, 3, 717, 5)
    box(rubber, sign * half, 826, front + 3150, 3, 368, 5)
    box(rubber, sign * half, 460, front + 3056, 3, 416, 5, 0, 0.48)
    box(rubber, sign * half, 277, front + 2216, 3, 5, 1496)
    box(glass, sign * half, 990, front + 2310, 5, 10, 1684, 2, -0.0194)
    box(rubber, sign * 743, 1054, front + 2560, 12, 15, 2300, 5, -0.015)
    box(rubber, sign * 813, 1057, front + 1632, 174, 52, 61, 20)
    box(paint, sign * 926, 1090, front + 1647, 164, 103, 156, 39)
    box(glass, sign * 926, 1090, front + 1716, 147, 85, 19, 9)
    for (const z of [2270, 3000]) {
      box(glass, sign * half, 882, front + z, 8, 45, 143, 4)
      box(rim, sign * (half + 5), 892, front + z, 19, 22, 163, 9)
    }
    for (const axle of [860, 3540]) {
      const z = front + axle,
        x = sign * 758
      add(new TorusGeometry(365, 14, 8, 40, Math.PI), rubber, sign * 828, 320, z, 0, Math.PI / 2)
      add(new CylinderGeometry(320, 320, 190, 64), rubber, x, 320, z, 0, 0, Math.PI / 2)
      box(rubber, x, 6, z, 184, 12, 120, 6)
      add(new TorusGeometry(246, 52, 12, 56), rubber, sign * 821, 320, z, 0, Math.PI / 2)
      add(new TorusGeometry(198, 12, 9, 56), rim, sign * 854, 320, z, 0, Math.PI / 2)
      for (let j = 0; j < 5; j++) {
        const a = (j * Math.PI) / 5
        box(rim, sign * 857, 320, z, 13, 39, 385, 6, a)
      }
      add(new CylinderGeometry(59, 59, 20, 24), rubber, sign * 862, 320, z, 0, 0, Math.PI / 2)
      for (let j = 0; j < 5; j++) {
        const a = (j * 2 * Math.PI) / 5
        add(
          new CylinderGeometry(8, 8, 6, 6),
          rim,
          sign * 874,
          320 + 40 * Math.cos(a),
          z + 40 * Math.sin(a),
          0,
          0,
          Math.PI / 2,
        )
      }
    }
  }
  // Axis runs from the rim into the car. Close the cup behind the plug
  // face and leave the other side of the car untouched.
  const inlet = new Group()
  car.add(inlet)
  parent = inlet
  const mouth = socket(0).x - 1000
  function turn(m: MeshStandardMaterial, profile: number[][]) {
    add(
      new LatheGeometry(
        profile.map(([r, d]) => new Vector2(r, d)),
        64,
      ),
      m,
      mouth,
      portY,
      portZ,
      0,
      0,
      -Math.PI / 2,
    )
  }
  const surround = new Shape()
  surround.moveTo(-55, -61)
  for (const [x, y, dx, dy] of [
    [73, -61, 0, 18],
    [73, 61, -18, 0],
    [-73, 61, 0, -18],
    [-73, -61, 18, 0],
  ]) {
    surround.lineTo(x - dy, y + dx)
    surround.quadraticCurveTo(x, y, x + dx, y + dy)
  }
  surround.closePath()
  const opening = new Path()
  opening.absarc(0, 0, 36, 0, 2 * Math.PI, true)
  surround.holes.push(opening)
  add(
    new ExtrudeGeometry(surround, {
      depth: 4,
      bevelSize: 1,
      bevelThickness: 1,
      bevelSegments: 3,
      curveSegments: 24,
    }),
    rubber,
    -half - 1,
    portY,
    portZ,
    0,
    -Math.PI / 2,
  )
  turn(glass, [
    [0, 40],
    [32, 40],
    [32, 2],
    [34, 0],
    [38, 0],
    [39, 1],
    [39, 9],
    [35, 9],
    [35, 42],
    [0, 42],
  ])
  turn(rim, [
    [39, 9],
    [39, 2],
    [44, 2],
    [46, 4],
    [46, 9],
  ])
  for (const s of [-1, 1]) {
    for (const t of [-1, 1]) {
      add(
        new CylinderGeometry(3.5, 3.5, 2, 16),
        rim,
        -half - 7,
        portY + 44 * s,
        portZ + 55 * t,
        0,
        0,
        Math.PI / 2,
      )
      add(
        new CylinderGeometry(1.7, 1.7, 1, 6),
        rubber,
        -half - 8,
        portY + 44 * s,
        portZ + 55 * t,
        0,
        0,
        Math.PI / 2,
      )
    }
    box(rubber, mouth, portY + 56, portZ + s * 43, 21, 17, 22, 3)
  }
  add(new CylinderGeometry(6, 6, 114, 24), rim, mouth, portY + 61, portZ, Math.PI / 2)
  // Keep the painted flap and seal on the same pivot.
  const flap = new Group()
  flap.position.set(mouth, portY + 61, portZ)
  flap.rotation.z = -0.46
  inlet.add(flap)
  parent = flap
  box(paint, -68, 4, 0, 138, 9, 152, 4)
  box(rubber, -68, -1, 0, 122, 5, 136, 2)
  add(new TorusGeometry(45, 3, 10, 48), rubber, -68, -4, 0, Math.PI / 2)
  return { lot, car, inlet }
}

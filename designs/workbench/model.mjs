import {
  group,
  instance,
  box,
  cyl,
  ring,
  turn,
  wire,
  plate,
  rect,
  hole,
  polygon,
  bolt,
  batch,
  material,
  signs,
  coat,
  blue,
  dark,
  black,
  steel,
  alu,
  nut,
  amber,
  cyan,
  white,
  brass,
  mat,
  birch,
  edge,
  maps,
} from './parts.mjs'
import { saveMetalwork } from '../../scripts/metalwork-glb.mjs'
import { top, cabinet, lamp, chassis, mm } from './layout.ts'
import { makeBoard, makeBin } from './storage.mjs'

const red = material('Switch', 0xa23926),
  green = material('Bond lead', 0x428455),
  yellow = material('Sleeve', 0xe6b94f)
const station = group('WORKBENCH'),
  base = group('BASE', station)
const { width: w, height: h, depth: d, thickness: t } = top
function frame() {
  const g = group('FRAME', base)
  const foot = group('LEG')
  box(foot, coat, 0, 464, 0, 64, 792, 64, 3)
  box(foot, alu, 0, 65, 0, 63, 6, 63, 2)
  cyl(foot, steel, 0, 46, 0, 9, 40)
  for (let i = 0; i < 9; i++) ring(foot, nut, 0, 34 + i * 2, 0, 8.8, 9.7, 1.25)
  cyl(foot, steel, 0, 56, 0, 17, 12, 'y', 6)
  turn(foot, black, 0, 0, 0, [
    [0, 0],
    [30, 0],
    [34, 3],
    [34, 12],
    [33, 15],
    [26, 18],
    [0, 18],
  ])
  turn(foot, steel, 0, 0, 0, [
    [0, 17],
    [27, 17],
    [27, 21],
    [22, 24],
    [14, 26],
    [11, 32],
    [0, 32],
  ])
  box(foot, coat, 0, 870, 0, 108, 20, 108, 3)
  batch(foot)
  for (const s of signs) {
    for (const a of signs) {
      const x = 660 * s,
        z = a * 396
      instance(g, foot, x, 0, z)
      for (const off of signs) {
        bolt(g, x + off * 42, 860, z, 'y', -1, 5)
        bolt(g, x, 820 + off * 19, z + a * 32, 'z', a, 6.2)
        bolt(g, x + s * 32, 820 + off * 19, z, 'x', s, 6.2)
      }
    }
    box(g, coat, 660 * s, 817, 0, 52, 80, 728, 3)
    box(g, coat, 660 * s, 249, 0, 48, 57, 728, 2.5)
    for (const a of signs) {
      box(g, coat, 660 * s, 249, a * 357, 56, 87, 14, 2)
      bolt(g, 692 * s, 249, 396 * a, 'x', s)
    }
    if (s < 0) box(g, coat, 0, 817, -396, 1256, 80, 54, 3)
    else {
      box(g, coat, -234, 817, 396, 788, 80, 54, 3)
      box(g, coat, 146, 817, 0, 28, 80, 740, 2)
    }
    // Flush mounting cleats on the long rails.
    for (const x of s < 0 ? [-536, -135, 65, 534] : [-536, -135, 65]) {
      box(g, coat, x, 868, 396 * s, 72, 24, 50, 2)
      box(g, steel, x, 877, 353 * s, 68, 6, 40, 1)
      box(g, steel, x, 860, 367 * s, 68, 30, 6, 1)
      for (const a of signs) bolt(g, x + a * 23, 874, s * 347, 'y', -1, 4)
    }
  }
  box(g, coat, 0, 248, -396, 1256, 65, 38, 2)
  box(g, coat, 0, 280, -110, 1304, 5, 481, 2)
  for (const a of signs) {
    box(g, coat, 0, 265, -110 + a * 239, 1304, 28, 3, 1)
    box(g, coat, 0, 252, -110 + a * 232, 1304, 3, 14, 1)
    box(g, coat, 400 * a, 264, -110, 34, 27, 474, 2)
  }
  batch(g)
  const desk = group('WORKTOP', base)
  box(desk, edge, 0, h - t / 2 - 1, 0, w, t - 2, d, 3)
  box(desk, birch, 0, h - 1, 0, w, 2, d, 1)
  box(desk, mat, -285, h + 1.5, 80, 780, 3, 770, 1.5)
  for (const x of [-649, 79]) {
    ring(desk, steel, x, 924, 440, 3, 7, 2)
    cyl(desk, black, x, 924, 440, 3, 2)
  }
  batch(desk)
}

function pedestal() {
  const g = group('CABINET', station, cabinet.x, 0, 0)
  // The shell is open at the front. Three independent pairs of 500 mm telescopic runners.
  for (const s of signs) {
    box(g, blue, 228 * s, 574, 165, 4, 492, 552, 1.3)
    box(g, blue, 222 * s, 574, 440, 10, 492, 3, 1)
    box(g, dark, 211 * s, 838.5, 141, 28, 37, 397, 2)
    for (const z of [-33, 308]) bolt(g, 211 * s, 819, z, 'y', -1, 4.5)
  }
  box(g, blue, 0, 574, -109, 452, 492, 4, 1)
  for (const s of signs) {
    box(g, blue, s * 217, 574, -111.9, 18, 486, 2, 1)
    for (const y of [348, 494, 654, 800]) bolt(g, s * 217, y, -112.9, 'z', -1, 4)
    for (const y of cabinet.centres)
      for (const z of [-35, 182, 406]) {
        cyl(g, steel, s * 230.5, y, z, 5, 1.2, 'x', 16)
        cyl(g, dark, s * 231.1, y, z, 2, 0.35, 'x', 6)
      }
  }
  for (const y of [330, 818]) box(g, blue, 0, y, 165, 452, 4, 552, 1)
  for (const y of [494, 654]) box(g, dark, 0, y, 425, 452, 3, 30, 1)
  // Bridge from the pedestal into the worktop behind the front apron.
  for (const s of signs) box(g, steel, s * 211, 868.5, 141, 34, 23, 397, 2)
  const slide = group('SLIDE'),
    drawer = group('DRAWER')
  for (const s of signs) {
    // Outer race on the case, middle channel travels half the distance.
    for (const cy of cabinet.centres) {
      box(g, steel, s * 221.5, cy, 185, 9, 46, 500, 1.6)
      for (const a of signs) box(g, nut, s * 216, cy + a * 20, 185, 4, 6, 500, 1)
    }
    box(slide, alu, s * 215, 0, 185, 3, 32, 500, 1)
    for (const a of signs) box(slide, nut, s * 212, a * 14, 185, 4, 4, 500, 1)
    box(drawer, steel, s * 210, 0, 185, 6, 22, 500, 1.4)
    box(drawer, blue, s * 205, 0, 188, 4, 128, 502, 1.4)
    box(drawer, blue, s * 201, 64, 188, 12, 3, 501, 1)
    for (const z of [-37, 152, 268, 405]) {
      cyl(drawer, nut, 213.12 * s, 0, z, 4, 0.32, 'x', 16)
      cyl(drawer, black, 213.33 * s, 0, z, 1.8, 0.15, 'x', 6)
    }
    box(drawer, black, 213.16 * s, 0, 364, 0.4, 8, 40, 0.15)
  }
  box(drawer, blue, 0, -63, 188, 408, 4, 502, 1.4)
  box(drawer, blue, 0, 0, -62, 406, 126, 4, 1)
  box(drawer, blue, 0, 0, 441, 410, 130, 5, 1.5)
  box(drawer, dark, 0, 0, 447, 430, 146, 9, 2)
  box(drawer, blue, 0, 0, 462, 454, 155, 24, 3)
  // Folded pull with a recessed finger strip and replaceable index label.
  box(drawer, dark, 0, 27, 475, 420, 50, 2, 1)
  box(drawer, alu, 0, 48, 484, 422, 6, 22, 2)
  box(drawer, alu, 0, 36, 493, 422, 25, 6, 2)

  for (const s of signs) box(drawer, black, s * 212, 36, 484, 4, 29, 24, 1.8)
  box(drawer, steel, -140, -30, 475, 111, 30, 2, 1)
  box(drawer, white, -140, -30, 476.4, 104, 23, 1)
  for (let i = 0; i < 11; i++) box(drawer, black, -183 + i * 2.6, -30, 477, 1 + (i % 2), 13, 0.2)
  batch(drawer)
  batch(slide)
  const tray = group('CELL')
  box(tray, coat, 0, -59, 0, 127, 4, 116, 2)
  for (const a of signs) {
    box(tray, coat, 62 * a, -16, 0, 3, 84, 116, 1)
    box(tray, coat, 0, -16, a * 56.5, 121, 84, 3, 1)
  }
  batch(tray)
  const bits = group('BRASS_SPACERS')
  for (let i = -2; i <= 2; i++)
    for (let j = -1; j <= 1; j++) ring(bits, brass, 20 * i, -34.5, j * 21, 4, 9, 45, 'y', 6)
  batch(bits)
  const inserts = [steel, black].map((m, i) => {
    const insert = group(i ? 'BUSHINGS' : 'SLEEVES')
    for (const k of [-1, 0, 1]) for (const l of [-1, 0, 1]) ring(insert, m, k * 31, -36, l * 31, 6, 12, 42)
    return batch(insert)
  })
  cabinet.centres.forEach((y, i) => {
    instance(g, slide, 0, y, 0, 'RUNNER_' + i)
    const p = instance(g, drawer, 0, y, 0, 'DRAWER_' + i)
    for (let k = 0; k <= i; k++) box(p, blue, -138 + 10 * k, -30, 477, 6, 14, 0.2)
    for (let a = -1; a <= 1; a++)
      for (let j = 0; j < 4; j++) {
        instance(p, tray, a * 132, 0, 8 + j * 120)
        if (j === 3 && a === -1) instance(p, bits, a * 132, 0, 8 + j * 120)
        else if (j >= 2) instance(p, inserts[a === 0 ? 0 : 1], a * 132, 0, 8 + j * 120)
      }
    if (i === 0) {
      cyl(p, steel, 193, -32, 476, 12, 5, 'z')
      cyl(p, nut, 193, -32, 479, 9, 2, 'z')
      box(p, black, 193, -32, 480.2, 2.5, 12, 0.5)
    }
    batch(p)
  })
  batch(g)
}

function services() {
  const g = group('POWER', base)
  for (const s of signs) {
    const x = s * 666
    box(g, coat, x, 1296.5, -465, 46, 753, 52, 3)
    box(g, black, x, 1675, -465, 45, 4, 51, 2)
    box(g, alu, x, 925, -457, 90, 10, 82, 3)
    for (const a of signs) {
      bolt(g, x + a * 33, 930, -444, 'y')
      bolt(g, x, 1007 + a * 24, -439)
    }
  }
  box(g, alu, 0, 1012, -458, 1286, 100, 72, 4)
  box(g, coat, 0, 1012, -421, 1278, 84, 4, 1)
  for (const y of [969, 1055]) box(g, steel, 0, y, -418, 1280, 3, 3, 1)
  const port = group('SOCKET')
  box(port, black, 0, 0, -1, 77, 77, 6, 3)
  const face = rect(72, 72)
  for (const a of signs) {
    face.holes.push(rect(3.5, 10, a * 8, 18, true))
    const slot = rect(4, 11, 0, 0, true)
    // Angled socket slots in the actual face plate.
    face.holes.push(
      polygon(
        slot
          .getPoints()
          .slice(0, 4)
          .map((v) => [v.x * 0.866 + a * v.y * 0.5 + 11 * a, v.y * 0.866 - a * v.x * 0.5 - 18]),
        true,
      ),
    )
  }
  face.holes.push(rect(4, 11, 0, -3, true))
  plate(port, white, 0, 0, 4, face, 5, 'z', 0.6)
  batch(port)
  for (const x of [33, 200, 367]) instance(g, port, x, 1012, -416)
  box(g, black, 544, 1012, -414, 63, 76, 12, 4)
  box(g, red, 544, 1012, -405, 45, 55, 10, 3).rotation.x = -0.14
  box(g, white, 544, 1027, -397.6, 3, 10, 1).rotation.x = -0.14
  ring(g, white, 544, 999, -401.45, 5, 6, 1, 'z').rotation.x = -0.14
  for (const x of [-611, -45, 609]) bolt(g, x, 1012, -419, 'z', 1, 4)
  // Rear cable trough with open top, retainer loops and a recessed supply inlet.
  box(g, coat, 0, 975, -529, 1176, 4, 70, 1)
  box(g, coat, 0, 994, -562, 1176, 39, 4, 1)
  for (const x of [-564, -188, 188, 564]) {
    box(g, steel, x, 993, -497, 23, 40, 6, 1)
    box(g, steel, x, 972, -528, 23, 6, 71, 1)
    bolt(g, x, 1005, -500, 'z', -1, 4)
  }
  const inlet = rect(58, 36)
  inlet.holes.push(rect(34, 22, 0, 0, true))
  plate(g, black, -468, 1030, -503, inlet, 18, 'z', 1)
  box(g, dark, -468, 1030, -495, 35, 24, 2)
  for (const x of [-478, -468, -458]) box(g, nut, x, x === -468 ? 1034 : 1026, -501, 3, 6, 10, 0.6)
  for (const x of [-491, -445]) bolt(g, x, 1030, -512, 'z', -1, 3)
  // The mat lead snaps onto the terminal and terminates in a moulded stud boot.
  const earth = group('EARTH', g)
  cyl(earth, brass, -555, 1012, -409, 12, 20, 'z')
  ring(earth, black, -555, 1012, -397, 5, 14, 7, 'z')
  cyl(earth, yellow, -555, 1012, -392, 7, 10, 'z')
  cyl(earth, steel, -633, 925, -267, 11, 4)
  cyl(earth, black, -633, 930, -267, 9, 7)
  cyl(earth, yellow, -633, 935, -267, 6, 4)
  wire(earth, green, 3.6, [
    [-555, 1012, -392],
    [-555, 1009, -372],
    [-580, 964, -339],
    [-617, 947, -331],
    [-633, 947, -292],
    [-633, 936, -267],
  ])
  batch(earth)
  batch(g)
}
function light() {
  const g = group('LIGHT', station)
  const pivot = group('BEAM', g, 0, lamp.y, lamp.z)
  for (const s of signs) {
    box(g, alu, 666 * s, 1693, -245, 43, 32, 484, 3)
    box(g, steel, 666 * s, 1675, -432, 52, 4, 16, 1)
    box(g, alu, 631.75 * s, 1693, -41, 25.5, 32, 65, 2)
    const cheek = hole(rect(72, 68), 0, 0, 9)
    plate(g, steel, 615 * s, lamp.y, lamp.z, cheek, 8, 'x', 1)
    ring(g, black, 608 * s, lamp.y, lamp.z, 6.2, 12, 6, 'x')
    cyl(pivot, nut, 599 * s, 0, 0, 6, 39, 'x')
    ring(pivot, steel, 598 * s, 0, 0, 6, 17, 13, 'x')
    ring(g, steel, 615 * s, lamp.y, lamp.z, 6.15, 8.95, 8, 'x')
    for (const z of [-462, -245, -45]) bolt(g, s * 666, 1709, z, 'y')
    box(pivot, coat, s * 586, 0, 0, 8, 50, 119, 3)
    for (const z of [-47, 47]) bolt(pivot, s * 590, 3, z, 'x', s, 4)
  }
  // The supply enters the stationary right arm, with wiring inside the swivel.
  wire(
    g,
    black,
    4,
    [
      [564, 1030, -500],
      [585, 1031, -530],
      [640, 1054, -532],
      [665, 1120, -513],
      [666, 1300, -507],
      [666, 1520, -507],
      [666, 1650, -510],
      [666, 1693, -487],
    ],
    56,
  )
  ring(g, black, 564, 1030, -500, 4, 10, 12, 'z')
  ring(g, black, 666, 1693, -490, 4, 9, 7, 'z')
  for (const y of [1120, 1340, 1550]) {
    box(g, alu, 666, y, -501, 30, 12, 21, 2)
    box(g, steel, 666, y, -515, 25, 10, 9, 2)
  }
  box(pivot, alu, 0, 5, 0, 1164, 40, 120, 4)
  for (const s of signs) box(pivot, steel, 0, -17, 55 * s, 1164, 15, 9, 2)
  const lens = material('Opal diffuser', 0xfff9df, 0.46, 0)
  lens.emissive.setHex(0x554c3a)
  box(pivot, lens, 0, -20, 0, 1159, 10, 101, 4)
  for (const z of [-36, -12, 12, 36]) box(pivot, steel, 0, 25, z, 1148, 2, 3, 1)
  box(pivot, black, 514, 6, 60, 60, 17, 3, 1)
  cyl(pivot, amber, 529, 6, 62, 5, 2, 'z')
  batch(pivot)
  batch(g)
}

function server() {
  const g = group('CASE')
  const { width: w, height: h, depth: d } = chassis
  box(g, steel, 0, 2, 0, w, 4, d, 1)
  for (const a of signs) {
    box(g, steel, a * (w / 2 - 2), 43, 0, 4, 80, d, 1)
    for (const z of [-269, 0, 266]) bolt(g, (a * w) / 2, 32, z, 'x', a, 4)
  }
  box(g, black, 0, 42, 286, 432, 78, 54, 1)
  const disk = group('DRIVE')
  box(disk, dark, 0, 0, 0, 101, 34, 5, 1)
  box(disk, alu, -5, 0, 3, 82, 27, 4, 2)
  for (let i = -6; i <= 6; i++) box(disk, black, -6 + i * 5, 0, 5, 3, 18, 1)
  box(disk, amber, 42, 0, 4, 8, 21, 3, 1)
  batch(disk)
  for (const x of [-159, -53, 53, 159]) for (const y of [23, 61]) instance(g, disk, x, y, 313.5)
  const board = material('PCB', 0x205c51)
  for (const x of [-186, 186]) for (const z of [-246, 125]) cyl(g, brass, x, 7.5, z, 5, 7, 'y', 6)
  box(g, board, 0, 13, -65, 420, 4, 465, 1)
  for (const x of [-98, 98]) {
    box(g, alu, x, 26, -61, 92, 22, 110, 1)
    for (let i = -11; i <= 11; i++) box(g, nut, x + i * 4, 55, -61, 1.3, 40, 110)
    for (const s of signs)
      for (let i = 0; i < 5; i++) {
        box(g, black, x + s * (56 + i * 8), 19, -61, 6, 9, 137)
        box(g, board, x + s * (56 + i * 8), 43, -61, 2, 40, 128)
      }
  }
  for (const side of signs) {
    box(g, alu, side * 107, 47.5, -230, 211, 65, 99, 2)
    for (const y of [22, 73]) for (const x of [20, 194]) bolt(g, x * side, y, -279.5, 'z', -1, 3)
    for (const x of [19, 185]) box(g, black, x * side, 25, -148, 26, 20, 12, 1)
    for (let i = 0; i < 7; i++) {
      const x = side * (18 + i * 28)
      cyl(g, steel, x, 23, 74, 7, 16)
      cyl(g, black, x, 31, 74, 6, 1)
    }
    for (const x of [65, 154]) box(g, dark, x * side, 21, 117, 64, 12, 44, 2)
    for (let i = 0; i < 7; i++) box(g, black, (24 + 28 * i) * side, 17, 155, 17, 4, 14, 1)
  }
  for (const x of [-192, -29, 29, 192]) for (const z of [-121, 2]) bolt(g, x, 15, z, 'y', 1, 3)

  box(g, black, 0, 43, -308, 432, 78, 20, 1)
  for (const x of [-158, -53, 53, 158]) {
    box(g, steel, x, 45, -318, 95, 47, 4, 1)
    for (let i = 0; i < 7; i++) box(g, black, x, 28 + i * 5.5, -320.2, 86, 3, 0.6)
  }
  const fan = group('FAN')
  box(fan, black, 0, 0, 0, 64, 70, 65, 3)
  for (const a of signs) ring(fan, alu, 0, 0, a * 33, 27, 31, 1, 'z')
  for (const s of signs) {
    for (let i = 0; i < 4; i++) box(fan, steel, 0, 0, 33.7 * s, 56, 2, 1).rotation.z = (i * Math.PI) / 4
    cyl(fan, dark, 0, 0, 34 * s, 9, 1.6, 'z')
  }
  box(fan, cyan, 0, 35, 0, 38, 5, 20, 1)
  batch(fan)
  box(g, steel, 0, 6.5, 201, 420, 5, 68, 1)
  for (let i = 0; i < 6; i++) instance(g, fan, -175 + 70 * i, 44, 201)
  const lid = group('COVER', g)
  box(lid, alu, 0, h - 2, 0, w, 4, d)
  box(lid, black, 0, h + 0.5, 160, 110, 1, 48, 0.5)
  box(lid, steel, 0, h + 1, 160, 98, 1, 36, 0.5)
  box(lid, dark, 0, h + 1.6, 173, 78, 0.4, 8)
  for (const x of [-198, 198]) for (const z of [-220, 226]) box(lid, steel, x, h, z, 14, 0.4, 68, 0.2)
  batch(lid)
  return batch(g)
}
frame()
pedestal()
services()
light()
makeBoard(station)
const exportsList = [
  [station, 'workbench'],
  [base, 'base'],
  [station.getObjectByName('CABINET'), 'drawers'],
  [station.getObjectByName('LIGHT'), 'light'],
  [station.getObjectByName('PEGBOARD'), 'pegboard'],
  [makeBin(amber), 'bin'],
  [server(), 'chassis'],
]
const converted = new Set()
for (const [root, id] of exportsList) {
  const copy = root.clone()
  copy.traverse((o) => {
    o.position.multiplyScalar(mm(1))
    if (o.isMesh && !converted.has(o.geometry)) {
      o.geometry.scale(0.001, 0.001, 0.001)
      converted.add(o.geometry)
    }
  })
  await saveMetalwork(copy, id, import.meta.url, maps)
}

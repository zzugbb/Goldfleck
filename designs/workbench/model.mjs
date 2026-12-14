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
    box(g, coat, 660 * s, 249, 0, 48, 57, 700, 2.5)
    for (const a of signs) {
      box(g, coat, 660 * s, 249, a * 357, 56, 57, 14, 2)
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
    box(g, coat, 0, 265, -110 + a * 239, 1272, 28, 3, 1)
    box(g, coat, 0, 252, -110 + a * 232, 1272, 3, 14, 1)
    box(g, coat, 400 * a, 264, -110, 34, 27, 474, 2)
  }
  for (const x of [-644, 644]) for (const z of [-274, 54]) bolt(g, x, 282.5, z, 'y', 1, 4)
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
    // ExtrudeGeometry adds one bevel to each end of the outline.
    const bevel = 0.55
    const channel = rect(500 - 2 * bevel, 32 - 2 * bevel)
    for (const z of [-204, -76, 76, 204]) channel.holes.push(rect(29, 9, z, 0, true))
    plate(slide, alu, s * 215, 0, 185, channel, 3, 'x', bevel)
    for (const z of [-56, 426]) {
      cyl(slide, steel, s * 216.5, 0, z, 5, 0.5, 'x')
      cyl(slide, black, s * 216.75, 0, z, 2, 0.2, 'x', 6)
    }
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
  for (const dy of [28, 31, 34]) box(drawer, steel, 0, dy, 490, 400, 0.9, 1.2, 0.4)

  for (const s of signs) {
    box(drawer, black, s * 212, 36, 484, 4, 29, 24, 1.8)
    cyl(drawer, steel, s * 214, 36, 484, 3.6, 1, 'x', 16)
    cyl(drawer, black, s * 214.5, 36, 484, 1.6, 0.25, 'x', 6)
  }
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
    box(g, coat, x, 1301.5, -465, 46, 743, 52, 3)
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
  const rocker = group('ROCKER', g, 544, 1012, -405)
  box(rocker, red, 0, 0, 0, 45, 55, 10, 3)
  box(rocker, white, 0, 15, 5.12, 3, 10, 0.25)
  ring(rocker, white, 0, -13, 5.12, 4.5, 6, 0.25, 'z')
  rocker.rotation.x = -0.14
  batch(rocker)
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
  wire(
    earth,
    green,
    3.6,
    [
      [-555, 1012, -390],
      [-555, 1012, -378],
      [-560, 1006, -364],
      [-587, 959, -353],
      [-628, 949, -326],
      [-633, 948, -283],
      [-633, 943, -270],
      [-633, 935, -267],
    ],
    56,
  )
  batch(earth)
  batch(g)
}
function light() {
  const g = group('LIGHT', station)
  const pivot = group('BEAM', g, 0, lamp.y, lamp.z)
  for (const s of signs) {
    box(g, alu, 666 * s, 1693, -245, 43, 32, 484, 3)
    box(g, steel, 666 * s, 1675, -431, 52, 4, 16, 1)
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
  // The straight run goes through three bored saddles. Keep the two bends
  // outside the saddles and enter both glands along their local Z axis.
  const lead = group('LAMP_LEAD', g)
  wire(
    lead,
    black,
    4,
    [
      [564, 1030, -495],
      [564, 1030, -510],
      [568, 1032, -523],
      [585, 1035, -535],
      [624, 1045, -538],
      [654, 1063, -525],
      [666, 1085, -507],
      [666, 1104, -507],
      [666, 1136, -507],
      [666, 1340, -507],
      [666, 1550, -507],
      [666, 1635, -507],
      [666, 1668, -507],
      [666, 1685, -504],
      [666, 1693, -496],
      [666, 1693, -487],
    ],
    120,
  )
  ring(lead, black, 564, 1030, -500, 4.1, 10, 12, 'z')
  ring(lead, black, 666, 1693, -490, 4.1, 9, 7, 'z')
  batch(lead)
  const clip = group('CABLE_SADDLE')
  box(clip, alu, 0, 0, 13, 38, 14, 6, 1)
  ring(clip, steel, 0, 0, 0, 4.6, 7.5, 12)
  box(clip, steel, 0, 0, 8, 10, 12, 5, 0.8)
  for (const a of signs) bolt(clip, 13 * a, 0, 10, 'z', -1, 3)
  batch(clip)
  for (const y of [1120, 1340, 1550]) instance(g, clip, 666, y, -507)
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

function rearPanel(g) {
  // Two power bays flank the expansion brackets and the network ports.
  const rear = group('REAR_IO', g, 0, 43, -316.5)
  box(rear, black, 0, 0, 9.25, 432, 78, 18.5, 1)
  const supply = group('POWER_BAY')
  const mask = rect(82, 68)
  for (let i = -3; i <= 3; i++) mask.holes.push(rect(67, 2.7, 0, 12 + 4.6 * i, true))
  mask.holes.push(rect(30, 20, 0, -18, true))
  plate(supply, steel, 0, 0, -1, mask, 2, 'z', 0.32)
  for (const x of [-9, 0, 9]) box(supply, nut, x, x === 0 ? -14 : -21, -0.65, 2.5, 5, 1.4, 0.2)
  box(supply, cyan, -25, -18, -1.4, 12, 17, 2, 0.8)
  cyl(supply, green, 25, -18, -1.7, 2.5, 1.6, 'z')
  batch(supply)
  for (const a of signs) instance(rear, supply, a * 169, 0, 0)
  for (const x of [-62, 62])
    for (const y of [4, 23]) {
      const slot = rect(117, 16)
      for (let i = -5; i <= 5; i++) slot.holes.push(rect(4, 9, 7 * i, 0, true))
      plate(rear, alu, x, y, -1, slot, 2, 'z', 0.35)
      for (const s of signs) cyl(rear, nut, x + 51 * s, y, -2.15, 2, 0.55, 'z', 6)
    }
  const port = group('NETWORK_PORT')
  const jack = rect(23, 18)
  jack.holes.push(rect(16, 10, 0, 0, true))
  plate(port, steel, 0, 0, -1.4, jack, 2.8, 'z', 0.25)
  for (const s of signs) box(port, s === 1 ? green : amber, s * 8, 6.9, -2.8, 3, 1.5, 0.6)
  for (let i = 0; i < 8; i++) box(port, brass, i * 1.7 - 5.95, 3.4, -0.5, 0.7, 3, 1)
  batch(port)
  for (const x of [-98, -70, -42, -14, 14, 42, 70, 98]) instance(rear, port, x, -19, 0)
  batch(rear)
}
function server() {
  const g = group('CASE')
  const { width: w, height: h, depth: d } = chassis
  box(g, steel, 0, 2, 0, w, 4, d, 1)
  for (const a of signs) {
    box(g, steel, a * (w / 2 - 2), 43, 0, 4, 80, d, 1)
    box(g, steel, a * 216, 83.5, 0, 8, 1, d - 2, 0.22)
    for (const z of [-269, 0, 266]) bolt(g, (a * w) / 2, 32, z, 'x', a, 4)
  }
  box(g, black, 0, 42.5, 285, 432, 77, 52, 1)
  const disk = group('DRIVE')
  box(disk, dark, 0, 0, 0, 101, 34, 5, 1)
  const driveFront = rect(82, 27)
  for (let i = -6; i <= 6; i++) driveFront.holes.push(rect(3, 18, i * 5, 0, true))
  plate(disk, alu, -5, 0, 3.75, driveFront, 2.5, 'z', 0.4)
  box(disk, amber, 42, 0, 4, 8, 21, 3, 1)
  for (const y of [-5, 0, 5]) box(disk, dark, 42, y, 5.48, 5, 0.9, 0.4, 0.2)
  for (const y of [-6, 6]) cyl(disk, y < 0 ? green : cyan, 33, y, 3.75, 1.9, 2.8, 'z', 14)
  batch(disk)
  for (const x of [-159, -53, 53, 159]) for (const y of [23, 61]) instance(g, disk, x, y, 313.5)
  const board = material('PCB', 0x205c51)
  for (const x of [-186, 186]) for (const z of [-246, 125]) cyl(g, brass, x, 7.5, z, 5, 7, 'y', 6)
  box(g, board, 0, 13, -68.5, 420, 4, 458, 1)
  const cpu = group('CPU_BANK')
  box(cpu, alu, 0, 26, -61, 92, 22, 110, 1)
  for (const a of signs)
    for (const z of [-124, 2]) {
      box(cpu, steel, a * 36, 24, z, 16, 18, 16, 1)
      bolt(cpu, a * 36, 33, z, 'y', 1, 4)
    }
  for (let i = -11; i <= 11; i++) box(cpu, nut, i * 4, 55, -61, 1.3, 40, 110)
  for (const s of signs)
    for (let i = 0; i < 5; i++) {
      box(cpu, black, s * (56 + i * 8), 19, -61, 6, 9, 137)
      box(cpu, board, s * (56 + i * 8), 43, -61, 2, 40, 128)
    }

  batch(cpu)
  for (const x of [-98, 98]) instance(g, cpu, x, 0, 0)
  const bank = group('REAR_BANK')
  box(bank, alu, 107, 47.5, -230, 205, 65, 99, 2)
  for (const y of [22, 73]) for (const x of [20, 194]) bolt(bank, x, y, -279.5, 'z', -1, 3)
  for (const x of [19, 185]) box(bank, black, x, 25, -148, 26, 20, 12, 1)
  for (let i = 0; i < 7; i++) {
    const x = 18 + i * 28
    cyl(bank, steel, x, 23, 74, 7, 16)
    cyl(bank, black, x, 31, 74, 6, 1)
  }
  for (const x of [65, 154]) box(bank, dark, x, 21, 117, 64, 12, 44, 2)
  for (let i = 0; i < 7; i++) box(bank, black, 24 + 28 * i, 17, 152, 17, 4, 14, 1)
  batch(bank)
  instance(g, bank, 0, 0, 0)
  instance(g, bank, 0, 0, 0).scale.x = -1
  for (const x of [-192, -29, 29, 192]) for (const z of [-121, 2]) bolt(g, x, 15, z, 'y', 1, 3)

  rearPanel(g)
  const fan = group('FAN')
  // Keep the bore open, with a rotor, hub and guards on the two faces.
  const frame = hole(rect(64, 70), 0, 0, 27.6)
  plate(fan, black, 0, 0, 0, frame, 65, 'z', 0.6)
  cyl(fan, dark, 0, 0, 0, 11, 66.8, 'z')
  for (let i = 0; i < 7; i++) {
    const blade = polygon([
      [8, -4],
      [18, -6],
      [24, -9],
      [26, -4],
      [25, 3],
      [20, 5],
      [14, 6],
      [8, 4],
    ])
    plate(fan, black, 0, 0, 0, blade, 7, 'z', 0.3).rotation.z = (i * 2 * Math.PI) / 7
  }
  for (const s of signs) {
    ring(fan, alu, 0, 0, s * 33, 27, 31, 1, 'z')
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 4
      for (const d of signs)
        box(fan, steel, d * 18 * Math.cos(a), d * 18 * Math.sin(a), 33.7 * s, 20, 2, 1).rotation.z = a
    }
    cyl(fan, dark, 0, 0, 34 * s, 9, 1.6, 'z')
  }
  box(fan, cyan, 0, 35, 0, 38, 5, 20, 1)
  batch(fan)
  box(g, steel, 0, 6.5, 201, 420, 5, 68, 1)
  for (let i = 0; i < 6; i++) instance(g, fan, -175 + 70 * i, 44, 201)
  const lid = group('COVER', g)
  // A hinged release seated in a real cut-out. No fittings under the
  // travelling lid in the fan and heat sink envelopes.
  const cover = rect(w, d)
  cover.holes.push(rect(109, 47, 0, -160, true))
  plate(lid, alu, 0, h - 2, 0, cover, 4, 'y')
  box(lid, black, 0, h - 2, 160, 109, 4, 47, 0.6)
  box(lid, dark, 0, h + 0.25, 160, 114, 0.5, 52, 0.25)
  box(lid, black, 0, h + 0.55, 160, 101, 0.3, 41, 0.12)
  const handle = group('LATCH', lid, 0, h + 1.7, 144)
  box(handle, steel, 0, 0, 12.5, 94, 2, 25, 0.8)
  box(handle, alu, 0, 0.15, 24, 94, 2.3, 4, 1)
  for (const a of signs) {
    box(lid, alu, 49 * a, h + 1.45, 144, 4, 2.6, 6, 0.6)
    cyl(lid, nut, a * 48, h + 1.7, 144, 1.35, 6.4, 'x')
    box(handle, black, a * 41, 1, 12, 3, 0.45, 15, 0.2)
    for (const z of [-220, 226]) {
      box(lid, steel, a * 198, h, z, 14, 0.4, 68, 0.2)
      for (const dz of [-25, 25]) cyl(lid, nut, a * 198, h + 0.25, z + dz, 3, 0.6, 'y', 16)
    }
  }
  batch(handle)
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

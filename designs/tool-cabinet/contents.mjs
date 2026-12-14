import {
  group,
  instance,
  box,
  material,
  ring,
  cyl,
  plate,
  polygon,
  hole,
  rect,
  turn,
  batch,
  bolt,
  signs,
  black,
  alu,
  nut,
  steel,
  dark,
  coat,
  amber,
  brass,
  maps,
} from '../workbench/parts.mjs'
import { paint, tag } from './fittings.mjs'
const resin = material('Impact polypropylene', 0xe98921, 0.48, 0.02)
maps[resin.name] = maps['Dissipative rubber']
export function instrument() {
  const g = group('TOOLBOX')
  // The shell halves terminate under separate lips. Keep the gasket exposed
  // all the way around, including at the ends of the moulded ribs.
  box(g, resin, 0, 60, 0, 454, 102, 308, 12)
  box(g, black, 0, 115, 0, 462, 5, 316, 2)
  box(g, resin, 0, 146, 0, 454, 53, 308, 11)
  for (const y of [108.5, 121.5]) box(g, resin, 0, y, 0, 464, 8, 318, 3)
  box(g, resin, 0, 172, 0, 378, 4, 252, 2)
  const fastener = group('CASE_CATCH')
  const barrel = group('CASE_HINGE')
  // The upper and lower clevises belong to opposite halves of the case.
  for (const y of [94, 140]) {
    const pivot = y === 94 ? 97 : 142
    for (const s of signs) {
      const u = 31 * s
      box(fastener, resin, u, y, 155, 11, 32, 16, 4)
      ring(fastener, resin, u, pivot, 169, 3.4, 8, 10, 'x')
      box(fastener, resin, u, pivot, 162, 10, 13, 7, 2)
      cyl(fastener, nut, 36.4 * s, pivot, 169, 4.2, 0.8, 'x')
    }
    ring(fastener, black, 0, pivot, 169, 3.4, 7.6, 50, 'x')
    cyl(fastener, steel, 0, pivot, 169, 3, 73, 'x')
  }
  box(fastener, dark, 0, 109, 176.3, 47, 79, 5, 2)
  box(fastener, black, 0, 94, 179, 42, 48, 4, 1.8)
  for (let i = 0; i < 4; i++) box(fastener, dark, 0, 76 + i * 5, 181, 34, 2, 2, 1)
  for (const a of signs) box(fastener, steel, 21 * a, 120, 169, 4, 34, 12, 1.8)
  box(fastener, black, 0, 126, 179, 29, 6, 2, 1)
  // Interleaved barrels, one on the base and two on the lid.
  for (const i of [-1, 0, 1]) {
    const u = i * 28,
      sign = i ? 1 : -1
    ring(barrel, resin, u, 115, -164, 4.4, 10, 27, 'x')
    box(barrel, resin, u, 115 + sign * 19, -158, 26, 26, 14, 3)
    box(barrel, resin, u, 115 + sign * 24, -155, 27, 26, 10, 3)
  }
  cyl(barrel, steel, 0, 115, -164, 4, 88, 'x')
  for (const a of signs) cyl(barrel, nut, a * 44, 115, -164, 5, 1.4, 'x')
  batch(fastener)
  batch(barrel)
  for (const x of [-122, 122]) {
    instance(g, fastener, x, 0, 0)
    instance(g, barrel, x, 0, 0)
  }
  for (const a of signs) {
    for (const s of signs) {
      box(g, black, s * 188, 6, -118 * a, 64, 12, 47, 5)
      box(g, resin, s * 183, 171, -109 * a, 76, 10, 41, 5)
    }
    for (const [y, h] of [
      [62, 97],
      [141, 43],
    ]) {
      for (const s of signs) {
        box(g, resin, s * 198, y, -148 * a, 39, h, 20, 8)
        box(g, resin, s * 222, y, -129 * a, 19, h, 43, 8)
      }
      for (const z of [-75, 0, 75]) box(g, resin, a * 226, y, z, 10, h - 4, 17, 4)
    }
    const pivot = a * 62
    for (const s of signs) {
      const x = pivot + s * 14
      box(g, resin, x, 67, 157, 10, 33, 16, 4)
      ring(g, resin, x, 73, 170, 3.6, 9, 10, 'x')
    }
    cyl(g, nut, pivot, 73, 170, 3.2, 40, 'x')
    ring(g, black, pivot, 73, 170, 3.6, 9, 16, 'x')
    box(g, black, pivot, 45, 171, 15, 45, 14, 5)
    for (const z of [-65, 65]) box(g, resin, a * 162, 9, z, 23, 7, 104, 3)
  }
  box(g, black, 0, 25, 172, 139, 21, 19, 8)
  for (let x = -45; x <= 45; x += 9) box(g, dark, x, 25, 181, 3, 15, 2, 1)
  ring(g, black, 0, 88, 157, 8, 16, 9, 'z')
  cyl(g, dark, 0, 88, 158, 8, 10, 'z')
  for (const y of [-4, 0, 4]) box(g, black, 0, 88 + y, 163, 10, 1, 1, 0.4)
  box(g, resin, 0, 145, 155, 111, 50, 9, 3)
  tag(g, 0, 145, 159.5, 7)
  return batch(g)
}
// A double-hex opening with a slightly raised, chamfered outside rim.
function socket(g, x, y, r, bore) {
  function outline(n, radius) {
    return Array.from({ length: n }, (_, i) => {
      const a = (2 * Math.PI * i) / n
      return [Math.sin(a) * radius(i), Math.cos(a) * radius(i)]
    })
  }
  const face = polygon(outline(32, () => r - 0.6))
  face.holes.push(
    polygon(
      outline(24, (i) => bore * (i % 2 ? 1.125 : 1)),
      true,
    ),
  )
  plate(g, steel, x, y, -252, face, 12, 'z', 0.32)
  ring(g, nut, x, y, -252, r * 0.82, r, 13, 'z', 32)
}
export function perforated() {
  const g = group('TOOL_WALL')
  const panel = rect(760, 540)
  const liner = rect(754, 534)
  for (const x of [-358, 358]) for (const y of [-245, 245]) hole(liner, x, y, 6.5)
  plate(g, dark, 0, 0, -316.5, liner, 2)
  for (let i = -9; i <= 9; i++)
    for (let j = -6; j <= 6; j++) panel.holes.push(rect(10, 10, i * 38, j * 38, true))
  plate(g, coat, 0, 0, -285, panel, 2)
  for (const s of signs) {
    box(g, coat, 0, 269 * s, -301.75, 760, 2, 31.5, 0.7)
    box(g, coat, 379 * s, 0, -301.75, 2, 536, 31.5, 0.7)
    for (const y of [-245, 245]) {
      bolt(g, s * 358, y, -284, 'z', 1, 4)
      ring(g, steel, s * 358, y, -301.75, 2.6, 6, 31.5, 'z')
    }
  }
  function peg(x, y, z) {
    box(g, steel, x, y, -286, 7, 7, 17, 1)
    box(g, steel, x, y + 6, -290, 7, 18, 6, 1)
    box(g, alu, x, y, -281, 24, 26, 6, 2)
    cyl(g, nut, x, y, (z - 278) / 2, 4, z + 278, 'z')
    box(g, nut, x, y + 6, z, 8, 20, 8, 3)
  }
  for (let i = 0; i < 5; i++) {
    const x = -304 + i * 76,
      r = 15 + i * 1.35,
      y = 152 - r * 0.59 + 4.32,
      length = 184 + i * 26
    peg(x, 152, -230)
    socket(g, x, y, r, r * 0.59)
    socket(g, x, y - length, r * 1.26, r * 0.76)
    const edge = [
      [0.46 * r, -0.76 * r],
      [0.5 * r, -1.1 * r],
      [0.36 * r, -2 * r],
      [0.36 * r, 2.4 * r - length],
      [0.65 * r, 1.15 * r - length],
      [0.58 * r, 1.02 * r - length],
    ]
    plate(
      g,
      steel,
      x,
      y,
      -252,
      polygon([
        ...edge,
        ...edge
          .slice()
          .reverse()
          .map(([u, v]) => [-u, v]),
      ]),
      7,
      'z',
      0.8,
    )
    box(g, alu, x, y - length / 2, -248.5, r * 0.47, length - 5 * r, 0.7, 0.35)
  }
  const driver = group('DRIVER')
  cyl(driver, nut, 0, -59, 0, 4, 209)
  cyl(driver, dark, 0, -168, 0, 3, 11, 'y', 6)
  turn(driver, dark, 0, 45, 0, [
    [0, 0],
    [16, 0],
    [18, 5],
    [14, 24],
    [19, 63],
    [19, 101],
    [15, 115],
    [0, 115],
  ])
  for (let j = 0; j < 8; j++) {
    const a = (j * Math.PI) / 4
    box(driver, paint, 18 * Math.sin(a), 124, 18 * Math.cos(a), 9, 49, 4, 1.5).rotation.y = a
  }
  cyl(driver, amber, 0, 156, 0, 17, 10)
  cyl(driver, amber, 0, 50, 0, 18.5, 7)
  batch(driver)
  for (let i = 0; i < 4; i++) instance(g, driver, 92 + i * 65, 0, -230)
  const rack = rect(270, 78)
  for (let i = 0; i < 4; i++) hole(rack, -97.5 + i * 65, -14, 7)
  plate(g, alu, 189.5, 43, -244, rack, 4, 'y')
  box(g, alu, 189.5, 59, -282, 270, 36, 4, 1.5)
  for (const x of [76, 304]) {
    box(g, steel, x, 38, -286, 7, 7, 16, 1)
    box(g, steel, x, 44, -290, 7, 18, 6, 1)
    box(g, alu, x, 38, -281.5, 18, 8, 5, 1)
    bolt(g, x, 60, -280, 'z', 1, 4)
  }
  return batch(g)
}
export function slides() {
  const fixed = group('RUNNER'),
    mid = group('EXTENSION'),
    drawer = group('DRAWER')
  for (const a of signs) {
    // Folded rail carrier. Two tabs per post engage the 25 mm slots.
    box(fixed, paint, a * 354.5, 0, -32, 3, 60, 470, 0.8)
    for (const s of signs) {
      box(fixed, paint, a * 370, s * 29, -32, 29, 2, 470, 0.6)
      for (const z of [-234, 178]) {
        box(fixed, paint, a * 386.5, s * 21, z, 4, 34, 38, 1)
        box(fixed, steel, a * 389, s * 25, z, 12, 7, 8, 0.8)
        box(fixed, steel, a * 394, s * 25 + 5, z, 4, 16, 8, 1)
        bolt(fixed, a * 384.5, s * 16, z, 'x', -a, 4)
      }
    }
    box(fixed, steel, a * 349, 0, -32, 8, 48, 470, 1)
    const channel = rect(469, 34)
    for (const z of [-199, -64, 64, 199]) channel.holes.push(rect(25, 8, z, 0, true))
    plate(mid, alu, a * 343, 0, -32, channel, 3, 'x', 0.4)
    for (const s of signs) {
      box(fixed, nut, a * 342, 21 * s, -32, 6, 6, 470, 1)
      box(mid, nut, a * 339, 15 * s, -32, 5, 4, 469, 0.9)
    }
    box(drawer, steel, a * 338, 0, -32, 6, 24, 466, 1)
    box(drawer, paint, a * 333, 0, -32, 4, 126, 468, 1.7)
    box(drawer, paint, a * 326, 62, -32, 14, 3, 468, 1)
    for (const z of [-242, -60, 144]) {
      cyl(drawer, nut, a * 341, 0, z, 4, 0.48, 'x')
      cyl(drawer, black, a * 341.25, 0, z, 1.7, 0.2, 'x', 6)
    }
    box(drawer, paint, 0, 0, -31 + a * 233, 662, 126, 4, 1.3)
  }
  box(drawer, paint, 0, -62, -31, 662, 4, 465, 1)
  box(drawer, dark, 0, -58, -31, 658, 4, 460, 1.8)
  box(drawer, paint, 0, 0, 210, 680, 160, 12, 3)
  box(drawer, black, 0, 39, 217, 645, 56, 2, 1)
  box(drawer, alu, 0, 61, 225, 644, 6, 16, 2)
  box(drawer, alu, 0, 48, 231, 644, 25, 5, 2)
  for (const a of signs) box(drawer, black, a * 323, 48, 225, 6, 32, 18, 2)
  for (let i = -2; i <= 2; i++) box(drawer, coat, i * 108, -9, -32, 3, 94, 455, 1)
  for (const z of [-108, 44])
    for (let i = 0; i < 6; i++) box(drawer, coat, -270 + i * 108, -9, z, 105, 94, 3, 1)
  return [fixed, mid, drawer].map(batch)
}
const sleeves = group('SPACERS')
for (let j = 0; j < 4; j++)
  for (let k = 0; k < 3; k++) ring(sleeves, brass, k * 28 - 28, 24, j * 31 - 46, 5, 11, 48, 'y', 6)
batch(sleeves)
const bushes = group('BUSHES')
for (let j = 0; j < 3; j++) {
  ring(bushes, black, 0, 19, j * 42 - 42, 9, 19, 38)
  ring(bushes, steel, 0, 20, j * 42 - 42, 6, 9, 40)
}
batch(bushes)
export function stock(tray, i) {
  const cells = [
    [
      [-270, -162, 54],
      [162, 270],
    ],
    [
      [-54, 54],
      [-270, -162, 270],
    ],
    [
      [162, 270],
      [-162, -54],
    ],
  ][i]
  cells.forEach((xs, k) => {
    for (const x of xs) instance(tray, k ? bushes : sleeves, x, -56, 120)
  })
}

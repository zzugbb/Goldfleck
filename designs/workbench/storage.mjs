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
  signs,
  coat,
  black,
  steel,
  alu,
  nut,
  amber,
  cyan,
  white,
  dark,
  brass,
} from './parts.mjs'
import { bin } from './layout.ts'

// A tote floor and back with high ribs, a recessed label and a return lip behind the carrying rail.
export function makeBin(color) {
  const p = group('BIN')
  box(p, color, 0, 2, -101, 138, 4, 202)
  box(p, color, 0, 63, -201, 138, 126, 4, 1.7)
  box(p, color, 0, 25, -4, 137, 50, 4, 1.9)
  for (const a of signs) {
    plate(
      p,
      color,
      67 * a,
      0,
      0,
      polygon([
        [2, 2],
        [201, 2],
        [201, 125],
        [62, 125],
        [13, 52],
        [2, 48],
      ]),
      4,
      'x',
      1,
    )
    box(p, color, 67 * a, 124, -133, 10, 6, 141, 2)
    box(p, color, 67 * a, 50, -9, 9, 5, 16, 2)
    // Diagonal rolled rim
    box(p, color, 67 * a, 87, -37, 9, 5, 91, 2).rotation.x = Math.atan2(74, 49)
    for (const z of [-84, -136, -184]) box(p, color, 70 * a, 62, z, 3, 118, 6, 1)
  }
  for (const a of signs) box(p, color, 45 * a, 25, -4, 6, 42, 8, 2)
  box(p, color, 0, 123, -206, 129, 6, 17, 2)
  box(p, color, 0, 115, -212, 129, 16, 5, 1.6)
  box(p, color, 0, 50, -3, 137, 6, 6, 2)
  // Flush label slot on front wall.
  box(p, white, 0, 24, -1.85, 80, 22, 0.3)
  for (const y of [12, 36]) box(p, color, 0, y, -1.5, 84, 3, 1, 0.5)
  for (let i = 0; i < 15; i++) box(p, dark, -32 + i * 2.5, 24, -1.6, 1 + (i % 2), 14, 0.25)
  return batch(p)
}
function wrench(scale) {
  const p = group('SPANNER')
  const l = 180 * scale,
    r = 16 * scale
  ring(p, steel, 0, 0, 0, r * 0.56, r, 9, 'z', 24)
  ring(p, nut, 0, 0, 0, r * 0.585, r * 0.81, 10, 'z', 12)
  box(p, steel, 0, -l / 2, 0, 16 * scale, l - 20 * scale, 6, 2)
  for (const side of signs) box(p, alu, 0, -l / 2, 3 * side, 9 * scale, l - 60 * scale, 0.45, 0.2)
  plate(
    p,
    steel,
    0,
    -l,
    0,
    polygon(
      [
        [-7, 14],
        [-17, 7],
        [-20, -8],
        [-14, -23],
        [-10, -24],
        [-10, -5],
        [0, 2],
        [10, -5],
        [10, -24],
        [15, -22],
        [21, -5],
        [17, 8],
        [7, 14],
      ].map(([x, y]) => [x * scale, y * scale]),
    ),
    9,
    'z',
    1,
  )
  return batch(p)
}
function driver() {
  const p = group('DRIVER')
  cyl(p, steel, 0, -68, 0, 4, 148)
  cyl(p, black, 0, -146, 0, 3, 11, 'y', 6)
  turn(p, dark, 0, 0, 0, [
    [0, 0],
    [16, 0],
    [17, 5],
    [12, 20],
    [17, 56],
    [18, 78],
    [15, 101],
    [12, 106],
    [0, 106],
  ])
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4
    box(p, cyan, 17 * Math.sin(a), 70, 17 * Math.cos(a), 6, 42, 3, 1.4).rotation.y = a
  }
  cyl(p, amber, 0, 5, 0, 17.4, 7)
  cyl(p, amber, 0, 105, 0, 13, 5)
  cyl(p, steel, 0, 108, 0, 9, 1)
  return batch(p)
}
export function makeBoard(parent) {
  const board = group('PEGBOARD', parent)
  const p = bin.pitch
  // Pierce the sheet so each hook can pass through a square opening.
  const sheet = rect(1260, 456)
  for (let i = -16; i <= 16; i++)
    for (let j = 0; j < 11; j++) sheet.holes.push(rect(9, 9, i * p, (j - 5) * p, true))
  plate(board, coat, 0, 1340, -462, sheet, 3)
  for (const s of signs) {
    box(board, coat, 0, 1340 + s * 226, -473, 1260, 4, 21, 1.4)
    box(board, coat, s * 628, 1340, -474, 4, 448, 22, 1)
    for (const y of [1140, 1340, 1540]) {
      box(board, alu, 636 * s, y, -472, 14, 32, 15, 2)
      bolt(board, 636 * s, y, -464.5)
    }
  }
  function cleat(x, y) {
    // Rear hook enters a 9 mm square and turns up behind the sheet.
    box(board, steel, x, y, -462.5, 7, 7, 10, 1)
    box(board, steel, x, y + 6, -465.6, 7, 19, 4, 1)
  }
  const bins = [makeBin(cyan), makeBin(amber)]
  const stock = group('HEX_STOCK')
  box(stock, dark, 0, 23, -73, 119, 38, 119, 3)
  for (let i = -2; i <= 2; i++)
    for (let j = 0; j < 4; j++) {
      const z = -28 - j * 30
      const x = i * 23
      cyl(stock, steel, x, 47, z, 5, 10)
      cyl(stock, brass, x, 56, z, 10, 9, 'y', 6)
      cyl(stock, dark, x, 60.5, z, 4, 0.4, 'y', 6)
    }
  batch(stock)
  for (let i = 0; i < 2; i++) {
    const y = bin.base + 4 * p * i
    box(board, alu, -342, y + 99, -446, 460, 42, 4, 1)
    for (const x of [-532, -342, -152]) {
      cleat(x, y + 104)
      box(board, alu, x, y + 96, -454, 18, 20, 13, 1)
    }
    for (const x of bin.xs) {
      const holder = instance(board, bins[i], x, y, bin.front)
      if (i === 1 || x === -342) instance(holder, stock, 0, 0, 0)
      box(board, black, x, y + 20, -451.75, 70, 14, 17.5, 2)
    }
  }
  const handle = driver()
  const support = rect(209, 56)
  for (const x of [-65, 0, 65]) hole(support, x, 0, 7)
  plate(board, steel, 57, 1352, -426, support, 4, 'y', 0.7)
  box(board, steel, 57, 1367, -456, 210, 35, 6, 1)
  for (const x of [0, 152]) {
    cleat(x, 1378)
    bolt(board, x, 1378, -453, 'z', 1, 3)
  }
  for (const x of [-8, 57, 122]) instance(board, handle, x, 1354, -426)
  for (const [i, x] of [266, 342, 418, 494].entries()) {
    const y = 1454
    cleat(x, y)
    box(board, alu, x, y, -457, 24, 23, 7, 2)
    wire(
      board,
      nut,
      4,
      [
        [x, y, -455],
        [x, y, -437],
        [x, y, -426],
        [x, y + 5, -421],
        [x, y + 13, -420],
      ],
      14,
    )
    cyl(board, nut, x, y + 13, -420, 4.05, 1.5, 'y', 16)
    const scale = 0.88 + i * 0.16
    instance(board, wrench(scale), x, y - 16 * scale * 0.56 + 4, -439)
  }
  return batch(board)
}

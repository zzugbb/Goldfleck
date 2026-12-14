import {
  group,
  instance,
  box,
  material,
  ring,
  cyl,
  plate,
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
  box(g, resin, 0, 62, 0, 454, 106, 308, 12)
  box(g, black, 0, 115, 0, 462, 5, 316, 2)
  box(g, resin, 0, 145, 0, 454, 55, 308, 11)
  for (const y of [109, 121]) box(g, resin, 0, y, 0, 464, 8, 318, 4)
  box(g, resin, 0, 172, 0, 378, 4, 252, 2)
  for (const x of [-122, 122]) {
    box(g, black, x, 116, 160, 62, 77, 14, 5)
    box(g, dark, x, 109, 169, 49, 85, 12, 5)
    box(g, black, x, 95, 175, 42, 53, 9, 4)
    for (let i = 0; i < 4; i++) box(g, dark, x, 80 + i * 5, 180, 34, 2, 2, 1)
    for (const y of [123, 147]) cyl(g, steel, x, y, 168, 4, 58, 'x')
    for (const s of signs) box(g, resin, x + 34 * s, 112, 158, 8, 82, 16, 4)
    box(g, resin, x, 118, -156, 88, 77, 13, 4)
    for (const i of [-1, 0, 1]) {
      ring(g, resin, x + i * 28, 115, -164, 4.4, 10, 27, 'x')
      box(g, resin, x + i * 28, 115 + (i ? 12 : -12), -161, 26, 25, 12, 3)
    }
    cyl(g, steel, x, 115, -164, 4, 88, 'x')
  }
  for (const a of signs) {
    for (const s of signs) {
      box(g, black, s * 188, 6, -118 * a, 64, 12, 47, 5)
      box(g, resin, s * 198, 88, -148 * a, 39, 149, 20, 9)
      box(g, resin, s * 222, 88, -129 * a, 19, 149, 43, 8)
      box(g, resin, s * 183, 171, -109 * a, 76, 10, 41, 5)
    }
    for (const z of [-75, 0, 75]) box(g, resin, a * 226, 88, z, 10, 143, 17, 4)
    box(g, resin, a * 78, 64, 156, 34, 52, 24, 5)
    cyl(g, nut, a * 78, 73, 169, 5, 36, 'x')
    box(g, black, a * 70, 49, 172, 15, 58, 14, 5)
    for (const z of [-65, 65]) box(g, resin, a * 162, 9, z, 23, 7, 104, 3)
  }
  box(g, black, 0, 25, 172, 150, 21, 19, 8)
  for (let x = -54; x <= 54; x += 9) box(g, dark, x, 25, 181, 3, 15, 2, 1)
  ring(g, black, 0, 88, 157, 8, 16, 9, 'z')
  cyl(g, dark, 0, 88, 158, 8, 10, 'z')
  for (const y of [-4, 0, 4]) box(g, black, 0, 88 + y, 163, 10, 1, 1, 0.4)
  tag(g, 0, 141, 154, 7)
  return batch(g)
}
export function perforated() {
  const g = group('TOOL_WALL')
  const panel = rect(760, 540)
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
      y = 152 - r * 0.59 + 4,
      length = 184 + i * 26
    peg(x, 152, -230)
    ring(g, steel, x, y, -252, r * 0.59, r, 12, 'z')
    ring(g, nut, x, y, -252, r * 0.62, r * 0.82, 13, 'z', 12)
    box(g, steel, x, y - length / 2, -252, r, length - r * 1.62, 7, 3)
    box(g, alu, x, y - length / 2, -248.5, r * 0.59, length - r * 3, 0.7, 0.35)
    ring(g, steel, x, y - length, -252, r * 0.76, r * 1.26, 12, 'z')
    ring(g, nut, x, y - length, -252, r * 0.77, r, 13, 'z', 12)
  }
  for (let i = 0; i < 4; i++) {
    const x = 92 + i * 65
    cyl(g, nut, x, -59, -230, 4, 209)
    cyl(g, dark, x, -168, -230, 3, 11, 'y', 6)
    turn(g, dark, x, 45, -230, [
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
      box(g, paint, x + 18 * Math.sin(a), 124, -230 + 18 * Math.cos(a), 9, 49, 4, 1.5).rotation.y = a
    }
    cyl(g, amber, x, 156, -230, 17, 10)
    cyl(g, amber, x, 50, -230, 18.5, 7)
  }
  const rack = rect(270, 78)
  for (let i = 0; i < 4; i++) hole(rack, -97.5 + i * 65, -14, 7)
  plate(g, alu, 189.5, 43, -244, rack, 4, 'y')
  box(g, alu, 189.5, 59, -282, 270, 36, 4, 1.5)
  for (const x of [76, 304]) {
    box(g, steel, x, 38, -286, 7, 7, 16, 1)
    box(g, steel, x, 44, -290, 7, 18, 6, 1)
    box(g, alu, x, 39, -282, 18, 8, 4, 1)
    bolt(g, x, 60, -280, 'z', 1, 4)
  }
  return batch(g)
}
export function slides() {
  const fixed = group('RUNNER'),
    mid = group('EXTENSION'),
    drawer = group('DRAWER')
  for (const a of signs) {
    box(fixed, paint, a * 371, 0, -32, 36, 60, 470, 2)
    box(fixed, steel, a * 349, 0, -32, 8, 48, 470, 1)
    for (const z of [-234, 178]) for (const s of signs) bolt(fixed, a * 367, 30 * s, z, 'y', s, 4)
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
  box(drawer, paint, 0, -62, -32, 662, 4, 460, 1.5)
  box(drawer, dark, 0, -58, -32, 658, 4, 458, 1.8)
  box(drawer, paint, 0, 0, 210, 680, 160, 12, 3)
  box(drawer, black, 0, 39, 217, 645, 56, 2, 1)
  box(drawer, alu, 0, 61, 225, 644, 6, 16, 2)
  box(drawer, alu, 0, 48, 231, 644, 25, 5, 2)
  for (const a of signs) box(drawer, black, a * 323, 48, 225, 6, 32, 18, 2)
  for (let i = -2; i <= 2; i++) box(drawer, coat, i * 108, -9, -32, 3, 94, 455, 1)
  for (const z of [-108, 44])
    for (let i = 0; i < 6; i++) box(drawer, coat, -270 + i * 108, -9, z, 105, 94, 3, 1)
  const sleeves = group('SPACERS')
  for (let j = 0; j < 4; j++)
    for (let k = 0; k < 3; k++) ring(sleeves, brass, k * 28 - 28, 24, j * 31 - 46, 5, 11, 48, 'y', 6)
  batch(sleeves)
  for (const x of [-270, -162, 54]) instance(drawer, sleeves, x, -56, 120)
  for (const x of [162, 270]) for (let j = 0; j < 3; j++) ring(drawer, black, x, -37, 78 + j * 42, 9, 19, 38)
  return [fixed, mid, drawer].map(batch)
}

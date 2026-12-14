import {
  group,
  instance,
  material,
  box,
  cyl,
  plate,
  rect,
  hole,
  ring,
  bolt,
  batch,
  signs,
  coat,
  black,
  alu,
  nut,
  steel,
  amber,
  dark,
  white,
  maps,
} from '../workbench/parts.mjs'
import { hinge, spacing, thickness } from './layout.ts'
export const paint = material('Atlantic enamel', 0x20506a, 0.36, 0.27)
maps[paint.name] = maps['Slate enamel']
const glass = material('Smoke glazing', 0x96bfcb, 0.21, 0.08)
glass.transparent = true
glass.opacity = 0.16
const jamb = material('Folded steel', 0x919f9e, 0.5, 0.36)
const code = [
  '1110111',
  '0100100',
  '1101011',
  '1101101',
  '0111010',
  '1011101',
  '1011111',
  '1100100',
  '1111111',
  '1111101',
]
// Stencilled location codes, with individual replaceable index cards.
export function tag(g, x, y, z, id) {
  box(g, black, x, y, z + 1, 104, 46, 2, 1)
  box(g, white, x, y, z + 2.5, 99, 41, 1, 0.4)
  box(g, amber, x - 40, y, z + 3.2, 17, 41, 0.4)
  for (let i = 0; i < 2; i++) {
    const bits = code[i ? id : 0]
    ;[
      [0, 12],
      [7, 6],
      [-7, 6],
      [0, 0],
      [7, -6],
      [-7, -6],
      [0, -12],
    ].forEach(([dx, dy], j) => {
      if (bits[j] === '1') box(g, dark, x - 15 + i * 24 + dx, y + dy, z + 3.2, dx ? 3 : 11, dx ? 10 : 3, 0.4)
    })
  }
  for (let i = 0; i < 9; i++) box(g, dark, x + 24 + i * 2.4, y, z + 3.2, 1 + (i % 2) * 0.6, 19, 0.4)
  for (const a of signs) box(g, alu, x, y + a * 21, z + 3, 104, 3, 2, 0.7)
}
const standard = group('UPRIGHT')
const track = rect(48, 1650)
for (let y = 150; y <= 1750; y += spacing) track.holes.push(rect(10, 14, 0, y - 950, true))
plate(standard, jamb, 390, 950, 0, track, 2, 'x')
for (const a of signs) {
  box(standard, jamb, 406.5, 950, a * 23, 31, 1650, 2, 0.65)
  for (const y of [143, 950, 1757]) bolt(standard, 389, y, a * 16, 'x', -1, 3)
}
batch(standard)
const fixed = group('SHELL')
box(fixed, coat, 0, 950, -318.5, 844, 1752, 2, 0.7)
for (const s of signs) {
  box(fixed, coat, s * 423, 950, -20, 2, 1752, 600, 0.8)
  box(fixed, coat, s * 415, 950, 279, 14, 1752, 2, 0.8)
  box(fixed, coat, s * 409, 950, 262, 2, 1752, 32, 0.8)
  box(fixed, coat, s * 414, 950, -316.5, 16, 1752, 2, 0.8)
  for (const y of [133, 538, 943, 1348, 1753]) {
    cyl(fixed, steel, s * 414, y, -319.7, 4, 0.4, 'z', 12)
    cyl(fixed, black, s * 414, y, -319.94, 1.7, 0.12, 'z', 6)
  }
  for (const z of [-234, 178]) {
    const o = instance(fixed, standard, 0, 0, z)
    o.scale.x = s
  }
  // Two folded channels support the floor, with recessed toe strip and rubber pads.
  box(fixed, dark, s * 380, 37, -28, 60, 66, 514, 3)
  for (const z of [-250, 194]) box(fixed, black, s * 380, 2, z, 58, 4, 60, 1.7)
  box(fixed, dark, 0, 37, s * 227 - 28, 700, 66, 4, 1.5)
  box(fixed, dark, 0, 6, s * 213 - 28, 700, 4, 24, 1.5)
  for (const a of signs) bolt(fixed, 325 * s, 37, a * 229 - 28, 'z', a, 5)
}
box(fixed, coat, 0, 72, -20, 848, 4, 600, 1.8)
box(fixed, coat, 0, 1828, -20, 848, 4, 600, 1.8)
for (const [y, dir] of [
  [74, 1],
  [1826, -1],
]) {
  box(fixed, coat, 0, y + dir * 15, 279, 816, 30, 2, 0.75)
  plate(fixed, coat, 0, y + dir * 29, -19.75, hole(rect(816, 595.5), 53, -271.75, 7), 2, 'y')
  // Perforated receivers behind header and sill for the withdrawn lock bars.
  const keeper = hole(rect(45, 34), 0, 0, 6.6)
  plate(fixed, steel, 53, y + dir * 31, 252, keeper, 2, 'y')
  for (const x of [39, 67]) bolt(fixed, x, y + dir * 32, 252, 'y', dir, 3)
}
const levels = [210, 950, 1690]
for (const s of signs)
  for (const y of levels) {
    const x = s * hinge.x
    box(fixed, alu, 415 * s, y, 282, 16, 82, 4, 1)
    for (const d of signs) {
      box(fixed, alu, 411 * s, y + d * 28, 286, 12, 21, 5, 1)
      ring(fixed, alu, x, y + d * 28, hinge.z, 3.3, 7, 21)
      cyl(fixed, steel, x, y + d * 40, hinge.z, 5, 3)
      bolt(fixed, 416 * s, y + d * 10, 284, 'z', 1, 3.5)
    }
    cyl(fixed, steel, x, y, hinge.z, 3, 78)
  }
batch(fixed)
export function shell(parent) {
  return instance(parent, fixed, 0, 0, 0)
}
export function door(parent, s, number) {
  const g = group('DOOR_' + (s < 0 ? 'L' : 'R') + '_' + number, parent, s * hinge.x, 0, hinge.z)
  // Coordinates in the closed leaf, measured from its pin.
  const x = -204 * s
  const center = x + s * 24
  const panel = rect(388, 1682)
  if (number === 1) panel.holes.push(rect(238, 1250, s * 24, 60, true))
  else
    for (const a of signs)
      for (let i = 0; i < 5; i++) panel.holes.push(rect(211, 7, 0, a * (605 + 21 * i), true))
  if (s > 0) hole(panel, -348 - x, 0, 10)
  plate(g, paint, x, 950, -8, panel, 2)
  if (number === 1) {
    box(g, glass, center, 1010, -12, 252, 1264, 5, 2)
    for (const k of signs) {
      box(g, black, center + 122 * k, 1010, -8, 9, 1256, 5, 2)
      box(g, black, center, 1010 + k * 628, -8, 250, 9, 5, 2)
      box(g, paint, center + 125 * k, 1010, -16, 18, 1274, 3, 1)
      box(g, paint, center, 1010 + k * 632, -16, 232, 13, 3, 1)
      for (const dy of [-600, 0, 600]) bolt(g, center + 125 * k, 1010 + dy, -17.5, 'z', -1, 3)
    }
  } else {
    for (const a of signs)
      for (let i = 0; i < 5; i++) {
        const y = 950 + a * (605 + 21 * i)
        box(g, paint, x, y + 3.5, -3.5, 216, 2, 9, 1).rotation.x = 0.38
        for (const k of signs) box(g, paint, x + k * 107, y + 1, -4, 2, 6, 7, 0.7)
      }
    for (const k of s > 0 ? [1] : signs) {
      box(g, paint, x + k * 137, 950, -23, 39, 1550, 2, 0.7)
      for (const d of signs) box(g, paint, x + k * 137 + d * 18.5, 950, -16, 2, 1550, 14, 0.6)
    }
  }
  for (const k of signs) {
    box(g, paint, x + k * 193, 950, -16, 2, 1682, 14, 0.7)
    box(g, paint, x + k * 187, 950, -24, 14, 1682, 2, 0.6)
    box(g, paint, x, 950 + k * 840, -16, 384, 2, 14, 0.7)
    box(g, paint, x, 950 + k * 832, -24, 356, 16, 2, 0.6)
  }
  const knuckles = group('HINGES_' + (s < 0 ? 'L' : 'R') + '_' + number, g)
  for (const y of levels) {
    ring(knuckles, nut, 0, y, 0, 3.4, 7, 34)
    box(knuckles, alu, -17 * s, y, -3, 24, 34, 8, 1)
    for (const d of signs) bolt(knuckles, -20 * s, y + d * 9, 1, 'z', 1, 3.4)
  }
  batch(knuckles)
  if (s < 0) tag(g, x, 1725, -7, number)
  else {
    // Handle, spindle, gearbox, pair of guides and rods in their unlocked position.
    const lock = group('LATCH_' + number, g, -348, 950, 0)
    box(lock, black, 0, 0, -3, 52, 162, 8, 4)
    ring(lock, alu, 0, 0, 2, 10.4, 20, 4, 'z')
    cyl(lock, steel, 0, 0, -5, 9, 42, 'z')
    cyl(lock, black, 0, 0, 17, 17, 26, 'z')
    box(lock, black, 0, -49, 23.5, 27, 120, 18, 5)
    box(lock, paint, 0, -60, 32.55, 15, 76, 0.5, 0.3)
    cyl(lock, nut, 0, 0, 31, 8, 3.9, 'z')
    box(lock, black, 0, 0, 32.95, 2.1, 12, 0.1)
    box(lock, jamb, 0, 0, -26, 49, 116, 34, 3)
    box(lock, steel, 0, 0, -45, 27, 74, 4, 1.5)
    for (const k of signs) {
      bolt(lock, 0, k * 28, -47, 'z', -1, 4)
      cyl(lock, steel, 0, k * 440, -35, 4.5, 784)
      for (const t of [230, 740]) {
        const y = t * k
        ring(lock, nut, 0, y, -35, 5.2, 9, 20)
        box(lock, alu, 0, y, -23, 19, 18, 10, 1)
        for (const a of signs) {
          box(lock, alu, a * 15, y, -14, 13, 24, 10, 1)
          bolt(lock, a * 15, y, -19, 'z', -1, 3)
        }
      }
    }
    batch(lock)
  }
  return batch(g)
}
export function shelf() {
  const g = group('SHELF')
  box(g, coat, 0, thickness - 1.5, 0, 770, 3, 500, 1.3)
  for (const s of signs) {
    box(g, coat, 0, 14, s * 249, 770, 27, 2, 0.7)
    box(g, coat, 0, 1, s * 241, 766, 2, 14, 0.8)
    box(g, coat, s * 384, 14, 0, 2, 27, 496, 0.7)
    box(g, coat, s * 377, 1, 0, 12, 2, 466, 0.7)
    box(g, coat, 0, 13.5, 109 * s + 60, 730, 27, 27, 1.4)
  }
  return batch(g)
}
export function supports() {
  const g = group('SUPPORTS')
  // Shelf underside y = 0. Hook centres are 20 mm below it.
  for (const s of signs)
    for (const z of [-234, 178]) {
      box(g, steel, s * 374, -2, z, 29.6, 4, 30, 1)
      box(g, steel, s * 387, -15, z, 3.6, 26, 28, 1)
      box(g, steel, s * 389, -20, z, 12, 7, 8, 1)
      box(g, steel, s * 394, -15, z, 4, 17, 8, 1)
    }
  return batch(g)
}

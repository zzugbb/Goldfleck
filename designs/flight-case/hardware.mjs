import { SphereGeometry, Mesh, Vector3 } from 'three'
import {
  group,
  instance,
  box,
  ring,
  cyl,
  turn,
  plate,
  rect,
  hole,
  polygon,
  signs,
  batch,
  black,
  steel,
  alu,
  nut,
  dark,
  amber,
  wire,
} from '../workbench/parts.mjs'

import { armLength, stayBase, stayTop, stayAngles, pivotZ } from './layout.ts'

// The two leaves fold into the space between side panel and foam.
// Rotate the upper leaf relative to the lid, the lower relative to the shell.
function makeArm(lower) {
  const arm = group(lower ? 'STAY_BASE' : 'STAY_TOP')
  const profile = []
  for (const [end, sign] of [
    [0, -1],
    [armLength, 1],
  ]) {
    for (let i = 0; i <= 10; i++) {
      const a = (Math.PI * i) / 10
      profile.push([sign * 9 * Math.cos(a), end + sign * 9 * Math.sin(a)])
    }
  }
  const strap = polygon(profile)
  for (const y of [0, armLength]) hole(strap, 0, y, 3.8)
  plate(arm, steel, 0, 0, 0, strap, 3, 'x', 0.45)
  box(arm, alu, 0, armLength / 2, 0, 3.8, armLength - 38, 7, 1.5)
  if (lower) {
    cyl(arm, nut, 2, armLength, 0, 3, 9, 'x')
    for (const x of [-2.5, 6.5]) cyl(arm, nut, x, armLength, 0, 5.6, 1.7, 'x')
    ring(arm, black, 2, armLength, 0, 3.1, 7, 0.9, 'x')
  }
  return batch(arm)
}
const stays = [makeArm(true), makeArm(false)]
function mount(lower) {
  const g = group('STAY_MOUNT')
  const reach = lower ? 10.5 : 6.5
  box(g, alu, -1.5, 0, 0, 3, 30, 49, 1.4)
  for (const z of [-17, 17]) {
    cyl(g, nut, -3.7, 0, z, 4, 1.6, 'x')
    cyl(g, dark, -4.5, 0, z, 1.25, 0.3, 'x')
  }
  cyl(g, nut, -reach / 2, 0, 0, 3, reach + 5, 'x')
  ring(g, black, -(reach + 1) / 2, 0, 0, 3.1, 6, reach - 5, 'x')
  cyl(g, nut, -reach - 2.5, 0, 0, 5.8, 1.7, 'x')
  return batch(g)
}
const mounts = [mount(true), mount(false)]
export function fitStays(bottom, upper, w, seam, i) {
  const closed = stayAngles(0)
  for (const s of signs)
    for (const [j, part] of [bottom, upper].entries()) {
      const { y, z } = j ? stayTop : stayBase
      const side = s < 0 ? 'L' : 'R'
      instance(part, mounts[j], s * (w / 2 - 9), seam + y, pivotZ + z).scale.x = s
      const arm = instance(
        part,
        stays[j],
        s * (w / 2 - (j ? 15.5 : 19.5)),
        seam + y,
        pivotZ + z,
        stays[j].name + '_' + i + '_' + side,
      )
      arm.scale.x = s
      arm.rotation.x = j ? closed.upper : closed.lower
    }
}

// Mounting plane z=0, +Z outward. The dish flange sits on the outside of the panel.
function rivet(g, x, y, z = 0) {
  turn(
    g,
    nut,
    x,
    y,
    z,
    [
      [0, 0],
      [4.3, 0],
      [4.3, 0.7],
      [3.3, 1.6],
      [1.1, 1.9],
      [1.1, 1],
      [0, 1],
    ],
    'z',
    12,
  )
  cyl(g, dark, x, y, z + 1.08, 1, 0.3, 'z', 10)
}
function dish(g, w, h, y, d = 14) {
  const frame = rect(w, h)
  frame.holes.push(rect(w - 23, h - 22, 0, 0, true))
  plate(g, steel, 0, y, 1, frame, 2, 'z', 0.48)
  box(g, alu, 0, y, -d + 1, w - 19, h - 18, 2, 1)
  for (const s of signs) {
    box(g, steel, s * (w / 2 - 11), y, -d / 2, 2, h - 18, d + 1, 0.55)
    box(g, steel, 0, y + s * (h / 2 - 10.4), -d / 2, w - 22, 2, d + 1, 0.55)
    for (const a of signs) rivet(g, s * (w / 2 - 6), y + a * (h / 2 - 9), 2)
  }
}
export const grip = group('RECESSED_HANDLE')
dish(grip, 178, 124, 0, 18)
for (const s of signs) {
  for (const y of [-27, 0, 27]) rivet(grip, s * 83, y, 2)
  box(grip, steel, s * 58, 32, -13, 30, 29, 6.4, 2)
  for (const a of signs) cyl(grip, nut, s * 58 + a * 15.7, 29, -4, 5.2, 1.8, 'x')
  for (const offset of [-10, 10]) ring(grip, nut, s * 58 + offset, 29, -4, 4.3, 8, 6, 'x')
  cyl(grip, steel, s * 58, 29, -4, 4, 30, 'x')
  ring(grip, steel, s * 58, 29, -4, 4.3, 7, 13, 'x')
  wire(
    grip,
    steel,
    4,
    [
      [s * 58, 24, -4],
      [s * 58, -20, -4],
      [s * 55, -29, -4],
      [s * 46, -32, -4],
      [s * 35, -32, -4],
    ],
    24,
  )
  ring(grip, steel, s * 42, -32, -4, 4, 8, 5, 'x')
}
cyl(grip, black, 0, -32, -4, 9.5, 82, 'x')
for (let i = -4; i <= 4; i++) ring(grip, dark, i * 8, -32, -4, 9, 9.9, 1.5, 'x')
batch(grip)

export const keeper = group('KEEPER')
dish(keeper, 127, 62, 32)
// The underside of the bevelled hook bears on the crown of the keeper pin.
const pinRadius = 3.7,
  pinY = -65 + 91 - 0.7 - pinRadius
for (const s of signs) {
  box(keeper, steel, 27 * s, 32, -8.5, 9, 25, 11, 2)
  ring(keeper, nut, 27 * s, pinY, 2, 4.1, 8, 9, 'x')
}
cyl(keeper, steel, 0, pinY, 2, pinRadius, 67, 'x')
for (const s of signs) cyl(keeper, nut, s * 33, pinY, 2, 5, 2, 'x')
batch(keeper)
export const strike = group('DISH')
dish(strike, 127, 116, -59)
for (const s of signs) {
  rivet(strike, 57 * s, -56, 2)
  const slot = rect(21, 32)
  slot.holes.push(rect(10, 22, -4, 0, true))
  plate(strike, steel, s * 36, -59, -2, slot, 11, 'x', 0.5)
}
batch(strike)
// Draw hook pivots on the sliding cross pin after the wing has turned.
export const draw = group('DRAW_HOOK')
cyl(draw, nut, 0, 0, 0, 4, 89, 'x')
for (const s of signs) {
  cyl(draw, nut, s * 44, 0, 0, 6, 3, 'x')
  ring(draw, steel, 26 * s, 0, 0, 4.25, 8, 7, 'x')
  box(draw, steel, 26 * s, 20, 0, 7, 29, 6, 2)
  plate(
    draw,
    nut,
    s * 15,
    0,
    0,
    polygon([
      [-5, 30],
      [-9, 84],
      [-8, 93],
      [-5, 96],
      [7, 96],
      [10, 92],
      [10, 83],
      [5, 83],
      [5, 91],
      [-6, 91],
      [-6, 78],
      [0, 30],
    ]),
    10,
    'x',
    0.7,
  )
}
box(draw, steel, 0, 28, 0, 59, 14, 7, 2)
box(draw, alu, 0, 28, 4, 41, 9, 3, 1)
box(draw, steel, 0, 76, 7.4, 39, 6, 2.6, 1)
for (const s of signs) rivet(draw, s * 13, 28, 5.5)
ring(draw, steel, 0, 0, 0, 4.3, 9, 42, 'x')
batch(draw)
export const key = group('BUTTERFLY')
cyl(key, steel, 0, 0, 2.5, 9.7, 5, 'z')
for (const s of signs) {
  const wing = polygon(
    [
      [5, -5],
      [15, -10],
      [16, -9],
      [17, -6],
      [17, 6],
      [16, 9],
      [15, 10],
      [5, 6],
    ].map(([x, y]) => [x * s, y]),
  )
  wing.holes.push(rect(5, 9, 12 * s, 0, true))
  plate(key, nut, 0, 0, 5, wing, 4, 'z', 0.85)
}
cyl(key, amber, 0, 0, 7, 6, 3, 'z')
box(key, black, 0, 0, 8.5, 2, 8, 0.4, 0.2)
batch(key)
export function latch(g, x, seam, z, i) {
  const f = group('LATCH_' + i, g, x, seam, z)
  instance(f, strike, 0, 0, 0)
  instance(f, draw, 0, -65, 2, 'HOOK_' + i)
  // Stamped guide behind the sliding pin and the quarter-turn spindle.
  box(f, steel, 0, -76, -10, 43, 55, 5, 2)
  for (const sign of signs) box(f, nut, sign * 16, -89, -6.5, 3, 22, 2, 0.9)
  cyl(f, black, 0, -94, -5.45, 10, 13.1, 'z')
  batch(f)
  instance(f, key, 0, -94, 1.1, 'WING_' + i)
}
export const hingeBase = group('PIN_BLOCK'),
  hingeTop = group('HINGE_LEAF')
// Local origin at the pin. +Z points into the case.
for (const top of [false, true]) {
  const g = top ? hingeTop : hingeBase,
    s = top ? 1 : -1
  box(g, alu, 0, 40.5 * s, 6.9, 92, 26, 2.2, 0.5)
  box(g, steel, 0, 31 * s, 4.8, 94, 46, 2.4, 1.2)
  for (const x of [-35, 35]) for (const y of [17, 43]) cyl(g, steel, x, y * s, 11.8, 2.2, 16.5, 'z')
  box(g, steel, 0, 30 * s, 18.5, 90, 42, 3, 1)
  for (const x of [-35, 35])
    for (const y of [17, 43]) {
      rivet(g, x, y * s, 20)
      cyl(g, nut, x, y * s, 3.1, 4, 1.6, 'z')
      cyl(g, dark, x, y * s, 2.3, 1, 0.3, 'z')
    }
  for (const x of top ? [0] : [-31, 31]) {
    ring(g, nut, x, 0, 0, 2.25, 3.9, 30, 'x')
    box(g, steel, x, 6 * s, 3, 29, 8.5, 2.8, 1)
  }
  if (!top) cyl(g, steel, 0, 0, 0, 2, 96, 'x')
  batch(g)
}
// The rounded cap is tangent to all three outside limits.
export const cap = group('BALL_CORNER')
// Leave the inside octant open so the steel cap cannot poke through the plywood.
for (const phi of [0, 1, 2, 3])
  for (const theta of [0, 1]) {
    if (phi === 3 && theta === 1) continue
    const q = Math.PI / 2
    const ball = new Mesh(new SphereGeometry(21, 6, 8, phi * q, q, theta * q, q), steel)
    ball.position.set(-9, -9, -9)
    cap.add(ball)
  }
for (let i = 0; i < 3; i++) {
  const f = group('FLANGE', cap)
  f.quaternion.setFromAxisAngle(new Vector3(1, 1, 1).normalize(), (i * 2 * Math.PI) / 3)
  plate(
    f,
    steel,
    0,
    0,
    3.3,
    polygon([
      [1, 1],
      [-49, 1],
      [-55, -5],
      [-55, -16],
      [-49, -22],
      [-24, -22],
      [-22, -24],
      [-22, -49],
      [-16, -55],
      [-5, -55],
      [1, -49],
    ]),
    2.4,
    'z',
    0.65,
  )
  rivet(f, -42, -11, 4.5)
  rivet(f, -11, -42, 4.5)
  batch(f)
}
batch(cap)

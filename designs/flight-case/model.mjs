import { Vector3 } from 'three'
import {
  group,
  instance,
  box,
  ring,
  cyl,
  plate,
  rect,
  polygon,
  bolt,
  signs,
  batch,
  material,
  black,
  alu,
  nut,
  steel,
  dark,
  birch,
  amber,
  white,
  maps,
} from '../workbench/parts.mjs'
import { chassis } from '../workbench/layout.ts'
import { png } from '../../scripts/glb-surfaces.mjs'
import { saveMetalwork } from '../../scripts/metalwork-glb.mjs'
import { deck, cases, depth, pivotZ, trayY, seat, pocket, liner, mm } from './layout.ts'
import { fitStays, grip, cap, latch, keeper, hingeBase, hingeTop } from './hardware.mjs'
const navy = material('Marine phenolic', 0x153e55, 0.41, 0.15),
  ochre = material('Signal phenolic', 0xd86518, 0.45, 0.11)
const foam = material('Charcoal PE', 0x30363d, 0.93, 0.0),
  pad = material('Crosslinked PE', 0x535c61, 0.88, 0.01)
const frame = material('Pool enamel', 0x235568, 0.4, 0.32)
let seed = 5854
const grain = () => ((seed = Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
maps[navy.name] = maps[ochre.name] = [
  png(256, 256, 1, (x, y) => [
    Math.round(234 + 10 * grain() + 9 * Math.sin((x * Math.PI) / 3.2) * Math.sin((y * Math.PI) / 3.2)),
  ]),
  'Embossed film',
]
maps[foam.name] = maps[pad.name] = [png(256, 256, 1, () => [Math.round(175 + 80 * grain())]), 'Closed cells']
maps[frame.name] = maps['Slate enamel']

function label(g, y, z, n) {
  box(g, black, 0, y, z + 1, 186, 74, 2, 1)
  box(g, white, 0, y, z + 2.3, 179, 67, 1, 0.5)
  box(g, amber, -78, y, z + 3, 19, 66, 0.6)
  for (const s of signs) box(g, alu, 0, y + 35 * s, z + 3, 184, 4, 4, 1)
  for (let i = 0; i < 2; i++) {
    const code = i ? (n ? '1101101' : '0110000') : '1110111'
    ;[
      [0, 21],
      [12, 11],
      [12, -11],
      [0, 0],
      [-12, -11],
      [-12, 11],
      [0, -21],
    ].forEach(([dx, dy], k) => {
      if (code[k] === '1') box(g, dark, -45 + i * 38 + dx, y + dy, z + 3.2, dx ? 5 : 19, dx ? 17 : 5, 0.8)
    })
  }
  for (let i = 0; i < 18; i++) box(g, black, 24 + i * 3.2, y, z + 3.2, i % 3 ? 1.1 : 2.2, 35, 0.8)
}
function block(g, m, w, d, y0, y1, openings, name) {
  const p = rect(w, d)
  for (const [x, z, a, b] of openings) p.holes.push(rect(a, b, x, -z, true))
  const o = group(name, g)
  plate(o, m, 0, (y0 + y1) / 2, 0, p, y1 - y0, 'y', 0.65)
  return batch(o)
}
function insert() {
  const g = group('CARRIER')
  const { width: w, depth: d, height: h } = liner
  box(g, black, 0, 3, 0, w, 6, d, 3)
  box(g, pad, 0, 6 + (seat - 6) / 2, 0, w - 3, seat - 6, d - 3, 3)
  // Finger wells on the two long sides stop at the seating layer.
  const cut = rect(w - 5, d - 5)
  const x = pocket.width / 2 + 0.7,
    z = pocket.depth / 2 + 0.7
  cut.holes.push(
    polygon(
      [
        [-x, -z],
        [-60, -z],
        [-60, -263],
        [-49, -275],
        [49, -275],
        [60, -263],
        [60, -z],
        [x, -z],
        [x, z],
        [60, z],
        [60, 263],
        [49, 275],
        [-49, 275],
        [-60, 263],
        [-60, z],
        [-x, z],
      ],
      true,
    ),
  )
  plate(g, foam, 0, (h + seat) / 2, 0, cut, h - seat, 'y', 0.7)
  for (const s of signs) {
    box(g, amber, 0, seat + 0.55, s * 256, 88, 1.1, 16, 0.5)
    for (const x of [-320, 320]) box(g, amber, x, h + 0.25, 258 * s, 63, 0.5, 9)
  }
  return batch(g)
}
const cradle = insert()
function stud(g, x, y, z, angle = 0) {
  const sign = angle === Math.PI ? -1 : 1
  const side = Math.abs(angle) === Math.PI / 2
  const dir = side ? Math.sign(angle) : sign
  const axis = side ? 'x' : 'z'
  cyl(g, nut, x, y, z, 4.2, 2, axis, 12)
  cyl(g, dark, x + (side ? dir : 0), y, z + (side ? 0 : dir), 1.25, 0.3, axis, 10)
}
// One bent section around the panel edge. The extrusion's XY plane is
// (-Z,Y), (X,-Z) or (X,Y) depending on the long axis.
function edging(g, x, y, z, axis, length, u, v, thickness) {
  const r = 0.35,
    a = -30,
    b = thickness
  // Model the roll and chamfers directly in the section, leaving square cut ends.
  const bend = Array.from({ length: 9 }, (_, i) => [
    b * Math.cos((i * Math.PI) / 16),
    b * Math.sin((i * Math.PI) / 16),
  ])
  const profile = [
    [a, r],
    [a + r, 0],
    [0, 0],
    [0, a + r],
    [r, a],
    [b - r, a],
    [b, a + r],
    ...bend,
    [a + r, b],
    [a, b - r],
  ]
  plate(g, alu, x, y, z, polygon(profile.map(([i, j]) => [u * i, v * j])), length, axis)
}

function build(i) {
  const { width: w, height: h, seam } = cases[i],
    d = depth,
    t = h - 12
  const body = group(i ? 'SMALL' : 'LARGE'),
    wood = i ? ochre : navy
  const bottom = group('SHELL_' + i, body)
  const lid = group('LID_' + i, body, 0, seam, pivotZ)
  const upper = group('CAP_' + i, lid, 0, -seam, -pivotZ)
  fitStays(bottom, upper, w, seam, i)
  const holeX = w * 0.307,
    hingeX = w * 0.275,
    hy = seam / 2
  for (const [g, lo, hi, isTop] of [
    [bottom, 18, seam - 1, false],
    [upper, seam + 1, t, true],
  ]) {
    const y = (lo + hi) / 2,
      span = hi - lo,
      edge = isTop ? t : 18,
      sense = isTop ? 1 : -1
    box(g, wood, 0, edge - sense * 4.5, 0, w - 18, 9, d - 18, 1.2)
    for (const s of signs) {
      // Both dish cutouts continue through the valance at the split.
      const side = rect(d - 18, span)
      if (!isTop) side.holes.push(rect(163, 110, 0, hy - y, true))
      plate(g, wood, s * (w / 2 - 4.5), y, 0, side, 9, 'x')
      const face = rect(w, span)
      // A central section and two outer sections leave open notches for the catches.
      if (s < 0) plate(g, wood, 0, y, -d / 2 + 4.5, face, 9)
      else {
        const gap = isTop ? 54 : 108,
          sign = isTop ? 1 : -1
        const long = span - gap
        box(g, wood, 0, edge - (sign * long) / 2, d / 2 - 4.5, w, long, 9)
        for (const [x, len] of [
          [0, 2 * holeX - 112],
          ...signs.map((a) => [(a * (w / 2 + holeX + 56)) / 2, w / 2 - holeX - 56]),
        ]) {
          box(g, wood, x, seam + sign * (1 + gap / 2), d / 2 - 4.5, len, gap, 9)
        }
      }
      // Angles on all twelve edges, separate rolled tongues at the mating faces.
      edging(g, 0, edge, (s * d) / 2, 'x', w + 4.8, -s, sense, 2.4)
      edging(g, (s * w) / 2, edge, 0, 'z', d - 60, s, sense, 2.4)
      for (const a of signs) {
        // The end return stops against the full-width front or rear section.
        box(g, alu, s * (w / 2 + 1.2), edge - sense * 15, a * (d / 2 - 15), 2.4, 30, 30, 0.35)
        const u = instance(g, cap, (s * w) / 2, edge, (a * d) / 2)
        u.scale.set(s, sense, a)
        edging(g, (s * w) / 2, y - sense * 2, (a * d) / 2, 'y', span - 56, s, -a, 2.5)
      }
      if (!isTop) {
        for (const a of signs) {
          stud(g, s * (w / 2 + 3), y, a * (d / 2 - 14), (s * Math.PI) / 2)
          stud(g, s * (w / 2 - 14), y, a * (d / 2 + 3), a < 0 ? Math.PI : 0)
        }
      }
      // Return over the exposed plywood, with a compressible strip on the bottom half.
      box(g, alu, s * (w / 2 - 3), seam + sense * 0.65, 0, 12, 1.1, d - 18, 0.32)
      if (!isTop) box(g, black, s * (w / 2 - 4), seam - 0.02, 0, 5, 0.2, d - 18)
      const ym = seam + sense * 14
      box(g, alu, s * (w / 2 + 1.5), ym, 0, 3, 26, d, 0.6)
      box(g, nut, s * (w / 2 + 3), seam + sense * 6, 0, 1.2, 5, d, 0.5)
      // Narrow returns between the case cutout and the recessed latch flange.
      if (s > 0)
        for (const a of signs)
          for (const b of signs)
            box(g, alu, a * holeX + b * 60, seam + sense * 0.65, d / 2 - 4.5, 8, 1.1, 9, 0.2)
      const ranges =
        s === -1
          ? [[0, w]]
          : [[0, 2 * holeX - 128], ...signs.map((a) => [(a * (w / 2 + holeX + 64)) / 2, w / 2 - holeX - 64])]
      for (const [x, len] of ranges) {
        // Extend only the outside ends across the side profiles, leaving the lock cutouts clear.
        const ends = s < 0 ? 2 : x === 0 ? 0 : 1
        const center = x + Math.sign(x) * 1.5
        box(g, alu, center, seam + sense * 0.65, s * (d / 2 - 3), len + 3 * ends, 1.1, 12, 0.32)
        if (!isTop) box(g, black, x, seam - 0.02, s * (d / 2 - 4), len, 0.2, 5)
        box(g, alu, center, ym, s * (d / 2 + 1.5), len + 3 * ends, 26, 3, 0.6)
        box(g, nut, x + Math.sign(x) * 1.8, seam + sense * 6, s * (d / 2 + 3), len + 3.6 * ends, 5, 1.2, 0.5)
      }
      for (let j = -2; j <= 2; j++) {
        const xp = (j * (w / 2 - 95)) / 2,
          zp = j * 140
        stud(g, xp, edge - sense * 15, s * (d / 2 + 2.6), s < 0 ? Math.PI : 0)
        stud(g, s * (w / 2 + 2.6), edge - sense * 15, zp, (s * Math.PI) / 2)
        if (Math.abs(Math.abs(xp) - holeX) > 73)
          stud(g, xp, seam + sense * 19, s * (d / 2 + 3.1), s < 0 ? Math.PI : 0)
        stud(g, s * (w / 2 + 3.1), seam + sense * 19, zp, (s * Math.PI) / 2)
      }
    }
    batch(g)
  }
  for (const s of signs) {
    instance(bottom, grip, (s * w) / 2, hy, 0).rotation.y = (s * Math.PI) / 2
    instance(bottom, hingeBase, s * hingeX, seam, pivotZ)
    instance(upper, hingeTop, s * hingeX, seam, pivotZ)
    latch(bottom, s * holeX, seam, d / 2, i + '_' + (s < 0 ? 'L' : 'R'))
    instance(upper, keeper, s * holeX, seam, d / 2)
    for (const a of signs) {
      const x = s * (w / 2 - 73),
        z = a * (d / 2 - 73)
      ring(bottom, black, x, 7, z, 9, 24, 14)
      ring(bottom, black, x, 16, z, 4, 26, 4)
      ring(bottom, steel, x, 13, z, 3.4, 8.8, 2)
      cyl(bottom, steel, x, 16, z, 3.2, 12)
      cyl(bottom, nut, x, 10, z, 5, 4, 'y', 6)
    }
  }
  // Handling marks on the lid, printed on a wear plate.
  const cx = w / 2 - 192,
    cz = 175
  box(upper, alu, cx, t + 0.9, cz, 212, 1.8, 128, 0.8)
  box(upper, white, cx, t + 2, cz, 196, 0.4, 112)
  box(upper, amber, cx - 86, t + 2.35, cz, 23, 0.3, 112)
  for (const dx of [-45, -5]) {
    plate(
      upper,
      dark,
      cx + dx,
      t + 2.35,
      cz,
      polygon([
        [-5, -29],
        [5, -29],
        [5, 12],
        [15, 12],
        [0, 35],
        [-15, 12],
        [-5, 12],
      ]),
      0.3,
      'y',
    )
  }
  box(upper, dark, cx - 25, t + 2.35, cz + 36, 76, 0.3, 6)
  for (let k = 0; k < 15; k++)
    box(upper, black, cx + 26 + 4 * k, t + 2.35, cz, k % 3 === 0 ? 3 : 1.4, 0.3, 76)
  label(bottom, hy + 2, d / 2, i)
  // Locate the removable packing against the plywood, clear of handles and stays.
  const baseHeight = i ? 87 : trayY
  for (const s of signs) {
    for (const a of signs) {
      box(
        bottom,
        foam,
        s * (w / 2 - (i ? 18.5 : 18)),
        (27 + baseHeight) / 2,
        a * 275,
        i ? 19 : 18,
        baseHeight - 35,
        92,
        3,
      )
      box(bottom, foam, a * 88, (27 + baseHeight) / 2, s * (d / 2 - 18.5), 110, baseHeight - 35, 19, 3)
    }
  }
  box(upper, foam, 0, t - 23, 0, w - 56, 28, d - 56, 6)
  if (i) {
    for (let j = -3; j <= 3; j++) box(upper, pad, 0, t - 47, j * 90, w - 83, 20, 70, 8)
  } else {
    // The four pads clear the top release and screw strips on the reference chassis.
    const linerTop = t - 37
    const padFace = trayY + seat + chassis.height + 0.5
    const pads = group('LID_CUSHIONS', upper)
    for (const s of signs) {
      box(pads, pad, 0, linerTop - 11, s * 276, w - 98, 22, 80, 9)
      for (const a of signs) {
        const x = s * 164,
          z = a * 130
        box(pads, pad, x, linerTop - 27, z, 245, 54, 136, 11)
        box(pads, foam, x, (linerTop - 54 + padFace + 12) / 2, z, 222, linerTop - 54 - padFace - 12, 110, 6)
        box(pads, pad, x, padFace + 6, z, 218, 12, 106, 5)
      }
    }
    batch(pads)
  }
  if (!i) {
    box(bottom, foam, 0, (trayY + 27) / 2, 0, w - 54, trayY - 27, d - 56, 6)
    block(
      bottom,
      pad,
      w - 56,
      d - 56,
      trayY,
      seam - 12,
      [[0, 0, liner.width + 9, liner.depth + 9]],
      'SUPPORT',
    )
    instance(bottom, cradle, 0, trayY, 0)
  } else {
    box(bottom, foam, 0, 57, 0, w - 56, 60, d - 56, 4)
    block(
      bottom,
      pad,
      w - 56,
      d - 56,
      87,
      seam - 13,
      [
        [0, -154, 586, 284],
        [-154, 167, 276, 261],
        [154, 167, 276, 261],
      ],
      'DIVIDERS',
    )
  }
  batch(bottom)
  batch(upper)
  return body
}

function staging() {
  const g = group('STAGING')
  box(g, birch, 0, deck - 20, 0, 3797, 40, 1097, 5)
  for (const s of signs) {
    box(g, frame, 0, 692, s * 462, 3466, 76, 52, 4)
    box(g, steel, 0, 735, s * 462, 3466, 10, 66, 3)
    box(g, dark, 0, 758, s * 548, 3790, 26, 4, 1.8)
    box(g, frame, s * 1760, 697, 0, 54, 86, 976, 4)
    box(g, dark, s * 1898, 758, 0, 4, 26, 1089, 1.8)
    for (const a of signs) box(g, frame, 870 * a, 195, s * 325, 1688, 54, 42, 3)
  }
  for (const x of [-1740, 0, 1740]) {
    box(g, frame, x, 195, 0, 52, 60, 848, 3)
    if (x === 0) box(g, frame, x, 712, 0, 55, 56, 858, 3)
    for (const s of signs) {
      const z = s * 462
      box(g, frame, x, 341, z, 76, 610, 76, 5)
      box(g, steel, x, 42, z, 77, 13, 77, 3)
      cyl(g, nut, x, 26, z, 13, 34)
      for (const h of [19, 22, 25]) ring(g, steel, x, h, z, 12.5, 14.5, 1.8, 'y', 16)
      cyl(g, steel, x, 31, z, 22, 10, 'y', 6)
      cyl(g, black, x, 6, z, 45, 12)
      cyl(g, alu, x, 14, z, 41, 6)
      box(g, frame, x, 650, z, 104, 8, 85, 2)
      box(g, frame, x, 697, s * 491, 100, 85, 6, 2)
      for (const a of signs) for (const y of [675, 719]) bolt(g, x + a * 29, y, s * 494, 'z', s, 5)
    }
  }
  for (const x of [-1300, -870, -435, 435, 870, 1300]) box(g, frame, x, 718, 0, 36, 44, 858, 3)
  return batch(g)
}
const full = group('TRANSFER_STATION'),
  table = staging(),
  large = build(0),
  small = build(1)
instance(full, table, 0, 0, 0)
for (const [i, o] of [large, small].entries()) instance(full, o, cases[i].x, deck, 0)
const files = [
  [full, 'station'],
  [large, 'large'],
  [small, 'small'],
  [table, 'table'],
  [cradle, 'carrier'],
  [grip, 'handle'],
]

// Batching produces triangle soup. Fully rounded edges and lathe poles can
// collapse two corners onto the same point. Preserve every nonzero face.
function removeCollapsedFaces(geometry) {
  const p = geometry.attributes.position
  const origin = new Vector3(),
    u = new Vector3(),
    v = new Vector3()
  const keep = []
  for (let i = 0; i < p.count; i += 3) {
    origin.fromBufferAttribute(p, i)
    u.fromBufferAttribute(p, i + 1).sub(origin)
    v.fromBufferAttribute(p, i + 2).sub(origin)
    if (u.cross(v).lengthSq() !== 0) keep.push(i, i + 1, i + 2)
  }
  if (keep.length === p.count) return geometry
  geometry.setIndex(keep)
  return geometry.toNonIndexed()
}
const prepared = new Map()
for (const [object, id] of files) {
  const root = object.clone()
  root.position.set(0, 0, 0)
  root.traverse((o) => {
    o.position.multiplyScalar(mm(1))
    if (!o.isMesh) return
    const source = o.geometry
    if (!prepared.has(source)) prepared.set(source, removeCollapsedFaces(source.scale(0.001, 0.001, 0.001)))
    o.geometry = prepared.get(source)
  })
  await saveMetalwork(root, id, import.meta.url, maps)
}

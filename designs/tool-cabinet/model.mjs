import { Vector3 } from 'three'
import {
  group,
  instance,
  batch,
  signs,
  amber,
  cyan,
  maps,
  box,
  coat,
  ring,
  steel,
  black,
  brass,
} from '../workbench/parts.mjs'
import { makeBin } from '../workbench/storage.mjs'
import { saveMetalwork } from '../../scripts/metalwork-glb.mjs'
import { axis, levels, shelfTop, thickness, mm } from './layout.ts'
import { shell, door, shelf, supports, tag } from './fittings.mjs'
import { instrument, perforated, slides, stock } from './contents.mjs'

const full = group('TOOL_CABINET')
const bays = [0, 1, 2].map((i) => {
  const g = group('BAY_' + (i + 1), full, axis(i))
  shell(g)
  for (const s of signs) door(g, s, i + 1)
  return g
})
const [a, b, c] = bays
const deck = shelf(),
  clips = supports()
function level(parent, y, name = 'LEVEL') {
  const set = group(name, parent, 0, y - thickness, 0)
  instance(set, deck, 0, 0, -28)
  instance(set, clips, 0, 0, 0)
}
const bins = [makeBin(cyan), makeBin(amber)]
const parts = [brass, steel, black].map((m, k) => {
  const g = group('STOCK')
  for (let i = -2; i <= 2; i++)
    for (let j = 0; j < 5; j++) ring(g, m, i * 24, 26, -31 - j * 28, 5, 10, 44, 'y', k === 0 ? 6 : 16)
  return batch(g)
})
function row(parent, y, id) {
  level(parent, y)
  for (let i = 0; i < 5; i++) {
    const bucket = instance(parent, bins[id % 2], (i - 2) * 151, y, 189)
    if ((i + id) % 4) instance(bucket, parts[(i + id) % 3], 0, 0, 0)
  }
}
for (let i = 0; i < 6; i++) row(a, 325 + i * 250, i)
const kit = instrument()
level(b, shelfTop, 'PICK_SHELF')
const stop = group('LIP', b, 0, shelfTop, 0)
box(stop, coat, 0, 11, 220, 690, 22, 4, 1)
box(stop, coat, 0, 22, 220, 691, 4, 6, 1.8)
batch(stop)
level(b, levels[2], 'ADJUSTABLE')
instance(b, kit, 0, shelfTop, 32, 'SERVICE_KIT')
instance(b, perforated(), 0, 1480, 0)
row(b, 275, 0)
row(b, 525, 1)
const [outer, middle, inner] = slides()
for (const i of [0, 1, 2]) {
  const y = 725 - i * 200
  instance(c, outer, 0, y, 0)
  instance(c, middle, 0, y, 0, 'MID_' + i)
  const tray = instance(c, inner, 0, y, 0, 'TRAY_' + i)
  stock(tray, i)
  const card = group('INDEX_' + i, tray)
  tag(card, -218, -32, 216, 3 + i)
  batch(card)
}
row(c, 925, 1)
row(c, 1150, 0)
level(c, 1400)
instance(c, kit, 0, 1400, -12, 'SPARE_KIT')
const files = [
  [full, 'tool-cabinet'],
  [a, 'bins'],
  [b, 'tools'],
  [c, 'drawers'],
  [deck, 'shelf'],
  [kit, 'toolbox'],
  [bins[0], 'bin'],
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

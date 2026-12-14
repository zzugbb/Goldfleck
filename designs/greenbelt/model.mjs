import {
  Mesh,
  BoxGeometry,
  CylinderGeometry,
  LatheGeometry,
  Vector2,
  Float32BufferAttribute,
  IcosahedronGeometry,
} from 'three'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { saveMetalwork } from '../../scripts/metalwork-glb.mjs'
import { png } from '../../scripts/glb-surfaces.mjs'
import { group, v, shade, mat, rng, polar, Copies } from './geometry.mjs'
import { nursery, trees, fieldstones, pitRadius } from './nursery.mjs'

const lawn = mat('Turf', 0x728138),
  soil = mat('Subsoil', 0x68543e),
  road = mat('Bitumen', 0x555556)
const concrete = mat('Granite', 0xded6c4),
  mix = mat('Mulch', 0x795038),
  rim = mat('Corten', 0x774229)
const paint = mat('Paint', 0xf3efe2),
  aggregate = mat('Grit', 0xffffff, true)
function tile(name, amount, streak = 1) {
  const r = rng(501),
    size = 128
  const noise = Array.from({ length: size * size }, r)
  const map = png(size, size, 1, (x, y) => {
    const a = noise[x + size * Math.floor(y / streak)]
    const b = noise[Math.floor(x / 5) + size * Math.floor(y / 6)]
    return [Math.round(255 - amount * (0.38 * r() + 0.47 * a + 0.15 * b))]
  })
  return [map, name]
}
const textures = {
  Bark: tile('Furrow', 133, 10),
  Turf: tile('Mown', 102, 3),
  Subsoil: tile('Loam', 149),
  Granite: tile('Honed', 54),
  Mulch: tile('Chips', 163, 2),
  Bitumen: tile('Grain', 88),
  Fieldstone: tile('Minerals', 94),
  Corten: tile('Patina', 60),
}
function mesh(parent, name, geometry, m, x, y, z) {
  const o = new Mesh(geometry, m)
  o.position.set(x, y, z)
  o.name = name
  parent.add(o)
  return o
}
function slab(parent, name, m, x, y, z, w, h, d, r = 0) {
  const geo = r ? new RoundedBoxGeometry(w, h, d, 1, r) : new BoxGeometry(w, h, d)
  const { uv, position: p, normal: n } = geo.attributes
  for (let i = 0; i < uv.count; i++) {
    const t = m === lawn ? 0.64 : 1.24
    uv.setXY(
      i,
      (Math.abs(n.getX(i)) > 0.6 ? p.getZ(i) : p.getX(i)) / t,
      (Math.abs(n.getY(i)) > 0.6 ? p.getZ(i) : p.getY(i)) / t,
    )
  }
  return mesh(parent, name, geo, m, x, y, z)
}
function boulders() {
  // A flattened, weathered crown and a darker foot. Keep highlights soft across facets.
  const source = new IcosahedronGeometry(1, 5)
  source.deleteAttribute('uv')
  const g = mergeVertices(source)
  const { position: p, normal: n } = g.attributes
  const colors = [],
    uv = []
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i)
    const grain = Math.sin(x * 16 + z * 7 + Math.cos(21 * y)) * Math.cos(24 * z - 9 * y)
    const s = 0.89 + 0.05 * Math.sin(5 * x + 3 * y) * Math.cos(6 * z) + 0.014 * grain
    p.setXYZ(i, x * s, Math.min(y, 0.78 + 0.14 * x + 0.04 * z) * s + 0.08 * x * z, z * s)
    const value = 0.68 + 0.22 * y + 0.075 * grain + 0.033 * Math.sin(43 * y + 7 * x + 5 * z)
    colors.push(value, value, value)
    uv.push((x + 0.43 * y) * 1.26, (z - 0.55 * y) * 1.26)
  }
  const smooth = n.clone()
  g.computeVertexNormals()
  for (let i = 0; i < n.count; i++) {
    const dir = v().fromBufferAttribute(n, i).lerp(v().fromBufferAttribute(smooth, i), 0.25).normalize()
    n.setXYZ(i, dir.x, dir.y, dir.z)
  }
  g.setAttribute('color', new Float32BufferAttribute(colors, 3))
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  return new Copies(g, mat('Fieldstone', 0xffffff, true))
}
function stones(lite) {
  const geo = new IcosahedronGeometry(1, lite ? 0 : 1)
  const { position: p } = geo.attributes
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i)
    p.setXYZ(i, x * (0.88 + 0.19 * z), y + 0.15 * x * z, z * (0.88 + 0.17 * y))
  }
  geo.computeVertexNormals()
  return new Copies(geo, aggregate)
}
function pool(parent, lite) {
  const o = group(parent, 'TREE_PIT')
  // Rolled top edge on a buried steel strip. The mulch meets the inside wall.
  const inner = pitRadius - 0.005
  const profile = [
    [pitRadius, -0.045],
    [pitRadius, 0.018],
    [pitRadius - 0.001, 0.02],
    [inner + 0.001, 0.02],
    [inner, 0.018],
    [inner, -0.045],
    [pitRadius, -0.045],
  ].map(([x, y]) => new Vector2(x, y))
  const ring = new LatheGeometry(profile, 96)
  ring.normalizeNormals()
  const uv = ring.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 30)
  rim.roughness = 0.67
  rim.metalness = 0.34
  mesh(o, 'SteelEdge', ring, rim, 0, 0, 0)
  const earth = new CylinderGeometry(inner, inner, 0.0565, 96)
  const mapping = earth.attributes.uv
  for (let i = 0; i < mapping.count; i++) mapping.setXY(i, 4 * mapping.getX(i), 4 * mapping.getY(i))
  mesh(o, 'Earth', earth, mix, 0, -0.01675, 0)
  const chips = stones(lite),
    r = rng(400)
  for (let i = 0; i < (lite ? 63 : 235); i++) {
    const p = polar(6.28 * r(), Math.sqrt(0.072 + 0.318 * r()), 0.014)
    chips.place(
      p,
      r() * 6.28,
      v(0.025 + 0.036 * r(), 0.008, 0.012 + 0.007 * r()),
      shade(i % 4 ? 0x704832 : 0x995d35, 0.61 + 0.59 * r()),
    )
  }
  chips.flush(o, 'BarkChips')
  return o
}
// Road and path are separate from planting so an imported strip can meet existing hardscape.
function terrain(root, ground, lite) {
  const site = group(root, 'SITE')
  slab(site, 'Section', soil, 0, -0.285, 0, 14, 0.41, 6, 0.009)
  slab(site, 'Road', road, 0, -0.06, 2.4, 14, 0.04, 1.2)
  for (let j = -3; j < 4; j++) slab(site, 'Dash_' + (j + 3), paint, j * 2, -0.039, 2.47, 0.86, 0.002, 0.051)
  const rockRandom = rng(343)
  const path = group(site, 'WALK')
  // Split the tread into a 4.2 m level run and a 0.6 m flush approach.
  for (let j = 0; j < 8; j++)
    for (let k = 0; k < 2; k++) {
      const ramp = j === 7
      const p = slab(
        path,
        'Paver_' + j + '_' + k,
        concrete,
        2.43 + k * 0.8,
        ramp ? -0.0345 : -0.021,
        -2.7 + j * 0.6,
        0.796,
        ramp ? 0.036 : 0.056,
        0.596,
        0.006,
      )
      if (ramp) {
        const pos = p.geometry.attributes.position
        for (let i = 0; i < pos.count; i++) {
          const t = pos.getZ(i) / 0.6 + 0.5
          const upper = pos.getY(i) > 0
          pos.setY(i, pos.getY(i) + (upper ? 0.047 : 0.027) * (0.5 - t) - (upper ? 0 : 0.01))
        }
        p.geometry.computeVertexNormals()
      }
    }
  slab(path, 'Bedding', soil, 2.83, -0.0645, -0.9, 1.6, 0.031, 4.2)
  const fill = slab(path, 'RampFill', soil, 2.83, -0.0645, 1.5, 1.6, 0.031, 0.6)
  // Taper the screed and flags together so the approach does not protrude below the road.
  const pos = fill.geometry.attributes.position
  for (let i = 0; i < pos.count; i++) if (pos.getZ(i) > 0 && pos.getY(i) > 0) pos.setY(i, -0.0115)
  fill.geometry.computeVertexNormals()
  for (const [side, start, end, count] of [
    ['West', -7, 2.03, 12],
    ['East', 3.63, 7, 5],
  ]) {
    const w = end - start,
      x = (start + end) / 2,
      step = w / count
    slab(site, side + 'Lawn', lawn, x, -0.04, -0.69, w, 0.08, 4.62)
    for (let j = 0; j < count; j++) {
      const lowered = side === 'West' ? j === count - 1 : j === 0
      slab(
        site,
        side + 'Curb_' + j,
        concrete,
        start + step * (j + 0.5),
        lowered ? -0.0375 : -0.025,
        1.71,
        step - 0.004,
        lowered ? 0.085 : 0.11,
        0.18,
        0.009,
      )
    }
  }
  const sample = pool(null, lite)
  trees.forEach(([x, z], i) => {
    const pit = sample.clone()
    pit.name = 'PIT_' + i
    pit.position.set(x, 0, z)
    ground.add(pit)
  })
  const gravel = stones(lite)
  for (const [x, z, w, d] of [
    [-2.18, 1.18, 1.36, 0.69],
    [-5.95, 1.36, 1.79, 0.36],
    [5.68, 1.43, 1.75, 0.31],
    [1.69, -1.08, 0.33, 2.86],
  ]) {
    const r = rng(343 + Math.round(100 * x))
    for (let j = 0; j < w * d * (lite ? 95 : 430); j++) {
      const a = r() * 6.28,
        len = Math.sqrt(r()) * 0.5
      const p = v(x + w * len * Math.cos(a), 0.009, z + d * len * Math.sin(a))
      const s = 0.021 + 0.033 * r()
      if (fieldstones.some(([cx, cz, radius]) => Math.hypot(p.x - cx, p.z - cz) < radius + 0.051)) continue
      gravel.place(
        p,
        r() * 6.28,
        v(s, s * 0.53, s * 0.68),
        shade(j % 4 ? 0xad9e8a : 0x72675f, 0.72 + 0.45 * r()),
      )
    }
  }
  gravel.flush(ground, 'PeaGravel')
  const rocks = boulders()
  for (const [x, z, w] of fieldstones) {
    rocks.place(
      v(x, 0.045, z),
      rockRandom() * 6,
      v(w, w * (0.64 + 0.35 * rockRandom()), w * 0.78),
      shade(0xb7a793, 0.76 + 0.31 * rockRandom()),
    )
  }
  rocks.flush(ground, 'Fieldstone')
  return sample
}
const save = (obj, id) => saveMetalwork(obj, id, import.meta.url, textures)
for (const lite of [false, true]) {
  const root = group(null, 'GREENBELT')
  const { canopies, hedge, shrubs, grass, ground } = nursery(root, lite)
  const pit = terrain(root, ground, lite)
  await save(root, lite ? 'greenbelt-lite' : 'greenbelt')
  if (!lite)
    for (const [o, id] of [
      [canopies, 'grove'],
      [hedge, 'hedge'],
      [shrubs, 'shrubs'],
      [grass, 'grass'],
      [pit, 'pit'],
    ])
      await save(o, id)
}

import { Surface, Copies, v, add, mix, polar, gold, rng, shade, group, mat } from './geometry.mjs'
const leaves = mat('Foliage', 0xffffff, true),
  bark = mat('Bark', 0xffffff, true)
const stem = shade(0x685235),
  twig = shade(0x655d29)

function leaf(g, p, a, length, tilt, tint, lite) {
  const d = polar(a, length * Math.cos(tilt), length * Math.sin(tilt)),
    across = polar(a + Math.PI / 2, length * 0.28, 0)
  const i = g.vertex(p, tint.clone().multiplyScalar(0.53))
  const mid = add(p, d.clone().multiplyScalar(0.47)),
    tip = add(p, d)
  mid.y += length * 0.12
  for (const s of [-1, 1]) g.vertex(add(mid, across.clone().multiplyScalar(s)), tint)
  g.vertex(tip, tint.clone().multiplyScalar(1.22))
  if (lite) {
    g.tri(i, i + 1, i + 2)
    g.tri(i + 2, i + 1, i + 3)
    return
  }
  const ridge = g.vertex(add(mid, v(0, length * 0.074, 0)), tint.clone().multiplyScalar(1.14))
  const outline = [i, i + 1, i + 3, i + 2]
  outline.forEach((j, k) => g.tri(j, outline[(k + 1) % 4], ridge))
}
// Each spray originates on a branch tip. Foliage stays volumetric even from directly overhead.
function spray(seed, lite) {
  const g = new Surface(),
    r = rng(seed)
  for (let k = 0; k < (lite ? 5 : 8); k++) {
    const a = k * gold + r() * 0.6
    const tip = polar(a, 0.22 + 0.2 * r(), 0.06 + r() * 0.34)
    const elbow = add(mix(v(), tip, 0.53), v(0.03, 0.08, 0))
    g.branch([v(), elbow, tip], [0.009, 0.005, 0.002], twig, 3)
    const n = lite ? 5 : 10
    for (let j = 0; j < n; j++) {
      const t = 0.16 + (0.84 * j) / (n - 1)
      const p = t < 0.53 ? mix(v(), elbow, t / 0.53) : mix(elbow, tip, (t - 0.53) / 0.47)
      leaf(
        g,
        p,
        a + (j % 2 ? 1 : -1) * (0.51 + r() * 1.14),
        (0.092 + r() * 0.082) * (lite ? 1.73 : 1),
        r() * 1.38 - 0.95,
        shade(0xffffff, (0.48 + 0.53 * t) * (0.57 + 0.83 * r())),
        lite,
      )
    }
  }
  return g.geo()
}
// Keep hardscape independent of the sampling density of gravel and foliage.
export const pitRadius = 0.695
export const fieldstones = [
  [-5.78, 0.61, 0.36],
  [-5.96, 1.16, 0.16],
  [-2.16, 0.95, 0.38],
  [-1.75, 1.21, 0.16],
  [1.73, -1.12, 0.25],
  [5.94, 1.22, 0.205],
]
export const trees = [
  [-4.41, -0.65, 0.98, 0xb0c74b, 25],
  [-0.73, -0.42, 0.84, 0x759d3f, 58],
  [4.8, -1.05, 0.74, 0xb0b953, 88],
]
function tree(root, [x, z, scale, color, seed], sprays, lite) {
  const g = group(root, 'TREE_' + seed, x, 0, z)
  g.scale.set(scale * (seed === 25 ? 0.83 : seed === 58 ? 1.14 : 1), scale, scale * (seed === 25 ? 0.85 : 1))
  const r = rng(seed),
    wood = new Surface()
  const axis = [
    v(0, -0.025, 0),
    v(0, 0.18, 0),
    v(0.05, 0.87, 0.04),
    v(seed === 58 ? 0.16 : -0.055, 1.59, 0.085),
    v(0.085, 2.23, 0.047),
    v(-0.18, 3.04, 0.11),
    v(0.02, 3.97, 0),
  ]
  wood.branch(axis, [0.205, 0.153, 0.121, 0.108, 0.086, 0.055, 0.018], stem, lite ? 7 : 11)
  for (let i = 0; i < 8; i++) {
    const a = gold * i + 0.21 * Math.sin(seed + i * 3.2)
    const length = 0.27 + r() * 0.12
    wood.branch(
      [axis[1], polar(a, 0.14, 0.092), polar(a + 0.12, length * 0.73, 0.021), polar(a + 0.2, length, -0.028)],
      [0.088, 0.064, 0.037, 0.012],
      stem,
      lite ? 5 : 8,
    )
  }
  const tint = shade(color)
  for (let i = 0; i < 11; i++) {
    const a = gold * i + r() * 0.48 + (seed === 88 ? 1.15 : seed === 58 ? -0.56 : 0)
    const start = mix(axis[2 + Math.floor(i / 4)], axis[3 + Math.floor(i / 4)], 0.44 + 0.17 * (i % 4))
    const height = 2.68 + i * 0.216 + 0.45 * r() + (seed === 88 ? Math.max(0, 1.65 - i * 0.185) : 0)
    const radius = (1.43 + r() * 0.56) * Math.sqrt(1 - (i / 10.1) ** 2)
    const end = polar(a, radius, height)
    const joint = mix(start, end, 0.38).add(polar(a + 1.46, 0.19, 0.26))
    const fork = mix(joint, end, 0.49).add(polar(a - 1.6, 0.139, 0.08))
    wood.branch(
      [
        start,
        add(mix(start, joint, 0.5), polar(a + 1.77, 0.073, -0.05)),
        joint,
        mix(joint, fork, 0.48),
        fork,
        end,
      ],
      [0.065, 0.052, 0.042, 0.034, 0.023, 0.009],
      stem,
      lite ? 5 : 7,
    )
    for (let j = 0; j < 6; j++) {
      const t = 0.18 + j * 0.164
      const p = t < 0.5 ? mix(joint, fork, 2 * t) : mix(fork, end, 2 * t - 1)
      const b = a + (j % 2 ? 1 : -1) * (0.64 + r())
      const q = add(p, polar(b, 0.39 + r() * 0.47, 0.29 + r() * 0.47))
      const knee = mix(p, q, 0.54).add(polar(a, 0.096, 0.11))
      wood.branch([p, knee, q], [0.024, 0.014, 0.004], stem, lite ? 3 : 5)
      for (let k = 0; k < 4; k++) {
        const base = k === 0 ? q : mix(knee, q, r())
        const yaw = b + k * gold
        const tip = k === 0 ? base : add(base, polar(yaw, 0.18 + 0.26 * r(), r() * 0.31 - 0.17))
        if (k) wood.branch([base, tip], [0.01, 0.003], stem, 3)
        const brightness = (0.31 + 1.04 * (tip.y / 5.5) ** 2) * (0.72 + 0.54 * r())
        sprays[(k + j) % 2].place(
          tip,
          yaw,
          0.73 + r() * 0.54,
          tint
            .clone()
            .lerp(shade(0xeff378), 0.11 * r())
            .multiplyScalar(brightness),
          r() * 1.36 - 0.63,
        )
      }
    }
  }
  wood.mesh(g, 'Structure_' + seed, bark, true)
  sprays.forEach((s, i) => s.flush(g, 'Crown_' + seed + '_' + i))
}
// Bush prototypes include their own interior stems and radiating leafy shoots.
function bush(lite, clipped) {
  const r = rng(clipped ? 90 : 22),
    g = new Surface()
  const count = clipped ? (lite ? 54 : 118) : lite ? 36 : 86
  for (let k = 0; k < count; k++) {
    const a = k * gold + 0.14 * r()
    const d = Math.sqrt((k + 0.35) / count)
    let tip = polar(a, 0.55 * d, 0.28 + 0.64 * Math.sqrt(1 - d * d) + 0.14 * r())
    if (clipped) {
      const t = Math.min(1, d * 1.27)
      const y = d < 0.8 ? 0.897 + 0.055 * r() : 0.22 + 3.45 * (1 - d)
      tip = polar(a, ((0.326 - 0.05 * y) * t) / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))), y)
    }
    const mid = mix(v(), tip, 0.57).add(polar(a + 0.54 - r(), clipped ? 0.107 : 0.135, 0.018))
    const fork = mix(mid, tip, 0.48).add(polar(a + 1.57, (r() - 0.5) * 0.14, 0.05 * r()))
    const inner = polar(a, 0.043, 0)
    g.branch([inner, mid, fork, tip], [0.009, 0.006, 0.004, 0.002], twig, 3)
    const n = lite ? 6 : 14
    for (let j = 0; j < n; j++) {
      const t = 0.095 + (0.905 * (j + 1)) / n
      const p =
        t < 0.57
          ? mix(inner, mid, t / 0.57)
          : t < 0.78
            ? mix(mid, fork, (t - 0.57) / 0.21)
            : mix(fork, tip, (t - 0.78) / 0.22)
      const tint = shade(0xffffff, (0.23 + t * t * 0.9) * (0.71 + r() * 0.52))
      leaf(
        g,
        p,
        a + j * gold + r() * 0.9,
        (clipped ? 0.102 : 0.122) * (0.8 + r() * 0.6) * (lite ? 1.62 : 1),
        r() * 1.37 - 0.59,
        tint,
        lite,
      )
    }
  }
  return g.geo()
}
// A pointed curved blade and a swept flower spike share the same basal origin.
function tuft(lite, plumes) {
  const g = new Surface(),
    r = rng(plumes ? 71 : 17)
  const n = lite ? 33 : plumes ? 161 : 96
  for (let i = 0; i < n; i++) {
    const a = i * gold + r() * 0.44,
      t = Math.sqrt((i + 0.5) / n)
    const c = shade(plumes && i % 3 ? 0xd6ea97 : 0xffffff, 0.55 + r() * 0.49)
    const segments = lite ? 3 : 6,
      h = 0.62 + r() * 0.32,
      bend = 0.3 + 0.64 * t
    const start = polar(a, (0.076 + 0.048 * Math.sin(i * 31.3)) * t, 0)
    const width = (plumes ? 0.0105 : 0.017) * (lite ? 1.72 : 1) * (0.77 + 0.52 * r())
    let row
    for (let j = 0; j <= segments; j++) {
      const u = j / segments
      const p = add(start, polar(a, 0.452 * bend * u ** 1.22, h * u * (1.44 - u * bend * 1.46)))
      const tone = c.clone().multiplyScalar(0.22 + u * 0.97)
      if (j === segments) {
        g.tri(row, row + 1, g.vertex(p, tone))
        break
      }
      const w = polar(a + 1.57 + u * 0.53, width * (0.66 + 0.37 * Math.sin(u * Math.PI) - 0.54 * u), 0)
      const index = g.vertex(add(p, w), tone)
      g.vertex(p.clone().sub(w), tone)
      if (j) g.strip(row, index)
      row = index
    }
  }
  return g.geo()
}
function spikes(lite) {
  const g = new Surface(),
    r = rng(72)
  for (let k = 0; k < (lite ? 12 : 22); k++) {
    const a = k * gold,
      reach = 0.1 + r() * 0.36
    const tip = polar(a, reach, 0.53 + r() * 0.38)
    const start = polar(a, 0.061, 0),
      joint = mix(start, tip, 0.58).add(polar(a, -0.08, 0.06))
    g.branch([start, joint, tip], [0.004, 0.003, 0.002], shade(0xbd9756), 3)
    const end = add(tip, polar(a, reach * 0.44, 0.12 + 0.087 * r()))
    const c = shade(0xffe6a9, 0.72 + 0.38 * r())
    g.branch(
      [tip, mix(tip, end, 0.28), mix(tip, end, 0.8), end],
      [0.003, lite ? 0.014 : 0.009, lite ? 0.011 : 0.007, 0.0015],
      c,
      5,
    )
    if (lite) continue
    // Bristles lean along the spike, tapering towards its tip.
    const axis = end.clone().sub(tip).normalize()
    const side = polar(a + Math.PI / 2, 1, 0)
    const up = axis.clone().cross(side)
    for (let j = 0; j < 56; j++) {
      const t = (j + 0.5) / 56
      const p = mix(tip, end, t)
      const spread = 0.009 + 0.013 * Math.sin(t * Math.PI)
      const angle = j * gold
      const point = p
        .clone()
        .addScaledVector(side, Math.sin(angle) * spread)
        .addScaledVector(up, Math.cos(angle) * spread)
        .addScaledVector(axis, 0.021 + 0.012 * Math.sin(j * 1.7))
      const i = g.vertex(p, c)
      g.vertex(point, shade(0xfff1cf))
      g.vertex(p.clone().addScaledVector(axis, 0.012), c)
      g.tri(i, i + 1, i + 2)
    }
  }
  return g.geo()
}
export function nursery(root, lite) {
  const canopies = group(root, 'GROVE'),
    hedge = group(root, 'HEDGE'),
    shrubs = group(root, 'SHRUBS'),
    grass = group(root, 'GRASSES'),
    ground = group(root, 'GROUNDCOVER')
  const sprays = [31, 71].map((n) => new Copies(spray(n, lite), leaves))
  trees.forEach((t) => tree(canopies, t, sprays, lite))
  const r = rng(137)
  const hedges = new Copies(bush(lite, true), leaves)
  function plant(x, z, turn = false) {
    hedges.place(
      v(x, 0, z),
      turn ? Math.PI / 2 : 0,
      v(1.07, 0.96 + 0.062 * r(), 1.03),
      shade(0x74903c, 0.77 + 0.26 * r()),
    )
  }
  for (let i = 0; i < 12; i++) plant(-6.44 + 0.664 * i, -2.41)
  for (let i = 0; i < 5; i++) plant(4.17 + 0.558 * i, -2.455)
  for (let i = 0; i < 5; i++) plant(6.39, -1.88 + i * 0.635, true)
  const bushes = new Copies(bush(lite, false), leaves)
  const palette = [0x738e37, 0xa7b34d, 0xb16132, 0x49682f, 0xc18a35]
  for (const [x, z, size, t] of [
    [-6.18, -1.4, 0.93, 3],
    [-6.2, -0.68, 1, 2],
    [-6.25, -0.02, 0.64, 4],
    [-5.54, -0.05, 0.74, 1],
    [-3.68, -1.35, 1.05, 0],
    [-2.87, -1.48, 0.79, 3],
    [-2.29, -1.24, 0.99, 2],
    [-1.75, -1.59, 0.85, 0],
    [-2.77, -0.64, 0.73, 1],
    [-3.43, -0.46, 0.6, 4],
    [-2.11, -0.41, 0.82, 1],
    [0.04, -1.57, 1.03, 1],
    [0.77, -1.47, 0.94, 3],
    [1.22, -1.79, 0.7, 0],
    [0.45, -0.85, 0.72, 0],
    [1.24, -0.53, 0.64, 4],
    [4.12, -0.27, 0.54, 1],
    [5.65, -1.42, 0.76, 3],
    [5.59, -0.66, 0.79, 1],
    [5.69, 0.07, 0.72, 0],
    [-0.1, 0.4, 0.54, 2],
    [0.66, 0.51, 0.71, 3],
    [1.43, 0.25, 0.56, 1],
  ]) {
    bushes.place(v(x, 0, z), r() * 6.28, v(size * 1.04, size * (0.69 + 0.35 * r()), size), shade(palette[t]))
  }
  const blades = new Copies(tuft(lite, true), leaves),
    flowers = new Copies(spikes(lite), leaves)
  for (const [x, z, s] of [
    [-5.04, 1.01, 0.76],
    [-4.53, 0.66, 1.04],
    [-3.9, 0.81, 1.09],
    [-3.27, 0.61, 0.87],
    [-2.97, 1.16, 0.6],
    [0.08, 1.06, 0.85],
    [0.75, 0.91, 0.97],
    [1.4, 1.08, 0.78],
    [4.22, 1.14, 0.72],
    [4.8, 0.78, 1],
    [5.33, 1.07, 0.82],
    [5.06, 0.28, 0.74],
  ]) {
    const p = v(x, 0, z),
      a = r() * 6.28
    blades.place(p, a, s, shade(0xe3c566, 0.72 + r() * 0.32))
    flowers.place(p, a, s)
  }
  // Reserve the root zone even for plants whose leaves may overhang the mulch.
  const occupied = []
  function groundPoint(anchor) {
    for (let i = 0; i < 420; i++) {
      const p = add(anchor, polar(i * gold, 0.058 * Math.sqrt(i), 0))
      if (Math.abs(p.x) > 6.65 || p.z > 1.27 || p.z < -2.65 || Math.abs(p.x - 2.83) < 1.15) continue
      if (trees.some(([x, z]) => Math.hypot(x - p.x, z - p.z) < pitRadius + 0.19)) continue
      if (fieldstones.some(([x, z, r]) => Math.hypot(x - p.x, z - p.z) < r + 0.265)) continue
      if (occupied.some((q) => p.distanceTo(q) < 0.172)) continue
      if (
        [bushes, blades, hedges].some((group) =>
          group.items.some(([m]) => Math.hypot(p.x - m.elements[12], p.z - m.elements[14]) < 0.19),
        )
      )
        continue
      occupied.push(p)
      return p
    }
    throw new Error('No room for ground cover near ' + anchor.toArray())
  }
  const under = new Copies(tuft(lite, false), leaves)
  for (const [x, z, n] of [
    [-6.29, 0.91, 10],
    [-5.51, 0.55, 5],
    [-1.94, 0.47, 8],
    [-0.8, 1.05, 7],
    [1.44, -0.33, 6],
    [4.2, 0.49, 5],
    [5.97, 0.96, 9],
    [4.12, -1.82, 3],
    [-3.68, -0.86, 5],
    [-1.79, -0.99, 6],
    [-5.18, -1.56, 8],
    [-4.25, -1.72, 8],
    [-1.1, -1.62, 8],
    [0.14, -0.03, 8],
    [-2.71, 0.11, 8],
    [4.63, -0.11, 7],
    [1.33, -1.02, 6],
    [5.83, -0.65, 7],
    [-4.76, 0.72, 6],
    [0.68, 0.91, 6],
    [-1.47, 0.17, 6],
    [-3.61, 0.56, 7],
    [4.7, 0.81, 6],
    [5.65, 0.23, 7],
  ]) {
    for (let i = 0; i < n; i++) {
      const p = add(v(x, 0, z), polar(i * gold, 0.145 * Math.sqrt(i), 0))
      under.place(groundPoint(p), 6 * r(), 0.34 + 0.26 * r(), shade(i % 3 === 0 ? 0xc5c879 : 0x96a64b))
    }
  }
  hedges.flush(hedge, 'Clipped')
  bushes.flush(shrubs, 'Mixed')
  blades.flush(grass, 'Blades')
  flowers.flush(grass, 'Seedheads')
  under.flush(ground, 'Sedges')
  return { canopies, hedge, shrubs, grass, ground }
}

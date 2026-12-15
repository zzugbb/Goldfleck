import {
  BoxGeometry,
  CanvasTexture,
  Group,
  MeshStandardMaterial,
  Mesh,
  SRGBColorSpace,
  RepeatWrapping,
  CylinderGeometry,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { height, width, load, track } from './motion.ts'

function paint(color: number, grain = 0, metalness = 0.08) {
  const m = new MeshStandardMaterial({ color, metalness, roughness: 0.66 })
  if (grain) {
    const c = document.createElement('canvas')
    c.width = c.height = 256
    const ctx = c.getContext('2d')!,
      data = ctx.createImageData(256, 256)
    let state = 34
    for (let i = 0; i < data.data.length; i += 4) {
      state = (Math.imul(1664525, state) + 1013904223) >>> 0
      const k = 255 - grain * (state / 4294967296)
      data.data.set([k, k, k, 255], i)
    }
    ctx.putImageData(data, 0, 0)
    const t = new CanvasTexture(c)
    t.colorSpace = SRGBColorSpace
    t.wrapS = t.wrapT = RepeatWrapping
    t.repeat.set(2, 2)
    m.map = t
  }
  return m
}
function print(w: number, h: number, bg: string, fg: string, lines: string[]) {
  const c = document.createElement('canvas')
  c.width = 1024
  c.height = Math.ceil((h / w) * 1024)
  const ctx = c.getContext('2d')!
  if (bg) {
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, c.width, c.height)
  }
  ctx.fillStyle = fg
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const line = c.height / lines.length
  for (const [i, label] of lines.entries()) {
    ctx.font = 'bold ' + line * 0.72 + 'px Arial, sans-serif'
    ctx.fillText(label, c.width / 2, line * (i + 0.53), c.width * 0.88)
  }
  const tex = new CanvasTexture(c)
  tex.colorSpace = SRGBColorSpace
  tex.anisotropy = 4
  return new MeshStandardMaterial({ map: tex, roughness: 0.69, alphaTest: 0.35 })
}
function box(
  g: Group,
  m: MeshStandardMaterial,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  r = 0,
) {
  const o = new Mesh(r ? new RoundedBoxGeometry(w, h, d, 1, r) : new BoxGeometry(w, h, d), m)
  o.position.set(x, y, z)
  g.add(o)
  return o
}

export function addOpening(
  site: Group,
  shell: MeshStandardMaterial,
  face: MeshStandardMaterial,
  cap: MeshStandardMaterial,
) {
  // The clear dimensions are measured between the finished metal reveals.
  const jamb = 0.01,
    lintel = 0.026,
    depth = 0.293
  const roughWidth = width + 2 * jamb,
    roughHeight = height + lintel,
    pier = 2.372 - roughWidth / 2
  for (const s of [-1, 1]) {
    const x = (s * (roughWidth + pier)) / 2
    box(site, shell, x, 1.94, -0.157, pier, 3.88, 0.27)
    box(site, cap, x, 0.255, -0.011, pier - 0.001, 0.51, 0.022)
    for (let j = 0; j < 6; j++)
      box(site, face, x, 0.51 + (j + 0.5) * 0.56, -0.011, pier - 0.006, 0.555, 0.022, 0.003)
    box(site, cap, s * 2.371, 1.937, -0.145, 0.018, 3.874, 0.308, 0.003)
    box(site, cap, (s * (width + jamb)) / 2, height / 2, -depth / 2, jamb, height, depth, 0.002)
  }
  box(site, shell, 0, (3.88 + roughHeight) / 2, -0.157, roughWidth, 3.88 - roughHeight, 0.27)
  for (let j = -1; j <= 1; j++)
    for (const [y, h] of [
      [(roughHeight + 3.032) / 2, 3.032 - roughHeight],
      [3.31, 0.55],
      [3.73, 0.28],
    ])
      box(site, face, (j * roughWidth) / 3, y, -0.011, roughWidth / 3 - 0.006, h, 0.022, 0.002)
  box(site, cap, 0, 3.881, -0.143, 4.79, 0.042, 0.329, 0.004)
  box(site, cap, 0, height + lintel / 2, -depth / 2, roughWidth, lintel, depth)
}

export function surroundings() {
  const site = new Group()
  const shell = paint(0xadb5b6, 30),
    face = paint(0xe4e3dd, 26),
    cap = paint(0x57656a, 20, 0.45),
    white = paint(0xefede1, 20),
    joint = paint(0x505858, 20),
    concrete = paint(0xb5b5ad, 49),
    amber = paint(0xe7a435, 28)
  addOpening(site, shell, face, cap)
  for (const s of [-1, 1]) {
    box(site, joint, s * 2.12, 0.006, 0.45, 0.202, 0.012, 0.202, 0.004)
    // Short protective posts leave the entire clear opening unobstructed.
    for (const [y, l, r, m] of [
      [0.032, 0.04, 0.083, cap],
      [0.357, 0.61, 0.064, amber],
      [0.687, 0.05, 0.064, cap],
      [0.716, 0.009, 0.059, joint],
      [0.527, 0.072, 0.065, cap],
      [0.617, 0.034, 0.065, white],
    ] as const) {
      const o = new Mesh(new CylinderGeometry(r, r, l, 32), m)
      o.position.set(s * 2.12, y, 0.45)
      site.add(o)
    }
    for (const a of [-1, 1])
      for (const b of [-1, 1]) {
        const nut = new Mesh(new CylinderGeometry(0.011, 0.011, 0.014, 6), cap)
        nut.position.set(s * 2.12 + a * 0.079, 0.019, 0.45 + b * 0.079)
        site.add(nut)
      }
  }
  box(site, print(0.574, 0.43, '', '#384b52', ['A1']), -1.973, 2.23, 0.002, 0.574, 0.43, 0.003)
  box(site, amber, -1.969, 1.989, 0.003, 0.46, 0.026, 0.005)
  box(site, print(0.47, 0.096, '', '#314148', ['设 备 入 口']), -1.97, 1.897, 0.002, 0.47, 0.096, 0.003)
  box(site, cap, 0, 3.69, 0.004, 0.74, 0.154, 0.008, 0.003)
  box(
    site,
    print(0.724, 0.136, '#30434a', '#f5f2df', ['全开净高  ' + height.toFixed(2) + ' m']),
    0,
    3.69,
    0.0085,
    0.724,
    0.136,
    0.001,
  )
  const floor = new Group()
  floor.name = 'Floor'
  site.add(floor)
  box(floor, joint, 0, -0.078, 0, 4.9, 0.144, 3.45, 0.008)
  for (let i = -1; i <= 1; i++)
    for (const s of [-1, 1]) {
      const start = s > 0 ? 0.136 : 0.003
      box(floor, concrete, i * 1.632, -0.004, (s * (1.725 + start)) / 2, 1.629, 0.008, 1.725 - start, 0.001)
    }
  for (const s of [-1, 1]) {
    box(floor, amber, s * 1.126, 0.0009, 0.93, 0.049, 0.0018, 1.57)
    box(floor, amber, s * 1.126, 0.0009, -0.94, 0.049, 0.0018, 1.47)
    for (const k of [0, 1, 2])
      box(floor, white, s * 0.155, 0.00085, 0.77 + k * 0.24, 0.335, 0.0017, 0.051).rotation.y = -s * 0.42
  }
  box(floor, cap, 0, -0.004, track, 4.89, 0.008, 0.13)
  return site
}

export function shipment() {
  const g = new Group(),
    w = load.width,
    d = load.depth,
    h = load.height
  const paper = paint(0xb9976f, 24),
    pine = paint(0xcba77b, 35),
    strap = paint(0x244445),
    board = paint(0xd4bd97, 26)
  for (const s of [-1, 0, 1]) {
    box(g, pine, s * 0.35, 0.011, 0, 0.15, 0.022, d - 0.008)
    for (const j of [-1, 0, 1]) box(g, pine, s * 0.35, 0.065, j * 0.573, 0.14, 0.086, 0.146)
  }
  box(g, pine, 0, 0.124, 0, w - 0.008, 0.032, d - 0.008)
  box(g, paper, 0, (h + 0.136) / 2, 0, w - 0.008, h - 0.472, d - 0.008, 0.008)
  for (const s of [-1, 1]) {
    box(g, board, 0, s === 1 ? h - 0.086 : 0.222, 0, w - 0.008, 0.164, d - 0.008, 0.004)
    for (const t of [-1, 1]) {
      box(g, board, s * (w / 2 - 0.036), (h + 0.136) / 2, t * (d / 2 - 0.003), 0.052, h - 0.62, 0.002)
      box(g, strap, s * (w / 2 - 0.002), (h + 0.104) / 2, t * 0.394, 0.004, h - 0.104, 0.023)
      box(g, strap, t * 0.245, (h + 0.104) / 2, s * (d / 2 - 0.002), 0.023, h - 0.104, 0.004)
    }
    for (const y of [0.106, h - 0.002]) {
      box(g, strap, s * 0.245, y, 0, 0.023, 0.004, d - 0.008)
      box(g, strap, 0, y, s * 0.394, w - 0.008, 0.0035, 0.023)
    }
  }
  box(
    g,
    print(0.33, 0.222, '#f3f1e5', '#202728', ['↑ ↑', 'RACK   01']),
    0,
    1.72,
    d / 2 - 0.0025,
    0.33,
    0.222,
    0.003,
  )
  box(
    g,
    print(0.255, 0.11, '#f3f1e5', '#202728', [load.height * 1000 + ' mm']),
    0,
    1.497,
    d / 2 - 0.0025,
    0.255,
    0.11,
    0.003,
  )
  return g
}

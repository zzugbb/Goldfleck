import {
  BoxGeometry,
  CylinderGeometry,
  CanvasTexture,
  Group,
  Mesh,
  MeshStandardMaterial,
  SRGBColorSpace,
} from 'three'
import { load } from './layout.ts'

// One bound package including its skid. Marks are drawn locally, not a brand label.
function lidFinish() {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 512
  const ctx = canvas.getContext('2d')!
  const image = ctx.createImageData(512, 512)
  for (let y = 0; y < 512; y++) {
    for (let x = 0; x < 512; x++) {
      const wave = y + 3 * Math.sin(x * 0.013 + y * 0.072) + 1.6 * Math.sin(x * 0.021)
      const c = 194 + 8 * Math.sin(wave * 1.5) + 7 * Math.sin(wave * 0.59) + 3 * Math.sin(x * 7 + y)
      const i = (512 * y + x) * 4
      image.data[i] = c
      image.data[i + 1] = c - 44
      image.data[i + 2] = c - 96
      image.data[i + 3] = 255
    }
  }
  ctx.putImageData(image, 0, 0)
  const map = new CanvasTexture(canvas)
  map.colorSpace = SRGBColorSpace
  return map
}

function label() {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 1024
  const c = canvas.getContext('2d')!
  c.fillStyle = '#be874c'
  c.fillRect(0, 0, 512, 1024)
  for (let i = 0; i < 2400; i++) {
    c.fillStyle = i % 2 ? '#f3cb9812' : '#6c3b160e'
    c.fillRect(0, (i * 513.45) % 1024, 350 + 180 * Math.sin(i), 1)
  }
  c.fillStyle = '#372d22'
  c.font = 'bold 55px sans-serif'
  c.fillText('↑ ↑', 207, 103)
  c.font = 'bold 34px monospace'
  c.fillText('RACK 01', 180, 810)
  c.fillStyle = '#f8f4e9'
  c.fillRect(179, 265, 150, 170)
  c.fillStyle = '#292c29'
  c.font = 'bold 22px monospace'
  c.fillText('DC / 02', 193, 300)
  for (let i = 0; i < 41; i++) c.fillRect(193 + i * 3, 320, 1 + (i % 2), 55)
  for (let i = 0; i < 4; i++) c.fillRect(193, 387 + i * 9, 85 + 22 * Math.cos(i), 3)
  const map = new CanvasTexture(canvas)
  map.colorSpace = SRGBColorSpace
  return map
}

export function makeCargo(map: CanvasTexture | null = label()) {
  const group = new Group()
  const w = load.width,
    h = load.height,
    d = load.depth
  const paper = new MeshStandardMaterial({ map, roughness: 0.86 })
  const timber = new MeshStandardMaterial({ color: '#cc9f67' })
  const ply = new MeshStandardMaterial({ map: map ? lidFinish() : null, roughness: 0.73 })
  const metal = new MeshStandardMaterial({ color: '#acb4af', metalness: 0.7, roughness: 0.4 })
  const edge = new MeshStandardMaterial({ color: '#9d713f', roughness: 0.8 })
  const strap = new MeshStandardMaterial({ color: '#223334', roughness: 0.43 })
  function box(
    x: number,
    y: number,
    z: number,
    a: number,
    b: number,
    l: number,
    material: MeshStandardMaterial,
  ) {
    const mesh = new Mesh(new BoxGeometry(a / 1000, b / 1000, l / 1000), material)
    mesh.position.set(x / 1000, y / 1000, z / 1000)
    group.add(mesh)
  }
  box(0, (h + 134) / 2, 0, w - 12, h - 150, d - 12, paper)
  for (const x of [-444, 0, 444]) {
    box(x, 11, 0, 150, 22, d, timber)
    for (const z of [-612, 0, 612]) box(x, 70, z, 150, 96, 156, timber)
  }
  box(0, 130, 0, w, 24, d - 12, timber)
  box(0, h - 6, 0, w, 4, d - 12, ply)
  // Retain the measured top of the bands as the maximum packed height.
  for (const side of [-1, 1]) {
    for (const z of [-642, -210, 210, 642]) {
      const fastener = new Mesh(new CylinderGeometry(0.006, 0.006, 0.0018, 12), metal)
      fastener.position.set(side * 0.494, (h - 3.1) / 1000, z / 1000)
      group.add(fastener)
    }
  }
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      box(sx * (w / 2 - 3), (h + 134) / 2, sz * (d / 2 - 28), 6, h - 150, 56, edge)
      box(sx * (w / 2 - 31), (h + 134) / 2, sz * (d / 2 - 3), 50, h - 150, 6, edge)
    }
  for (const x of [-335, 335]) {
    for (const s of [-1, 1]) box(x, (h + 114) / 2, s * (d / 2 - 3), 31, h - 122, 6, strap)
    box(x, h - 2, 0, 31, 4, d, strap)
    for (const s of [-1, 1]) {
      for (const dx of [-20, 20]) box(x + dx, h - 2.5, s * (d / 2 - 39), 9, 3, 78, edge)
      for (const dx of [-20, 20]) box(x + dx, h - 38, s * (d / 2 - 3), 9, 68, 6, edge)
    }
    box(x, 116, 0, 31, 4, d, strap)
  }
  return group
}

// A short piece of the landing floor carries the skid beyond the 290 mm
// outer edge of the sill. Like the package, it belongs to the page only.
export function makeLanding() {
  const group = new Group()
  const concrete = new MeshStandardMaterial({ color: '#a9aaa3', roughness: 0.92 })
  const lip = new MeshStandardMaterial({ color: '#717b7e', metalness: 0.6, roughness: 0.38 })
  for (const [z, depth, material] of [
    [0.302, 0.024, lip],
    [0.537, 0.446, concrete],
  ] as const) {
    const floor = new Mesh(new BoxGeometry(1.8, 0.144, depth), material)
    floor.position.set(0, -0.072, z)
    group.add(floor)
  }
  return group
}

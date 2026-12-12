import { BoxGeometry, CanvasTexture, Group, Mesh, MeshStandardMaterial, SRGBColorSpace } from 'three'
import { load } from './layout.ts'

// One bound package including its skid. Marks are drawn locally, not a brand label.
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
  box(0, h - 6, 0, w, 4, d - 12, timber)
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      box(sx * (w / 2 - 3), (h + 134) / 2, sz * (d / 2 - 28), 6, h - 150, 56, edge)
      box(sx * (w / 2 - 31), (h + 134) / 2, sz * (d / 2 - 3), 50, h - 150, 6, edge)
    }
  for (const x of [-335, 335]) {
    for (const s of [-1, 1]) box(x, (h + 114) / 2, s * (d / 2 - 3), 31, h - 122, 6, strap)
    box(x, h - 2, 0, 31, 4, d, strap)
    box(x, 116, 0, 31, 4, d, strap)
  }
  return group
}

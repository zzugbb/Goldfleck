import {
  BoxGeometry,
  CanvasTexture,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  Path,
  RepeatWrapping,
  Shape,
  SRGBColorSpace,
  Vector2,
  Vector3,
} from 'three'
import { facade, size } from './layout.ts'

function concrete() {
  const tile = document.createElement('canvas')
  tile.width = tile.height = 512
  const ctx = tile.getContext('2d')!
  let seed = 430
  function noise() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const pixels = ctx.createImageData(512, 512)
  for (let i = 0; i < pixels.data.length; i += 4) {
    const value = 226 + noise() * 23
    pixels.data.set([value, value, value, 255], i)
  }
  ctx.putImageData(pixels, 0, 0)
  for (let i = 0; i < 2600; i++) {
    const r = noise() ** 4 * 2.3 + 0.3
    ctx.fillStyle = 'rgba(93,83,65,' + noise() * 0.34 + ')'
    ctx.beginPath()
    ctx.ellipse(noise() * 512, noise() * 512, r, r * 0.8, noise() * 3, 0, 2 * Math.PI)
    ctx.fill()
  }
  const texture = new CanvasTexture(tile)
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.colorSpace = SRGBColorSpace
  return new MeshStandardMaterial({
    color: 0xede9df,
    map: texture,
    roughness: 0.91,
    bumpMap: texture,
    bumpScale: 0.0008,
  })
}

const cast = concrete()
const line = new MeshStandardMaterial({ color: 0x747971 })
const cap = new MeshStandardMaterial({ color: 0x9da5a3, metalness: 0.48, roughness: 0.38 })
const [w, h] = size.opening
function rectangle(width: number, height: number, x = 0) {
  return [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([sx, sy]) => new Vector2(x + (sx * width) / 2, (sy * height) / 2))
}
export function wall(openings?: number[]) {
  const g = new Group()
  const width = openings ? facade.width : 922,
    height = openings ? 1480 : 590
  const profile = new Shape(rectangle(width, height))
  for (const x of openings ?? [0]) profile.holes.push(new Path(rectangle(w, h, x)))
  const geo = new ExtrudeGeometry(profile, { depth: size.wall, bevelEnabled: false })
  const { position, normal, uv } = geo.attributes
  for (let i = 0; i < position.count; i++)
    uv.setXY(
      i,
      (Math.abs(normal.getX(i)) > 0.5 ? position.getZ(i) : position.getX(i)) / 420,
      (Math.abs(normal.getY(i)) > 0.5 ? position.getZ(i) : position.getY(i)) / 420,
    )
  const slab = new Mesh(geo, cast)
  slab.position.z = -size.wall
  g.add(slab)
  function bar(m: MeshStandardMaterial, x: number, y: number, z: number, a: number, b: number, c: number) {
    const obj = new Mesh(new BoxGeometry(a, b, c), m)
    obj.position.set(x, y, z)
    g.add(obj)
  }
  if (openings) {
    // Common panel joints on both storeys, clear of all four openings.
    for (const x of [-2450, -1350, -50, 1150, 2220]) bar(line, x, 0, 1, 7, height, 3)
    for (const s of [-1, 1]) {
      bar(line, 0, s * 514, 1, width, 8, 3)
      bar(cap, 0, (s * height) / 2, -96, width + 12, 28, 262)
    }
    bar(cap, 0, 565, 22, width, 22, 56)
  } else {
    for (const y of [-226, 226]) bar(line, 0, y, 0.15, width, 3, 0.5)
  }
  g.scale.setScalar(0.001)
  return g
}

// The section is clipped through the centre of the actual opening.
// Fill just the concrete cut faces so the void remains open.
export function sectionCaps() {
  const g = new Group()
  const material = new MeshStandardMaterial({ color: 0xc2b8a4, roughness: 0.9 })
  const height = (590 - h) / 2
  for (const s of [-1, 1]) {
    const part = new Mesh(new BoxGeometry(1, height, size.wall), material)
    part.position.copy(new Vector3(-0.5, (s * (height + h)) / 2, -size.wall / 2))
    g.add(part)
  }
  g.scale.setScalar(0.001)
  return g
}

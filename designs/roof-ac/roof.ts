import {
  BoxGeometry,
  CanvasTexture,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  RepeatWrapping,
  SRGBColorSpace,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

function concrete() {
  const tile = document.createElement('canvas')
  tile.width = tile.height = 512
  const ctx = tile.getContext('2d')!
  const data = ctx.createImageData(512, 512)
  let seed = 34923
  function random() {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  for (let i = 0; i < data.data.length; i += 4) {
    const n = 219 + random() * 32 - (random() > 0.98 ? random() * 60 : 0)
    data.data.set([n, n, n, 255], i)
  }
  ctx.putImageData(data, 0, 0)
  const map = new CanvasTexture(tile)
  map.colorSpace = SRGBColorSpace
  map.wrapS = map.wrapT = RepeatWrapping
  map.repeat.set(1.5, 1)
  return map
}
export function roof() {
  const g = new Group(),
    map = concrete()
  const topping = new MeshStandardMaterial({ color: 0xd5d1c7, map, roughness: 0.95 })
  const seam = new MeshStandardMaterial({ color: 0x777972 })
  const trim = new MeshStandardMaterial({ color: 0x737f81, metalness: 0.55, roughness: 0.42 })
  function slab(
    m: MeshStandardMaterial,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    r = 0,
  ) {
    const o = new Mesh(r ? new RoundedBoxGeometry(w, h, d, 2, r) : new BoxGeometry(w, h, d), m)
    o.position.set(x, y, z)
    if (y > 0) o.name = 'Parapet'
    g.add(o)
  }
  slab(seam, 0.18, -0.075, 0, 3.76, 0.093, 1.69, 0.007)
  for (let i = 0; i < 4; i++)
    for (const k of [-1, 1]) {
      slab(topping, 0.18 + (i - 1.5) * 0.94, -0.015, k * 0.423, 0.937, 0.03, 0.844, 0.002)
    }
  slab(topping, 0.18, 0.105, -0.785, 3.76, 0.22, 0.122, 0.003)
  slab(trim, 0.18, 0.216, -0.785, 3.776, 0.016, 0.147, 0.004)
  slab(seam, 0.18, 0.038, -0.72, 3.76, 0.08, 0.011)
  slab(trim, 0.18, 0.08, -0.717, 3.76, 0.015, 0.014, 0.002)
  for (const x of [-0.76, 0.18, 1.12]) {
    slab(trim, x, 0.225, -0.785, 0.017, 0.004, 0.149)
    slab(trim, x, 0.211, -0.713, 0.017, 0.029, 0.005)
  }
  return g
}
export function numberPlate(index: number) {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 144
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#263840'
  ctx.fillRect(0, 0, 512, 144)
  ctx.fillStyle = '#f17037'
  ctx.fillRect(0, 0, 24, 144)
  ctx.fillStyle = '#fcfcf7'
  ctx.font = 'bold 90px Arial'
  ctx.fillText('AC  /  0' + (index + 1), 69, 105)
  const map = new CanvasTexture(canvas)
  map.colorSpace = SRGBColorSpace
  const plate = new Mesh(new PlaneGeometry(0.148, 0.0416), new MeshStandardMaterial({ map }))
  plate.position.set(0.269, 0.813, 0.146)
  return plate
}

export function contact() {
  const g = new Group(),
    canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const ctx = canvas.getContext('2d')!
  const radial = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  radial.addColorStop(0, '#0006')
  radial.addColorStop(0.5, '#0003')
  radial.addColorStop(1, '#0000')
  ctx.fillStyle = radial
  ctx.fillRect(0, 0, 128, 128)
  const material = new MeshBasicMaterial({
    map: new CanvasTexture(canvas),
    transparent: true,
    depthWrite: false,
  })
  for (const x of [-0.25, 0.25]) {
    const m = new Mesh(new PlaneGeometry(0.23, 0.76), material)
    m.rotation.x = -Math.PI / 2
    m.position.set(x, 0.0004, 0)
    g.add(m)
  }
  return g
}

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
import { mount, roofFinish } from './layout.ts'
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
    if (m === topping) {
      // Keep the same grain scale across different panel widths.
      const { uv, position, normal } = o.geometry.attributes
      for (let i = 0; i < uv.count; i++) {
        const side = Math.abs(normal.getX(i)) > 0.5
        const flat = Math.abs(normal.getY(i)) > 0.5
        uv.setXY(i,
          (side ? position.getZ(i) + z : position.getX(i) + x) / 0.55,
          (flat ? position.getZ(i) + z : position.getY(i) + y) / 0.55,
        )
      }
    }
    o.position.set(x, y, z)
    if (y > 0) o.name = 'Parapet'
    g.add(o)
  }
  slab(seam, 0.18, -0.075, 0, 3.76, 0.093, 1.69, 0.007)
  const { x, z, joint, bevel } = roofFinish
  for (let i = 1; i < x.length; i++)
    for (let j = 1; j < z.length; j++)
      slab(
        topping,
        (x[i] + x[i - 1]) / 2000, -0.015, (z[j] + z[j - 1]) / 2000,
        (x[i] - x[i - 1] - joint) / 1000, 0.03, (z[j] - z[j - 1] - joint) / 1000,
        bevel / 1000,
      )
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
  for (const sign of [-1, 1]) {
    const m = new Mesh(new PlaneGeometry(0.23, 0.76), material)
    m.rotation.x = -Math.PI / 2
    m.position.set(sign * mount.halfPitch / 1000, 0.0004, 0)
    g.add(m)
  }
  return g
}

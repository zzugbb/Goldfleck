import {
  BoxGeometry,
  BufferGeometry,
  ExtrudeGeometry,
  Shape,
  Object3D,
  CanvasTexture,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  SRGBColorSpace,
  TorusGeometry,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { rig, curb, setback, surround } from './layout.ts'

function paving() {
  const tile = document.createElement('canvas')
  tile.width = tile.height = 1024
  const ctx = tile.getContext('2d')!
  ctx.fillStyle = '#b5b2a9'
  ctx.fillRect(0, 0, 1024, 1024)
  ctx.strokeStyle = '#928f86'
  for (let i = 0; i <= 1024; i += 128) {
    ctx.strokeRect(i, 0, 128, 1024)
    ctx.strokeRect(0, i, 1024, 128)
  }
  const pixels = ctx.getImageData(0, 0, 1024, 1024)
  let seed = 17
  for (let i = 0; i < pixels.data.length; i += 4) {
    seed = (seed * 16807) % 2147483647
    for (let j = 0; j < 3; j++) pixels.data[i + j] += (seed % 25) - 12
  }
  ctx.putImageData(pixels, 0, 0)
  const texture = new CanvasTexture(tile)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

export function yard(single: Object3D, pavement: CanvasTexture | null = paving()) {
  const group = new Group()
  const iron = new MeshStandardMaterial({ color: 0x434745, metalness: 0.54, roughness: 0.72 })
  const rim = new MeshStandardMaterial({ color: 0x636560, metalness: 0.52, roughness: 0.6 })
  const concrete = new MeshStandardMaterial({ color: 0xddd8ca })
  const yellow = new MeshStandardMaterial({ color: 0xf5bd48 })
  const tape = new MeshStandardMaterial({ color: 0xd42b20 })
  const white = new MeshStandardMaterial({ color: 0xfff8e5 })
  function put(
    parent: Group,
    geometry: BufferGeometry,
    mat: MeshStandardMaterial,
    x: number,
    y: number,
    z: number,
  ) {
    const obj = new Mesh(geometry, mat)
    obj.position.set(x, y, z)
    obj.receiveShadow = true
    obj.castShadow = mat === concrete
    parent.add(obj)
    return obj
  }
  put(
    group,
    new RoundedBoxGeometry(6, 0.12, 6, 2, 0.012),
    new MeshStandardMaterial({ map: pavement }),
    0,
    -0.06,
    0,
  )
  for (let i = 0; i < 6; i++) {
    const stone = put(
      group,
      new RoundedBoxGeometry(0.998, 0.14, 0.24, 2, 0.012),
      concrete,
      i - 2.5,
      0.07,
      curb / 1000 + 0.12,
    )
    stone.name = 'CURB_' + i
    put(group, new BoxGeometry(0.68, 0.002, 0.054), yellow, i - 2.5, 0.001, 2.58)
  }
  put(group, new CylinderGeometry(0.47, 0.47, 0.006, 96), iron, 0, 0.003, 0)
  for (const r of [0.446, 0.392, 0.36, 0.11]) {
    put(group, new TorusGeometry(r, 0.008, 8, 96), rim, 0, 0.006, 0).rotation.x = Math.PI / 2
  }
  const tread = new BoxGeometry(0.023, 0.005, 0.042)
  for (let i = -4; i <= 4; i++)
    for (let j = -4; j <= 4; j++) {
      if (Math.hypot(i, j) < 2 || Math.hypot(i, j) > 4.8) continue
      put(group, tread, rim, i * 0.069, 0.008, j * 0.069).rotation.y = (i + j) % 2 ? -0.7 : 0.7
    }
  // A return length runs on the inside face of each pair of posts. Keep the
  // loops hollow, including at the two square ends where the webbing turns.
  const gap = setback / 1000
  function loop(half: number, r: number) {
    const w = half - r,
      d = gap / 2 + w
    const shape = new Shape()
    shape.absarc(w, d, r, 0, Math.PI / 2, false)
    shape.absarc(-w, d, r, Math.PI / 2, Math.PI, false)
    shape.absarc(-w, -d, r, Math.PI, 1.5 * Math.PI, false)
    shape.absarc(w, -d, r, 1.5 * Math.PI, 2 * Math.PI, false)
    shape.closePath()
    return shape
  }
  const profile = loop(0.0177, 0.0037)
  profile.holes.push(loop(0.0162, 0.0022))
  const strap = new ExtrudeGeometry(profile, { depth: 0.054, bevelEnabled: false, curveSegments: 5 })
  strap.translate(0, 0, -0.027).rotateX(Math.PI / 2)
  const strapPair = new Group()
  const clasp = new MeshStandardMaterial({ color: 0x484949, metalness: 0.58, roughness: 0.36 })
  const stripe = new BoxGeometry(0.00024, 0.048, 0.035)
  const stripePoints = stripe.attributes.position
  for (let i = 0; i < stripePoints.count; i++) {
    stripePoints.setZ(i, stripePoints.getZ(i) + stripePoints.getY(i) * 0.43)
  }
  for (const y of [0.416, 0.62]) {
    put(strapPair, strap, tape, 0, y, -gap / 2).castShadow = true
    for (const k of [-1, 1]) {
      for (const z of [-0.077, -0.149, -0.221]) put(strapPair, stripe, white, 0.0178 * k, y, z)
    }
    for (const z of [-0.027, -0.041]) {
      put(strapPair, new RoundedBoxGeometry(0.004, 0.06, 0.004, 1, 0.001), clasp, 0.019, y, z)
    }
    for (const dy of [-0.028, 0.028])
      put(strapPair, new RoundedBoxGeometry(0.004, 0.004, 0.017, 1, 0.001), clasp, 0.019, y + dy, -0.034)
    put(strapPair, new BoxGeometry(0.002, 0.05, 0.011), tape, 0.02, y, -0.034)
  }
  const corners = Array.from({ length: 4 }, (_, i) => {
    const corner = new Group()
    corner.rotation.y = (i * Math.PI) / 2
    const ribbon = strapPair.clone()
    const panel = single.clone()
    panel.visible = true
    corner.add(panel, ribbon)
    group.add(corner)
    const stretch = rig(panel)
    return { ribbon, panel, stretch }
  })
  return {
    group,
    corners,
    update(outer: number) {
      const { width, radius } = surround(outer)
      const r = radius / 1000
      for (const { ribbon, panel, stretch } of corners) {
        ribbon.position.set(r, 0, r)
        panel.position.set(gap / 2, 0, r)
        stretch(width)
      }
    },
  }
}

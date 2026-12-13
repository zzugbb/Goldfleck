import {
  BoxGeometry,
  CanvasTexture,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  SRGBColorSpace,
  TorusGeometry,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { curb, setback, surround } from './layout'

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

export function yard() {
  const group = new Group()
  const iron = new MeshStandardMaterial({ color: 0x434745, metalness: 0.54, roughness: 0.72 })
  const rim = new MeshStandardMaterial({ color: 0x636560, metalness: 0.52, roughness: 0.6 })
  const concrete = new MeshStandardMaterial({ color: 0xddd8ca })
  const yellow = new MeshStandardMaterial({ color: 0xf5bd48 })
  const tape = new MeshStandardMaterial({ color: 0xd42b20 })
  const white = new MeshStandardMaterial({ color: 0xfff8e5 })
  function put(
    parent: Group,
    geometry: BoxGeometry | CylinderGeometry | TorusGeometry | RoundedBoxGeometry,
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
    new MeshStandardMaterial({ map: paving() }),
    0,
    -0.06,
    0,
  )
  for (let i = 0; i < 6; i++) {
    put(
      group,
      new RoundedBoxGeometry(0.998, 0.14, 0.24, 2, 0.012),
      concrete,
      i - 2.5,
      0.07,
      curb / 1000 + 0.12,
    )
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
  // The straps wrap around the two end posts at each corner.
  const corners = Array.from({ length: 4 }, (_, i) => {
    const corner = new Group()
    corner.rotation.y = (i * Math.PI) / 2
    group.add(corner)
    const ribbon = new Group()
    corner.add(ribbon)
    const gap = setback / 1000
    for (const y of [0.416, 0.62]) {
      put(ribbon, new RoundedBoxGeometry(0.037, 0.054, gap + 0.037, 1, 0.003), tape, 0, y, -gap / 2)
      for (const z of [-0.065, -0.14, -0.215])
        put(ribbon, new BoxGeometry(0.038, 0.052, 0.038), white, 0, y, z)
    }
    return ribbon
  })
  return {
    group,
    arrange(outer: number) {
      const r = surround(outer).radius / 1000
      for (const ribbon of corners) ribbon.position.set(r, 0, r)
    },
  }
}

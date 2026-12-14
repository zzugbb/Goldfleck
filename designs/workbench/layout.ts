import { Box3, Mesh, Raycaster, Vector3, type Object3D } from 'three'
// Millimetres in bench coordinates. The front of the worktop is +Z.
export const top = { width: 1500, depth: 1000, height: 920, thickness: 40 }
export const cabinet = { x: 394, front: 474, pull: 22, centres: [734, 574, 414], stroke: 508 }
export const bin = { xs: [-494, -342, -190], base: 1160, front: -240, pitch: 38 }
export const chassis = {
  x: -282,
  width: 440,
  depth: 640,
  z: 70,
  base: top.height + 3,
  height: 88,
  slide: 22,
  lift: 260,
  shift: 60,
}
export const lamp = { y: 1690, z: -40, limit: 35 }
export const cartX = -65
export const face = top.depth / 2
export const mm = (v: number) => v / 1000
export const rad = (v: number) => (v * Math.PI) / 180
export function coverMotion(shift: number, requested: number) {
  const back = chassis.z + shift - chassis.depth / 2
  const gap = back - chassis.slide - bin.front
  const limit = bin.base - chassis.base - chassis.height
  const slide = Math.min(requested, chassis.slide)
  const lift = Math.min(Math.max(0, requested - slide), gap <= 0 ? limit : chassis.lift)
  return {
    slide,
    lift,
    latch: -rad(62) * Math.min(1, slide / 12),
    gap,
    limit,
    blocked: gap <= 0 && lift === limit,
    remaining: face - (back + chassis.depth),
  }
}
export function docking(gap: number, postZ: number, request: number) {
  const centre = face + 350 + gap
  const limit = centre + postZ - cabinet.front - cabinet.pull
  const travel = Math.min(request, Math.floor(limit + 1e-5))
  return { centre, limit, travel, blocked: request > travel, space: limit - travel }
}

// Post names repeat on this asset. Only the tube aligned with the handle can stop it.
export function cartProfile(asset: Object3D) {
  asset.updateMatrixWorld(true)
  const posts: { x: number; z: number }[] = []
  asset.traverse((n) => {
    if (!(n instanceof Mesh) || !n.name.startsWith('Bottom_tube_stopper')) return
    const box = new Box3().setFromObject(n, true)
    const x = cartX + 500 * (box.min.x + box.max.x)
    if (Math.abs(x - cabinet.x) < 211) posts.push({ x, z: box.min.z * 1000 })
  })
  const post = posts.sort((a, b) => a.z - b.z)[0]
  const hit = new Raycaster(new Vector3(0, 2, 0), new Vector3(0, -1, 0)).intersectObject(asset)[0]
  return { postX: post.x, postZ: post.z, rise: top.height - Math.round(hit.point.y * 1000) }
}

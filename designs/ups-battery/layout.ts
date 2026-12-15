import type { Mesh, Object3D } from 'three'
// Millimetres, measured from the centre of the footprint. +Z faces the aisle.
export const pitch = 150,
  levels = 10,
  width = 600,
  depth = 850,
  height = 2050
export const base = (i: number) => 155 + i * pitch
export const slot = (i: number) => String(i + 1).padStart(2, '0')
export const pivot = [-288, 398] as const
export const travel = 240,
  grip = 345,
  aisle = 1480,
  rowCount = 8
export const angle = (degrees: number) => (-degrees * Math.PI) / 180
// Sample the real door profile once, including the radiused corners and latch.
// All door meshes are direct children of the hinge and use metre coordinates.

export function doorProfile(door: Object3D) {
  const profile = new Float64Array(91)
  for (const child of door.children) {
    if (!('geometry' in child)) continue
    const positions = (child as Mesh).geometry.getAttribute('position')
    for (let i = 0; i < positions.count; i++) {
      const x = (positions.getX(i) + child.position.x) * 1000
      const z = (positions.getZ(i) + child.position.z) * 1000
      // The upper-right quarter of the convex hull is the only possible contact.
      if (x < 530 || z < -8) continue
      for (let a = 0; a <= 90; a++) {
        const projection = pivot[1] - x * Math.sin(angle(a)) + z * Math.cos(angle(a))
        profile[a] = Math.max(profile[a], projection)
      }
    }
  }
  return profile
}
export function remaining(profile: Float64Array, position: number) {
  const { degrees, slide } = pose(position)
  const front = Math.max(depth / 2, grip + slide, profile[degrees])
  return depth / 2 + aisle - front
}
export function pose(value: number) {
  return { degrees: Math.min(value, 90), slide: Math.max(0, value - 90) }
}

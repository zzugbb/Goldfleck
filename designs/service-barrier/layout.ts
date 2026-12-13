import type { Object3D } from 'three'

// Dimensions in mm. All centres are measured from the midpoint on the floor.
export const bays = 5
export const link = 820
export const lower = 180
export const wheelRadius = 30
export const foot = 460
export const curb = 2700
export const endInset = 40
export const offset = 41

export function travel(width: number) {
  const post = width / 2 - endInset
  const pitch = ((post - offset) * 2) / bays
  const rise = Math.sqrt(link ** 2 - pitch ** 2)
  return { post, pitch, rise, angle: Math.atan2(rise, pitch) }
}

// Capture references once. GLTFLoader may rename the shared mesh primitives.
export function rig(root: Object3D) {
  const nodes = new Map(root.children.map((node) => [node.name, node]))
  // Reused GLB nodes can acquire numeric suffixes during import.
  const wheels = [-1, 1].map((side) => {
    const rims: Object3D[] = []
    nodes.get(side === -1 ? 'BASE_L' : 'BASE_R')!.traverse((node) => {
      if (/^WHEEL(?:_\d+)?$/.test(node.name)) rims.push(node)
    })
    return { side, rims }
  })
  function place(name: string, x: number, y: number, z = 0, rotation = 0) {
    const part = nodes.get(name)
    if (!part) throw new Error('缺少围挡构件 ' + name)
    part.position.set(x / 1000, y / 1000, z / 1000)
    part.rotation.set(0, name === 'POST_R' || name === 'SLIDE_R' ? Math.PI : 0, rotation)
  }
  return (width: number) => {
    const { post, pitch, rise, angle } = travel(width)
    for (const { side, rims } of wheels) {
      // Signed longitudinal travel from the exported, fully extended pose.
      const roll = (side * (3000 - width)) / (2 * wheelRadius)
      for (const rim of rims) rim.rotation.z = roll
      const suffix = side === -1 ? '_L' : '_R'
      place('POST' + suffix, side * post, 0)
      place('BASE' + suffix, side * post, 0)
      place('SLIDE' + suffix, side * post, lower + rise)
    }
    for (let i = 0; i < bays; i++) {
      const x = (i - (bays - 1) / 2) * pitch
      const y = lower + rise / 2
      place('UP_' + i, x, y, 3.5, angle)
      place('DOWN_' + i, x, y, -3.5, -angle)
      place('HUB_' + i, x, y)
    }
    for (let i = 0; i <= bays; i++) {
      const x = (i - bays / 2) * pitch
      place('LOW_' + i, x, lower)
      place('HIGH_' + i, x, lower + rise)
    }
  }
}

// Each side runs to one corner and stops short at the other so that perpendicular
// feet clear one another by 10 mm. Only the two straps bridge the setback.
export const setback = foot / 2 + endInset + 10
export function surround(outer: number) {
  const radius = (outer - foot) / 2
  return { radius, width: radius * 2 - setback + 2 * endInset, clear: curb - outer / 2 }
}

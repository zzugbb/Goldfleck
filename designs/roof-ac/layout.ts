// Model coordinates in mm. The feet sit on Y=0 in the standalone unit.
export const body = { width: 800, depth: 285, height: 714, fanX: -97.5, fanY: 365 }
export const mount = { height: 200, halfPitch: 250, halfDepth: 157, baseWidth: 100 }
export const pipes = [
  { id: 'LIQUID', y: 164.5, diameter: 6.35, radius: 17, x: 778, bend: 85 },
  { id: 'GAS', y: 99.5, diameter: 9.52, radius: 21, x: 654, bend: 78 },
] as const
export const skirt = 19
export const portZ = 28
// Second intake rib, intersecting the straight drop below the liquid bend.
export const measurementY = mount.height + 39 + 21.7
export const reach = Math.max(...pipes.map((p) => p.x + p.radius)) - body.width / 2
const bootReach = Math.max(...pipes.map((p) => p.x + p.radius + skirt))
const baseReach = mount.halfPitch + mount.baseWidth / 2
export const limits = { min: 315, max: 960, initial: 760, service: 350 }
export function spacing(gap: number) {
  const offset = (body.width + gap) / 2
  const free = gap - reach
  const baseFree = 2 * offset - bootReach - baseReach
  return { left: -offset, right: offset, free, baseFree, margin: free - limits.service }
}

// Edges and interior joints of the roof finish, in mm. Both runners and
// all three boots stay on the level face of a panel as the units move.
export const roofFinish = {
  x: [-1700, -720, 720, 2060],
  z: [-845, -360, 360, 845],
  joint: 3,
  bevel: 2,
}

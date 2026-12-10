import d from './dimensions.json' with { type: 'json' }

export type Pattern = keyof typeof d.patterns
export type Direction = 'across' | 'along'
export const radius = d.roller.diameter / 2
export const tread = d.roller.width
export const travel = { across: [-.32,.32], along: [-.425,-.075] } as const
export const probe = (pattern: Pattern) => d.patterns[pattern].probeX
const probeZ = (pattern: Pattern) => pattern === 'longitudinal' ? -d.patterns.longitudinal.pitchZ/2 : 0

type Surface = [start: number, end: number, height: number]

export function opening(pattern: Pattern, direction: Direction) {
  const { slotX, slotZ, pitchX } = d.patterns[pattern]
  const [length,width] = direction === 'across' ? [slotZ,slotX] : [slotX,slotZ]
  const halfTread = tread/2
  const halfSlot = width/2
  const pitch = direction === 'across' ? pitchX : pattern === 'longitudinal' ? d.patterns.longitudinal.pitchZ : undefined
  let seat = Math.max(0,halfTread-halfSlot)
  if (seat > 0 && pitch) {
    for (let start = pitch-halfSlot; start < halfTread; start += pitch) {
      seat -= Math.min(width,halfTread-start)
    }
  }
  const sink = seat > 0 ? 0 : radius-Math.sqrt(radius**2-(length/2)**2)
  return { length, width, seat, sink }
}

function supports(pattern: Pattern, direction: Direction, step: number): Surface[] {
  if (direction === 'across') {
    const edge = d.pavement.edge
    const extent = d.pavement.maximum
    const rail = d.channel.width/2
    return [[-extent,-edge,step],[-rail,rail,0],[edge,extent,step]]
  }
  if (opening(pattern, direction).seat > 0) return [[-.4995,-.0005,0]]
  // At Z=0 the full 64 mm tread fits inside the straight 81 mm portion of
  // each 99 mm transverse capsule, so each support interval ends at a slot.
  const { pitchX, slotX, probeX } = d.patterns[pattern]
  let cursor = -.4995
  const intervals: Surface[] = []
  for (let i = -7; i < 7; i++) {
    const center = probeX+i*pitchX
    intervals.push([cursor,center-slotX/2,0])
    cursor = center+slotX/2
  }
  intervals.push([cursor,-.0005,0])
  return intervals
}

/** Highest tangent position of a rigid, flat-tread cylinder above solid tops. */
export function rollerAt(pattern: Pattern, direction: Direction, step: number, percent: number) {
  const [start,end] = travel[direction]
  const s = start + (end-start) * (Math.max(0,Math.min(100,percent))/100)
  const height = supports(pattern,direction,step).reduce((highest,[a,b,level]) => {
    const distance = Math.max(a-s,s-b,0)
    return distance <= radius ? Math.max(highest,level+Math.sqrt(radius**2-distance**2)) : highest
  }, 0)
  return { s, x: direction === 'across' ? probe(pattern) : s, y: height, z: direction === 'across' ? s : probeZ(pattern) }
}

export function comparisonPosition(pattern: Pattern, direction: Direction) {
  const [start,end] = travel[direction]
  return 100 * ((direction === 'across' ? probeZ(pattern) : probe(pattern))-start)/(end-start)
}

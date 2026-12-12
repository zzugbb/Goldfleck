// All planning dimensions are in mm. +Z points out of the car into the lobby.
// Zero is the finished car floor at the inner edge of the car sill.
export const car = { width: 2160, depth: 2480, height: 2750, rail: 70 }
export const door = { width: 1800, height: 2600, thickness: 46, leaf: 475 }
export const load = { width: 1040, depth: 1380, height: 2320 }
export const tracks = [
  { id: 'CAR_FAST', z: 34, start: 0, travel: 900 },
  { id: 'CAR_SLOW', z: 94, start: 450, travel: 450 },
  { id: 'LANDING_SLOW', z: 196, start: 450, travel: 450 },
  { id: 'LANDING_FAST', z: 256, start: 0, travel: 900 },
]
export const inside = tracks[0].z - door.thickness / 2
export const maxInset = car.depth - car.rail - load.depth

// The centred case always extends into the car. The leading car leaf is
// both the innermost and the last to clear the opening, across the full stroke.
export function measure(requested: number, inset: number | null) {
  const gap = inset === null ? null : inset + inside
  const minimum = gap !== null && gap < 0 ? load.width : 0
  const opening = Math.max(minimum, Math.min(requested, door.width))
  return {
    opening,
    gap,
    blocked: requested < minimum,
    touching: minimum > 0 && opening === minimum,
    lateral: (opening - load.width) / 2,
    headroom: door.height - load.height,
    rear: inset === null ? null : maxInset - inset,
  }
}

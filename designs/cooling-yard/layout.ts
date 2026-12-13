// Metres. Origin is the centre of the paved yard, +Z towards the road.
export const yard = { width: 10.5, depth: 14.1 }
export const gate = { x: -1.8, width: 6.8, start: yard.depth / 2, end: 8.45, drop: 0.028 }
export const road = { z: 11.35, depth: 5.8 }
export const bay = { x: -2.55, z: 0.35, width: 3.2, depth: 5.8 }
export const pad = { x: 2.2, width: 3.9, depth: 2.9, height: 0.18 }
export const stations = [3.25, -3.9] as const
export const lateral = pad.x - bay.x
export const reverseDistance = road.z - bay.z
export const westGap = bay.x - pad.width / 2 - (gate.x - gate.width / 2)
export const eastGap = gate.x + gate.width / 2 - (bay.x + pad.width / 2)
export type Station = 0 | 1
export type Vehicle = { width: number; length: number }
export function level(z: number) {
  return -gate.drop * Math.min(1, Math.max(0, (z - gate.start) / (gate.end - gate.start)))
}
export function parking(z: number, vehicle: Vehicle) {
  return {
    side: (bay.width - vehicle.width) / 2,
    front: bay.z + bay.depth / 2 - z - vehicle.length / 2,
    rear: z - vehicle.length / 2 - (bay.z - bay.depth / 2),
  }
}
// Check two straight translation legs against the parked vehicle expanded by
// half the footprint. A single straight chord between start and finish would
// miss the different first contacts at stations 01 and 02.
export function route(which: Station, vehicle: Vehicle, occupied: boolean) {
  const z = stations[which]
  const total = lateral + road.z - z
  const dz = (pad.depth + vehicle.length) / 2
  const contact =
    Math.abs(z - bay.z) <= dz ? lateral - (pad.width + vehicle.width) / 2 : lateral + bay.z - dz - z
  const limit = occupied ? contact : total
  function point(distance: number) {
    const d = Math.min(Math.max(0, distance), limit)
    return { x: pad.x - Math.min(lateral, d), z: z + Math.max(0, d - lateral), d }
  }
  return { total, limit, point }
}

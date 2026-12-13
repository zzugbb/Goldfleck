// Metres. Origin is the centre of the paved yard, +Z towards the road.
export const yard = { width: 10.5, depth: 14.1 }
export const gate = { x: -1.8, width: 6.8, start: yard.depth / 2, end: 8.45, drop: 0.028 }
export const road = { z: 11.35, depth: 5.8 }
export const bay = { x: -2.55, z: 0.35, width: 3.2, depth: 5.8 }
export const pad = { x: 2.2, width: 3.9, depth: 2.9, height: 0.18 }
export const stations = [3.25, -3.9] as const
export const lateral = pad.x - bay.x
export const reverseDistance = road.z - bay.z
export const { west: westGap, east: eastGap } = gateGaps(pad.width)
export type Station = 0 | 1
export type Vehicle = { width: number; length: number }
export function level(z: number) {
  return -gate.drop * Math.min(1, Math.max(0, (z - gate.start) / (gate.end - gate.start)))
}
export function gateGaps(width: number) {
  return {
    west: bay.x - width / 2 - (gate.x - gate.width / 2),
    east: gate.x + gate.width / 2 - (bay.x + width / 2),
  }
}

// A rolling tyre touches the highest support offered by the two flats, the
// incline, or a grade break. At a break the contact need not be below the axle.
function wheelHeight(z: number, r: number) {
  const slope = gate.drop / (gate.end - gate.start)
  const ramp = Math.min(gate.end, Math.max(gate.start, z - (r * slope) / Math.hypot(1, slope)))
  let highest = level(z) + r
  for (const contact of [ramp, gate.start, gate.end]) {
    const dz = contact - z
    if (Math.abs(dz) < r) highest = Math.max(highest, level(contact) + Math.sqrt(r * r - dz * dz))
  }
  return highest
}
export function vanPose(distance: number, front: number, wheelbase: number, radius: number) {
  const z = road.z - distance
  // Rotate around the axle-height origin. Solve the horizontal projection
  // again after pitching to keep both axle centres on their support curves.
  let pitch = 0
  for (let i = 0; i < 3; i++) {
    const a = wheelHeight(z + front * Math.cos(pitch), radius)
    const b = wheelHeight(z - (wheelbase - front) * Math.cos(pitch), radius)
    pitch = Math.asin((b - a) / wheelbase)
  }
  const y = wheelHeight(z + front * Math.cos(pitch), radius) + front * Math.sin(pitch)
  return { z, y, pitch, roll: -distance / radius - pitch }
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
  const end = point(limit)
  const side = limit < lateral
  const touch = occupied
    ? {
        x: side ? bay.x + vehicle.width / 2 : bay.x,
        z: side
          ? (Math.max(end.z - pad.depth / 2, bay.z - vehicle.length / 2) +
              Math.min(end.z + pad.depth / 2, bay.z + vehicle.length / 2)) /
            2
          : bay.z - vehicle.length / 2,
      }
    : null
  return { total, limit, point, touch }
}

import profile from './profile.json' with { type: 'json' }

export type View = 'object' | 'fixing' | 'plan' | 'side'

// Metres. The curb face is at Z=0, the bay is on +Z, and the car faces −Z.
export const bay = { width: 2.80, depth: 5.10, walkWidth: 1.80, curbHeight: .15 } as const
export const vehicle = {
  wheelRadius: .32, wheelX: .70, tireWidth: .195, treadHalfWidth: .071, frontOverhang: .86, bumperHeight: .50,
  // The end corner starts rounding away just outside this point on the outer tread rib.
  contactLandOffset: .0685,
  bodyLength: 4.40, bodyWidth: 1.73,
} as const
export const setbackRange = { min: .30, max: .90, initial: .48 } as const

function firstContact() {
  const radius = vehicle.wheelRadius
  let best = { axleOffset: -Infinity, z: 0, y: 0 }
  const section = profile.frontProfileMm.map(([z, y]) => [z / 1000, y / 1000])
  for (let i = 1; i < section.length; i++) {
    const [z0, y0] = section[i - 1]
    const [z1, y1] = section[i]
    let y = y0
    let z = Math.max(z0, z1)
    if (y1 !== y0) {
      const slope = (z1 - z0) / (y1 - y0)
      // The centre is furthest out where the circle touches this segment's
      // tangent, or at its nearest endpoint if tangency is off the segment.
      const tangentY = radius * (1 + slope / Math.hypot(slope, 1))
      y = Math.min(y1, Math.max(y0, tangentY))
      z = z0 + slope * (y - y0)
    }
    const axleOffset = z + Math.sqrt(y * (2 * radius - y))
    if (axleOffset > best.axleOffset) best = { axleOffset, z, y }
  }
  return best
}

const contact = firstContact()

export function parkingAt(setback: number) {
  const axleZ = setback + contact.axleOffset
  const bumperZ = axleZ - vehicle.frontOverhang
  const intrusion = Math.max(0, -bumperZ)
  return {
    setback, axleZ, bumperZ, contactZ: setback + contact.z, contactY: contact.y,
    intrusion, clearWidth: Math.max(0, bay.walkWidth - intrusion),
  }
}

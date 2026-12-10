import dimensions from './dimensions.json' with { type: 'json' }

export const gate = dimensions.gate
export const panel = dimensions.panel

export type Rect = { x: number; z: number; width: number; depth: number }
export const layouts = {
  near: {
    equipment: { x: .50, z: .65, width: .43, depth: .35 },
    passage: { x: .30, z: 1.005, width: 3.86, depth: .35 },
  },
  clear: {
    equipment: { x: 1.548, z: .6155, width: .43, depth: .35 },
    passage: { x: .30, z: 1.28, width: 3.86, depth: .35 },
  },
} satisfies Record<string, { equipment: Rect; passage: Rect }>
export type Layout = keyof typeof layouts

const reach = gate.swingRadiusX
const inner = gate.swingMinX
const low = gate.swingInnerZ
const high = gate.swingOuterZ
const halfX = (reach-inner)/2
const midX = (reach+inner)/2
const halfZ = (high-low)/2
const midZ = (high+low)/2
const radians = Math.PI/180
const sampleStep = .25
const maximumRadius = Math.hypot(reach, Math.max(-low,high))
// Enlarge each rectangle by the maximum travel between a pose and its nearest
// sample. Continuous contact cannot go undetected between the sampled poses.
export const samplingMargin = 2*maximumRadius*Math.sin(sampleStep*radians/4)

function overlaps(rect: Rect, degrees: number, padding: number) {
  const s = Math.sin(degrees*radians), c = Math.cos(degrees*radians)
  const dx = rect.x-gate.hingeX-c*midX+s*midZ
  const dz = rect.z-gate.hingeZ-s*midX-c*midZ
  const a = rect.width/2+padding, b = rect.depth/2+padding
  const ca = Math.abs(c), sa = Math.abs(s)
  return Math.abs(dx) <= a+halfX*ca+halfZ*sa
    && Math.abs(dz) <= b+halfX*sa+halfZ*ca
    && Math.abs(dx*c+dz*s) <= halfX+a*ca+b*sa
    && Math.abs(-dx*s+dz*c) <= halfZ+a*sa+b*ca
}

function firstContact(rect: Rect, goal: number) {
  const intervals = Math.max(1,Math.ceil(goal/sampleStep))
  for (let i=0;i<=intervals;i++) {
    const degrees = goal*i/intervals
    if(overlaps(rect,degrees,samplingMargin)) return degrees
  }
  return null
}

export function straightClearance(degrees: number) {
  if (degrees === 0) return 0
  const c = Math.cos(degrees*radians), s = Math.sin(degrees*radians)
  const swingEnd = gate.hingeX+Math.max(inner*c,reach*c)+Math.max(-low*s,-high*s)
  return Math.max(0,gate.fixedLatchX-Math.max(gate.fixedHingeX,swingEnd))
}

export function inspectSwing(layout: Layout, degrees: number) {
  const goal = Math.max(0,Math.min(gate.limit,degrees))
  const {equipment,passage} = layouts[layout]
  const contact = firstContact(equipment,goal)
  const aisle = firstContact(passage,goal)
  const stoppedAt = contact === null ? goal : Math.max(0,contact-sampleStep)
  return {goal,contact,aisle,stoppedAt,clearance:straightClearance(stoppedAt)}
}

function rayRadius(relative: number) {
  const s = Math.sin(relative), c = Math.cos(relative)
  return Math.min(c < 0 ? inner/c : reach/c,s < 0 ? low/s : s > 0 ? high/s : Infinity)
}

// The conservative plan rectangle contains the pivot. Its union over the
// requested motion is star-shaped, so a single radial outline is sufficient.
export function sweepOutline(goal: number) {
  const angle = goal*radians
  const corners = [inner,reach].flatMap(x=>[low,high].flatMap(z=>{
    const bearing = Math.atan2(z,x)
    return [bearing,bearing+2*Math.PI]
  }))
  return Array.from({length:241},(_,i) => {
    const phi = 2*Math.PI*i/240
    let distance = Math.max(rayRadius(phi),rayRadius(phi-angle))
    for(const corner of corners) {
      if(corner >= phi-angle && corner <= phi) distance = Math.max(distance,rayRadius(corner))
    }
    return [gate.hingeX+Math.cos(phi)*distance,gate.hingeZ+Math.sin(phi)*distance] as const
  })
}

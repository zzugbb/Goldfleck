import dimensions from './dimensions.json' with { type: 'json' }

export const gate = dimensions.gate
export const panel = dimensions.panel

export type Point = readonly [number,number]
export type GateFootprint = {
  hull: readonly Point[]
  pivot: Point
  hingeLimit: number
  latchLimit: number
}

type Rect = { x: number; z: number; width: number; depth: number }
export const layouts = {
  near: {
    equipment: { x: .50, z: .65, width: .43, depth: .35 },
    passage: { x: .30, z: 1.005, width: 3.86, depth: .35 },
  },
  clear: {
    equipment: { x: 1.548, z: .6155, width: .43, depth: .35 },
    passage: { x: .30, z: 1.28, width: 3.86, depth: .35 },
  },
} satisfies Record<string,{equipment:Rect;passage:Rect}>
export type Layout = keyof typeof layouts

const radians = Math.PI/180
const sampleStep = .25

export function convexHull(points: Point[]) {
  const ordered = points.slice().sort(([x,z],[otherX,otherZ])=>x-otherX || z-otherZ)
  function half(rows: Point[]) {
    const edge: Point[] = []
    for (const point of rows) {
      while (edge.length>1) {
        const [ax,az] = edge.at(-2)!
        const [bx,bz] = edge.at(-1)!
        if ((bx-ax)*(point[1]-az)-(bz-az)*(point[0]-ax)>1e-10) break
        edge.pop()
      }
      edge.push(point)
    }
    return edge.slice(0,-1)
  }
  return [...half(ordered),...half(ordered.reverse())]
}

function rotateFootprint(footprint: GateFootprint, degrees: number) {
  const s = Math.sin(degrees*radians), c = Math.cos(degrees*radians)
  const [px,pz] = footprint.pivot
  return footprint.hull.map(([x,z]): Point=>[px+x*c-z*s,pz+x*s+z*c])
}

function overlaps(rect: Rect, polygon: readonly Point[], padding: number) {
  const a = rect.width/2+padding, b = rect.depth/2+padding
  if (polygon.every(([x])=>x<rect.x-a) || polygon.every(([x])=>x>rect.x+a)
    || polygon.every(([,z])=>z<rect.z-b) || polygon.every(([,z])=>z>rect.z+b)) return false
  return polygon.every(([x,z],i)=>{
    const [qx,qz] = polygon[(i+1)%polygon.length]
    const vx = qx-x, vz = qz-z
    const signed = vx*(rect.z-z)-vz*(rect.x-x)
    return signed >= -Math.abs(vz)*a-Math.abs(vx)*b
  })
}

function firstContact(footprint: GateFootprint, rect: Rect, goal: number) {
  const maximumRadius = Math.max(...footprint.hull.map(([x,z])=>Math.hypot(x,z)))
  // This margin covers translation between any pose and its nearest sample.
  const padding = 2*maximumRadius*Math.sin(sampleStep*radians/4)
  const intervals = Math.max(1,Math.ceil(goal/sampleStep))
  for (let i=0;i<=intervals;i++) {
    const degrees = goal*i/intervals
    if(overlaps(rect,rotateFootprint(footprint,degrees),padding)) return degrees
  }
  return null
}

export function straightClearance(footprint: GateFootprint, degrees: number) {
  if (degrees === 0) return 0
  const edge = Math.max(footprint.hingeLimit,...rotateFootprint(footprint,degrees).map(([x])=>x))
  return Math.max(0,footprint.latchLimit-edge)
}

export function inspectSwing(footprint: GateFootprint, layout: Layout, degrees: number) {
  const goal = Math.max(0,Math.min(gate.limit,degrees))
  const {equipment,passage} = layouts[layout]
  const contact = firstContact(footprint,equipment,goal)
  const aisle = firstContact(footprint,passage,goal)
  const stoppedAt = contact === null ? goal : Math.max(0,contact-sampleStep)
  return {goal,contact,aisle,stoppedAt,clearance:straightClearance(footprint,stoppedAt)}
}

// The convex hull contains the pivot. Along any ray, the furthest point in
// its sweep occurs at either endpoint angle or when a vertex crosses the ray.
export function sweepOutline(footprint: GateFootprint, goal: number) {
  const angle = goal*radians
  const turn = 2*Math.PI
  const [px,pz] = footprint.pivot
  const edges = footprint.hull.map(([x,z],i)=>{
    const [qx,qz] = footprint.hull[(i+1)%footprint.hull.length]
    const normalX = qz-z, normalZ = x-qx
    return {normalX,normalZ,offset:normalX*x+normalZ*z}
  })
  const corners = footprint.hull.map(([x,z])=>{
    const bearing = (Math.atan2(z,x)+turn)%turn
    return {bearing,radius:Math.hypot(x,z)}
  })
  function rayRadius(direction: number) {
    const c = Math.cos(direction), s = Math.sin(direction)
    return Math.min(...edges.map(({normalX,normalZ,offset})=>{
      const outward = normalX*c+normalZ*s
      return outward>1e-12 ? offset/outward : Infinity
    }))
  }
  const angles = new Set(Array.from({length:361},(_,i)=>turn*i/360))
  for(const {bearing} of corners) {
    angles.add(bearing)
    angles.add((bearing+angle)%turn)
  }
  return [...angles].sort((a,b)=>a-b).map(phi=>{
    let distance = Math.max(rayRadius(phi),rayRadius(phi-angle))
    for(const {bearing,radius} of corners) {
      if((phi-bearing+turn)%turn<=angle) distance = Math.max(distance,radius)
    }
    return [px+Math.cos(phi)*distance,pz+Math.sin(phi)*distance] as const
  })
}

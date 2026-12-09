export type Point = readonly [number, number, number]
export type View = 'surface' | 'cut' | 'plan'
export type Kind = 'fiber' | 'rain'

export const areas = {
  west:{ label:'西段', left:-8.25, right:-2.70, near:-1.95, far:1.84 },
  east:{ label:'东段', left:1.95, right:8.65, near:-1.95, far:1.84 },
} as const
export type Area = keyof typeof areas

export const wells = {
  t01:{ label:'T01', kind:'fiber', x:-6.28, z:.58, bottom:-1.60, bay:'west', name:'通信接续井' },
  t02:{ label:'T02', kind:'fiber', x:3.75, z:.58, bottom:-1.60, bay:'east', name:'通信接续井' },
  r01:{ label:'R01', kind:'rain', x:-.86, z:-1.48, bottom:-2.29, bay:'middle', name:'雨水检查井' },
  r02:{ label:'R02', kind:'rain', x:7.17, z:-1.48, bottom:-2.41, bay:'east', name:'雨水检查井' },
} as const satisfies Record<string,{label:string;kind:Kind;x:number;z:number;bottom:number;bay:string;name:string}>
export type WellId = keyof typeof wells
export const wellIds = ['t01','t02','r01','r02'] as const
export type Bay = typeof wells[WellId]['bay']
export type RouteId = keyof typeof routes
export type Focus = {type:'well';id:WellId} | {type:'route';id:RouteId} | null

export const ground = { y:0, left:-11.85, right:11.85, north:-9.12, south:6.55, cutNorth:-4.285, cutSouth:4.22 } as const
export const bays = {
  west:[areas.west.left,areas.west.right],
  middle:[areas.west.right,areas.east.left],
  east:[areas.east.left,areas.east.right],
} as const

export const buildings = {
  a:{name:'A 栋', x:-5.42, width:5.43, z:-6.43, depth:4.33, height:4.42},
  b:{name:'B 栋', x:5.32, width:5.68, z:-6.30, depth:4.03, height:4.83},
} as const
export const facadeZ = -4.265
export const fiberR = .061
export const rainR = .181
export const fiberOffsets = { horizontal:[-.116,.116], elevation:[-.94,-1.16] } as const

const t1 = wells.t01
const t2 = wells.t02
const r1 = wells.r01
const r2 = wells.r02

export const entryAConnection = { x:t1.x, y:-1.08, z:facadeZ, wall:.235 } as const

export const routes = {
  backbone:{code:'TX-01',name:'通信干线',from:'T01',to:'T02',kind:'fiber',ends:['t01','t02'],
    plan:[[t1.x,t1.z],[t2.x,t2.z]], record:'竣工台账 · 管顶标高齐全',
    pipes:fiberOffsets.horizontal.flatMap(z=>fiberOffsets.elevation.map(y=>({radius:fiberR,points:[[t1.x+.535,y,t1.z+z],[t2.x-.535,y,t2.z+z]] as Point[]})))},
  entryA:{code:'TX-02',name:'A 栋通信引入',from:'T01',to:'A 栋',kind:'fiber',ends:['t01'],
    plan:[[t1.x,t1.z],[t1.x,facadeZ]],record:'竣工台账 · 入楼孔位已登记',
    pipes:fiberOffsets.horizontal.map(x=>({radius:fiberR,points:[[t1.x+x,entryAConnection.y,t1.z-.465],[t1.x+x,entryAConnection.y,entryAConnection.z-entryAConnection.wall-.075]] as Point[]}))},
  entryB:{code:'TX-03',name:'B 栋通信引入',from:'T02',to:'B 栋',kind:'fiber',ends:['t02'],
    plan:[[t2.x,t2.z],[t2.x,-3.14],[4.58,-3.14],[4.58,facadeZ]],record:'平面台账 · 缺高程',
    pipes:null},
  rain:{code:'RW-01',name:'雨水干管',from:'R01',to:'R02',kind:'rain',ends:['r01','r02'],
    plan:[[r1.x,r1.z],[r2.x,r2.z]],record:'竣工台账 · 两端管顶标高齐全',
    pipes:[{radius:rainR,points:[[r1.x+.537,-1.811,r1.z],[r2.x-.537,-1.939,r2.z]] as Point[]}]},
} as const satisfies Record<string,{code:string;name:string;from:string;to:string;kind:Kind;ends:readonly WellId[];
  plan:readonly(readonly[number,number])[];record:string;pipes:readonly{radius:number;points:Point[]}[]|null}>
export const routeIds = ['backbone','entryA','entryB','rain'] as const

function interval(a:readonly[number,number],b:readonly[number,number],area:typeof areas[Area]) {
  let first=0,last=1
  for (const [axis,min,max] of [[0,area.left,area.right],[1,area.near,area.far]] as const) {
    const direction=b[axis]-a[axis]
    if(direction===0){
      if(a[axis]<min||a[axis]>max)return false
      continue
    }
    const lo=(min-a[axis])/direction,hi=(max-a[axis])/direction
    first=Math.max(first,Math.min(lo,hi))
    last=Math.min(last,Math.max(lo,hi))
    if(last<first)return false
  }
  return true
}

export function roadResult(area:Area) {
  const bounds=areas[area]
  return routeIds.filter(id=>{
    const {plan}=routes[id]
    return plan.slice(1).some((p,i)=>interval(plan[i],p,bounds))
  })
}

export function coverDepth(id:RouteId) {
  const {pipes}=routes[id]
  if(!pipes)return null
  const crowns=pipes.flatMap(({points,radius})=>points.map(([,y])=>ground.y-y-radius))
  return [Math.min(...crowns),Math.max(...crowns)] as const
}
export const depthText=(id:RouteId)=>{
  const depth=coverDepth(id)
  if(!depth)return '待核实'
  const [low,high]=depth.map(n=>n.toFixed(2))
  return low===high?low+' m':low+'–'+high+' m'
}

export function routeBay(id:RouteId,area:Area):Bay {
  if(id==='entryA')return 'west'
  if(id==='entryB'||id==='rain')return 'east'
  return area
}

export function inspectionBay(focus:Focus,area:Area) {
  if(!focus)return area
  return focus.type==='well'?wells[focus.id].bay:routeBay(focus.id,area)
}

export function inspectionBays(focus:Focus,area:Area):readonly Bay[] {
  if(focus?.type==='route'){
    if(focus.id==='backbone')return ['west','middle','east']
    if(focus.id==='rain')return ['middle','east']
  }
  return [inspectionBay(focus,area)]
}

export const colors={fiber:'#d89b56',rain:'#5d9ea5',unknown:'#a04e93'} as const

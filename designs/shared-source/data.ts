export type Point = readonly [number, number, number]
export type Side = 'A' | 'B'
export type View = 'room' | 'plan' | 'rear'
export const modelUrl = new URL('./comparison.glb',import.meta.url).href

export const sources = {
  s1: { code:'S1', label:'上游配电柜 S1', x:-2.45, z:-.28 },
  s2: { code:'S2', label:'上游配电柜 S2', x:-1.24, z:-.28 },
} as const
export type Source = keyof typeof sources
export const sourceIds = ['s1','s2'] as const

export const racks = {
  r1: { code:'R01', name:'双路独立', x:.75, feeds:['r1a','r1b'] },
  r2: { code:'R02', name:'双路同源', x:2.43, feeds:['r2a','r2b'] },
} as const
export type Rack = keyof typeof racks
export const rackIds = ['r1','r2'] as const

const boardTop = 2.16
export const rackRoof = 2.072
export const rackInletZ = .451

export const feeds = {
  r1a: { rack:'r1', side:'A', source:'s1', startX:-2.27, level:2.72, lane:1.110, radius:.022 },
  r1b: { rack:'r1', side:'B', source:'s2', startX:-1.24, level:3.07, lane:1.245, radius:.021 },
  r2a: { rack:'r2', side:'A', source:'s1', startX:-2.65, level:2.72, lane:1.365, radius:.022 },
  r2b: { rack:'r2', side:'B', source:'s1', startX:-2.46, level:3.07, lane:1.500, radius:.021 },
} as const satisfies Record<string, { rack:Rack; side:Side; source:Source; startX:number; level:number; lane:number; radius:number }>
export type Feed = keyof typeof feeds
export const feedIds = ['r1a','r1b','r2a','r2b'] as const
export type Focus = Source | Rack | Feed | null

export const terminals = Object.fromEntries(feedIds.map(id=>{
  const f = feeds[id]
  const x = racks[f.rack].x + (f.side==='A' ? -.326 : .326)
  const board:Point = [f.startX,boardTop,sources[f.source].z-.09]
  const rack:Point = [x,2.099,rackInletZ]
  return [id,{board,rack}]
})) as Record<Feed,{board:Point; rack:Point}>

export function feedPath(id:Feed):Point[] {
  const { level,lane } = feeds[id]
  const {board:[ax,ay,az],rack:[bx,by,bz]} = terminals[id]
  return [
    [ax,ay-.042,az],[ax,level,az],[ax,level,lane],
    [bx,level,lane],[bx,level,bz],[bx,by-.025,bz],
  ]
}

export const statusLabels = { dual:'双路供电', single:'单路运行', off:'失电' } as const
export const label = (id:Feed)=>racks[feeds[id].rack].code+'-'+feeds[id].side

export function evaluate(outage:Source|null) {
  const powered = Object.fromEntries(feedIds.map(id=>[id,feeds[id].source!==outage])) as Record<Feed,boolean>
  const results = rackIds.map(id=>{
    const inputs = racks[id].feeds
    const live = inputs.filter(feed=>powered[feed])
    const upstream = [...new Set(inputs.map(feed=>feeds[feed].source))]
    const status = live.length===2 ? 'dual' : live.length===1 ? 'single' : 'off'
    return {id,inputs,live,upstream,status} as const
  })
  const counts = {
    dual:results.filter(r=>r.status==='dual').length,
    single:results.filter(r=>r.status==='single').length,
    off:results.filter(r=>r.status==='off').length,
  }
  return {outage,powered,results,counts}
}

export const trails = {
  room: { center:[.00,1.55,.13], eye:[5.4,5.1,8.2], width:7.1, height:4.68 },
  plan: { center:[.00,.85,.25], eye:[.08,11,1.21], width:6.90, height:4.25 },
} as const

export type Point=readonly [number,number,number]
export const buildings={
  a:{label:'A 栋',name:'算力楼',x:-8.15,z:-.45,width:12.2,depth:8.2},
  b:{label:'B 栋',name:'网络楼',x:8.2,z:.05,width:11.8,depth:8.6},
} as const
export type Building=keyof typeof buildings
export const buildingIds=['a','b'] as const
export const floors=[1,2] as const
export type Floor=typeof floors[number]
export const racks=['R01','R02','R03','R04','R05','R06','R07','R08'] as const
export type Rack=typeof racks[number]
export const floorHeight=3.55
export const floorBase=.21
export const cabinetDepth=1.24
export const coldAisleWidth=1.23
export const rackRowOffset=(cabinetDepth+coldAisleWidth)/2
export const roomThreshold=[1.67,.018,2.957] as const
export const floorY=(floor:Floor)=>floorBase+(floor-1)*floorHeight
export const roomCode=(building:Building,floor:Floor)=>building.toUpperCase()+'-'+floor+'01'

export type RackAddress={building:Building;floor:Floor;rack:Rack}
export type Place=
  | {level:'campus'}
  | {level:'building';building:Building}
  | {level:'floor';building:Building;floor:Floor}
  | {level:'room';building:Building;floor:Floor}
  | ({level:'rack'}&RackAddress)

export const networkPowerLoss={building:'b',floor:1,rack:'R03'} as const satisfies RackAddress
export const sampleUplink={unit:38,port:31,location:{building:'b',floor:2,rack:'R06'}} as const
export type Alert={id:string;title:string;state:'open'|'resolved';severity:'urgent'|'warning';time:string;reading:string;location:RackAddress;inspectBack?:boolean}
export const alerts:readonly Alert[]=[
  {id:'AL-241',title:'机柜进风温度偏高',state:'open',severity:'warning',time:'10:48',reading:'进风 32.4 °C',location:{building:'a',floor:2,rack:'R03'}},
  {id:'AL-238',title:'机柜 B 路输入中断',state:'open',severity:'urgent',time:'10:44',reading:'B 路输入 0 V',location:networkPowerLoss,inspectBack:true},
  {id:'AL-226',title:'上联链路恢复',state:'resolved',severity:'warning',time:'10:36',
    reading:'U'+sampleUplink.unit+' 端口 '+sampleUplink.port+' · 链路已恢复',location:sampleUplink.location},
  {id:'AL-219',title:'管理探测恢复',state:'resolved',severity:'warning',time:'10:28',reading:'探测响应正常',location:{building:'a',floor:1,rack:'R02'}},
]

export const filters=['all','open','resolved'] as const
export type Filter=typeof filters[number]
export const stateLabel={open:'未恢复',resolved:'已恢复'} as const
export const levelLabel={campus:'园区总览',building:'楼栋分层',floor:'楼层剖视',room:'机房轴测',rack:'机柜定位'} as const

export function addressLabels(location:RackAddress){
  return [buildings[location.building].label,location.floor+'F',roomCode(location.building,location.floor),location.rack]
}
export function nodeId({building,floor,rack}:RackAddress){return [building,floor,rack].join('_')}
export function walk(place:Place):{place:Place;label:string}[]{
  const result:{place:Place;label:string}[]=[{place:{level:'campus'},label:'园区总览'}]
  if(place.level==='campus')return result
  const {building}=place
  result.push({place:{level:'building',building},label:buildings[building].label})
  if(place.level==='building')return result
  const {floor}=place
  result.push({place:{level:'floor',building,floor},label:floor+'F'})
  if(place.level==='floor')return result
  result.push({place:{level:'room',building,floor},label:roomCode(building,floor)})
  if(place.level==='rack')result.push({place,label:place.rack})
  return result
}
export const parentPlace=(place:Place)=>walk(place).at(-2)?.place??{level:'campus'} as const

export function selectAlerts(query:string,filter:Filter,place:Place){
  const terms=query.toLocaleLowerCase().replace(/([ab])\s+栋/g,'$1栋').split(/[\s›→>]+/).filter(Boolean)
  return alerts.filter(alert=>{
    if(filter!=='all'&&alert.state!==filter)return false
    const location=alert.location
    if(place.level!=='campus'&&place.building!==location.building)return false
    if('floor' in place&&place.floor!==location.floor)return false
    if(place.level==='rack'&&place.rack!==location.rack)return false
    const address=addressLabels(location)
    const search=[alert.id,alert.title,stateLabel[alert.state],...address,address.join(''),buildings[location.building].name]
      .join(' ').toLocaleLowerCase().replaceAll(' 栋','栋')
    return terms.every(term=>search.includes(term))
  })
}

// Racks face the centre aisle. B's first row starts at the other end.
export function rackLocal(building:Building,rack:Rack){
  const index=racks.indexOf(rack)
  const col=index%4
  return {x:-2.04+(building==='a'?col:3-col)*.78,z:index<4?rackRowOffset:-rackRowOffset,yaw:index<4?Math.PI:0}
}
export function rackPoint(location:RackAddress):Point{
  const b=buildings[location.building],p=rackLocal(location.building,location.rack)
  return [b.x+p.x,floorY(location.floor),b.z+p.z]
}

export function markersFor(place:Place){
  type Marker={key:string;title:string;anchor:Point;place:Place}
  if(place.level==='campus')return buildingIds.map((building):Marker=>{
    const b=buildings[building]
    return {key:building,title:b.label,anchor:[b.x,floorY(2)+floorHeight+.26,b.z+.75],place:{level:'building',building}}
  })
  const b=buildings[place.building]
  if(place.level==='building')return floors.map((floor):Marker=>({
    key:'floor-'+floor,title:floor+'F',anchor:[b.x-b.width/2+.91,floorY(floor)+1.91,b.z+b.depth/2+.13],
    place:{level:'floor',building:place.building,floor},
  }))
  if(place.level==='floor')return [{
    key:'room',title:roomCode(place.building,place.floor),
    anchor:[b.x+roomThreshold[0],floorY(place.floor)+roomThreshold[1],b.z+roomThreshold[2]] as Point,
    place:{...place,level:'room'} as Place,
  }]
  return (place.level==='rack'?[place.rack]:racks).map((rack):Marker=>{
    const location={building:place.building,floor:place.floor,rack}
    const [x,y,z]=rackPoint(location)
    return {key:nodeId(location),title:rack,anchor:[x,y+2.14,z],place:{level:'rack',...location}}
  })
}

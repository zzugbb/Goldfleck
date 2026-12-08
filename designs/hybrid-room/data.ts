import { cduFaceOffsets } from '../cdu-loop/port-faces.ts'
import { gb300Envelope,gb300Coolant,gb300NetworkHandoff,gb300PowerHandoff,xduEnvelope,xduCoolant,xduPower } from './equipment.ts'

export type Point = readonly [number, number, number]
export type Layer = 'room' | 'liquid' | 'air' | 'cables'
export type View = 'iso' | 'plan'
export type CabinetSide = 'front' | 'rear'

export const room = { width:12.6, depth:9.6, height:4.0 } as const
export const devices = {
  'lc-a1': { code:'A1', name:'液冷计算柜 A1 · GB300', kind:'rack', x:-2.55, z:-1.83, front:1, ...gb300Envelope },
  'lc-a2': { code:'A2', name:'液冷计算柜 A2 · GB300', kind:'rack', x:-.90, z:-1.83, front:1, ...gb300Envelope },
  'net-a3': { code:'A3', name:'风冷网络柜 A3', kind:'network', x:.75, z:-1.83, front:1, width:.80, height:2.12, depth:1.18, nodes:0 },
  'lc-b1': { code:'B1', name:'液冷计算柜 B1 · GB300', kind:'rack', x:-2.55, z:1.83, front:-1, ...gb300Envelope },
  'lc-b2': { code:'B2', name:'液冷计算柜 B2 · GB300', kind:'rack', x:-.90, z:1.83, front:-1, ...gb300Envelope },
  'net-b3': { code:'B3', name:'风冷网络柜 B3', kind:'network', x:.75, z:1.83, front:-1, width:.80, height:2.12, depth:1.18, nodes:0 },
  cdu: { code:'CDU', name:'冷却液分配单元 · XDU2300', kind:'cdu', x:-4.68, z:-3.65, front:1, ...xduEnvelope, nodes:0 },
  acu: { code:'ACU', name:'上送风精密空调', kind:'air', x:4.80, z:2.87, front:1, width:1.36, height:2.08, depth:.90, nodes:0 },
} as const

export type Device = keyof typeof devices
export const deviceIds = Object.keys(devices) as Device[]
export const rackIds = ['lc-a1','lc-a2','net-a3','lc-b1','lc-b2','net-b3'] as const
export const liquidRacks = ['lc-a1','lc-a2','lc-b1','lc-b2'] as const
export type Rack = typeof rackIds[number]
export type LiquidRack = typeof liquidRacks[number]
export const aisle = { cold:2 * (Math.abs(devices['lc-a1'].z) - devices['lc-a1'].depth / 2) }
export const door = { x:3.4, z:-room.depth/2, width:1.64, height:2.48 }
export const rackWater = [
  { index:0, y:2.72, outer:3.01, riserX:-5.49, rise:3.56, color:'#1f6a97' },
  { index:1, y:2.96, outer:3.33, riserX:-4.87, rise:3.68, color:'#b35332' },
] as const
export const facilityWater = [
  { index:0, y:3.50, color:'#59558c' },
  { index:1, y:3.74, color:'#59558c' },
] as const
export const cabinetHeaderRadius = .050
export const headerTail = .19
const rowElbowTail = .36
export const coilWater = [
  { index:0, x:5.77, y:.52, z:2.64, color:'#287671' },
  { index:1, x:6.04, y:.27, z:2.95, color:'#287671' },
] as const
export const coilJacket = { radius:.041, start:.128 }

export const layers = {
  room: { name:'设备布置', summary:'两排柜面对中央冷通道。CDU 服务液冷柜，精密空调服务两排的空气侧。', legend:[] },
  liquid: { name:'液冷管路', summary:'液冷柜并联接入 CDU，精密空调的盘管经独立冷冻水管接出机房。', legend:[
    { name:'柜侧供液', color:rackWater[0].color },{ name:'柜侧回液', color:rackWater[1].color },
    { name:'CDU 设施水', color:facilityWater[0].color },{ name:'空调冷冻水', color:coilWater[0].color },
  ] },
  air: { name:'送回风', summary:'高位风口向中央冷通道送风，气流从柜后进入两侧回风区。', legend:[
    { name:'送风', color:'#14758b' },{ name:'开放回风', color:'#a35725' },
  ] },
  cables: { name:'桥架走线', summary:'供电和网络分走两座桥架，路径追踪到各自的出房口。', legend:[
    { name:'供电线路', color:'#9b591e' },{ name:'网络线路', color:'#6552a5' },
  ] },
} as const

export type Line = {
  points: Point[]
  color: string
  system: 'liquid'|'air'|'cables'
  owners: readonly Device[]
  name: string
  radius?: number
  visibility?: 'overview'|'selection'
}

export function cabinetPort(id: LiquidRack, index: number): Point {
  return rackWorldPoint(id,gb300Coolant[index])
}

export function rackWorldPoint(id:LiquidRack,point:Point):Point {
  const d=devices[id]
  const [x,y,z]=point
  return [d.x+x*d.front,y,d.z+z*d.front]
}
export function roofPort(side: 'cabinet'|'facility', index: number): Point {
  const {x,z}=devices.cdu
  const [localX,y,localZ]=xduCoolant[side][index]
  const circuit = side==='cabinet' ? cduFaceOffsets.technology : cduFaceOffsets.facility
  const [dx,dy,dz] = index===0 ? circuit.supply : circuit.return
  return [x+localX+dx,y+dy,z+localZ+dz]
}
export function coilPort(index: number): Point {
  const ac=devices.acu
  const {y,z}=coilWater[index]
  return [ac.x+ac.width/2+.031,y,z]
}

export function coilJacketPath(index:number): Point[] {
  const {x,y,z}=coilWater[index]
  return [[x,y,-5.08],[x,y,z],[coilPort(index)[0]+coilJacket.start,y,z]]
}

export function waterLines(): Line[] {
  const cabinet=rackWater.flatMap(({index,y,outer,riserX,rise,color})=>{
    const supply=index===0
    const {y:facilityY,color:facilityColor}=facilityWater[index]
    const cap=roofPort('cabinet',index), facility=roofPort('facility',index)
    const junctionA:Point=[riserX,y,-outer]
    const junctionB:Point=[riserX,y,outer]
    const shared={system:'liquid' as const,color}
    const oriented=(points:Point[])=>supply?points:[...points].reverse()
    const core:Line[]=[
      {...shared,name:'柜侧立管',radius:cabinetHeaderRadius,owners:['cdu',...liquidRacks],
        points:oriented([cap,[cap[0],rise,cap[2]],[riserX,rise,cap[2]],[riserX,y,cap[2]],junctionA])},
      {...shared,name:'跨列供回液干管',radius:cabinetHeaderRadius,owners:['cdu','lc-b1','lc-b2'],
        points:oriented([junctionA,junctionB,[riserX+rowElbowTail,y,outer]])},
      {...shared,name:'CDU 设施水',color:facilityColor,radius:.041,owners:['cdu'],
        points:oriented([[facility[0],facilityY,-5.08],[facility[0],facilityY,facility[2]],facility])},
    ]
    for(const sign of [-1,1]) {
      const row=liquidRacks.filter(id=>Math.sign(devices[id].z)===sign)
      const trunkZ=outer*sign
      let lastX:number=sign===1 ? riserX+rowElbowTail : riserX
      for(const [position,id] of row.entries()){
        const [x,portY,z]=cabinetPort(id,index)
        const isLast=position===row.length-1
        const headEnd=x+(isLast?headerTail:0)
        core.push({...shared,name:'列间分配总管',radius:cabinetHeaderRadius,owners:['cdu',...row.slice(position)],
          points:oriented([[lastX,y,trunkZ],[headEnd,y,trunkZ]])})
        core.push({...shared,name:devices[id].code+' 柜侧支管',radius:.030,owners:[id,'cdu'],
          points:oriented([[x,y,trunkZ],[x,y,z],[x,portY,z]])})
        lastX=headEnd
      }
    }
    return core
  })
  const coil=coilWater.map(({index,color}):Line=>{
    const points=coilJacketPath(index)
    return {system:'liquid',name:'空调冷冻水',color,radius:coilJacket.radius,owners:['acu'],
      points:index===0?points:points.reverse()}
  })
  return [...cabinet,...coil]
}

export const duct = { xMin:-3.54, xMax:4.80, y:3.49, z:0, width:.71, height:.44 }
export const trays = [
  { id:'power', name:'配电桥架', y:3.05, z:.86, start:-5.10, end:3.93, color:'#9b591e' },
  { id:'network', name:'网络桥架', y:3.23, z:-.86, start:-3.40, end:2.91, color:'#6552a5' },
] as const

export function cablePort(id: Device, network: boolean): Point {
  const d=devices[id]
  if(id==='cdu'){
    const [x,y,z]=xduPower.entry
    return [d.x+x,y,d.z+z]
  }
  if(id==='acu')return [d.x+.51,d.height+.04,d.z+.27]
  if(d.kind==='rack')return rackWorldPoint(id as LiquidRack,network?gb300NetworkHandoff:gb300PowerHandoff)
  return [d.x+(network?.23:-.23)*d.front,d.height+.032,d.z+.06*d.front]
}

function trayTakeoff(port: Point, tray:typeof trays[number]) {
  return Math.max(tray.start+.12,Math.min(port[0],tray.end-.24))
}

export function cableDropPath(tray:typeof trays[number],port:Point,slot=0):Point[] {
  const takeoff=trayTakeoff(port,tray)
  const direction=Math.sign(port[2]-tray.z)
  const lip=tray.z+.14*direction
  // Keep short drops rising on the inside of the ladder wall before the turn.
  const crossesLip=Math.abs(port[2]-tray.z)>.21
  const approach:Point=[port[0],tray.y,port[2]]
  const start:Point=[takeoff,tray.y,tray.z+slot]
  return crossesLip
    ? [start,[takeoff,tray.y+.062,lip-.050*direction],[takeoff,tray.y+.062,lip+.050*direction],
      [takeoff,tray.y,lip+.12*direction],approach,port]
    : [start,[takeoff,tray.y+.062,tray.z],[port[0],tray.y+.062,port[2]],port]
}

export function cableLines(): Line[] {
  return trays.flatMap(t=>{
    const base={name:t.name, system:'cables' as const, color:t.color}
    const owners: readonly Device[]=t.id==='power'?[...rackIds,'cdu','acu']:rackIds
    const lines: Line[]=[{...base, owners, points:[[t.start,t.y,t.z],[t.end,t.y,t.z],[t.end,t.y,-5.08]]}]
    for(const id of owners) {
      const port=cablePort(id,t.id==='network')
      lines.push({...base,owners:[id],points:cableDropPath(t,port)})
    }
    return lines
  })
}

export function supplyPort(id: Rack): Point {
  const d=devices[id]
  return [d.x,duct.y-duct.height/2-.09,-.22*d.front]
}
export function cableHighlightLines(): Line[] {
  return cableLines().flatMap((line):Line[]=>{
    if(line.owners.length===1){
      const id=line.owners[0]
      const radius=id==='cdu'?xduPower.radius+.003:devices[id].kind==='rack'?(line.name===trays[0].name?.045:.032):undefined
      return [{...line,radius}]
    }
    const tray=trays.find(t=>t.name===line.name)!
    const [,corner,exit]=line.points
    return [
      {...line,visibility:'overview',radius:.068},
      ...line.owners.map((id):Line=>{
        const takeoff=trayTakeoff(cablePort(id,tray.id==='network'),tray)
        return {...line,visibility:'selection',radius:.068,owners:[id],points:[[takeoff,tray.y,tray.z],corner,exit]}
      }),
    ]
  })
}

export function airLines(): Line[] {
  const air=devices.acu
  const supply={system:'air' as const,color:'#14758b'}
  const exhaust={system:'air' as const,color:'#a35725'}
  const airReturn:Point=[air.x,.74,air.z+air.depth/2+.09]
  const traceY=duct.y+.245
  const onDuct=(x:number):Point=>[x,traceY,duct.z]
  const columns=[...new Set(rackIds.map(id=>devices[id].x))].sort((a,b)=>b-a)
  const lines:Line[]=[{...supply,name:'高位送风管',owners:['acu',...rackIds],
    points:[[air.x,traceY,air.z],onDuct(air.x),onDuct(columns[0])]}]
  for(const [index,x] of columns.entries()){
    const next=columns[index+1]??duct.xMin+.10
    lines.push({...supply,name:'高位送风管',owners:['acu',...rackIds.filter(id=>devices[id].x<=next)],
      points:[onDuct(x),onDuct(next)]})
  }
  for(const sign of [-1,1]){
    const row=rackIds.filter(id=>Math.sign(devices[id].z)===sign)
    const exhaustZ=sign*3.43
    for(const [index,id] of row.entries()){
      const {x,z,front,depth}=devices[id]
      const frontFace=z+depth*front/2
      const rearFace=z-depth*front/2
      const outlet=supplyPort(id)
      lines.push(
        {...supply,name:'风口投影',owners:['acu',id],points:[onDuct(x),[x,traceY,outlet[2]]]},
        {...supply,name:'柜前送风',owners:['acu',id],
          points:[outlet,[x,2.28,-.53*front],[x,1.47,frontFace+.16*front]]},
        {...exhaust,name:'柜后排风',owners:['acu',id],
          points:[[x,1.35,rearFace-.12*front],[x,1.60,exhaustZ]]},
      )
      const next=row[index+1]
      if(next)lines.push({...exhaust,name:'列后回风区',owners:['acu',...row.slice(0,index+1)],
        points:[[x,1.60,exhaustZ],[devices[next].x,1.60,exhaustZ]]})
    }
    const east:Point=[devices[row[row.length-1]].x,1.60,exhaustZ]
    const points:Point[]=sign<0
      ?[east,[5.91,1.60,exhaustZ],[5.91,1.12,3.78],airReturn]
      :[east,[3.35,1.60,exhaustZ],[4.13,1.20,3.57],airReturn]
    lines.push({...exhaust,name:'开放回风',owners:['acu',...row],points})
  }
  return lines
}

export function deviceSummary(id: Device, layer: Layer) {
  const d=devices[id]
  if (layer==='liquid') {
    if (d.kind==='rack') return '柜后双管接本列高位总管，与另外三台液冷柜并联。'
    if (id==='cdu') return '一对管口往机柜侧循环冷却液，另一对接设施水路。两侧经换热器传热。'
    if (id==='acu') return '右下方两只活接分别通向盘管。外接管上供、下回，供水支路设过滤器，两路各设隔离阀。'
    return '此设备通过空气侧散热。'
  }
  if(layer==='air') {
    if(id==='acu')return '顶部送风到中央冷通道，下部接收从两侧绕回的暖空气。'
    if(d.kind==='network')return '柜前从中央冷通道进风，柜后排热进入外侧回风区。'
    if(d.kind==='rack')return '冷板带走主要热量，节点的空气侧余热经柜后排至回风区。'
    return 'CDU 服务液冷回路，可切到「液冷管路」查看它的供回液接口。'
  }
  if(layer==='cables') {
    if(id==='cdu')return '主电源从原厂后顶板入柜，沿配电桥架接出机房。'
    if(id==='acu')return '示例电源进线沿配电桥架接出机房。'
    if(d.kind==='network')return '柜顶两路分别接配电和网络桥架。柜内光纤向前接交换机，电源沿后侧 PDU 分配。'
    if(d.kind==='rack')return '柜前示例光纤接入网络桥架，柜后两组共八根交流尾线接入配电桥架。'
    return '从柜顶走线位置追踪供电和网络，两路分别通过各自桥架穿墙。'
  }
  if (d.kind==='rack') return `${d.nodes} 个 GB300 计算托盘。柜前朝中央冷通道，柜后留作接管与维护。`
  if(d.kind==='network')return '柜前朝中央冷通道。两个 1U 交换机前侧插光模块，后侧接电源和排风。'
  if(id==='cdu')return '连接两排液冷柜与穿墙设施水管，检修面朝室内。'
  return '顶部接高位送风管，正面下部回风，机身右下方接冷冻水。'
}

export function canInspectCabinet(id:Device|null,layer:Layer) {
  return id!==null&&(devices[id].kind==='network'||(devices[id].kind==='rack'&&layer==='cables'))
}

export const traces = [...waterLines(),...airLines(),...cableHighlightLines()]

export function showsTrace(line: Line, layer: Layer, selection: Device|null) {
  if(line.system!==layer)return false
  return selection
    ? line.visibility!=='overview' && line.owners.includes(selection)
    : line.visibility!=='selection'
}

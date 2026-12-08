export type Point = readonly [number, number, number]
export type Layer = 'room' | 'liquid' | 'air' | 'cables'
export type View = 'iso' | 'plan'

export const room = { width:12.6, depth:9.6, height:4.0 } as const
export const devices = {
  'lc-a1': { code:'A1', name:'液冷计算柜 A1', kind:'rack', x:-2.55, z:-1.83, front:1, width:.80, height:2.12, depth:1.18, nodes:7 },
  'lc-a2': { code:'A2', name:'液冷计算柜 A2', kind:'rack', x:-.90, z:-1.83, front:1, width:.80, height:2.12, depth:1.18, nodes:7 },
  'net-a3': { code:'A3', name:'风冷网络柜 A3', kind:'network', x:.75, z:-1.83, front:1, width:.80, height:2.12, depth:1.18, nodes:0 },
  'lc-b1': { code:'B1', name:'液冷计算柜 B1', kind:'rack', x:-2.55, z:1.83, front:-1, width:.80, height:2.12, depth:1.18, nodes:7 },
  'lc-b2': { code:'B2', name:'液冷计算柜 B2', kind:'rack', x:-.90, z:1.83, front:-1, width:.80, height:2.12, depth:1.18, nodes:6 },
  'net-b3': { code:'B3', name:'风冷网络柜 B3', kind:'network', x:.75, z:1.83, front:-1, width:.80, height:2.12, depth:1.18, nodes:0 },
  cdu: { code:'CDU', name:'冷却液分配单元', kind:'cdu', x:-4.68, z:-3.65, front:1, width:1.06, height:2.20, depth:1.16, nodes:0 },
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

export const layers = {
  room: { name:'设备布置', summary:'两排柜面对中央冷通道。泵站接液冷柜，空调同时服务两排。', legend:[] },
  liquid: { name:'液冷管路', summary:'两排液冷柜并联接入 CDU，设施水经另一对管路出房。', legend:[
    { name:'柜侧供液', color:'#1f6a97' },{ name:'柜侧回液', color:'#b35332' },{ name:'设施侧供回水', color:'#6460a4' },
  ] },
  air: { name:'送回风', summary:'高位风口向中央冷通道送风，气流从柜后进入两侧回风区。', legend:[
    { name:'送风', color:'#14758b' },{ name:'开放回风', color:'#a35725' },
  ] },
  cables: { name:'桥架走线', summary:'供电和网络分走两座桥架，路径追踪到各自的出房口。', legend:[
    { name:'供电桥架', color:'#9b591e' },{ name:'网络桥架', color:'#6552a5' },
  ] },
} as const

export type Line = { points: Point[]; color: string; system: 'liquid'|'air'|'cables'; owners: readonly Device[]; name: string; radius?: number }

export function cabinetPort(id: LiquidRack, index: number): Point {
  const d=devices[id]
  return [d.x+(index===0?-.23:.23)*d.front,d.height+.035,d.z-.40*d.front]
}
export function roofPort(side: 'cabinet'|'facility', index: number): Point {
  const {x,z,height}=devices.cdu
  return [x+(index===0?-.22:.22),height+.055,z+(side==='cabinet'?.25:-.29)]
}
export function waterLines(): Line[] {
  return [0,1].flatMap(index=>{
    const supply=index===0, y=supply?2.67:2.84, outer=supply?3.01:3.33, color=supply?'#1f6a97':'#b35332'
    const cap=roofPort('cabinet',index)
    const roomEnd: Point=[cap[0],y,-outer]
    const facility=roofPort('facility',index), fy=supply?2.50:2.68
    const shared={system:'liquid' as const,color}
    const oriented=(p:Point[])=>supply?p:[...p].reverse()
    const core:Line[]=[
      {...shared, name:'柜侧立管', radius:.050, owners:['cdu',...liquidRacks],
        points:oriented([cap,[cap[0],y,cap[2]],roomEnd,[cap[0],y,outer]])},
      {...shared, name:'设施水出房', color:'#6460a4', radius:.041, owners:['cdu'],
        points:oriented([[facility[0],fy,-5.08],[facility[0],fy,facility[2]],facility])},
    ]
    for(const sign of [-1,1]) {
      const row=liquidRacks.filter(id=>Math.sign(devices[id].z)===sign)
      const trunkZ=outer*sign
      const right=Math.max(...row.map(id=>cabinetPort(id,index)[0]))
      core.push({...shared,name:'行间供回液总管',radius:.046,owners:['cdu',...row],
        points:oriented([[cap[0],y,trunkZ],[right,y,trunkZ]])})
      for(const id of row) {
        const p=cabinetPort(id,index)
        core.push({...shared, name:devices[id].code+' 柜侧支管', radius:.030,owners:[id,'cdu'],
          points:oriented([[p[0],y,trunkZ],[p[0],y,p[2]],p])})
      }
    }
    return core
  })
}

export const duct = { xMin:-3.54, xMax:4.80, y:3.49, z:0, width:.71, height:.44 }
export const trays = [
  { id:'power', name:'配电桥架', y:3.00, z:.86, start:-5.10, end:3.93, color:'#9b591e' },
  { id:'network', name:'网络桥架', y:3.23, z:-.86, start:-3.40, end:2.91, color:'#6552a5' },
] as const

export function cablePort(id: Device, network: boolean): Point {
  const d=devices[id]
  if(id==='cdu')return [d.x-.42,d.height+.04,d.z-.36]
  if(id==='acu')return [d.x+.51,d.height+.04,d.z+.27]
  return [d.x+(network?.23:-.23),d.height+.032,d.z+.06*d.front]
}

export function cableLines(): Line[] {
  return trays.flatMap(t=>{
    const base={name:t.name, system:'cables' as const, color:t.color}
    const owners: readonly Device[]=t.id==='power'?[...rackIds,'cdu','acu']:rackIds
    const lines: Line[]=[{...base, owners, points:[[t.start,t.y,t.z],[t.end,t.y,t.z],[t.end,t.y,-5.08]]}]
    for(const id of owners) {
      const port=cablePort(id,t.id==='network')
      const takeoff=Math.min(port[0],t.end)
      lines.push({...base,owners:[id],
        points:[[takeoff,t.y,t.z],[port[0],t.y,t.z],[port[0],t.y,port[2]],port]})
    }
    return lines
  })
}

export function supplyPort(id: Rack): Point {
  const d=devices[id]
  return [d.x,duct.y-duct.height/2-.09,-.22*d.front]
}
export function airLines(): Line[] {
  const air=devices.acu
  const supply:Line={
    name:'高位送风管',system:'air',owners:['acu',...rackIds],color:'#14758b',
    points:[[air.x,duct.y+.245,air.z],[air.x,duct.y+.245,0],[duct.xMin+.10,duct.y+.245,0]],
  }
  const branches=rackIds.flatMap((id):Line[]=>{
    const {x,z,front,depth}=devices[id]
    const edge=z-depth*front/2
    const cold=z+depth*front/2
    const outer=Math.sign(z)*3.45
    const sideX=z<0?5.80:3.32
    return [
      {name:'柜前送风',system:'air',owners:['acu',id],color:'#14758b',
        points:[supplyPort(id),[x,2.28,-.53*front],[x,1.47,cold+.22*front]]},
      {name:'开放回风',system:'air',owners:['acu',id],color:'#a35725',
        points:[[x,1.35,edge-.10*front],[x,1.60,outer],[sideX,1.60,outer],
          [sideX,1.00,3.98],[air.x,.61,air.z+air.depth/2+.06]]},
    ]
  })
  return [supply,...branches]
}

export function deviceSummary(id: Device, layer: Layer) {
  const d=devices[id]
  if (layer==='liquid') {
    if (d.kind==='rack') return '柜后双管接本列高位总管，与另外三台液冷柜并联。'
    if (id==='cdu') return '一对管口往机柜侧循环冷却液，另一对接设施水路。两侧经换热器传热。'
    return '此设备无柜侧液冷接管。'
  }
  if(layer==='air') {
    if(id==='acu')return '顶部送风到中央冷通道，下部接收从两侧绕回的暖空气。'
    if(d.kind==='network')return '柜前从中央冷通道进风，柜后排热进入外侧回风区。'
    if(d.kind==='rack')return '冷板带走主要热量，节点的空气侧余热经柜后排至回风区。'
    return '位于机房内，正面保留可达检修空间。'
  }
  if(layer==='cables') {
    if(id==='cdu'||id==='acu')return '设备电源沿独立配电桥架接出机房。'
    if(d.kind==='network')return '网络接入沿独立数据桥架接出机房。'
    return '柜后从配电与数据两座桥架分别接入。'
  }
  if (d.kind==='rack') return `${d.nodes} 台样板节点。柜前朝中央冷通道，柜后留作接管与维护。`
  if(d.kind==='network')return '柜前朝中央冷通道，以空气侧制冷。'
  if(id==='cdu')return '连接两排液冷柜与穿墙设施水管，检修面朝室内。'
  return '顶部接高位送风管，下部回风。服务网络柜与液冷柜的空气侧余热。'
}

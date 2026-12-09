export const routes = {
  west: {name:'西门路线', gate:'西门门岗', code:'G1', x:-17.5, width:4.45, height:4.68, side:1, radius:8.40, inner:6.725, outer:11.70},
  east: {name:'东门路线', gate:'东门门岗', code:'G2', x:17.5, width:4.20, height:3.62, side:-1, radius:8.00, inner:6.380, outer:11.52},
} as const
export type RouteId=keyof typeof routes
export const routeIds=['west','east'] as const
export const stops=['gate','turn','dock'] as const
export type Stop=typeof stops[number]
export type View='overview'|'plan'|Stop
export type Point=readonly [number,number,number]
export const gateZ=14.0
export const crossZ=-1.35
export const site={left:-25.5,right:25.5,north:-19,south:21} as const

export const vehicle={
  front:5.75,rear:1.85,width:2.85,bodyWidth:2.50,wheelbase:4.45,maxSteer:32,bed:1.13,
} as const
export const loads={tall:{label:'高车厢',height:3.82},low:{label:'低车厢',height:3.48}} as const
export type LoadId=keyof typeof loads
export const dock={x:1.30,z:-10.70,bumperZ:-10.48,width:3.63,depth:11.75,offset:.08,gap:.10,level:1.16,adjustment:.18} as const

export const loadIds=['tall','low'] as const
export type Metric={label:string;available:number;required:number;margin:number;unit:'m'|'°'}
const compare=(label:string,available:number,required:number,unit:Metric['unit']='m'):Metric=>
  ({label,available,required,margin:available-required,unit})

export function turnCenter(id:RouteId){
  const {x,side,radius}=routes[id]
  return [x+side*radius,crossZ+radius] as const
}

export function pointOnTurn(id:RouteId,radius:number,angle:number,y=0):Point{
  const [x,z]=turnCenter(id)
  return [x-routes[id].side*radius*Math.cos(angle),y,z-radius*Math.sin(angle)]
}

export function turnPose(id:RouteId,angle:number){
  return {position:pointOnTurn(id,routes[id].radius,angle),yaw:-routes[id].side*angle}
}

export function sweptRadii(id:RouteId){
  const {radius}=routes[id]
  const half=vehicle.width/2
  return {
    inner:radius-half,
    outer:Math.hypot(radius+half,Math.max(vehicle.front,vehicle.rear)),
  }
}

export function sweepAngles(id:RouteId){
  const inner=sweptRadii(id).inner
  return [Math.atan2(-vehicle.rear,inner),Math.PI/2+Math.atan2(vehicle.front,inner)] as const
}

export function sweepAtAngle(id:RouteId,azimuth:number){
  const near=routes[id].radius-vehicle.width/2,far=routes[id].radius+vehicle.width/2
  const first=Math.max(azimuth-Math.PI/2,Math.atan2(-vehicle.rear,near))
  const last=Math.min(azimuth,Math.atan2(vehicle.front,near))
  if(first>last+1e-9)return null
  const inner=near/Math.cos(Math.min(last,Math.max(first,0)))
  const outer=Math.max(...[first,last,Math.atan2(-vehicle.rear,far),Math.atan2(vehicle.front,far)]
    .filter(angle=>angle>=first&&angle<=last)
    .map(angle=>Math.min(far/Math.cos(angle),angle>0?vehicle.front/Math.sin(angle):angle<0?-vehicle.rear/Math.sin(angle):Infinity)))
  return {inner,outer:Math.max(inner,outer)}
}

export function metrics(route:RouteId,load:LoadId,stop:Stop):Metric[]{
  const lane=routes[route]
  if(stop==='gate')return [
    compare('顶部净空',lane.height,loads[load].height),
    compare('最小单侧净空',lane.width/2,vehicle.width/2),
  ]
  if(stop==='turn'){
    const envelope=sweptRadii(route)
    return [
    compare('内缘余量',envelope.inner,lane.inner),
    compare('外缘余量',lane.outer,envelope.outer),
      compare('转向余量',vehicle.maxSteer,Math.atan(vehicle.wheelbase/lane.radius)*180/Math.PI,'°'),
    ]
  }
  return [
    compare('最小单侧余量',dock.width/2,vehicle.width/2+Math.abs(dock.offset)),
    compare('前端余量',dock.depth,vehicle.front+vehicle.rear+dock.gap),
    compare('调节板行程余量',dock.adjustment,Math.abs(dock.level-vehicle.bed)),
  ]
}

// The two physical clearances summarize the gate and turn. Steering and the
// leveller are feasibility checks with separate units and meanings.
export function bottleneck(route:RouteId,load:LoadId,stop:Stop){
  const all=metrics(route,load,stop)
  const comparable=all.slice(0,2)
  return comparable.reduce((tight,metric)=>metric.margin<tight.margin?metric:tight)
}
export function status(route:RouteId,load:LoadId,stop:Stop){
  return metrics(route,load,stop).some(metric=>metric.margin<-.00001)?'blocked':'fits'
}
export function routeStatus(route:RouteId,load:LoadId){
  return stops.some(stop=>status(route,load,stop)==='blocked')?'blocked':'fits'
}

export function stopTitle(route:RouteId,stop:Stop){
  return {gate:routes[route].gate,turn:'弯道扫掠',dock:'D1 卸货位'}[stop]
}

export function stopPoint(route:RouteId,stop:Stop):Point{
  const lane=routes[route]
  if(stop==='gate')return [lane.x,lane.height+.25,gateZ]
  if(stop==='turn')return pointOnTurn(route,lane.radius,Math.PI/4,.22)
  return [dock.x,dock.level+3.0,dock.z+.3]
}

export function distance(value:number,signed=false,unit:Metric['unit']='m',digits=2){
  const scale=10**digits
  const rounded=Math.round((Math.abs(value)+1e-9)*scale)/scale
  const sign=rounded===0?'':value<0?'−':signed?'+':''
  return sign+rounded.toFixed(digits)+(unit==='°'?'°':' m')
}

export const stopNotes={
  gate:'门岗按居中直行核对，横向车宽包含后视镜。',
  turn:'后轴沿固定半径转向。扫掠带包含车头和车尾，车宽按含后视镜的矩形外廓取值。',
  dock:'停靠位核对静态车身和调节板行程，倒车路径另需核对。',
} as const

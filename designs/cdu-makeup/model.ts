import {
  BoxGeometry, CatmullRomCurve3, CylinderGeometry, Group, LatheGeometry, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  TorusGeometry, TubeGeometry, Vector2, Vector3,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { readings, type Component, type Point, type Reading, type Route } from './data'

const steel = new MeshStandardMaterial({ color:'#a8aeac',metalness:.79,roughness:.33 })
const polished = new MeshStandardMaterial({ color:'#b7bbb6',metalness:.91,roughness:.23 })
const black = new MeshStandardMaterial({ color:'#262e31',metalness:.28,roughness:.53 })
const iron = new MeshStandardMaterial({ color:'#505c61',metalness:.65,roughness:.39 })
const hose = new MeshStandardMaterial({ color:'#273238',roughness:.65 })
const ferrite = new MeshStandardMaterial({ color:'#5a6964',metalness:.42,roughness:.50 })
const seal = new MeshStandardMaterial({ color:'#182023',roughness:.76 })
const tankInside = new MeshStandardMaterial({ color:'#4d686c',metalness:.49,roughness:.39 })
const liquid = new MeshStandardMaterial({ color:'#4d969b',metalness:.21,roughness:.24 })
const ground = new MeshStandardMaterial({ color:'#36444a',roughness:.84 })
const up = new Vector3(0,1,0), right = new Vector3(1,0,0), front = new Vector3(0,0,1)
const v = (point:Point) => new Vector3(...point)

function box(parent:Group, name:string, center:Point, size:Point, material:MeshStandardMaterial, bevel=.002) {
  const geo=bevel?new RoundedBoxGeometry(...size,2,bevel):new BoxGeometry(...size)
  const mesh=new Mesh(geo,material);mesh.name=name;mesh.position.set(...center);parent.add(mesh)
  return mesh
}

function round(parent:Group, name:string, center:Point, direction:Vector3, radius:number, length:number, material:MeshStandardMaterial, sides=40) {
  const mesh=new Mesh(new CylinderGeometry(radius,radius,length,sides),material)
  mesh.name=name;mesh.position.set(...center);mesh.quaternion.setFromUnitVectors(up,direction);parent.add(mesh)
  return mesh
}

function section(parent:Group,name:string,center:Point,direction:Vector3,profile:readonly Point2[],material:MeshStandardMaterial) {
  const mesh=new Mesh(new LatheGeometry(profile.map(([r,z])=>new Vector2(r,z)),56),material)
  mesh.position.set(...center);mesh.quaternion.setFromUnitVectors(up,direction);mesh.name=name;parent.add(mesh)
  return mesh
}
type Point2=readonly [number,number]

function ring(parent:Group,name:string,center:Point,direction:Vector3,radius:number,tube:number,material:MeshStandardMaterial) {
  const mesh=new Mesh(new TorusGeometry(radius,tube,9,50),material)
  mesh.name=name;mesh.position.set(...center);mesh.quaternion.setFromUnitVectors(front,direction);parent.add(mesh)
  return mesh
}

function curveTube(parent:Group,name:string,points:readonly Point[],radius:number,material:MeshStandardMaterial) {
  const curve=new CatmullRomCurve3(points.map(v))
  const segments=Math.max(24,Math.ceil(curve.getLength()*95))
  const mesh=new Mesh(new TubeGeometry(curve,segments,radius,14,false),material)
  mesh.name=name;parent.add(mesh)
  return curve
}

function bolt(parent:Group,center:Point,direction:Vector3,dia=.009) {
  round(parent,'Hex fastener',center,direction,dia/2,.004,polished,6)
}

function nipple(parent:Group,center:Point,axis:Vector3) {
  const a=v(center)
  const at=(distance:number)=>a.clone().addScaledVector(axis,distance).toArray()
  round(parent,'Port hex',at(0),axis,.010,.013,polished,6)
  round(parent,'Tube ferrule',at(.012),axis,.0085,.015,steel)
  ring(parent,'Ferrule shoulder',at(.019),axis,.0074,.001,polished)
}

function checkValve(parent:Group,center:Point,axis:Vector3) {
  round(parent,'Inline check valve body',center,axis,.013,.026,steel,6)
  const p=v(center)
  for(const sign of [-1,1]) {
    const end=p.clone().addScaledVector(axis,.021*sign).toArray()
    round(parent,'Check valve compression hex',end,axis,.011,.014,polished,6)
  }
}

function pump(parent:Group,z:number,name:string) {
  const group=new Group();group.name=name;parent.add(group)
  const y=.906
  box(group,'Formed steel pump bracket',[.383,.826,z],[.29,.011,.153],iron,.003)
  for(const dx of [-.07,.075])for(const dz of [-.050,.050]) {
    const x=.368+dx
    round(group,'Vibration isolator',[x,.838,z+dz],up,.015,.018,seal)
    box(group,'Pump mounting foot',[x,.849,z+dz],[.042,.008,.034],black)
    bolt(group,[x,.857,z+dz],up,.010)
  }
  round(group,'Motor shell',[.339,y,z],right,.046,.148,black,56)
  round(group,'Rolled shell end',[.267,y,z],right,.044,.015,iron)
  ring(group,'Pressed motor cover seam',[.274,y,z],right,.043,.0015,steel)
  ring(group,'Motor-to-head seam',[.412,y,z],right,.046,.0018,seal)
  section(group,'Molded diaphragm pump housing',[.425,y,z],right,
    [[0,-.012],[.050,-.012],[.055,-.006],[.061,.010],[.061,.044],[.056,.057],[.037,.063],[0,.063]],black)
  round(group,'Raised head face',[.485,y,z],right,.036,.013,iron)
  for(let i=0;i<6;i++){
    const a=(i+.5)*Math.PI/3
    const yy=y+.050*Math.cos(a),zz=z+.050*Math.sin(a)
    box(group,'Molded body screw boss',[.453,yy,zz],[.057,.016,.016],black,.006)
    bolt(group,[.485,yy,zz],right,.010)
  }
  for(const dz of [-.044,.044]){
    round(group,'Molded port boss',[.496,.925,z+dz],right,.014,.025,black)
    nipple(group,[.516,.925,z+dz],right)
  }
  box(group,'Motor identification plate',[.337,.946,z+.018],[.061,.002,.030],steel,.001)
  round(group,'Motor cable gland',[.255,.896,z],right,.009,.012,seal)
  curveTube(group,'Motor cable to harness',[[.25,.896,z],[.227,.873,z],[.23,.85,z-.02],[.25,.843,z-.081]],.0035,seal)
  return group
}

function portAndWand(parent:Group) {
  box(parent,'Bulkhead bracket',[.50,.927,.514],[.084,.079,.009],iron,.004)
  box(parent,'Bulkhead bracket folded mounting ear',[.548,.925,.503],[.025,.076,.026],iron,.002)
  bolt(parent,[.548,.951,.518],front)
  for(const x of [.469,.530])bolt(parent,[x,.951,.520],front)
  round(parent,'Bulkhead fitting hex',[.50,.925,.523],front,.020,.018,polished,6)
  section(parent,'Self-sealing P5 socket',[.50,.925,.539],front,
    [[.008,-.014],[.014,-.014],[.019,-.009],[.019,.020],[.016,.027],[.011,.028],[.011,.014],[.008,.012],[.008,-.014]],steel)
  round(parent,'Socket release sleeve',[.50,.925,.548],front,.020,.017,polished)
  for(let i=0;i<36;i++){
    const a=2*Math.PI*i/36
    const rib=box(parent,'Release sleeve grip',[.50+.020*Math.cos(a),.925+.020*Math.sin(a),.548],[.0015,.002,.012],iron,0)
    rib.rotation.z=a
  }
  ring(parent,'Coupling sleeve seam',[.50,.925,.557],front,.018,.0012,seal)
  round(parent,'Wand hose plug shoulder',[.50,.925,.576],front,.012,.025,polished,6)
  round(parent,'Hose gland ferrule',[.50,.925,.596],front,.011,.027,steel)
  for(const z of [.586,.597,.605])ring(parent,'Crimped ferrule ridge',[.50,.925,z],front,.010,.001,polished)

  const vessel=[.79,.235,1.01] as const
  section(parent,'External supply container',vessel,up,
    [[0,-.234],[.100,-.234],[.115,-.22],[.139,.02],[.138,.039],[.132,.046],[.124,.042],[.126,.025],[.103,-.214],[0,-.216]],ferrite)
  ring(parent,'Rolled container rim',[.79,.278,1.01],up,.132,.005,iron)
  round(parent,'Example fluid surface',[.79,.194,1.01],up,.121,.007,liquid,64)
  const wandStart=v([.806,.073,1.025]),wandEnd=v([.762,.399,1.016])
  const delta=wandEnd.clone().sub(wandStart), length=delta.length(), direction=delta.normalize()
  round(parent,'Stainless filling wand',wandStart.clone().lerp(wandEnd,.5).toArray(),direction,.0085,length,steel)
  round(parent,'Wand inlet screen sleeve',wandStart.clone().addScaledVector(direction,.012).toArray(),direction,.012,.040,iron)
  for(let i=0;i<5;i++)ring(parent,'Inlet screen slot',wandStart.clone().addScaledVector(direction,-.001+.006*i).toArray(),direction,.0119,.00075,seal)
  nipple(parent,wandEnd.toArray(),direction)
  return wandEnd.clone().addScaledVector(direction,.018).toArray()
}

function reservoir(tank:Group,level:Group) {
  const centerX=.378, centerZ=.217, base=.215, top=.637, width=.192, depth=.31
  const innerY=(top+base)/2
  box(tank,'Reservoir folded front',[centerX,innerY,centerZ+.152],[width,top-base,.006],steel,.0025)
  box(tank,'Reservoir folded rear',[centerX,innerY,centerZ-.152],[width,top-base,.006],steel,.0025)
  box(tank,'Reservoir far wall',[centerX-.094,innerY,centerZ],[.006,top-base,depth],steel)
  box(tank,'Fixed inlet-side return flange',[centerX+.093,innerY,.103],[.008,top-base,.087],steel)
  const panel=box(tank,'Reservoir inspection-side cover',[centerX+.093,innerY,.210],[.007,top-base,.127],steel)
  box(tank,'Fixed sensor mounting strip',[centerX+.093,innerY,.323],[.010,top-base,.092],iron)
  box(tank,'Reservoir rolled lid',[centerX,top,centerZ],[width+.010,.012,depth+.013],polished,.003)
  box(tank,'Reservoir base',[centerX,base,centerZ],[width+.010,.013,depth+.013],steel)
  box(tank,'Reservoir mounting bracket',[centerX,.195,.214],[width+.057,.016,depth+.038],iron)
  for(const x of [centerX-.106,centerX+.107])for(const z of [.074,.361])bolt(tank,[x,.209,z],up)
  for(const y of [base+.025,top-.024]){
    box(tank,'Pressed tank stiffener',[centerX-.092,y,centerZ],[.005,.012,depth-.010],polished)
    box(tank,'Welded side rim',[.474,y,.214],[.009,.009,.289],polished)
    for(const z of [.282,.358])bolt(tank,[.479,y,z],right)
  }
  round(tank,'Breather weld socket',[.375,.650,.175],up,.020,.014,steel,6)
  round(tank,'Breather neck',[.375,.668,.175],up,.010,.026,polished)
  round(tank,'Breather screened cap',[.375,.688,.175],up,.023,.016,iron)
  ring(tank,'Breather separation seam',[.375,.683,.175],up,.021,.0013,seal)
  round(tank,'Breather cover',[.375,.698,.175],up,.020,.007,polished)
  const inside=box(tank,'Coolant level in section',[centerX,.3,centerZ],[.174,1,.285],liquid,0)
  const back=box(tank,'Tank interior lining',[centerX-.088,innerY,centerZ],[.002,top-base-.020,.290],tankInside)
  box(tank,'Sensor harness channel',[.498,.438,.389],[.026,.398,.021],black)
  for(const y of [.270,.588])box(tank,'Harness channel saddle',[.485,y,.379],[.028,.021,.021],steel)
  curveTube(tank,'Sensor harness return',[[.498,.632,.389],[.500,.668,.389],[.486,.706,.384],[.452,.752,.379],[.445,.813,.376]],.005,seal)
  const sensorParts:Record<string,Group>={}
  for(const [key,reading] of Object.entries(readings)) {
    const group=new Group();group.name=reading.name;level.add(group);sensorParts[key]=group
    const p=reading.height
    round(group,'Sensor port weld ferrule',[.477,p,.322],right,.016,.011,steel)
    round(group,'Sensor lock nut',[.488,p,.322],right,.013,.014,polished,6)
    round(group,'Level switch body',[.510,p,.322],right,.0105,.023,iron)
    round(group,'Sensor plug collar',[.526,p,.322],right,.011,.010,polished)
    round(group,'Sensor cable gland',[.539,p,.322],right,.007,.018,seal)
    round(group,'Sensor probe stem',[.448,p,.322],right,.007,.050,steel)
    curveTube(group,'Sensor lead',[[.544,p,.322],[.558,p,.323],[.564,p+.010,.343],[.547,p+.019,.370],[.507,p+.019,.387]],.0029,seal)
  }
  return { panel,inside,back,sensorParts:sensorParts as Record<Reading,Group>,base }
}

function flowArrows(parent:Group, curves:CatmullRomCurve3[], color:string) {
  const material=new MeshBasicMaterial({color,depthWrite:false})
  for(const curve of curves) {
    const count=Math.max(1,Math.round(curve.getLength()/.23))
    for(let i=0;i<count;i++){
      const t=(i+.58)/count
      const position=curve.getPointAt(t)
      const direction=curve.getTangentAt(t)
      const arrow=new Mesh(new CylinderGeometry(0,.009,.026,6),material)
      arrow.position.copy(position)
      arrow.position.x+=.019
      arrow.quaternion.setFromUnitVectors(up,direction)
      parent.add(arrow)
    }
  }
}

function mountsAndContext(parent:Group) {
  box(parent,'Pump bay carrier rail',[.238,.812,.196],[.023,.058,.675],iron)
  for(const z of [.425,-.102]){
    box(parent,'Carrier upright',[.238,.504,z],[.024,.644,.036],iron)
    box(parent,'Bolted carrier foot',[.257,.183,z],[.077,.013,.064],iron)
    for(const dz of [-.020,.020])bolt(parent,[.267,.192,z+dz],up)
  }
  for(const z of [.328,.079]){
    box(parent,'Pump tray return flange',[.258,.809,z],[.046,.031,.131],iron)
    for(const dz of [-.043,.043])bolt(parent,[.239,.809,z+dz],right)
  }
  const exchangerPlate=new MeshStandardMaterial({color:'#596266',metalness:.71,roughness:.46})
  for(const x of [-.33,-.034]){
    for(let n=0;n<24;n++)box(parent,'Plate heat exchanger context lamella',[x,.475,.358+n*.0065],[.220,.53,.0055],exchangerPlate,.002)
    for(const z of [.347,.520])box(parent,'Plate exchanger end plate',[x,.475,z],[.239,.544,.015],iron,.004)
    box(parent,'Exchanger foot',[x,.193,.433],[.248,.025,.194],black)
  }
  box(parent,'Secondary header anchor',[.318,.441,-.383],[.070,.030,.240],iron)
  box(parent,'Lower support rail',[.40,.177,.19],[.344,.020,.76],iron)
}

export const focusPoints = {
  port: [[.50,.925,.552],[.50,.925,.580],[.522,.95,.518]],
  p5: [[.486,.916,.317],[.519,.925,.374],[.391,.946,.327]],
  tank: [[.47,.461,.181],[.379,.687,.174],[.476,.255,.107]],
  level: [[.523,.405,.322]],
  p4: [[.486,.916,.078],[.519,.925,.123],[.391,.946,.087]],
  outlet: [[.388,.899,-.244],[.351,.921,-.244],[.318,.951,-.245]],
} as const satisfies Record<Component,readonly Point[]>

export function createModel() {
  const root=new Group();root.name='XDU2300 filling and makeup inspection'
  const chassis=new Group(), bay=new Group();root.add(chassis,bay)
  const parts=Object.fromEntries(Object.keys(focusPoints).map(key=>[key,new Group()])) as Record<Component, Group>
  for(const [key,group] of Object.entries(parts)){group.name=key;bay.add(group)}
  const wand=portAndWand(parts.port)
  pump(parts.p5,.328,'P5 reservoir fill pump')
  pump(parts.p4,.079,'P4 secondary system fill pump')
  const tank=reservoir(parts.tank,parts.level)
  nipple(parts.tank,[.479,.548,.120],right)
  nipple(parts.tank,[.479,.252,.292],right)
  for(const [y,z] of [[.548,.120],[.252,.292]])ring(parts.tank,'Tank port weld bead',[.480,y,z],right,.013,.0018,polished)
  const intake=new Group(), makeup=new Group()
  const flow:Record<Route,Group>={intake:new Group(),makeup:new Group()}
  bay.add(intake,makeup,flow.intake,flow.makeup)
  const pathIntake=[
    curveTube(intake,'Wand to self-sealing socket',[wand,[.754,.493,1.030],[.722,.701,.958],[.614,.859,.835],[.50,.925,.656],[.50,.925,.605]],.0085,hose),
    curveTube(intake,'Socket to P5 suction',[[.50,.925,.512],[.50,.925,.476],[.557,.925,.427],[.558,.925,.396],[.531,.925,.372]],.0078,hose),
    curveTube(intake,'P5 discharge to tank',[[.531,.925,.284],[.550,.925,.284],[.554,.892,.268],[.551,.795,.222],[.541,.730,.200],[.541,.633,.200],[.536,.565,.158],[.513,.548,.120],[.495,.548,.120]],.0074,steel),
  ]
  checkValve(intake,[.541,.683,.200],up)
  const pathMakeup=[
    curveTube(makeup,'Tank bottom outlet to P4 suction',[[.495,.252,.292],[.542,.252,.292],[.573,.316,.258],[.570,.479,.239],[.570,.719,.237],[.565,.862,.175],[.553,.923,.125],[.531,.925,.123]],.0075,hose),
    curveTube(makeup,'P4 discharge to secondary header',[[.531,.925,.035],[.548,.925,.035],[.548,.918,-.042],[.523,.908,-.131],[.523,.908,-.215],[.495,.908,-.244],[.429,.908,-.244],[.393,.908,-.244]],.008,steel),
  ]
  checkValve(makeup,[.523,.908,-.173],front)
  section(parts.outlet,'Section of the secondary stainless header',[.320,.752,-.244],up,
    [[.044,-.34],[.051,-.34],[.051,.55],[.044,.55],[.044,-.34]],steel)
  for(const y of [.437,1.277]){
    round(parts.outlet,'Secondary header grooved coupling',[.32,y,-.244],up,.058,.039,iron)
    ring(parts.outlet,'Secondary header collar lip',[.32,y+.013,-.244],up,.057,.003,polished)
  }
  round(parts.outlet,'Secondary header welded boss',[.373,.908,-.244],right,.020,.030,polished)
  nipple(parts.outlet,[.381,.908,-.244],right)
  ring(parts.outlet,'Weld root at the branch',[.373,.908,-.244],right,.019,.0017,steel)
  flowArrows(flow.intake,pathIntake,'#7ddfce')
  flowArrows(flow.makeup,pathMakeup,'#edb77b')

  box(root,'Workshop floor',[0,-.026,.14],[2.7,.052,2.68],ground,.005)
  mountsAndContext(bay)
  return {root,chassis,bay,parts,flow,tank}
}

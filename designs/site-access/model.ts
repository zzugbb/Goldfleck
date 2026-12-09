import {
  BoxGeometry, BufferGeometry, CylinderGeometry, ExtrudeGeometry, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial, Path, Shape, Vector3,
} from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {dock,dockDoorPose,dockPanelCount,gateVehicleZ,gateZ,loads,pointOnTurn,routeIds,routes,site,turnCenter,vehicle,type Point,type RouteId} from './data.ts'

const finish=(name:string,color:string,roughness=.73,metalness=.06)=>new MeshStandardMaterial({name,color,roughness,metalness})
const m={
  asphalt:finish('Worn aggregate asphalt','#555954',.95),concrete:finish('Broom finished concrete','#aaa99b',.91),
  base:finish('Compacted cut fill','#736b58',.96),curb:finish('Precast concrete curb','#aeac9e',.91),
  grass:finish('Mown verge','#788361',.96),mark:finish('Traffic paint','#d5d2b3',.76),
  yellow:finish('Safety yellow powder coat','#e6aa35',.66,.20),red:finish('Red enamel and reflector','#aa4a3f',.52,.15),
  steel:finish('Galvanized structural section','#8c9999',.54,.55),metal:finish('Brushed steel fastener','#abafad',.44,.73),
  body:finish('Pearl white vehicle paint','#dbdcd4',.40,.25),dark:finish('Graphite powder coat','#38423f',.71,.31),
  wall:finish('Prefinished zinc cladding','#b7bdb9',.57,.28),roof:finish('Standing seam roof','#989d9b',.64,.35),
  seam:finish('Dark construction joint','#4c5450',.88),glass:finish('Gray tinted glazing','#466268',.20,.28),
  deep:finish('Unlit recess','#262e2c',.85),rubber:finish('Rubber bumper and tires','#272a27',.93),
  apron:finish('Trowelled apron concrete','#888982',.93),cabin:finish('Cab anti-glare trim','#2d393a',.76),
  windscreen:finish('Truck laminated gray glazing','#35494c',.27,.25),panel:finish('Overhead door painted zinc','#9ba6a4',.66,.37),
  cargo:finish('Galvanized vertical cargo side','#c2c4ba',.51,.36),step:finish('Slip-resistant steel plate','#747c76',.69,.51),
  green:finish('Unlit green dock lens','#365f54',.43,.09),signal:finish('Unlit red dock lens','#824d3c',.47,.07),
}
function group(parent:Group,name:string,at:Point=[0,0,0]){
  const g=new Group()
  g.name=name;g.position.set(...at);parent.add(g)
  return g
}
function mesh(parent:Group,name:string,geometry:BufferGeometry,material:MeshStandardMaterial,at:Point){
  const part=new Mesh(geometry,material)
  part.name=name;part.position.set(...at);parent.add(part)
  return part
}
const geometryCache=new Map<string,BufferGeometry>()
function box(parent:Group,name:string,at:Point,size:Point,material:MeshStandardMaterial,bevel=0){
  const key=size.join('/')+'/'+bevel
  let geometry=geometryCache.get(key)
  if(!geometry){
    geometry=bevel?new RoundedBoxGeometry(...size,1,bevel):new BoxGeometry(...size)
    geometryCache.set(key,geometry)
  }
  return mesh(parent,name,geometry,material,at)
}
function round(parent:Group,name:string,at:Point,r:number,h:number,material:MeshStandardMaterial,sides=24){
  const key='c/'+[r,h,sides].join('/')
  let geometry=geometryCache.get(key)
  if(!geometry){
    geometry=new CylinderGeometry(r,r,h,sides)
    geometryCache.set(key,geometry)
  }
  return mesh(parent,name,geometry,material,at)
}
function bar(parent:Group,name:string,a:Point,b:Point,width:number,material:MeshStandardMaterial,depth=width){
  const from=new Vector3(...a),to=new Vector3(...b)
  const span=to.clone().sub(from)
  const part=box(parent,name,from.lerp(to,.5).toArray(),[width,span.length(),depth],material)
  part.quaternion.setFromUnitVectors(new Vector3(0,1,0),span.normalize())
  return part
}

function bollard(parent:Group,x:number,z:number,height=1.04){
  round(parent,'Anchored bollard footplate',[x,.023,z],.145,.041,m.steel)
  round(parent,'Steel protection bollard',[x,height/2,z],.074,height,m.yellow)
  round(parent,'Black hazard band',[x,height*.77,z],.076,.105,m.dark)
  round(parent,'Bollard cap',[x,height-.019,z],.078,.052,m.yellow)
  for(let i=0;i<4;i++){
    const a=Math.PI/4+i*Math.PI/2
    round(parent,'Bollard expansion anchor',[x+Math.cos(a)*.112,.047,z+Math.sin(a)*.112],.017,.033,m.metal,6)
  }
}

function fence(parent:Group,from:number,to:number,z:number){
  for(let x=from;x<to+.01;x+=1.9)box(parent,'Fence set in concrete shoe',[x,.77,z],[.085,1.54,.087],m.steel,.007)
  for(const y of [.37,1.47])bar(parent,'Fence transverse rail',[from,y,z],[to,y,z],.052,m.steel)
  for(let x=from+.13;x<to;x+=.19)box(parent,'Palisade picket',[x,.94,z],[.027,1.24,.028],m.steel)
}

const glyphs:Record<string,readonly number[][]>={
  G:[[0,0,1,0],[0,0,0,1],[0,1,1,1],[1,0,1,.51],[1,.51,.56,.51]],
  D:[[0,0,.73,0],[0,0,0,1],[0,1,.73,1],[.73,1,1,.73],[1,.73,1,.27],[1,.27,.73,0]],
  1:[[.41,.72,.66,1],[.66,1,.66,0],[.28,0,.99,0]],
  2:[[0,1,1,1],[1,1,1,.52],[1,.52,0,.52],[0,.52,0,0],[0,0,1,0]],
}
function codeSign(parent:Group,text:string,x:number,y:number,z:number,size=.21){
  box(parent,'Number plate',[x,y,z-.018],[1.1,.46,.039],m.dark,.018)
  for(const [i,c] of [...text].entries())for(const [a,b,f,g] of glyphs[c]){
    const at=x+(i-1.085)*size*1.28
    bar(parent,'Roadside number stencil',[at+a*size,y+(b-.5)*size,z+.006],
      [at+f*size,y+(g-.5)*size,z+.006],.024,m.mark,.009)
  }
}

function kiosk(parent:Group,x:number,z:number,side:number){
  const g=group(parent,'Guard_kiosk',[x,0,z])
  box(g,'Concrete guard island',[0,.095,0],[2.48,.19,3.54],m.curb,.052)
  box(g,'Insulated lower guardhouse shell',[0,.68,0],[1.93,1.14,2.78],m.wall,.026)
  box(g,'Guard kiosk rear wall',[side*.85,1.47,0],[.20,1.95,2.78],m.wall,.015)
  box(g,'Dark interior privacy panel',[0,1.41,0],[1.80,1.29,2.67],m.deep)
  box(g,'Thermal-break roadside glazing',[side*-.972,1.63,0],[.034,1.03,2.48],m.glass)
  for(const q of [-1.27,0,1.27])box(g,'Guard kiosk window mullion',[side*-.992,1.63,q],[.066,1.18,.073],m.dark,.006)
  for(const y of [1.085,2.181])box(g,'Side glazing rail',[side*-.991,y,0],[.073,.065,2.62],m.steel,.008)
  for(const end of [-1,1]){
    box(g,'End glazing light',[0,1.64,end*1.394],[1.62,1.03,.025],m.glass,.008)
    for(const px of [-.83,.83])box(g,'End window jamb',[px,1.64,end*1.42],[.060,1.14,.055],m.dark,.006)
  }
  box(g,'Hinged guard service door',[side*.835,1.15,.84],[.241,1.96,.79],m.dark,.020)
  box(g,'Roof membrane and drip flashing',[0,2.39,0],[2.36,.18,3.21],m.roof,.025)
  box(g,'Window overhang',[side*-1.12,2.26,-.10],[.49,.085,2.98],m.steel,.013)
  for(const zz of [-1.26,1.26])box(g,'Guardhouse rain outlet',[side*.93,1.28,zz],[.064,2.19,.076],m.steel,.013)
}

function boomBarrier(parent:Group,side:number,outerEdge:number){
  const x=side*(outerEdge+.33), z=-.93
  box(parent,'Cast-in barrier mounting plinth',[x,.063,z],[.57,.126,.56],m.concrete,.019)
  box(parent,'Automatic barrier drive cabinet',[x,.625,z],[.347,.997,.371],m.yellow,.047)
  box(parent,'Barrier maintenance door gasket',[x,.578,z+.185],[.273,.697,.018],m.dark,.021)
  box(parent,'Recessed barrier maintenance door',[x,.572,z+.196],[.244,.661,.022],m.yellow,.017)
  box(parent,'Cabinet keyed latch',[x+side*.082,.680,z+.210],[.041,.094,.017],m.dark,.008)
  for(const y of [.37,.82])box(parent,'Maintenance door hinge',[x-side*.126,y,z+.214],[.055,.092,.028],m.steel,.006)
  const hub=round(parent,'Sealed barrier output shaft',[x,1.01,z+.203],.139,.113,m.dark,28)
  hub.rotation.x=Math.PI/2
  round(parent,'Galvanized spindle retaining flange',[x,1.01,z+.269],.086,.038,m.metal,24).rotation.x=Math.PI/2
  for(const side of [-1,1]){
    round(parent,'Barrier spindle bolt',[x+side*.057,1.01,z+.291],.015,.014,m.dark,6).rotation.x=Math.PI/2
  }
  const arm=group(parent,'Raised_barrier_arm',[x,1.01,z+.304])
  arm.rotation.z=side*.028
  box(arm,'Boom clamp bracket',[0,.108,0],[.152,.313,.074],m.steel,.017)
  box(arm,'Extruded aluminium barrier boom',[0,1.78,.008],[.075,3.54,.077],m.mark,.012)
  box(arm,'Weatherproof boom end cap',[0,3.548,.008],[.08,.028,.083],m.dark,.006)
  for(let i=0;i<8;i++)box(arm,'Reflective boom insert',[0,.34+i*.411,.049],[.067,.193,.011],m.red,.004)
  box(parent,'Flashing beacon lens',[x,1.157,z],[.152,.074,.133],m.yellow,.018)

  const readerX=side*(outerEdge+.29)
  round(parent,'Intercom mounting post',[readerX,.622,1.61],.047,1.245,m.dark)
  box(parent,'Intercom angled housing',[readerX,1.253,1.612],[.143,.202,.101],m.dark,.018)
  box(parent,'Intercom stainless fascia',[readerX,1.252,1.671],[.099,.157,.016],m.steel,.009)
  round(parent,'Call key',[readerX,1.207,1.686],.018,.014,m.metal,18).rotation.x=Math.PI/2
}

function gate(parent:Group,id:RouteId){
  const lane=routes[id]
  const g=group(parent,'Gate_'+id,[lane.x,0,gateZ])
  g.userData={clearWidth:lane.width,clearHeight:lane.height}
  const edge=lane.width/2
  for(const s of [-1,1]){
    const column=s*(edge+.18)
    box(g,'Clear opening foundation pedestal',[s*(edge+.29),.22,0],[.58,.44,.77],m.concrete,.025)
    box(g,'Galvanized portal column',[column,(lane.height+.19)/2,0],[.36,lane.height+.19,.35],m.steel,.009)
    box(g,'Column bolted baseplate',[column+s*.015,.46,0],[.37,.036,.64],m.dark)
    for(const z of [-.237,.237])for(const o of [-.10,.10]){
      round(g,'Gantry hex anchor',[column+o,.493,z],.027,.048,m.metal,6)
    }
    box(g,'Gantry web stiffener',[column,lane.height-.14,.187],[.245,.37,.031],m.dark,.009)
    bollard(g,s*(edge+.09),.70)
    for(let i=0;i<4;i++)box(g,'Column visibility strip',[s*(edge+.112),.70+i*.176,.181],[.137,.093,.019],i%2?m.yellow:m.dark)
  }
  box(g,'Measured clearance header',[0,lane.height+.16,0],[lane.width+.78,.32,.48],m.steel,.012)
  box(g,'Header face stiffener',[0,lane.height+.17,.253],[lane.width+.70,.074,.020],m.dark)
  codeSign(g,lane.code,0,lane.height+.255,.286)
  const out=id==='west'?-1:1
  kiosk(g,out*(edge+1.67),.23,out)
  boomBarrier(g,out,edge)
  const detector=lane.width/2-.43
  for(const z of [.42,2.33])box(g,'Inductive loop transverse cut seal',[0,.002,z],[detector*2,.006,.018],m.seam)
  for(const side of [-1,1])box(g,'Inductive loop longitudinal cut seal',[side*detector,.002,1.375],[.018,.006,1.91],m.seam)
  box(g,'Entry stop line',[0,.009,2.82],[lane.width-.31,.015,.108],m.mark)

}

function sector(parent:Group,name:string,id:RouteId,inner:number,outer:number,start:number,end:number,
  y:number,h:number,material:MeshStandardMaterial,segments=16){
  const outline=new Shape()
  for(const [r,reverse] of [[outer,false],[inner,true]] as const){
    for(let i=0;i<=segments;i++){
      const a=start+(end-start)*(reverse?1-i/segments:i/segments)
      const [x,,z]=pointOnTurn(id,r,a)
      if(!reverse&&i===0)outline.moveTo(x,-z)
      else outline.lineTo(x,-z)
    }
  }
  outline.closePath()
  const meshPart=mesh(parent,name,new ExtrudeGeometry(outline,{depth:h,bevelEnabled:false}),material,[0,y,0])
  meshPart.rotation.x=-Math.PI/2
  return meshPart
}

function curve(parent:Group,id:RouteId){
  const lane=routes[id]
  const g=group(parent,'Turn_'+id)
  g.userData={insideCurbRadius:lane.inner,outsideCurbRadius:lane.outer,rearAxleRadius:lane.radius}
  sector(g,'Grassed inside curb island',id,.02,lane.inner-.21,0,Math.PI/2,.015,.034,m.grass,52)
  const pieces=22
  for(let i=0;i<pieces;i++){
    const a=Math.PI*.5*i/pieces+.0022,b=Math.PI*.5*(i+1)/pieces-.0022
    sector(g,'Inner clear curb',id,lane.inner-.22,lane.inner,a,b,.005,.156,m.curb,4)
    sector(g,'Outer clear curb',id,lane.outer,lane.outer+.22,a,b,.005,.156,m.curb,4)
  }
  const [cx,cz]=turnCenter(id)
  for(const [r,d] of [[lane.inner,-.11],[lane.outer,.11]] as const){
    const v=lane.x+lane.side*(lane.radius-r-d)
    box(g,'Tangent curb return at approach',[v,.077,cz+1.64],[.218,.154,3.26],m.curb,.015)
    box(g,'Tangent curb return at departure',[cx+lane.side*1.18,.077,cz-r-d],[2.35,.154,.218],m.curb,.015)
  }
  const paintStart=lane.inner+.19
  for(let i=0;i<12;i++)sector(g,'Worn arc edge marking',id,paintStart,paintStart+.069,
    i*Math.PI/24+.007,(i+1)*Math.PI/24-.008,.010,.010,m.mark,5)
}

function yard(parent:Group){
  const x=(site.left+site.right)/2,z=(site.north+site.south)/2,w=site.right-site.left,d=site.south-site.north
  box(parent,'Cut terrain base',[x,-.58,z],[w,1.14,d],m.base,.043)
  const pad={left:dock.x-4.72,right:dock.x+7.15,north:dock.z-.21,south:dock.z+7.40}
  const outline=new Shape().moveTo(site.left+.018,-site.north+.02).lineTo(site.right-.018,-site.north+.02)
    .lineTo(site.right-.018,-site.south+.02).lineTo(site.left+.018,-site.south+.02).closePath()
  const opening=new Path().moveTo(pad.left,-pad.north).lineTo(pad.right,-pad.north)
    .lineTo(pad.right,-pad.south).lineTo(pad.left,-pad.south).closePath()
  outline.holes.push(opening)
  const paving=mesh(parent,'Continuous asphalt yard',new ExtrudeGeometry(outline,{depth:.084,bevelEnabled:false}),m.asphalt,[0,-.084,0])
  paving.rotation.x=-Math.PI/2
  box(parent,'Concrete dock approach apron',[(pad.left+pad.right)/2,-.046,(pad.north+pad.south)/2],
    [pad.right-pad.left,.092,pad.south-pad.north],m.apron)
  for(const cut of [pad.north+2.85,pad.north+5.58]){
    box(parent,'Sealed apron expansion joint',[(pad.left+pad.right)/2,.001,cut],[pad.right-pad.left,.004,.022],m.seam)
  }
  for(const s of [-1,1]){
    box(parent,'Site verge',[s*24.31,.025,(site.south-17.25)/2],[1.93,.052,site.south+16.95],m.grass,.026)
    for(let z0=-16.6;z0<site.south-.60;z0+=1.05)box(parent,'Jointed perimeter kerb',[s*23.30,.086,z0],[.204,.157,1.032],m.curb,.016)
  }
  box(parent,'Median lawn',[0,.028,11.63],[13.6,.056,17.80],m.grass,.030)
  for(const s of [-1,1]){
    for(let z0=3.15;z0<20.5;z0+=.93)box(parent,'Median kerb segment',[s*6.91,.076,z0],[.211,.149,.91],m.curb,.013)
  }
  for(let x0=-6.48;x0<6.6;x0+=.93)box(parent,'Kerb running along median end',[x0,.076,2.69],[.911,.149,.217],m.curb,.013)
  fence(parent,-23.97,-20.42,14.04)
  fence(parent,-13.14,13.14,14.04)
  fence(parent,21.01,24.66,14.04)
  for(const lane of Object.values(routes))for(const side of [-1,1]){
    for(let a=17.22;a<site.south-.57;a+=.93)box(parent,'Lane edge marking',[lane.x+side*2.30,.009,a],[.067,.016,.52],m.mark)
  }
  for(const [x0,z0] of [[-11.6,-6.65],[10.8,-7.12],[-5.1,18.73],[4.95,18.73]]){
    box(parent,'Steel grated trench inlet',[x0,.010,z0],[.64,.021,.37],m.dark,.018)
    for(let i=0;i<13;i++)box(parent,'Drain grating rib',[x0+(i-6)*.047,.025,z0],[.014,.023,.332],m.steel)
  }
}

function dockStairs(parent:Group){
  const x=dock.x+5.35,z=dock.z+.27
  box(parent,'Service landing',[x,1.08,z],[1.4,.18,1.0],m.step,.035)
  for(let i=0;i<6;i++){
    const y=.17*(6-i)
    box(parent,'Steel stair tread',[x,y,z+.56+i*.27],[1.22,.056,.31],m.step,.014)
    box(parent,'Tread non-slip nosing',[x,y+.018,z+.71+i*.27],[1.24,.042,.029],m.steel)
  }
  for(const side of [-1,1]){
    const u=x+side*.65
    bar(parent,'Stair stringer',[u,.15,z+2.08],[u,1.07,z+.48],.102,m.steel)
    bar(parent,'Stair handrail',[u,.92,z+2.01],[u,2.00,z+.51],.045,m.steel)
    bar(parent,'Landing handrail',[u,2.00,z+.51],[u,2.00,z-.24],.044,m.steel)
    for(const [h,k] of [[2.00,.49],[1.54,1.22],[.95,2.02]])bar(parent,'Handrail stanchion',[u,h-.87,z+k],[u,h,z+k],.045,m.steel)
  }
}
function loadingDock(parent:Group){
  const g=group(parent,'Dock_D1')
  const {x,z,level,width,depth,bumperZ}=dock
  const left=-11.9,right=13.8,back=-18.55,H=6.18
  const aperture=1.74,insideEnd=z-4.68
  for(const [a,b] of [[left,x-aperture],[x+aperture,right]]){
    box(g,'Service building side volume',[(a+b)/2,H/2,(back+z-.28)/2],[b-a,H,z-.28-back],m.wall)
    box(g,'Dock structural plinth',[(a+b)/2,level/2,z-.104],[b-a,level,.210],m.concrete,.010)
    box(g,'Profiled facade backing',[(a+b)/2,(H+level)/2,z-.135],[b-a,H-level,.270],m.wall)
    for(let v=a+.067;v<b-.045;v+=.154)box(g,'Folded facade flute',[v,(H+level)/2,z+.011],[.035,H-level-.018,.046],m.steel,.006)
  }
  box(g,'Service building rear volume',[x,H/2,(back+insideEnd)/2],[aperture*2,H,insideEnd-back],m.wall)
  box(g,'Painted loading bay back wall',[x,(H+level)/2,insideEnd+.056],[aperture*2,H-level,.108],m.seam,.006)
  box(g,'Suspended loading bay soffit',[x,5.14,(z+insideEnd)/2],[aperture*2,.074,z-insideEnd],m.dark,.008)
  box(g,'Head trim above dock opening',[x,4.44,z-.26],[aperture*2,.396,.21],m.dark,.012)
  box(g,'Pit footing below the leveller',[x,(level-.34)/2,z-.108],[aperture*2,level-.34,.214],m.concrete,.009)
  const pitHalf=.995,hingeZ=z+.165,deckBack=z-2.23
  for(const side of [-1,1]){
    const shoulder=aperture-pitHalf
    box(g,'Reinforced pit shoulder',[x+side*(pitHalf+shoulder/2),level/2,(z+insideEnd)/2],
      [shoulder,level,z-insideEnd],m.concrete,.011)
  }
  box(g,'Loading floor behind leveller',[x,level-.098,(insideEnd+deckBack)/2],[pitHalf*2,.196,deckBack-insideEnd],m.apron,.008)
  box(g,'Dock pit service floor',[x,level-.314,(deckBack+hingeZ)/2],[pitHalf*2-.026,.072,hingeZ-deckBack],m.concrete,.008)
  for(const dx of [-1.17,1.17]){
    box(g,'Dock ceiling strip housing',[x+dx,5.05,z-2.24],[.133,.081,1.94],m.dark,.013)
    box(g,'Diffused loading light lens',[x+dx,4.997,z-2.24],[.105,.027,1.81],m.body,.009)
  }
  for(const edge of [left,right]){
    for(let q=back+.05;q<z;q+=.175)box(g,'Gable cladding flute',[edge,H/2+.34,q],[.042,H-.67,.043],m.steel,.006)
    box(g,'Corner weather flashing',[edge,H/2,z+.015],[.094,H+.06,.104],m.roof,.015)
  }
  box(g,'Dock door header cladding',[x,5.22,z-.12],[aperture*2,1.91,.218],m.wall)
  for(let u=-1.61;u<1.65;u+=.155)box(g,'Header cladding fold',[x+u,5.22,z+.028],[.033,1.91,.058],m.steel,.005)
  box(g,'Membrane roof cap',[(left+right)/2,H+.045,(back+z)/2],[right-left+.24,.164,z-back+.23],m.roof,.031)
  for(let u=left+.22;u<right;u+=.61)box(g,'Standing seam roof rib',[u,H+.153,(back+z)/2],[.044,.079,z-back+.16],m.steel,.007)
  for(const u of [-5.4,8.65])box(g,'Roof skylight curb',[u,H+.23,-15.7],[1.33,.162,2.3],m.glass,.028)
  box(g,'Rain gutter',[(left+right)/2,H-.08,z+.175],[right-left+.14,.154,.295],m.steel,.033)
  for(const u of [left+.24,right-.22])box(g,'Downspout',[u,3.10,z+.224],[.122,6.07,.141],m.steel,.022)
  for(const u of [-8.2,-6.95,-5.70,-4.45])box(g,'Warehouse clerestory',[u,4.20,z+.05],[1.17,.63,.095],m.glass,.014)

  const door=group(g,'Dock_sectional_door')
  for(let i=0;i<dockPanelCount;i++){
    const panel=group(door,'Dock_door_panel_'+i,dockDoorPose(i,false).position)
    box(panel,'Insulated overhead door section',[0,0,0],[3.17,.327,.081],m.body,.009)
    box(panel,'Pressed section fold',[0,.103,.051],[3.12,.019,.027],m.steel,.004)
    for(const s of [-1,1]){
      round(panel,'Door guide roller spindle',[s*1.626,0,-.018],.034,.154,m.metal).rotation.z=Math.PI/2
      round(panel,'Nylon door track roller',[s*1.686,0,-.018],.052,.043,m.dark).rotation.z=Math.PI/2
    }
    if(i===4)for(const u of [-.83,0,.83]){
      box(panel,'Sectional door glazing gasket',[u,0,.047],[.64,.176,.021],m.dark,.021)
      box(panel,'Sectional vision panel',[u,0,.058],[.59,.136,.019],m.glass,.018)
    }
  }
  for(const side of [-1,1]){
    const px=x+side*1.61
    box(g,'Sectional jamb seal',[px,level+1.43,z-.194],[.128,2.86,.076],m.dark,.011)
    box(g,'Vertical sectional guide channel',[x+side*1.69,level+1.43,z-.344],[.067,2.86,.132],m.steel,.008)
    const railX=x+side*1.69
    const railDepth=z-.37
    for(let i=0;i<8;i++){
      const a=(i/8)*Math.PI/2,b=((i+1)/8)*Math.PI/2
      const elbow=(angle:number):Point=>[railX,level+2.77+.33*Math.sin(angle),railDepth-.33*(1-Math.cos(angle))]
      bar(g,'Curved overhead door track',elbow(a),elbow(b),.057,m.steel,.085)
    }
    box(g,'Horizontal sectional guide channel',[railX,level+3.10,z-2.12],[.083,.079,2.84],m.steel,.009)
    bar(g,'Suspended guide bracket',[railX,level+3.13,z-2.97],[railX,5.27,z-2.97],.041,m.steel)
    box(g,'Dock shelter side pad',[x+side*1.79,level+1.30,z+.13],[.244,2.61,.357],m.rubber,.038)
    box(g,'Dock shelter sight line',[x+side*1.795,level+.63,z+.321],[.052,.88,.019],m.yellow)
    const ux=x+side*1.22
    box(g,'Structural dock bumper mount',[ux,level-.195,z+.036],[.447,.420,.081],m.steel,.029)
    const bumper=group(g,'Laminated rubber dock buffer',[ux,level-.195,z])
    for(let j=0;j<4;j++)box(bumper,'Independent reinforced rubber lamina',
      [0,(j-1.5)*.081,(bumperZ-z)/2],[.367,.074,bumperZ-z],m.rubber,.013)
    for(const dx of [-.177,.177]){
      box(bumper,'Buffer clamp bracket',[dx,0,(bumperZ-z)/2],[.029,.343,bumperZ-z-.018],m.steel,.005)
      const bolt=round(bumper,'Recessed dock buffer retaining bolt',[dx,0,bumperZ-z-.013],.012,.016,m.metal,6)
      bolt.rotation.x=Math.PI/2
    }
    bollard(g,x+side*(width/2+.32),z+.95,.90)
    box(g,'Painted parking alignment line',[x+side*(width/2+.0375),.016,bumperZ+depth/2],[.075,.024,depth],m.mark)
    for(let i=0;i<5;i++)box(g,'Safety edge stripe',[x+side*1.47,.031,z+.74+i*.129],[.17,.026,.053],i%2?m.dark:m.yellow)
  }
  box(g,'Dock shelter header',[x,level+2.83,z+.095],[3.77,.429,.431],m.rubber,.036)
  const hood=box(g,'Sloped dock weather canopy',[x,level+3.24,z+.35],[4.25,.133,1.02],m.roof,.016)
  hood.rotation.x=-.10
  codeSign(g,'D1',x,level+3.54,z+.102,.18)

  const deckLength=hingeZ-deckBack
  const deckY=level-.027
  for(const side of [-1,1]){
    box(g,'Steel curb angle in leveller recess',[x+side*.977,level-.067,(deckBack+hingeZ)/2],
      [.036,.132,deckLength],m.steel,.006)
  }
  box(g,'Dock leveller steel deck',[x,deckY,(deckBack+hingeZ)/2],[1.89,.054,deckLength],m.step,.012)
  box(g,'Folded resting leveller lip',[x,level-.203,hingeZ+.022],[1.86,.355,.043],m.steel,.012)
  round(g,'Lip hinge pin',[x,level-.048,hingeZ+.023],.028,1.79,m.dark,26).rotation.z=Math.PI/2
  for(let i=0;i<8;i++)round(g,'Leveller hinge knuckle',[x+(i-3.5)*.229,level-.048,hingeZ+.023],
    .041,.131,m.metal,20).rotation.z=Math.PI/2
  for(let i=0;i<15;i++)for(let j=0;j<22;j++){
    const rib=box(g,'Tread plate diamond',[x+(i-7)*.121,level+.003,deckBack+.102+j*.102],[.047,.009,.016],m.steel)
    rib.rotation.y=(i+j)%2?.53:-.53
  }
  const lightX=x-2.24
  box(g,'Weatherproof dock traffic signal',[lightX,2.61,z+.089],[.222,.411,.167],m.dark,.032)
  for(const [y,material] of [[2.70,m.signal],[2.51,m.green]] as const){
    round(g,'Recessed dock signal lens',[lightX,y,z+.18],.062,.034,material).rotation.x=Math.PI/2
    box(g,'Dock signal lens hood',[lightX,y+.069,z+.198],[.156,.046,.125],m.dark,.015)
  }
  box(g,'Dock controls with sloped hood',[lightX,1.82,z+.082],[.251,.316,.155],m.steel,.026)
  for(const y of [1.85,1.754])round(g,'Dock control button',[lightX,y,z+.174],.022,.024,y>1.80?m.dark:m.red,18).rotation.x=Math.PI/2
  box(g,'Pedestrian service door frame',[x+5.35,2.26,z+.054],[1.12,2.22,.111],m.dark,.018)
  box(g,'Steel personnel door',[x+5.35,2.245,z+.131],[.982,2.12,.098],m.roof,.021)
  box(g,'Personnel door lever',[x+5.65,2.01,z+.194],[.144,.035,.041],m.metal,.006)
  dockStairs(g)
}

function wheel(parent:Group,name:string,x:number,z:number,front:boolean){
  const unit=group(parent,name,[x,.466,z])
  const s=Math.sign(x)
  round(unit,'Commercial outer tyre',[0,0,0],.462,front?.262:.231,m.rubber,48).rotation.z=Math.PI/2
  if(!front){
    round(unit,'Inboard dual-drive tyre',[-s*.261,0,0],.462,.231,m.rubber,48).rotation.z=Math.PI/2
    round(unit,'Dual wheel spacer drum',[-s*.128,0,0],.226,.047,m.dark,24).rotation.z=Math.PI/2
  }
  for(const [r,h,offset,finishMaterial] of [[.285,.035,.145,m.steel],[.178,.048,.177,m.dark],[.090,.066,.196,m.metal]] as const){
    round(unit,'Pressed steel wheel and hub',[s*offset,0,0],r,h,finishMaterial,30).rotation.z=Math.PI/2
  }
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4
    const nut=round(unit,'Wheel retaining nut',[s*.189,Math.cos(a)*.135,Math.sin(a)*.135],.025,.029,m.metal,6)
    nut.rotation.z=Math.PI/2
  }
  for(let i=0;i<25;i++){
    const a=i*2*Math.PI/25
    const rib=box(unit,'Truck tire tread shoulder',[s*.122,.454*Math.cos(a),.454*Math.sin(a)],[.058,.015,.046],m.rubber)
    rib.rotation.x=a
  }
}

function glassPanel(parent:Group,name:string,corners:readonly Point[],material:MeshStandardMaterial){
  const geometry=new BufferGeometry()
  geometry.setAttribute('position',new Float32BufferAttribute(corners.flat(),3))
  geometry.setIndex([0,1,2,2,1,3])
  geometry.computeVertexNormals()
  mesh(parent,name,geometry,material,[0,0,0])
}

function cabSide(parent:Group,name:string,profile:Shape,x:number,thickness:number,material:MeshStandardMaterial,bevel=0){
  const geo=new ExtrudeGeometry(profile,{depth:thickness,bevelEnabled:bevel>0,bevelSegments:2,bevelSize:bevel,bevelThickness:bevel,curveSegments:18})
  const part=mesh(parent,name,geo,material,[x,0,0])
  part.rotation.y=Math.PI/2
  return part
}

function cab(parent:Group){
  const {front,wheelbase,width}=vehicle
  const body=new Shape().moveTo(3.30,.86).lineTo(3.28,2.56).quadraticCurveTo(3.28,2.88,3.58,2.90)
    .lineTo(5.08,2.90).quadraticCurveTo(5.202,2.90,5.225,2.74)
    .lineTo(5.42,2.085).lineTo(5.55,1.83).lineTo(5.59,1.15).lineTo(5.43,.885)
    .lineTo(wheelbase+.555,.885).lineTo(wheelbase+.555,.468)
    .absarc(wheelbase,.468,.555,0,Math.PI,false).lineTo(wheelbase-.555,.827)
    .lineTo(3.30,.86).closePath()
  cabSide(parent,'Press-formed cab with front wheel arches',body,-1.148,2.296,m.body,.025)
  box(parent,'Front energy absorbing bumper',[0,.943,-front+.094],[2.407,.294,.188],m.cabin,.043)
  box(parent,'Lower intake aperture',[0,.961,-5.671],[1.430,.114,.071],m.deep,.025)
  box(parent,'Radiator grille surround',[0,1.45,-5.577],[1.542,.460,.098],m.cabin,.039)
  box(parent,'Recess behind grille',[0,1.456,-5.628],[1.425,.362,.020],m.deep,.019)
  for(let i=0;i<6;i++)box(parent,'Commercial radiator horizontal fin',[0,1.302+i*.063,-5.652],
    [1.383,.021,.035],m.steel,.003)
  glassPanel(parent,'Wraparound windshield rubber surround',[
    [-1.076,2.075,-5.443],[-1.009,2.744,-5.247],[1.076,2.075,-5.443],[1.009,2.744,-5.247],
  ],m.cabin)
  glassPanel(parent,'Laminated cab windshield',[
    [-1.01,2.121,-5.438],[-.947,2.701,-5.269],[1.01,2.121,-5.438],[.947,2.701,-5.269],
  ],m.windscreen)
  bar(parent,'Black pressed windshield cowl',[-1.04,2.073,-5.458],[1.04,2.073,-5.458],.061,m.cabin,.055)
  for(const s of [-1,1]){
    bar(parent,'Windshield wiper linkage',[s*.48,2.091,-5.466],[s*.321,2.202,-5.433],.035,m.dark,.022)
    bar(parent,'Windshield rubber wiper blade',[s*.321,2.202,-5.434],[s*.891,2.168,-5.447],.030,m.cabin,.019)
    box(parent,'Headlamp surround',[s*.976,1.223,-5.564],[.401,.236,.143],m.cabin,.030)
    box(parent,'Clear headlamp reflector',[s*.969,1.222,-5.636],[.287,.167,.048],m.steel,.024)
    box(parent,'Amber corner signal',[s*1.146,1.242,-5.561],[.048,.128,.142],m.yellow,.015)
    box(parent,'Cab roof marker light',[s*.865,2.924,-4.808],[.102,.051,.151],m.yellow,.011)
    const frame=new Shape().moveTo(3.62,2.085).lineTo(5.447,2.085)
      .lineTo(5.256,2.749).lineTo(3.62,2.749).closePath()
    const glass=new Shape().moveTo(3.667,2.132).lineTo(5.381,2.132)
      .lineTo(5.217,2.704).lineTo(3.667,2.704).closePath()
    cabSide(parent,'Cab door glazing reveal',frame,s>0?1.171:-1.186,.015,m.cabin)
    cabSide(parent,'Cab door side glazing',glass,s>0?1.187:-1.199,.012,m.windscreen)
    const x=s*1.185
    bar(parent,'Door lower panel seam',[x,1.29,-3.61],[x,2.07,-3.61],.014,m.seam,.018)
    bar(parent,'Cab vent window divider',[x+s*.021,2.137,-4.96],[x+s*.021,2.704,-4.88],.043,m.cabin,.026)
    box(parent,'Recessed cab door pull',[x,1.846,-3.836],[.041,.075,.236],m.dark,.010)
    box(parent,'Brushed cab door lever',[x+s*.028,1.847,-3.835],[.029,.025,.144],m.steel,.005)
    const mirrorX=s*(width/2-.042)
    bar(parent,'Mirror stanchion',[s*1.148,2.274,-5.178],[mirrorX,2.335,-5.36],.041,m.dark)
    box(parent,'Mirror housing with measured projection',[mirrorX,2.391,-5.382],[.084,.302,.248],m.cabin,.029)
    box(parent,'Mirror glass',[mirrorX,2.394,-5.258],[.071,.235,.029],m.steel,.010)
  }
}

function truck(parent:Group){
  const g=group(parent,'Vehicle',[routes.west.x,0,gateVehicleZ(false)])
  const {front,rear,bodyWidth,wheelbase,width,bed,frontTrack}=vehicle
  g.userData={bumperLength:front+rear,mirrorWidth:width,boxHeight:loads.tall.height,wheelbase}
  for(const x of [-.53,.53])box(g,'Truck ladder chassis rail',[x,.77,-1.82],[.155,.191,6.68],m.dark,.020)
  box(g,'Loading floor and underrun beams',[0,bed-.082,.00],[bodyWidth,.162,3.48],m.dark,.019)
  box(g,'Cargo load floor frames',[0,bed-.07,-.82],[2.46,.141,5.32],m.step,.011)
  box(g,'Rear underrun guard',[0,.54,rear-.046],[2.43,.156,.092],m.steel,.016)
  for(const z of [-wheelbase,0]){
    round(g,'Transverse axle tube',[0,.465,z],.077,1.91,m.dark,24).rotation.z=Math.PI/2
  }
  round(g,'Cast rear differential housing',[0,.47,0],.185,.29,m.dark,30).rotation.z=Math.PI/2
  for(const side of [-1,1]){
    box(g,'Rear running lamp housing',[side*1.02,.787,rear-.035],[.373,.142,.070],m.dark,.015)
    box(g,'Rear tail lamp lens',[side*1.04,.794,rear-.011],[.222,.088,.012],m.red,.007)
    box(g,'Fuel tank with pressed ends',[side*.90,.79,-2.36],[.43,.526,.91],m.steel,.092)
    for(const z of [-2.70,-2.02])box(g,'Fuel tank retaining band',[side*.900,.795,z],[.449,.553,.039],m.dark,.046)
    box(g,'Cab lower step',[side*1.06,.68,-3.47],[.381,.176,.735],m.step,.048)
    box(g,'Cab upper step',[side*1.12,.89,-3.43],[.24,.111,.59],m.steel,.022)
    box(g,'Side underrun rail',[side*1.08,.521,-1.995],[.082,.134,2.38],m.steel,.013)
    for(const z of [-wheelbase,0]){
      bar(g,'Leaf spring assembly',[side*.66,.569,z-.46],[side*.66,.518,z],.096,m.dark,.087)
      bar(g,'Leaf spring assembly',[side*.66,.518,z],[side*.66,.569,z+.46],.096,m.dark,.087)
      bar(g,'Suspension damper',[side*.70,.49,z+.123],[side*.63,.78,z+.275],.063,m.steel)
    }
    box(g,'Rear wheel spray flap',[side*.941,.455,.545],[.506,.602,.045],m.rubber,.011)
    box(g,'Wheel spray flap steel hanger',[side*.939,.743,.509],[.512,.078,.086],m.steel,.008)
    wheel(g,'Steering_'+(side<0?'left':'right'),side*frontTrack/2,-wheelbase,true)
    wheel(g,'Drive_'+(side<0?'left':'right'),side*1.01,0,false)
  }
  cab(g)
  const body=group(g,'Height_adjustable_cargo',[0,bed,0])
  const cargoLength=5.22, cargoCenter=rear-cargoLength/2-.07
  const cargoH=loads.tall.height-bed
  box(body,'Insulated cargo shell',[0,cargoH/2-.014,cargoCenter],[bodyWidth,cargoH-.028,cargoLength],m.cargo,.038)
  box(body,'Seamed cargo roof',[0,cargoH-.021,cargoCenter],[bodyWidth,.042,cargoLength+.012],m.body,.012)
  for(const side of [-1,1]){
    const x=side*(bodyWidth/2+.001)
    for(const y of [.123,cargoH-.13])box(body,'Extruded rub rail',[x,y,cargoCenter],[.042,.076,cargoLength-.16],m.steel,.010)
    for(let i=0;i<9;i++){
      const z=cargoCenter+(i-4)*.557
      box(body,'Cargo skin pressed seam',[x,cargoH*.54,z],[.014,cargoH-.34,.025],m.steel,.003)
      box(body,'Amber side conspicuity reflector',[x,.208,z],[.029,.048,.097],m.yellow,.005)
    }
    const back=rear-.076
    box(body,'Rear cargo perimeter gasket',[side*.622,cargoH/2,back-.027],[1.220,cargoH-.086,.042],m.dark,.013)
    box(body,'Rear cargo door skin',[side*.622,cargoH/2,back],[1.185,cargoH-.134,.058],m.body,.013)
    for(const y of [.43,cargoH*.51,cargoH-.43])box(body,'Heavy rear door hinge',[side*1.126,y,back+.041],[.191,.071,.050],m.steel,.013)
    round(body,'Cargo door closing rod',[side*.40,cargoH*.50,back+.045],.022,cargoH-.34,m.steel)
    box(body,'Door cam locking handle',[side*.318,.82,back+.051],[.192,.045,.039],m.dark,.009)
    for(const y of [.246,cargoH-.245])box(body,'Stamped locking bar keeper',[side*.40,y,back+.041],[.117,.074,.048],m.metal,.009)
    for(const z of [cargoCenter-cargoLength/2+.105,cargoCenter+cargoLength/2-.105]){
      box(body,'Riveted cargo corner upright',[side*1.242,cargoH/2,z],[.036,cargoH-.079,.129],m.steel,.007)
      for(let i=0;i<7;i++){
        round(body,'Box skin rivet',[side*1.266,.22+i*(cargoH-.44)/6,z],.009,.009,m.metal,10).rotation.z=Math.PI/2
      }
    }
  }
  return g
}

export function buildModel(){
  const root=new Group()
  root.name='Site_access_sample_m'
  root.userData={units:'metres',source:'sample site / two entrances and one static dock'}
  yard(root)
  for(const id of routeIds){
    gate(root,id)
    curve(root,id)
  }
  loadingDock(root)
  truck(root)
  return root
}

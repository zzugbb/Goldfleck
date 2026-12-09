import {
  BoxGeometry, CylinderGeometry, ExtrudeGeometry, Group, Mesh, MeshStandardMaterial, Shape, Vector3,
  type BufferGeometry,
} from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {dock,gateZ,loads,pointOnTurn,routeIds,routes,site,turnCenter,vehicle,type Point,type RouteId} from './data.ts'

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
  deep:finish('Unlit recess','#262e2c',.85),rubber:finish('Rubber bumper and tires','#282b27',.92),
  cargo:finish('Galvanized vertical cargo side','#c2c4ba',.51,.36),step:finish('Slip-resistant steel plate','#747c76',.69,.51),
  green:finish('Green dock status lens','#619269',.34,.09),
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
  const pedestal=out*(edge+.29)
  box(g,'Automatic barrier drive cabinet',[pedestal,.62,-.82],[.36,.96,.38],m.yellow,.046)
  box(g,'Motor housing door',[pedestal,.619,-.619],[.271,.669,.024],m.dark,.018)
  const arm=group(g,'Raised barrier arm',[pedestal,1.0,-.581])
  box(arm,'Aluminium barrier extrusion',[0,1.59,0],[.080,3.18,.077],m.mark,.012)
  for(let i=0;i<7;i++)box(arm,'Retroreflective barrier insert',[0,.31+i*.413,.042],[.076,.196,.009],m.red)
  box(g,'Drive inductive loop seal',[0,.009,.82],[lane.width-.34,.012,.045],m.seam)
  for(const z of [1.69,1.88])box(g,'Entry stop line',[0,.012,z],[lane.width-.31,.022,.068],m.mark)
  for(const x of [-edge-.23,edge+.23])round(g,'Reader post',[x,.59,1.55],.048,1.18,m.dark)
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
  box(parent,'Continuous asphalt yard',[x,-.042,z],[w-.035,.084,d-.04],m.asphalt,.014)
  for(const s of [-1,1]){
    box(parent,'Site verge',[s*24.31,.025,1.42],[1.93,.052,37.2],m.grass,.026)
    for(let z0=-16.6;z0<20;z0+=1.05)box(parent,'Jointed perimeter kerb',[s*23.30,.086,z0],[.204,.157,1.032],m.curb,.016)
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
    for(let a=17.22;a<21;a+=.93)box(parent,'Lane edge marking',[lane.x+side*2.30,.009,a],[.067,.016,.52],m.mark)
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
  box(g,'Service building steel shell',[(left+right)/2,H/2,(back+z-.57)/2],[right-left,H,z-.57-back],m.wall)
  for(const [a,b] of [[left,x-.935],[x+.935,right]]){
    box(g,'Dock structural plinth',[(a+b)/2,level/2,z-.104],[b-a,level,.210],m.concrete,.010)
  }
  box(g,'Pit footing below the leveller',[x,(level-.31)/2,z-.108],[1.87,level-.31,.214],m.concrete,.009)
  const aperture=1.74
  for(const [a,b] of [[left,x-aperture],[x+aperture,right]]){
    box(g,'Profiled facade backing',[(a+b)/2,(H+level)/2,z-.151],[b-a,H-level,.27],m.wall)
    for(let v=a+.067;v<b-.045;v+=.154)box(g,'Folded facade flute',[v,(H+level)/2,z-.007],[.042,H-level-.018,.064],m.steel,.006)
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

  box(g,'Recessed sectional door backing',[x,2.61,z-.443],[3.28,2.86,.139],m.deep)
  for(let i=0;i<8;i++){
    const y=level+.17+i*.342
    box(g,'Insulated overhead door section',[x,y,z-.34],[3.17,.327,.081],m.body,.009)
    box(g,'Pressed section fold',[x,y+.103,z-.289],[3.12,.019,.027],m.steel,.004)
  }
  for(const u of [-.83,0,.83])box(g,'Door glazing inset',[x+u,level+1.56,z-.253],[.61,.153,.036],m.glass,.021)
  for(const side of [-1,1]){
    const px=x+side*1.61
    box(g,'Sectional door frame rail',[px,level+1.43,z-.205],[.11,2.86,.156],m.steel,.009)
    box(g,'Dock shelter side pad',[x+side*1.79,level+1.30,z+.13],[.244,2.61,.357],m.rubber,.038)
    box(g,'Dock shelter sight line',[x+side*1.795,level+.63,z+.321],[.052,.88,.019],m.yellow)
    const ux=x+side*1.22
    box(g,'Structural dock bumper mount',[ux,level-.195,z+.036],[.447,.420,.081],m.steel,.029)
    box(g,'Laminated rubber dock buffer',[ux,level-.195,(bumperZ+z)/2],[.369,.348,bumperZ-z],m.rubber,.033)
    for(let j=0;j<4;j++)box(g,'Buffer laminate seam',[ux,level-.30+j*.074,bumperZ+.005],[.339,.012,.013],m.dark)
    for(const dx of [-.169,.169]){
      const bolt=round(g,'Dock bumper retaining bolt',[ux+dx,level-.20,bumperZ+.013],.026,.018,m.metal,6)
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

  box(g,'Recessed pit bed below deck',[x,level-.262,z-.115],[1.83,.063,.433],m.deep,.015)
  for(const side of [-1,1])box(g,'Leveller side guide rail',[x+side*.904,level-.113,z-.022],[.027,.187,.47],m.steel,.007)
  box(g,'Dock leveller steel deck',[x,level-.008,z+.007],[1.79,.046,.405],m.step,.012)
  box(g,'Folded resting leveller lip',[x,level-.120,z+.202],[1.75,.210,.043],m.steel,.009)
  const pin=round(g,'Lip hinge pin',[x,level-.024,z+.210],.026,1.70,m.dark)
  pin.rotation.z=Math.PI/2
  for(let i=0;i<13;i++)for(let j=0;j<6;j++){
    const rib=box(g,'Raised deck traction',[x+(i-6)*.125,level+.019,z-.138+j*.056],[.046,.010,.017],m.steel)
    rib.rotation.y=(i+j)%2?.53:-.53
  }
  for(const [px,py] of [[x-2.27,2.12],[x-2.27,2.84]]){
    box(g,'Dock interlock weatherproof housing',[px,py,z+.061],[.215,.315,.128],m.dark,.024)
    round(g,'External dock status lens',[px,py+.039,z+.136],.051,.044,py>2.5?m.red:m.green).rotation.x=Math.PI/2
  }
  box(g,'Pedestrian service door frame',[x+5.35,2.26,z+.054],[1.12,2.22,.111],m.dark,.018)
  box(g,'Steel personnel door',[x+5.35,2.245,z+.131],[.982,2.12,.098],m.roof,.021)
  box(g,'Personnel door lever',[x+5.65,2.01,z+.194],[.144,.035,.041],m.metal,.006)
  dockStairs(g)
}

function wheel(parent:Group,name:string,x:number,z:number,front:boolean){
  const unit=group(parent,name,[x,.466,z])
  const s=Math.sign(x)
  const tire=round(unit,'Commercial truck sidewall',[0,0,0],.462,front?.264:.318,m.rubber,42)
  tire.rotation.z=Math.PI/2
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

function truck(parent:Group){
  const g=group(parent,'Vehicle',[routes.west.x,0,gateZ+4.7])
  const {front,rear,bodyWidth,wheelbase,width,bed}=vehicle
  g.userData={bumperLength:front+rear,mirrorWidth:width,boxHeight:loads.tall.height,wheelbase}
  for(const x of [-.53,.53])box(g,'Truck ladder chassis rail',[x,.77,-1.82],[.155,.191,6.68],m.dark,.020)
  box(g,'Loading floor and underrun beams',[0,bed-.082,.00],[bodyWidth,.162,3.48],m.dark,.019)
  box(g,'Cargo load floor frames',[0,bed-.07,-.82],[2.46,.141,5.32],m.step,.011)
  box(g,'Rear underrun guard',[0,.54,rear-.046],[2.43,.156,.092],m.steel,.016)
  for(const side of [-1,1]){
    box(g,'Rear running lamp housing',[side*1.02,.787,rear-.035],[.373,.142,.070],m.dark,.015)
    box(g,'Rear tail lamp lens',[side*1.04,.794,rear-.011],[.222,.088,.012],m.red,.007)
    box(g,'Fuel tank with pressed ends',[side*.90,.79,-2.36],[.43,.526,.91],m.steel,.092)
    for(const z of [-2.70,-2.02])box(g,'Fuel tank retaining band',[side*.900,.795,z],[.449,.553,.039],m.dark,.046)
    box(g,'Cab lower step',[side*1.06,.68,-3.47],[.381,.176,.735],m.step,.048)
    box(g,'Cab upper step',[side*1.12,.89,-3.43],[.24,.111,.59],m.steel,.022)
    box(g,'Side underrun rail',[side*1.08,.521,-1.995],[.082,.134,2.38],m.steel,.013)
    wheel(g,'Steering_'+(side<0?'left':'right'),side*.99,-wheelbase,true)
    wheel(g,'Drive_'+(side<0?'left':'right'),side*1.01,0,false)
  }
  const cabCenter=-4.47
  box(g,'Stamped lower cab',[0,1.45,cabCenter],[2.38,1.14,2.27],m.body,.142)
  box(g,'Cab roof and upper shell',[0,2.41,cabCenter+.11],[2.34,1.17,2.01],m.body,.127)
  box(g,'Front energy absorbing bumper',[0,.93,-front+.094],[2.41,.309,.188],m.dark,.054)
  box(g,'Radiator grille recess',[0,1.55,-5.620],[1.42,.425,.077],m.dark,.027)
  for(let i=0;i<7;i++)box(g,'Fleet truck radiator grille slat',[0,1.365+i*.060,-5.667],[1.352,.022,.028],m.steel)
  const wind=box(g,'Wraparound laminated windshield',[0,2.36,-5.418],[2.092,.663,.046],m.glass,.040)
  wind.rotation.x=-.115
  const gasket=box(g,'Windshield wiper cowl',[0,2.03,-5.441],[2.107,.058,.065],m.dark,.012)
  gasket.rotation.x=-.09
  for(const side of [-1,1]){
    box(g,'Headlamp reflector assembly',[side*.965,1.229,-5.636],[.389,.240,.086],m.steel,.032)
    box(g,'Clear headlamp lens',[side*.965,1.238,-5.688],[.291,.172,.033],m.body,.022)
    box(g,'Cab door shut line',[side*1.166,1.32,-4.12],[.028,.590,.018],m.seam)
    box(g,'Cab side glass',[side*1.177,2.374,-4.72],[.042,.573,1.118],m.glass,.037)
    box(g,'Cab door handle',[side*1.196,1.779,-4.21],[.058,.043,.222],m.dark,.015)
    const mirrorX=side*(width/2-.042)
    bar(g,'Mirror mounting arm',[side*1.145,2.283,-5.21],[mirrorX,2.333,-5.39],.046,m.dark)
    box(g,'Mirror housing with measured projection',[mirrorX,2.391,-5.39],[.084,.302,.248],m.dark,.032)
    box(g,'Mirror glass',[mirrorX,2.396,-5.241],[.073,.241,.044],m.steel,.012)
  }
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
    box(body,'Rear cargo door skin',[side*.622,cargoH/2,back],[1.19,cargoH-.132,.057],m.body,.012)
    for(const y of [.43,cargoH*.51,cargoH-.43])box(body,'Heavy rear door hinge',[side*1.126,y,back+.041],[.191,.071,.050],m.steel,.013)
    round(body,'Cargo door closing rod',[side*.40,cargoH*.50,back+.045],.022,cargoH-.34,m.steel)
    box(body,'Door cam locking handle',[side*.318,.82,back+.051],[.192,.045,.039],m.dark,.009)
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

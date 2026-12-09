import {
  BoxGeometry, BufferGeometry, CylinderGeometry, ExtrudeGeometry, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial, Path, Shape, Vector3,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import {
  bays, buildings, fiberOffsets, fiberR, ground, rainR, routeIds, routes, wellIds, wells,
  type Point, type RouteId, type WellId,
} from './data.ts'

const material=(name:string,color:string,roughness=.78,metalness=.06)=>new MeshStandardMaterial({name,color,roughness,metalness})
const mat={
  aggregate:material('Cut fill','#85715b',.96), dense:material('Compacted base course','#a09784',.96),
  top:material('Weathered roadway asphalt','#454c4c',.94), walk:material('Broom finished concrete','#b0b0a2',.93),
  curb:material('Precast light granite curbstone','#a8a69a',.90), lawn:material('Mown verge','#6d7760',.98),
  white:material('Road marking paint','#c9c8ab',.92), seam:material('Dark floor and gasket seam','#3b423d',.88),
  precast:material('Precast concrete walls','#a6a396',.89), recess:material('Recessed concrete invert','#8a918b',.86),
  iron:material('Ductile iron frame','#414747',.71,.55), grip:material('Cast lid traction ribs','#5f6560',.78,.45),
  step:material('Coated manhole steps','#757d62',.55,.46),
  fiber:material('HDPE communications duct','#ae7652',.76), fiberLiner:material('Dark conduit bore','#523d31',.87),
  rain:material('Reinforced stormwater pipe','#709093',.82), rainLiner:material('Stormwater pipe inner wall','#415b60',.87),
  bell:material('Flexible penetration gasket','#394844',.88),
  light:material('Warm gray cladding','#c4c5b9',.72,.16), dark:material('Folded metal coping','#687672',.57,.47),
  side:material('Rear precast facade','#9da7a2',.81), glass:material('Smoked double glazing','#466166',.23,.30),
  interior:material('Window reveal shadow','#334748',.77), slab:material('Low roof gravel finish','#7b8379',.96),
}

function group(parent:Group,name:string) {
  const node=new Group()
  node.name=name;parent.add(node)
  return node
}
function mesh(parent:Group,name:string,geo:BufferGeometry,finish:MeshStandardMaterial,point:Point) {
  const part=new Mesh(geo,finish)
  part.name=name;part.position.set(...point)
  part.castShadow=true;part.receiveShadow=true
  parent.add(part)
  return part
}
const boxGeometries=new Map<string,BufferGeometry>()
function box(parent:Group,name:string,point:Point,size:Point,finish:MeshStandardMaterial,bevel=0) {
  const key=size.join('/')+'/'+bevel
  let geometry=boxGeometries.get(key)
  if(!geometry){
    geometry=bevel?new RoundedBoxGeometry(...size,2,bevel):new BoxGeometry(...size)
    boxGeometries.set(key,geometry)
  }
  return mesh(parent,name,geometry,finish,point)
}
function rect(outline:Path,x:number,y:number,w:number,h:number) {
  outline.moveTo(x-w/2,y-h/2).lineTo(x+w/2,y-h/2).lineTo(x+w/2,y+h/2)
    .lineTo(x-w/2,y+h/2).closePath()
}
function hole(outline:Shape,x:number,y:number,radius:number) {
  const opening=new Path()
  opening.absarc(x,y,radius,0,2*Math.PI,true)
  outline.holes.push(opening)
}
function slab(parent:Group,name:string,outline:Shape,depth:number,at:Point,finish:MeshStandardMaterial) {
  return mesh(parent,name,new ExtrudeGeometry(outline,{depth,bevelEnabled:false,curveSegments:22}),finish,at)
}
function annulus(parent:Group,name:string,outer:number,inner:number,depth:number,at:Point,finish:MeshStandardMaterial) {
  const outline=new Shape()
  outline.absarc(0,0,outer,0,2*Math.PI)
  hole(outline,0,0,inner)
  return slab(parent,name,outline,depth,at,finish)
}
function splitRing(parent:Group,front:Group,name:string,outer:number,inner:number,depth:number,y:number,finish:MeshStandardMaterial) {
  for(const [half,start] of [[parent,0],[front,Math.PI]] as const){
    const outline=new Shape()
    outline.moveTo(outer*Math.cos(start),outer*Math.sin(start))
    outline.absarc(0,0,outer,start,start+Math.PI)
    outline.lineTo(inner*Math.cos(start+Math.PI),inner*Math.sin(start+Math.PI))
    outline.absarc(0,0,inner,start+Math.PI,start,true)
    outline.closePath()
    slab(half,name,outline,depth,[0,y,0],finish).rotation.x=-Math.PI/2
  }
}
function splitRectFrame(parent:Group,front:Group,name:string,width:number,length:number,
  openingWidth:number,openingLength:number,depth:number,y:number) {
  for(const [half,direction] of [[parent,1],[front,-1]] as const){
    const x=width/2,z=length/2*direction,ix=openingWidth/2,iz=openingLength/2*direction
    const outline=new Shape()
    outline.moveTo(-x,0).lineTo(-x,z).lineTo(x,z).lineTo(x,0)
      .lineTo(ix,0).lineTo(ix,iz).lineTo(-ix,iz).lineTo(-ix,0).closePath()
    slab(half,name,outline,depth,[0,y,0],mat.iron).rotation.x=-Math.PI/2
  }
}
function fastener(parent:Group,at:Point,r=.034) {
  mesh(parent,'Recessed hex bolt',new CylinderGeometry(r,r,.009,6),mat.iron,at)
}
function soil(parent:Group,left:number,right:number,near:number,far:number) {
  const g=far-near, w=right-left, x=(left+right)/2, z=(near+far)/2
  box(parent,'Exposed compacted fill',[x,-1.443,z],[w,2.276,g],mat.aggregate)
  box(parent,'Subbase section',[x,-.172,z],[w,.264,g],mat.dense)
}
function pavement(parent:Group,left:number,right:number,near:number,far:number,finish:MeshStandardMaterial) {
  const centerX=(left+right)/2,centerZ=(near+far)/2
  const covers=Object.values(wells).filter(w=>w.x>left+.76&&w.x<right-.76&&w.z>near+.61&&w.z<far-.61)
  if(!covers.length){
    box(parent,'Paving surface',[centerX,-.020,centerZ],[right-left,.040,far-near],finish)
    return
  }
  const asphalt=new Shape()
  rect(asphalt,0,0,right-left,far-near)
  for(const cover of covers){
    const x=cover.x-centerX,y=centerZ-cover.z
    if(cover.kind==='rain')hole(asphalt,x,y,.431)
    else{
      const opening=new Path()
      rect(opening,x,y,1.503,1.205)
      asphalt.holes.push(opening)
    }
  }
  slab(parent,'Paving around actual cover openings',asphalt,.040,[centerX,-.040,centerZ],finish).rotation.x=-Math.PI/2
}

const siteIntervals=[
  ['OuterWest',ground.left,bays.west[0]],['west',...bays.west],['middle',...bays.middle],
  ['east',...bays.east],['OuterEast',bays.east[1],ground.right],
] as const

function site(root:Group) {
  box(root,'Terrain block base',[0,-2.666,-.8],[23.71,.190,14.70],mat.aggregate,.05)
  const terrace=group(root,'Terrain')
  for(const [name,left,right] of siteIntervals){
    const segment=group(terrace,'Ground_'+name)
    soil(segment,left,right,ground.cutNorth,ground.cutSouth)
    pavement(segment,left,right,ground.cutNorth,-3.60,mat.lawn)
    pavement(segment,left,right,-3.60,-2.39,mat.walk)
    pavement(segment,left,right,-2.39,2.39,mat.top)
    pavement(segment,left,right,2.39,3.53,mat.walk)
    pavement(segment,left,right,3.53,ground.cutSouth,mat.lawn)
    for(const z of [-2.38,2.38]) {
      for(let x=left;x<right-.02;x+=.77){
        const next=Math.min(right,x+.77)
        box(segment,'Jointed kerb block',[(next+x)/2,.061,z],[next-x-.008,.13,.145],mat.curb,.012)
      }
    }
    for(let x=-10.6;x<ground.right;x+=2.15){
      const start=Math.max(left,x),end=Math.min(right,x+.82)
      if(end-start>.016)box(segment,'Short road centre marking',[(start+end)/2,.004,0],[end-start,.008,.099],mat.white)
    }
    for(const z of [-3.515,3.35])box(segment,'Sidewalk joint',[(left+right)/2,.001,z],[right-left,.002,.013],mat.seam)
  }
  soil(terrace,ground.left,ground.right,ground.north,ground.cutNorth)
  pavement(terrace,ground.left,ground.right,ground.north,ground.cutNorth,mat.lawn)
  soil(terrace,ground.left,ground.right,ground.cutSouth,ground.south)
  pavement(terrace,ground.left,ground.right,ground.cutSouth,ground.south,mat.lawn)
}

function building(root:Group,key:keyof typeof buildings) {
  const b=buildings[key]
  const node=group(root,'Building_'+key.toUpperCase())
  node.position.set(b.x,0,b.z)
  const edge=b.depth/2
  box(node,'Concrete building footing',[0,-.594,key==='a'?-.065:0],[b.width+.010,1.22,b.depth-(key==='a'?.130:0)],mat.precast,.014)
  box(node,'Clad building volume',[0,b.height/2,-.065],[b.width,b.height,b.depth-.13],mat.side,.055)
  box(node,'Roof membrane and coping',[0,b.height+.063,0],[b.width+.073,.124,b.depth+.069],mat.dark,.021)
  box(node,'Inset roof field',[0,b.height+.136,0],[b.width-.221,.043,b.depth-.222],mat.slab,.010)
  for(const x of [-b.width*.43,b.width*.43]){
    box(node,'Side rainwater downspout',[x,1.83,edge+.012],[.049,3.36,.052],mat.dark,.010)
    box(node,'Facade folded corner trim',[x*1.11,b.height/2,edge-.034],[.097,b.height-.10,.097],mat.light,.005)
  }
  const windowBands=key==='a'?[1.26,2.88]:[1.42,3.18]
  for(const [j,y] of windowBands.entries()){
    box(node,'Shadow joint / ribbon-window reveal',[0,y,edge-.033],[b.width-.286,1.12,.061],mat.interior,.006)
    for(let i=0;i<6;i++){
      const x=(i-2.5)*(b.width-.47)/6
      if(j===0&&i===3){
        box(node,'Recessed access door',[x,.993,edge-.011],[.74,1.98,.067],mat.dark,.008)
        box(node,'Insulated door leaf',[x,.986,edge+.026],[.635,1.870,.022],mat.light,.008)
        box(node,'Stainless lever',[x+.202,.981,edge+.048],[.11,.022,.034],mat.iron,.006)
        box(node,'Entrance folding metal hood',[x,2.115,edge+.175],[1.05,.071,.56],mat.dark,.012)
      }else{
        box(node,'Glazing unit',[x,y,edge+.004],[(b.width-.58)/6,.92,.018],mat.glass,.005)
        box(node,'Window bottom drip',[x,y-.455,edge+.040],[(b.width-.53)/6,.047,.078],mat.light,.005)
        box(node,'Anodized light mullion',[x+.017,y,edge+.022],[.027,.92,.024],mat.dark)
      }
    }
  }
  const h=[.39,2.05,b.height-.26]
  const face=key==='a'?[.67,.59,.56]:[.76,.62,.64]
  h.forEach((y,index)=>box(node,'Folded facade panel band',[0,y,edge-.010],[b.width-.125,face[index],.065],mat.light,.008))
  for(let i=0;i<8;i++) {
    const x=(i-3.5)*(b.width-.22)/8
    box(node,'Vertical panel seam',[x,b.height-.27,edge+.025],[.013,.48,.003],mat.dark)
  }
  box(node,'Entry concrete landing',[.42,.004,edge+.294],[1.42,.028,.585],mat.walk,.012)
  if(key==='a'){
    const ports=fiberOffsets.horizontal.map(x=>wells.t01.x+x-buildings.a.x)
    const faceShape=new Shape()
    rect(faceShape,0,-.594,b.width+.010,1.22)
    for(const x of ports)hole(faceShape,x,-1.08,fiberR+.009)
    slab(node,'Punched foundation entry face',faceShape,.099,[0,0,edge-.130],mat.precast)
    for(const x of ports)annulus(node,'Entrance duct seal',fiberR+.024,fiberR-.001,.034,[x,-1.08,edge-.035],mat.bell)
  }
  const utility=group(node,'Roof_Service')
  for(const x of [-.92,.92]){
    box(utility,'Roof curb',[x,b.height+.19,-.61],[.92,.138,.71],mat.dark,.011)
    box(utility,'Folded ventilation cowl',[x,b.height+.41,-.61],[.78,.37,.61],mat.light,.024)
    for(let i=0;i<5;i++)box(utility,'Pressed cowl slot',[x,b.height+.31+i*.057,-.299],[.67,.016,.008],mat.interior)
  }
}

const chamberSize={fiber:{w:1.48,d:1.20,wall:.125},rain:{w:1.42,d:1.25,wall:.13}} as const

function wall(parent:Group,name:string,span:number,h:number,at:Point,turn:number,
  holes:readonly {u:number;y:number;r:number}[],thickness:number) {
  const outline=new Shape()
  rect(outline,0,h/2,span,h)
  for(const p of holes)hole(outline,p.u,p.y-at[1],p.r+.008)
  const part=slab(parent,name,outline,thickness,at,mat.precast)
  part.rotation.y=turn
  for(const p of holes){
    const pos:[number,number,number]=[at[0]+p.u*Math.cos(turn)+.004*Math.sin(turn),p.y,at[2]-p.u*Math.sin(turn)+.004*Math.cos(turn)]
    annulus(parent,'Flexible link seal',p.r+.021,p.r-.001,.022,pos,mat.bell).rotation.y=turn
  }
}

function vaultCover(parent:Group,front:Group,id:WellId) {
  const {kind}=wells[id]
  const lid=group(parent,'Cover_'+id)
  if(kind==='fiber'){
    splitRectFrame(parent,front,'Cast rectangular seating frame',1.488,1.19,1.125,.790,.115,-.115)
    splitRectFrame(parent,front,'Recessed rectangular lid stop',1.172,.836,1.045,.715,.022,-.060)
    box(lid,'Load-bearing rectangular lid',[0,-.014,0],[1.105,.050,.775],mat.iron,.032)
    for(const x of [-.47,.47])for(const z of [-.31,.31])fastener(lid,[x,.017,z],.025)
    for(let i=0;i<10;i++)for(let j=0;j<6;j++){
      if(j===2||j===3)continue
      const rib=box(lid,'Cast non-slip diagonal rib',[(i-4.5)*.084,.014,(j-2.5)*.107],[.044,.013,.014],mat.grip,.004)
      rib.rotation.y=(i+j)%2?.57:-.57
    }
    for(const x of [-.29,.29]){
      box(lid,'Recessed lifting eye plate',[x,.013,0],[.142,.012,.047],mat.seam,.010)
      box(lid,'Lifting slot lip',[x,.019,.022],[.123,.010,.009],mat.grip,.003)
    }
  }else{
    splitRing(parent,front,'Cast circular seating frame',.423,.352,.142,-.141,mat.iron)
    splitRing(parent,front,'Recessed lid seating ledge',.375,.330,.017,-.065,mat.iron)
    mesh(lid,'Round drain lid',new CylinderGeometry(.348,.348,.063,64),mat.iron,[0,-.017,0])
    for(let side=0;side<2;side++)for(let i=-5;i<=5;i++){
      const p=i*.053,s=Math.sqrt(.31*.31-p*p)
      box(lid,'Cast cross-hatch tread',side?[0,.018,p]:[p,.018,0],side?[s*2,.010,.009]:[.009,.010,s*2],mat.grip)
    }
    for(const x of [-.221,.221])box(lid,'Recessed lifting key',[x,.024,.004],[.067,.006,.026],mat.seam,.004)
  }
}
function rainInvert(parent:Group,id:WellId,bottom:number,w:number,d:number,th:number) {
  const centerY=id==='r01'?-1.812:-1.938
  const trough=rainR*.83
  const start=-w/2+th-.008, end=w/2-th+.008
  const vertices:number[]=[]
  const triangles:number[]=[]
  for(let step=0;step<=16;step++){
    const angle=Math.PI*step/16
    const y=centerY-Math.sin(angle)*trough, z=-Math.cos(angle)*trough
    vertices.push(start,y,z,end,y,z)
    if(step>0){
      const i=step*2
      triangles.push(i-2,i,i-1,i-1,i,i+1)
    }
  }
  const surface=new BufferGeometry()
  surface.setAttribute('position',new Float32BufferAttribute(vertices,3))
  surface.setIndex(triangles)
  surface.computeVertexNormals()
  mesh(parent,'Concave formed rain channel',surface,mat.recess,[0,0,0])
  for(const side of [-1,1]){
    const bench=new Shape()
    bench.moveTo(side*trough,bottom).lineTo(side*(d/2-th+.005),bottom)
      .lineTo(side*(d/2-th+.005),centerY+.045).lineTo(side*trough,centerY).closePath()
    slab(parent,'Sloped concrete bench',bench,end-start,[start,0,0],mat.recess).rotation.y=Math.PI/2
  }
}
function well(root:Group,id:WellId) {
  const {kind,x,z,bottom}=wells[id]
  const node=group(root,'Well_'+id)
  node.position.set(x,0,z)
  node.userData={asset:wells[id].label,system:kind}
  const front=group(node,'Section_face_'+id)
  const {w,d,wall:th}=chamberSize[kind]
  const head=kind==='fiber'?-.112:-.91,h=head-bottom
  box(node,'Precast base',[0,bottom-.081,0],[w+.11,.162,d+.12],mat.precast,.014)
  const end=[];
  if(kind==='fiber'){
    for(const z of fiberOffsets.horizontal)for(const y of fiberOffsets.elevation)end.push({u:z,y,r:fiberR})
  }else end.push({u:0,y:id==='r01'?-1.812:-1.938,r:rainR})
  const entries=id==='t01'?fiberOffsets.horizontal.map(x=>({u:x,y:-1.08,r:fiberR})):[]
  const plain:typeof end=[]
  wall(node,'West wall with cast entries',d,h,[-w/2,bottom,0],Math.PI/2,
    id==='t02'||id==='r02'?end:plain,th)
  wall(node,'East wall with cast entries',d,h,[w/2,bottom,0],-Math.PI/2,
    id==='t01'||id==='r01'?end:plain,th)
  wall(node,'North chamber wall',w-2*th,h,[0,bottom,-d/2],0,entries,th)
  wall(front,'South chamber wall',w-2*th,h,[0,bottom,d/2],Math.PI,plain,th)
  if(kind==='rain'){
    for(const [half,direction] of [[node,1],[front,-1]] as const){
      const transition=new Shape()
      const reach=d/2*direction, radius=.465
      transition.moveTo(-w/2,0).lineTo(-w/2,reach).lineTo(w/2,reach).lineTo(w/2,0)
        .lineTo(radius,0).absarc(0,0,radius,0,Math.PI*direction,direction===-1)
        .lineTo(-w/2,0).closePath()
      slab(half,'Reducer slab with access opening',transition,.145,[0,head,0],mat.precast).rotation.x=-Math.PI/2
    }
    splitRing(node,front,'Precast round riser',.558,.467,.643,head+.145,mat.precast)
    splitRing(node,front,'Riser compressible joint',.560,.466,.022,-.315,mat.bell)
    splitRing(node,front,'Concrete seating reducer ring',.558,.355,.126,-.134,mat.precast)
    rainInvert(node,id,bottom,w,d,th)
    for(let i=0;i<5;i++){
      const y=-.38-i*.28
      for(const offset of [-.117,.117])box(node,'Ladder step embed leg',[offset,y,-.431],[.019,.025,.178],mat.step,.004)
      box(node,'Coated access step',[0,y,-.350],[.257,.028,.035],mat.step,.007)
    }
  }else{
    for(const x of [-.29,.29]){
      box(node,'Duct support rail on wall',[x,-.735,-.465],[.045,.598,.032],mat.iron,.004)
      for(const y of [-.65,-.99])box(node,'Stand-off cable support',[x,y,-.384],[.071,.047,.153],mat.grip,.006)
    }
  }
  vaultCover(node,front,id)
}

function pipe(root:Group,id:RouteId) {
  const route=routes[id]
  if(!route.pipes)return
  const node=group(root,'Pipe_'+id)
  node.userData={asset:route.code,system:route.kind,position:'recorded',endpoints:[route.from,route.to]}
  for(const {radius,points} of route.pipes){
    const a=new Vector3(...points[0]),b=new Vector3(...points[1])
    const delta=b.clone().sub(a),axis=delta.clone().normalize(),span=delta.length()
    const mid=a.clone().lerp(b,.5).toArray()
    const outer=mesh(node,'Pipe jacket',new CylinderGeometry(radius,radius,span,28,1,true),mat[route.kind],mid)
    outer.quaternion.setFromUnitVectors(new Vector3(0,1,0),axis)
    const lining=mat[route.kind==='fiber'?'fiberLiner':'rainLiner'].clone()
    lining.side=2
    const inner=mesh(node,'Hollow bore wall',new CylinderGeometry(radius*.83,radius*.83,span,24,1,true),lining,mid)
    inner.quaternion.copy(outer.quaternion)
    for (const end of [a,b]){
      const ring=annulus(node,'Recessed pipe edge',radius,radius*.83,.007,end.toArray(),mat[route.kind])
      ring.quaternion.setFromUnitVectors(new Vector3(0,0,1),end===a?axis:axis.clone().negate())
    }
    const jointInterval=route.kind==='rain'?2.04:2.82
    for(let d=jointInterval;d<span-.36;d+=jointInterval){
      const collar=annulus(node,'Segment joining sleeve',radius+(route.kind==='rain'?.015:.006),radius-.001,.078,
        a.clone().addScaledVector(axis,d).toArray(),mat[route.kind])
      collar.quaternion.setFromUnitVectors(new Vector3(0,0,1),axis)
    }
  }
}

export function buildSite() {
  const root=new Group()
  root.name='Underground_Utility_Check_m'
  root.userData={units:'metres',source:'sample utility register'}
  site(root)
  for(const key of ['a','b'] as const)building(root,key)
  wellIds.forEach(id=>well(root,id))
  routeIds.forEach(id=>pipe(root,id))
  return root
}

import {
  BoxGeometry, BufferGeometry, CylinderGeometry, ExtrudeGeometry, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial, Path, Shape, Vector3,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import {
  bays, buildings, entryAConnection, fiberOffsets, fiberR, ground, rainR, routeIds, routes, wellIds, wells,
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
  rain:material('Reinforced stormwater pipe concrete','#868b83',.93), rainLiner:material('Stormwater pipe inner concrete','#555a54',.91),
  bell:material('Flexible penetration gasket','#394844',.88),
  light:material('Warm gray cladding','#c4c5b9',.72,.16), dark:material('Folded metal coping','#687672',.57,.47),
  side:material('Rear precast facade','#9da7a2',.81), glass:material('Smoked double glazing','#466166',.23,.30),
  sleeve:material('Galvanized steel sleeve','#77807a',.49,.66),
  wetproof:material('Bituminous foundation coating','#4e5350',.91,.03),
  trim:material('Powder coated window frame','#454d4c',.65,.28),
  zinc:material('Brushed stainless clamp','#929995',.43,.65),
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
  const landDepth=ground.south-ground.north
  box(root,'Terrain block base',[0,-2.666,(ground.north+ground.south)/2],[ground.right-ground.left+.01,.190,landDepth],mat.aggregate,.05)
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
  const stripEnd=ground.cutNorth
  let begin:number=ground.left
  for(const b of Object.values(buildings)){
    const gap=.018
    const left=b.x-b.width/2-gap,right=b.x+b.width/2+gap
    const back=b.z-b.depth/2-gap
    soil(terrace,begin,left,ground.north,stripEnd)
    pavement(terrace,begin,left,ground.north,stripEnd,mat.lawn)
    soil(terrace,left,right,ground.north,back)
    pavement(terrace,left,right,ground.north,back,mat.lawn)
    box(terrace,'Compacted foundation bedding',[(left+right)/2,-2.130,(back+stripEnd)/2],
      [right-left,.892,stripEnd-back],mat.aggregate)
    begin=right
  }
  soil(terrace,begin,ground.right,ground.north,stripEnd)
  pavement(terrace,begin,ground.right,ground.north,stripEnd,mat.lawn)
  const verge=group(terrace,'Foreground_verge')
  soil(verge,ground.left,ground.right,ground.cutSouth,ground.south)
  pavement(verge,ground.left,ground.right,ground.cutSouth,ground.south,mat.lawn)
}

function foundation(node:Group,key:keyof typeof buildings,edge:number) {
  const b=buildings[key]
  const base=group(node,'Foundation_'+key.toUpperCase())
  box(base,'Reinforced concrete footing slab',[0,-1.559,0],[b.width+.026,.222,b.depth+.025],mat.precast,.01)
  if(key==='b'){
    box(base,'B concrete foundation',[0,-.699,0],[b.width,1.50,b.depth],mat.precast,.018)
    return
  }

  const {x,y,wall}=entryAConnection
  const ports=fiberOffsets.horizontal.map(offset=>x+offset-b.x)
  const shell=new Shape()
  rect(shell,0,-.696,b.width,1.50)
  for(const u of ports)hole(shell,u,y,fiberR+.041)
  slab(base,'Punched foundation entry face',shell,wall,[0,0,edge-wall],mat.precast)
  for(const u of ports){
    annulus(base,'Cast-in steel sleeve',fiberR+.042,fiberR+.030,wall+.016,[u,y,edge-wall-.008],mat.sleeve)
    annulus(base,'Recessed modular compression seal',fiberR+.030,fiberR-.001,.039,[u,y,edge-.033],mat.bell)
    for(let i=0;i<8;i++){
      const angle=i*Math.PI/4, r=fiberR+.016
      const bolt=mesh(base,'Compression seal bolt',new CylinderGeometry(.0055,.0055,.012,6),mat.zinc,
        [u+Math.cos(angle)*r,y+Math.sin(angle)*r,edge+.010])
      bolt.rotation.x=Math.PI/2
    }
    annulus(base,'Interior sleeve collar',fiberR+.048,fiberR-.001,.024,[u,y,edge-wall-.027],mat.sleeve)
  }
  for(const sign of [-1,1])box(base,'Foundation side wall',[sign*(b.width/2-wall/2),-.696,-wall/2],
    [wall,1.50,b.depth-wall],mat.precast,.006)
  box(base,'Foundation return wall',[0,-.696,-edge+wall/2],[b.width-2*wall,1.50,wall],mat.precast)
  box(base,'Floor slab above service recess',[0,-.14,-wall/2],[b.width-.04,.25,b.depth-wall],mat.precast)
}

function building(root:Group,key:keyof typeof buildings) {
  const b=buildings[key]
  const node=group(root,'Building_'+key.toUpperCase())
  node.position.set(b.x,0,b.z)
  const edge=b.depth/2
  const doorX=key==='a'?1.07:-1.28
  foundation(node,key,edge)
  box(node,'Recessed facade backing',[0,b.height/2,-.055],[b.width-.07,b.height-.02,b.depth-.082],mat.side)
  box(node,'Roof membrane',[0,b.height+.026,0],[b.width-.02,.067,b.depth-.02],mat.slab,.006)
  for(const sign of [-1,1]){
    box(node,'Parapet along facade',[0,b.height+.153,sign*(edge-.043)],[b.width,.305,.122],mat.side,.009)
    box(node,'Folded parapet coping',[0,b.height+.323,sign*(edge-.043)],[b.width+.051,.043,.162],mat.dark,.007)
    box(node,'Parapet on gable',[sign*(b.width/2-.047),b.height+.147,0],[.127,.286,b.depth-.20],mat.side,.008)
    box(node,'Folded gable coping',[sign*(b.width/2-.047),b.height+.322,0],[.172,.041,b.depth-.203],mat.dark,.006)
    for(let i=1;i<4;i++)box(node,'Roof coping slip joint',[(-.5+i/4)*b.width,b.height+.346,sign*(edge-.043)],
      [.012,.005,.166],mat.seam)
  }

  const panelWidth=(b.width-.15)/7
  const panelEdges=key==='a'?[.24,1.30,2.35,3.34,b.height-.26]:[.24,1.39,2.46,3.51,b.height-.26]
  for(const sign of [-1,1]){
    for(let col=0;col<5;col++){
      const panel=(b.depth-.10)/5
      for(let row=0;row<3;row++){
        const h=(b.height-.28)/3
        box(node,'Gable precast rainscreen panel',[sign*(b.width/2-.017),.22+(row+.5)*h,(col-2)*panel],
          [.065,h-.017,panel-.017],col===2&&key==='b'?mat.light:mat.side,.006)
      }
    }
  }
  function window(x:number,y:number,width:number,height:number) {
    box(node,'Recessed insulated glazing',[x,y,edge-.014],[width,height,.027],mat.glass)
    for(const sy of [-1,1])box(node,'Aluminium window head and sill',[x,y+sy*height/2,edge+.020],
      [width+.08,.054,.101],mat.trim,.007)
    for(const sx of [-1,1])box(node,'Window jamb',[x+sx*width/2,y,edge+.020],[.043,height,.085],mat.trim,.006)
    box(node,'Folded sill drip',[x,y-height/2-.035,edge+.042],[width+.11,.026,.121],mat.dark,.004)
  }
  for(const [row,bottom] of panelEdges.slice(0,-1).entries()){
    const top=panelEdges[row+1]
    const y=(bottom+top)/2,height=top-bottom-.017
    for(let col=0;col<7;col++){
      const x=(col-3)*panelWidth
      if(row<2&&Math.abs(x-doorX)<panelWidth*.90)continue
      const glazing=row===2&&(key==='a'?col>0&&col<6:col>2&&col<6)
      const lowerGlass=row===1&&(key==='a'?col===0||col===1:col===4||col===5)
      if(glazing||lowerGlass)window(x,y,panelWidth-.117,height-.17)
      else box(node,'Folded rainscreen cassette',[x,y,edge-.002],[panelWidth-.018,height,.071],row===2?mat.side:mat.light,.008)
    }
  }
  for(const y of [.165,b.height-.176])box(node,'Continuous cladding flashing',[0,y,edge+.010],
    [b.width-.05,.205,.071],y<1?mat.wetproof:mat.side,.009)
  for(const sx of [-1,1]){
    box(node,'Formed external corner trim',[sx*(b.width/2-.045),b.height/2,edge-.015],[.091,b.height-.12,.11],mat.dark,.008)
  }
  box(node,'Sheet-metal door frame',[doorX,1.13,edge+.017],[1.15,2.23,.108],mat.trim,.010)
  box(node,'Painted steel access door',[doorX,1.12,edge+.080],[.998,2.102,.059],mat.side,.012)
  for(const y of [.44,1.72])box(node,'Surface mount hinge',[doorX-.481,y,edge+.119],[.083,.131,.041],mat.dark,.007)
  box(node,'Keyed latch backplate',[doorX+.382,1.076,edge+.119],[.087,.176,.019],mat.trim,.005)
  box(node,'Stainless pull lever',[doorX+.342,1.09,edge+.142],[.15,.028,.059],mat.zinc,.007)
  box(node,'Formed entry canopy',[doorX,2.39,edge+.291],[1.36,.093,.738],mat.dark,.010)
  box(node,'Folded canopy drip lip',[doorX,2.35,edge+.651],[1.36,.075,.035],mat.trim,.005)
  for(const sx of [-1,1])box(node,'Canopy wall bracket',[doorX+sx*.43,2.25,edge+.099],[.075,.231,.173],mat.trim,.007)
  box(node,'Concrete entrance step',[doorX,.033,edge+.354],[1.37,.077,.68],mat.walk,.010)
  box(node,'Door threshold',[doorX,.083,edge+.11],[1.12,.050,.195],mat.zinc,.006)
  const drainX=b.width/2-.19
  box(node,'Downspout',[drainX,b.height/2,edge+.095],[.059,b.height-.26,.064],mat.dark,.010)
  for(const y of [.65,1.84,3.08])box(node,'Downspout wall clip',[drainX,y,edge+.091],[.087,.042,.079],mat.zinc,.005)

  const equipment=group(node,'Roof_Service')
  for(const x of [-1.10,1.0]){
    const z=-.57
    for(const pad of [-.37,.37])box(equipment,'Rooftop vibration-isolation rail',[x,b.height+.117,z+pad],
      [.94,.103,.128],mat.trim,.016)
    box(equipment,'Ventilator cabinet',[x,b.height+.354,z],[.91,.416,.73],mat.side,.019)
    box(equipment,'Equipment panel recess',[x,b.height+.341,z+.369],[.75,.249,.024],mat.interior,.006)
    for(let i=0;i<5;i++){
      const blade=box(equipment,'Angled ventilation louvre',[x,b.height+.243+i*.047,z+.39],[.75,.017,.067],mat.dark,.003)
      blade.rotation.x=.31
    }
    box(equipment,'Folded equipment cover',[x,b.height+.577,z],[.98,.061,.806],mat.light,.014)
  }
}

const chamberSize={fiber:{w:1.48,d:1.20,wall:.125},rain:{w:1.42,d:1.25,wall:.13}} as const

function wall(parent:Group,name:string,span:number,h:number,at:Point,turn:number,
  holes:readonly {u:number;y:number;r:number}[],thickness:number) {
  const outline=new Shape()
  rect(outline,0,h/2,span,h)
  for(const p of holes)hole(outline,p.u,p.y-at[1],p.r+(p.r===rainR?.031:.011))
  const part=slab(parent,name,outline,thickness,at,mat.precast)
  part.rotation.y=turn
  const axis=new Vector3(Math.sin(turn),0,Math.cos(turn))
  for(const p of holes){
    const origin=new Vector3(at[0]+p.u*Math.cos(turn),p.y,at[2]-p.u*Math.sin(turn))
    const onWall=(depth:number)=>origin.clone().addScaledVector(axis,depth).toArray()
    if(p.r===rainR){
      annulus(parent,'Recessed elastomer wall boot',p.r+.045,p.r-.002,.049,onWall(-.014),mat.bell).rotation.y=turn
      annulus(parent,'Internal resilient connector lip',p.r+.037,p.r-.003,.032,onWall(thickness-.019),mat.bell).rotation.y=turn
      annulus(parent,'Stainless boot compression band',p.r+.037,p.r+.029,.013,onWall(-.017),mat.zinc).rotation.y=turn
    }else{
      annulus(parent,'Cast duct compression bushing',p.r+.023,p.r-.001,.033,onWall(-.011),mat.bell).rotation.y=turn
      annulus(parent,'Interior duct bushing lip',p.r+.018,p.r-.001,.019,onWall(thickness-.010),mat.bell).rotation.y=turn
    }
  }
}

function vaultCover(parent:Group,front:Group,id:WellId) {
  const {kind}=wells[id]
  const lid=group(parent,'Cover_'+id)
  if(kind==='fiber'){
    splitRectFrame(parent,front,'Cast rectangular seating frame',1.488,1.19,1.125,.790,.115,-.115)
    splitRectFrame(parent,front,'Recessed rectangular lid stop',1.125,.790,1.045,.715,.022,-.060)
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
    splitRing(parent,front,'Recessed lid seating ledge',.352,.330,.017,-.065,mat.iron)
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
    splitRing(node,front,'Precast lower round riser',.558,.467,.45,head+.145,mat.precast)
    splitRing(node,front,'Riser compressible joint',.552,.467,.018,-.315,mat.bell)
    splitRing(node,front,'Precast upper round riser',.558,.467,.146,-.297,mat.precast)
    splitRing(node,front,'Concrete seat shoulder',.558,.386,.010,-.151,mat.precast)
    splitRing(node,front,'Concrete seating reducer ring',.558,.423,.133,-.141,mat.precast)
    rainInvert(node,id,bottom,w,d,th)
    for(let i=0;i<5;i++){
      const y=-.38-i*.28
      for(const offset of [-.117,.117])box(node,'Ladder step embed leg',[offset,y,-.431],[.019,.025,.178],mat.step,.004)
      box(node,'Coated access step',[0,y,-.350],[.257,.028,.035],mat.step,.007)
    }
  }else{
    for(const x of [-.29,.29]){
      box(node,'Slotted wall support rail',[x,-.735,-.465],[.059,.598,.031],mat.iron,.004)
      for(const y of [-.493,-.939]){
        const bolt=mesh(node,'Rail anchor with washer',new CylinderGeometry(.012,.012,.010,6),mat.zinc,[x,y,-.445])
        bolt.rotation.x=Math.PI/2
      }
      for(const y of [-.64,-.88]){
        box(node,'Stand-off cable support',[x,y,-.379],[.071,.035,.151],mat.zinc,.006)
        box(node,'Cable support raised tip',[x,y+.026,-.307],[.061,.063,.028],mat.zinc,.007)
      }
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
      const collar=annulus(node,'Segment joining sleeve',radius+(route.kind==='rain'?.026:.008),radius-.001,route.kind==='rain'?.129:.087,
        a.clone().addScaledVector(axis,d).toArray(),mat[route.kind])
      collar.quaternion.setFromUnitVectors(new Vector3(0,0,1),axis)
      if(route.kind==='rain'){
        const joint=annulus(node,'Recess line at concrete socket',radius+.014,radius-.001,.014,
          a.clone().addScaledVector(axis,d+.130).toArray(),mat.rainLiner)
        joint.quaternion.copy(collar.quaternion)
      }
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

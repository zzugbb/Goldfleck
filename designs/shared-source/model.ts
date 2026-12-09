import {
  BoxGeometry, CylinderGeometry, ExtrudeGeometry, Group, Mesh, MeshStandardMaterial, Path, Shape,
  ShapeGeometry, Vector3, type BufferGeometry,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { makeWaterTube } from '../hybrid-room/routes.ts'
import { rackModel } from '../dual-feed/model.ts'
import {
  feedIds, feedPath, feeds, racks, rackIds, sources, sourceIds, terminals, type Feed, type Point, type Source,
} from './data.ts'

const material = (name:string,color:string,metalness:number,roughness:number) =>
  new MeshStandardMaterial({name,color,metalness,roughness})

const m = {
  floor:material('Gray resilient floor tile','#838889',.04,.83),
  joint:material('Recessed floor joint','#4b5458',.12,.83),
  edge:material('Cut concrete slab','#41484a',.10,.91),
  enamel:material('Warm-gray switchgear powder coat','#818985',.18,.74),
  fold:material('Switchgear folded steel panels','#6f7d78',.28,.64),
  steel:material('Galvanized ladder rail','#77878a',.70,.50),
  zinc:material('Brushed plated hardware','#87969b',.84,.34),
  seal:material('Elastomer and recessed sockets','#172127',.0,.91),
  glass:material('Smoked meter glass','#172e33',.25,.23),
  digits:material('Green-gray meter segments','#8aad9f',.02,.48),
  legend:material('Printed cabinet identification plate','#d2d4c5',.13,.65),
  cable:material('Graphite feeder jacket','#272d32',.0,.83),
  amber:material('A feed heatshrink marker','#b88042',.06,.70),
  blue:material('B feed heatshrink marker','#478984',.06,.70),
}

function group(parent:Group,name:string) {
  const node=new Group()
  node.name=name
  parent.add(node)
  return node
}

function mesh(parent:Group,name:string,geometry:BufferGeometry,finish:MeshStandardMaterial,point:Point) {
  const node=new Mesh(geometry,finish)
  node.name=name
  node.position.set(...point)
  node.castShadow=true
  node.receiveShadow=true
  parent.add(node)
  return node
}

const boxes = new Map<string,BufferGeometry>()
function box(parent:Group,name:string,point:Point,size:Point,finish:MeshStandardMaterial,radius=0) {
  const key=size.join('/')+'/'+radius
  let geometry=boxes.get(key)
  if(!geometry){
    geometry=radius ? new RoundedBoxGeometry(...size,2,radius) : new BoxGeometry(...size)
    boxes.set(key,geometry)
  }
  return mesh(parent,name,geometry,finish,point)
}

const screw = new CylinderGeometry(.0065,.0065,.005,8)
function fastener(parent:Group,point:Point,front=false) {
  const node=mesh(parent,'Hex fastener',screw,m.zinc,point)
  if(front)node.rotation.x=Math.PI/2
}

function opening(outline:Shape,x:number,y:number,radius:number) {
  const hole=new Path()
  hole.absarc(x,y,radius,0,Math.PI*2,true)
  outline.holes.push(hole)
}

function ring(parent:Group,name:string,point:Point,radius:number,inner:number,depth:number,finish:MeshStandardMaterial,sides=24) {
  const outline=new Shape()
  for(let i=0;i<sides;i++){
    const a=i*2*Math.PI/sides
    if(i)outline.lineTo(Math.cos(a)*radius,Math.sin(a)*radius)
    else outline.moveTo(radius,0)
  }
  outline.closePath()
  opening(outline,0,0,inner)
  return mesh(parent,name,new ExtrudeGeometry(outline,{depth,bevelEnabled:false,curveSegments:14}),finish,point)
}

function slab(root:Group) {
  const base=group(root,'Electrical_room_cutaway')
  box(base,'Recessed slab',[0,-.136,.32],[6.68,.236,3.46],m.edge,.012)
  box(base,'Tile joint backer',[0,-.030,.32],[6.66,.029,3.44],m.joint)
  for(let x=0;x<12;x++)for(let z=0;z<6;z++)
    box(base,'Raised floor tile',[(x-5.5)*.554,-.010,.32+(z-2.5)*.572],[.549,.02,.566],m.floor)
  const separation=material('Flush equipotential room divider','#b5b9ad',.16,.69)
  box(base,'Electrical bay threshold',[-.58,.001,.32],[.018,.002,3.37],separation)
}

function ventedDoor(node:Group,at:number,height:number) {
  const panel=new Shape()
  panel.moveTo(-.386,-height/2).lineTo(.386,-height/2).lineTo(.386,height/2).lineTo(-.386,height/2).closePath()
  for(let i=0;i<9;i++){
    const y=.346+i*.020
    const slot=new Path()
    slot.moveTo(-.258,y-at-.006).lineTo(.062,y-at-.006).lineTo(.062,y-at+.006)
      .lineTo(-.258,y-at+.006).closePath()
    panel.holes.push(slot)
    const lip=box(node,'Folded louver lip',[-.098,y+.003,.362],[.319,.0025,.011],m.fold,.001)
    lip.rotation.x=-.32
  }
  mesh(node,'Punched switchboard door',new ExtrudeGeometry(panel,{depth:.022,bevelEnabled:false}),m.enamel,[0,at,.341])
}

function switchboard(root:Group,id:Source) {
  const d=sources[id]
  const node=group(root,'Source_'+d.code)
  node.position.set(d.x,0,d.z)
  node.userData={upstream:d.code}
  box(node,'Recessed plinth',[0,.077,0],[.776,.154,.652],m.seal,.010)
  for(const x of [-.412,.412])box(node,'Formed side skin',[x,1.142,0],[.019,2.012,.70],m.enamel,.004)
  box(node,'Rear service cover',[0,1.142,-.34],[.811,2.012,.019],m.fold,.004)
  box(node,'Door frame',[0,1.142,.333],[.811,2.012,.026],m.seal,.006)
  for(const [y,h] of [[.56,.771],[1.308,.694],[1.90,.454]]) {
    if(y===.56)ventedDoor(node,y,h)
    else box(node,'Folded service door',[0,y,.352],[.772,h,.023],m.enamel,.006)
    box(node,'Recessed swing handle',[.310,y,.371],[.033,.107,.016],m.seal,.004)
    box(node,'Handle metal insert',[.310,y+.011,.381],[.012,.061,.011],m.zinc,.003)
    for(const x of [-.351,.351])for(const offset of [-1,1])fastener(node,[x,y+offset*(h/2-.024),.371],true)
  }
  box(node,'Meter recessed bezel',[-.129,1.887,.374],[.248,.137,.026],m.seal,.007)
  box(node,'Meter glass',[-.129,1.887,.388],[.220,.105,.006],m.glass,.004)
  const indicator=group(node,'Meter_'+d.code)
  for(let i=0;i<3;i++) box(indicator,'Meter display segments',[-.154,1.912-i*.024,.392],[.137-i*.016,.006,.002],m.digits)
  box(node,'ID plate',[.129,1.908,.368],[.157,.056,.003],m.legend,.002)
  const letterS=new Shape()
  letterS.moveTo(.031,.034).quadraticCurveTo(.002,.042,.002,.025)
    .quadraticCurveTo(.002,.017,.017,.015).quadraticCurveTo(.030,.013,.028,.008)
    .quadraticCurveTo(.026,.001,.005,.007).lineTo(.001,.002)
    .quadraticCurveTo(.036,-.006,.036,.010).quadraticCurveTo(.037,.020,.022,.022)
    .quadraticCurveTo(.008,.023,.010,.027).quadraticCurveTo(.013,.033,.029,.029).closePath()
  const digit=new Shape()
  if(id==='s1')digit.moveTo(.006,.027).lineTo(.016,.035).lineTo(.024,.035).lineTo(.024,.006)
    .lineTo(.032,.006).lineTo(.032,0).lineTo(.006,0).lineTo(.006,.006).lineTo(.016,.006).lineTo(.016,.027).closePath()
  else digit.moveTo(.002,.028).quadraticCurveTo(.012,.038,.024,.035).quadraticCurveTo(.039,.031,.032,.021)
    .quadraticCurveTo(.027,.015,.013,.006).lineTo(.033,.006).lineTo(.033,0).lineTo(.002,0).lineTo(.002,.006)
    .quadraticCurveTo(.028,.024,.025,.027).quadraticCurveTo(.022,.033,.007,.024).closePath()
  mesh(node,'Printed source letter',new ShapeGeometry(letterS,8),m.seal,[.092,1.891,.370])
  mesh(node,'Printed source number',new ShapeGeometry(digit,8),m.seal,[.133,1.891,.370])
  const outline=new Shape()
  outline.moveTo(-.421,-.35).lineTo(.421,-.35).lineTo(.421,.35).lineTo(-.421,.35).closePath()
  for(const idFeed of feedIds.filter(feed=>feeds[feed].source===id)){
    const [x,,z]=terminals[idFeed].board
    const radius=feeds[idFeed].radius
    opening(outline,x-d.x,d.z-z,radius+.003)
    ring(node,'Gland seating washer',[x-d.x,2.16,z-d.z],radius+.018,radius+.003,.004,m.seal).rotation.x=-Math.PI/2
    ring(node,'Gland threaded barrel',[x-d.x,2.162,z-d.z],radius+.009,radius+.003,.018,m.zinc).rotation.x=-Math.PI/2
    ring(node,'Hex cable gland',[x-d.x,2.178,z-d.z],radius+.014,radius+.002,.012,m.zinc,6).rotation.x=-Math.PI/2
    ring(node,'Compression seal',[x-d.x,2.187,z-d.z],radius+.006,radius-.0005,.008,m.seal).rotation.x=-Math.PI/2
  }
  mesh(node,'Punched AC landing plate',new ExtrudeGeometry(outline,{depth:.017,bevelEnabled:false,curveSegments:20}),m.fold,[0,2.143,0]).rotation.x=-Math.PI/2
}

function ladders(root:Group) {
  const assembly=group(root,'Two_level_cable_ladder')
  for(const x of [-2.88,-.95,1.59,2.93]){
    box(assembly,'Folded steel support post',[x,1.505,1.675],[.060,3.01,.062],m.steel,.003)
    box(assembly,'Post anchor base',[x,.008,1.675],[.143,.016,.123],m.zinc,.003)
    for(const dx of [-.045,.045])fastener(assembly,[x+dx,.018,1.674])
    for(const y of [2.631,2.981]){
      box(assembly,'Cantilever ladder bracket',[x,y,1.351],[.060,.036,.677],m.steel,.003)
      box(assembly,'Post bracket mounting plate',[x,y-.022,1.631],[.082,.116,.012],m.zinc,.002)
    }
  }
  for(const level of [2.72,3.07]){
    const railY=level-.056
    for(const z of [1.010,1.552]){
      box(assembly,'Formed ladder side rail',[.025,railY,z],[5.93,.054,.018],m.steel,.002)
      box(assembly,'Folded ladder rail lip',[.025,railY+.026,z],[5.93,.004,.034],m.zinc,.001)
      for(const x of [-1.48,.60,2.28]){
        box(assembly,'Fastened splice plate',[x,railY,z+.013],[.151,.031,.008],m.zinc,.001)
        for(const dx of [-.049,.049])fastener(assembly,[x+dx,railY,z+.020],true)
      }
    }
    for(let i=0;i<34;i++){
      const x=-2.879+i*.174
      box(assembly,'Cable ladder rung',[x,level-.035,1.281],[.031,.016,.535],m.steel,.002)
    }
  }
}

export function routeGeometry(id:Feed) {
  const points=feedPath(id).map(point=>[...point] as [number,number,number])
  return makeWaterTube(points,feeds[id].radius,.123)
}

function fieldRun(root:Group,id:Feed) {
  const f=feeds[id]
  const node=group(root,'Feed_'+id)
  node.userData={source:sources[f.source].code,destination:racks[f.rack].code+'-'+f.side,metres:true}
  const {curve,geometry}=routeGeometry(id)
  mesh(node,'Jacket_'+id,geometry,m.cable,[0,0,0])
  for(const station of [.07,.90]){
    const point=curve.getPointAt(station)
    const radius=f.radius+.0018
    const wrap=mesh(node,'Printed feed wrap',new CylinderGeometry(radius,radius,.036,20,1,true),
      f.side==='A'?m.amber:m.blue,point.toArray())
    wrap.quaternion.setFromUnitVectors(new Vector3(0,1,0),curve.getTangentAt(station))
  }
  const start=terminals[id].board[0],end=terminals[id].rack[0]
  for(const [x,begin,strap] of [[start,.13,.34],[end,.62,.76]]){
    box(node,'Ladder turnout support arm',[x,f.level-.051,(1.063+begin)/2],
      [.062,.030,1.063-begin],m.steel,.002)
    box(node,'Turnout support mounting plate',[x,f.level-.049,1.015],[.112,.038,.016],m.zinc,.002)
    for(const dx of [-.040,.040])fastener(node,[x+dx,f.level-.047,1.002],true)
    box(node,'Turnout saddle pad',[x,f.level-.030,strap],[.091,.010,.043],m.seal,.002)
    ring(node,'Turnout restraint',[x,f.level,strap-.015],f.radius+.0045,f.radius-.0005,.030,m.zinc)
    for(const dx of [-.035,.035])fastener(node,[x+dx,f.level-.023,strap])
  }
  for(let i=0;i<34;i++){
    const x=-2.879+i*.174
    // Stagger adjacent attachment points and sit the clamp on the actual rung.
    if(i%5!==(f.lane>1.3?2:4)||x<start+.35||x>end-.35)continue
    box(node,'Clamp foot on ladder rung',[x,f.level-.025,f.lane],[.028,.005,.093],m.zinc,.001)
    ring(node,'Lined cable cleat',[x-.013,f.level,f.lane],f.radius+.004,f.radius-.0005,.026,m.seal).rotation.y=Math.PI/2
    for(const d of [-.034,.034])fastener(node,[x,f.level-.019,f.lane+d])
  }
}

export function buildComparison() {
  const root=new Group()
  root.name='Shared_Upstream_Comparison_m'
  root.userData={units:'metres',topology:'documented sample only'}
  slab(root)
  ladders(root)
  sourceIds.forEach(id=>switchboard(root,id))
  for(const id of rackIds){
    const r=racks[id], node=rackModel(root,'r01',true)
    node.name='Rack_'+r.code
    node.position.set(r.x,0,0)
    node.userData={rack:r.code,inputs:[...r.feeds]}
    node.traverse(child=>{
      child.name=child.name.replace(/R01/g,r.code)
      const side=child.userData.side as 'a'|'b'|undefined
      if(side)child.userData.branch=side==='a'?r.feeds[0]:r.feeds[1]
      if(child.name.startsWith('Cords_'))child.userData.branch=child.name.endsWith('_A')?r.feeds[0]:r.feeds[1]
      if(child instanceof Mesh){child.castShadow=true;child.receiveShadow=true}
    })
  }
  feedIds.forEach(id=>fieldRun(root,id))
  return root
}

import { BoxGeometry, CylinderGeometry, ExtrudeGeometry, Group, Mesh, MeshStandardMaterial, Path, Shape, ShapeGeometry, Vector3, type BufferGeometry } from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { makeTube } from '../hybrid-room/routes.ts'
import {
  boardIds, boards, branchIds, branchRacks, branches, inlet, mainRun, rackHardware, rackIds, rackInputs,
  rackPort, racks, room, tapRun, type BoardId, type BranchId, type Point, type RackId,
} from './data.ts'

const finish=(name:string,color:string,metalness=.12,roughness=.61)=>
  new MeshStandardMaterial({name,color,metalness,roughness})
const m={
  slab:finish('Graphite slab edge','#3a4950',.19),
  gap:finish('Sealed floor joint','#818c89'),
  tile:['#bac0b8','#b3bcb4','#b8beb8','#b5beb9'].map((color,i)=>finish('Floor panel '+(i+1),color)),
  service:finish('Electrical room raised plinth','#a3afa8',.13),
  wall:finish('Painted wall panel','#d3d7cc',.06),
  trim:finish('Cut wall trim','#647a78',.26),
  enamel:finish('Switchboard warm gray powder coat','#a4a9a0',.26),
  fascia:finish('Folded equipment panels','#c1c4b7',.38,.54),
  rail:finish('Galvanized mounting steel','#929e9a',.63,.43),
  steel:finish('Brushed extruded aluminum','#889a9a',.72,.35),
  dark:finish('Rack graphite steel','#37474e',.32),
  side:finish('Side panels blue graphite','#4f6063',.30),
  rear:finish('Server rear panel galvanized steel','#788785',.54,.50),
  slot:finish('Deep recess','#17242a',.07),
  fan:finish('Fan and socket inserts','#46585c',.19,.65),
  jacket:finish('Insulated cable graphite','#343e42',.06),
  connector:finish('Molded power connector body','#232a2d',.02,.76),
  a:finish('A-side identification','#ac7543',.23),
  b:finish('B-side identification','#387e7b',.23),
  yellow:finish('Floor marking ivory','#e1cc8d',.03),
  white:finish('Equipment label stock','#dddfca',.04),
  screen:finish('Smoked meter glass','#24454b',.24,.27),
  display:finish('Meter display gray green','#6c9e90',.02),
}

type Material = MeshStandardMaterial

function group(name:string,parent?:Group) {
  const node=new Group()
  node.name=name
  parent?.add(node)
  return node
}

function mesh(parent:Group,geometry:BufferGeometry,material:Material,at:Point) {
  const node=new Mesh(geometry,material)
  node.position.fromArray(at)
  parent.add(node)
  return node
}

function box(parent:Group,size:Point,at:Point,material:Material,radius=0) {
  const geometry=radius?new RoundedBoxGeometry(...size,1,radius):new BoxGeometry(...size)
  return mesh(parent,geometry,material,at)
}

function cylinder(parent:Group,radius:number,height:number,at:Point,material:Material,axis:Point=[0,1,0],sides=12) {
  const node=mesh(parent,new CylinderGeometry(radius,radius,height,sides),material,at)
  node.quaternion.setFromUnitVectors(new Vector3(0,1,0),new Vector3().fromArray(axis))
}

function tube(parent:Group,path:Point[],size:number,material:Material,bend=.13) {
  mesh(parent,makeTube(path,size,bend).geometry,material,[0,0,0])
}

// Batch adjacent parts by material while preserving named equipment and circuit nodes.
function batch(node:Group) {
  const batches=new Map<Material,BufferGeometry[]>()
  for(const part of [...node.children]){
    if(!(part instanceof Mesh))continue
    const material=part.material as Material
    const original=part.geometry as BufferGeometry
    const geometry=original.index?original.toNonIndexed():original
    part.updateMatrix()
    geometry.applyMatrix4(part.matrix)
    geometry.deleteAttribute('uv')
    const items=batches.get(material)??[]
    items.push(geometry)
    batches.set(material,items)
    node.remove(part)
    if(geometry!==original)original.dispose()
  }
  for(const [material,items] of batches){
    const geometry=mergeGeometries(items)
    if(!geometry)throw new Error('Cannot merge '+node.name)
    mesh(node,mergeVertices(geometry),material,[0,0,0]).name=material.name
    geometry.dispose()
    items.forEach(item=>item.dispose())
  }
}

function architecture(root:Group) {
  const floor=group('Floor',root)
  box(floor,[room.width+.04,.23,room.depth+.04],[0,-.149,0],m.slab,.024)
  box(floor,[room.width-.008,.054,room.depth-.008],[0,-.046,0],m.gap)
  const length=room.width/20
  const depth=room.depth/12
  for(let x=0;x<20;x++)for(let z=0;z<12;z++){
    const center:Point=[(x+.5)*length-room.width/2,-.015,(z+.5)*depth-room.depth/2]
    box(floor,[length-.008,.030,depth-.008],center,m.tile[(x*7+z*3)%4])
  }
  box(floor,[2.87,.061,1.02],[-3.42,.029,-1.87],m.service,.012)
  const boundary=-1.86
  for(let z=-2.52;z<1.08;z+=.24)
    box(floor,[.029,.003,.145],[boundary,.002,z],m.yellow)
  for(const x of [-4.85,-1.97])
    box(floor,[.026,.003,1.03],[x,.002,-.79],m.yellow)
  box(floor,[2.89,.003,.024],[-3.41,.002,-.276],m.yellow)
  for(const id of rackIds){
    const r=racks[id]
    for(const side of [-1,1]){
      box(floor,[.025,.003,.24],[r.x+side*.49,.002,r.z+.66],m.yellow)
      box(floor,[.16,.003,.025],[r.x+side*.42,.002,r.z+.78],m.yellow)
    }
  }
  batch(floor)

  const walls=group('CutawayWalls',root)
  const back=-room.depth/2, west=-room.width/2
  for(const [left,right] of [[west,3.20],[4.41,room.width/2]]){
    box(walls,[right-left,2.53,.115],[(left+right)/2,1.265,back],m.wall)
    box(walls,[right-left,.030,.142],[(left+right)/2,2.535,back],m.trim)
    box(walls,[right-left,.09,.021],[(left+right)/2,.083,back+.065],m.trim)
    for(let x=left+.77;x<right-.13;x+=1.12)
      box(walls,[.010,2.42,.008],[x,1.293,back+.059],m.rail)
  }
  box(walls,[1.21,.29,.115],[3.805,2.386,back],m.wall)
  box(walls,[1.21,.029,.142],[3.805,2.535,back],m.trim)
  for(const x of [3.22,4.39])box(walls,[.063,2.29,.057],[x,1.144,back+.048],m.trim)
  box(walls,[1.21,.062,.057],[3.805,2.244,back+.048],m.trim)
  box(walls,[1.085,2.184,.054],[3.79,1.112,back+.052],m.side,.009)
  box(walls,[.252,.488,.019],[3.75,1.60,back+.089],m.trim,.006)
  box(walls,[.211,.443,.009],[3.75,1.60,back+.103],m.screen)
  box(walls,[.108,.032,.026],[4.16,.99,back+.101],m.rail,.007)
  box(walls,[.62,.026,.031],[3.793,.98,back+.088],m.rail,.008)
  box(walls,[.12,.98,room.depth],[west,.49,0],m.wall)
  box(walls,[.15,.029,room.depth],[west,.984,0],m.trim)
  box(walls,[.018,.09,room.depth-.04],[west+.066,.084,0],m.trim)
  for(let z=-2.67;z<2.95;z+=1.15)
    box(walls,[.006,.95,.013],[west+.061,.50,z],m.rail)
  batch(walls)
}

function boardLetter(id:BoardId) {
  const letter=new Shape()
  if(id==='a'){
    letter.moveTo(0,0)
    letter.lineTo(.038,.126)
    letter.lineTo(.065,.126)
    letter.lineTo(.104,0)
    letter.lineTo(.081,0)
    letter.lineTo(.072,.034)
    letter.lineTo(.031,.034)
    letter.lineTo(.022,0)
    letter.closePath()
    const counter=new Path()
    counter.moveTo(.037,.053)
    counter.lineTo(.051,.100)
    counter.lineTo(.065,.053)
    counter.closePath()
    letter.holes.push(counter)
  }else{
    letter.moveTo(0,0)
    letter.lineTo(0,.126)
    letter.lineTo(.052,.126)
    letter.quadraticCurveTo(.098,.124,.095,.093)
    letter.quadraticCurveTo(.095,.072,.079,.065)
    letter.quadraticCurveTo(.102,.060,.103,.032)
    letter.quadraticCurveTo(.103,0,.055,0)
    letter.closePath()
    for(const y of [.020,.077]){
      const counter=new Path()
      counter.moveTo(.022,y)
      counter.lineTo(.052,y)
      counter.quadraticCurveTo(.079,y,.079,y+.015)
      counter.quadraticCurveTo(.079,y+.029,.052,y+.029)
      counter.lineTo(.022,y+.029)
      counter.closePath()
      letter.holes.push(counter)
    }
  }
  return new ShapeGeometry(letter,5)
}

function boardModel(root:Group,id:BoardId) {
  const d=boards[id], node=group('Switchboard_'+id.toUpperCase(),root), front=d.depth/2
  const band=id==='a'?m.a:m.b
  node.userData={board:id, type:'low voltage distribution cabinet'}
  box(node,[d.width-.035,.112,d.depth-.015],[0,.101,0],m.dark,.012)
  box(node,[d.width,2.002,d.depth],[0,1.157,0],m.enamel,.017)
  box(node,[d.width-.07,1.922,.017],[0,1.164,front+.004],m.slot,.007)
  box(node,[d.width-.098,.42,.037],[0,1.873,front+.017],m.fascia,.008)
  box(node,[.275,.157,.024],[-.202,1.891,front+.040],m.dark,.008)
  box(node,[.222,.104,.009],[-.202,1.896,front+.057],m.screen,.003)
  for(let i=0;i<3;i++)box(node,[.121-i*.010,.007,.002],[-.211,1.867+i*.027,front+.063],m.display)
  for(let i=0;i<3;i++)cylinder(node,.012,.014,[.072+i*.041,1.875,front+.045],i===0?m.display:m.rail,[0,0,1])
  box(node,[.177,.193,.006],[.243,1.936,front+.041],band,.004)
  mesh(node,boardLetter(id),m.white,[.193,1.874,front+.045])
  box(node,[.183,.012,.181],[.22,d.height+.004,.223],band,.006)
  mesh(node,boardLetter(id),m.white,[.169,d.height+.011,.286]).rotation.x=-Math.PI/2
  box(node,[.806,.019,.020],[0,1.674,front+.031],band)
  box(node,[.804,.672,.037],[0,1.318,front+.018],m.enamel,.009)
  box(node,[.804,.739,.036],[0,.602,front+.017],m.fascia,.010)
  for(const y of [1.301,.662]){
    box(node,[.044,.148,.021],[.335,y,front+.047],m.dark,.006)
    box(node,[.021,.095,.027],[.333,y,front+.058],m.rail,.004)
  }
  for(const x of [-.19,.19]){
    box(node,[.286,.186,.012],[x,.413,front+.038],m.slot,.004)
    for(let j=0;j<7;j++)box(node,[.282,.010,.018],[x,.342+j*.023,front+.047],m.rail)
  }
  for(const x of [-d.width/2,d.width/2]){
    box(node,[.012,1.86,d.depth-.075],[x,1.171,0],m.fascia,.008)
    for(const z of [-.262,.262])for(const y of [.31,1.99])
      cylinder(node,.010,.007,[x+Math.sign(x)*.009,y,z],m.steel,[Math.sign(x),0,0],8)
  }
  for(const branch of branchIds.filter(branch=>branches[branch].board===id)){
    const [x,y,z]=inlet(branch)
    cylinder(node,.061,.049,[x-d.x,y-.039,z-d.z],m.rail)
    cylinder(node,.034,.061,[x-d.x,y-.016,z-d.z],m.jacket)
  }
  batch(node)
  node.position.set(d.x,0,d.z)
}

function powerBay(parent:Group,x:number,z:number,populated:boolean) {
  box(parent,[.067,.066,.009],[x,-.001,z],m.dark,.004)
  box(parent,[.057,.057,.006],[x,-.001,z+.006],populated?m.rail:m.rear,.003)
  if(populated){
    // Three contacts in an equipment inlet. The modeled plug covers the face in use.
    box(parent,[.031,.023,.004],[x,-.011,z+.010],m.slot,.004)
    for(const [dx,dy] of [[-.007,-.004],[.007,-.004],[0,.004]])
      box(parent,[.002,.004,.003],[x+dx,-.011+dy,z+.012],m.steel)
    box(parent,[.032,.009,.012],[x,.023,z+.009],m.dark,.003)
  } else {
    box(parent,[.033,.015,.008],[x,.008,z+.008],m.dark,.003)
  }
}

const psuX={a:.108,b:.181} as const

function loadModel(parent:Group,id:RackId,height:number,index:number) {
  const {width,depth,height:bodyHeight,rear}=rackHardware(id)
  const node=group('Load_'+racks[id].code+'_'+(index+1),parent)
  node.position.y=height
  const network=id==='r02', face=rear+.015
  box(node,[width,bodyHeight,depth],[0,0,rear-depth/2],m.dark,.008)
  box(node,[width-.004,bodyHeight-.012,.018],[0,0,rear+.005],m.rear,.005)
  for(const s of [-1,1]){
    box(node,[.032,bodyHeight-.017,.023],[s*.213,0,-.540],m.rail,.004)
    cylinder(node,.007,.004,[s*.229,bodyHeight*.25,-.555],m.steel,[0,0,-1],8)
  }
  if(network){
    for(const x of [-.174,-.108,-.042,.024]){
      box(node,[.056,.062,.010],[x,.001,face],m.dark,.004)
      cylinder(node,.018,.006,[x,.001,face+.007],m.slot,[0,0,1],16)
      for(let row=-1;row<=1;row++)
        box(node,[.033,.0025,.004],[x,.001+row*.008,face+.011],m.fan)
      box(node,[.020,.007,.008],[x,-.027,face+.009],m.rail,.002)
    }
  }else{
    box(node,[.275,.056,.006],[-.073,.043,face],m.side,.003)
    for(let column=0;column<25;column++)for(let row=0;row<4;row++)
      box(node,[.005,.005,.002],[-.192+column*.010,.027+row*.010,face+.004],m.slot)
    for(const x of [-.175,-.131,-.087,-.043]) {
      box(node,[.032,.026,.009],[x,-.024,face+.002],m.rail,.002)
      box(node,[.023,.016,.005],[x,-.024,face+.009],m.slot,.002)
    }
    box(node,[.061,.007,.005],[.028,-.031,face+.007],m.white,.002)
    box(node,[.275,.012,.016],[-.073,-.061,face+.006],m.dark,.003)
  }
  powerBay(node,psuX.a,face,true)
  powerBay(node,psuX.b,face,!network)
  batch(node)
}

function iecOpening(path:Path,x:number,y:number) {
  path.moveTo(x-.016,y-.011).lineTo(x+.016,y-.011).lineTo(x+.016,y+.005)
    .lineTo(x+.010,y+.011).lineTo(x-.010,y+.011).lineTo(x-.016,y+.005).closePath()
}

function pduHousing(pdu:Group,x:number,z:number,sockets:readonly number[]) {
  const front=new Shape()
  front.moveTo(-.03,-.8115).lineTo(.03,-.8115).lineTo(.03,.8115).lineTo(-.03,.8115).closePath()
  for(const y of sockets){
    const hole=new Path()
    iecOpening(hole,0,y-1.10)
    front.holes.push(hole)
    box(pdu,[.039,.028,.003],[x,y,z+.002],m.fan,.001)
    for(const [dx,dy,dw,dh] of [[-.007,-.004,.003,.006],[.007,-.004,.003,.006],[0,.005,.006,.003]])
      box(pdu,[dw,dh,.002],[x+dx,y+dy,z+.004],m.slot,.0005)
  }
  mesh(pdu,new ExtrudeGeometry(front,{depth:.005,bevelEnabled:false}),m.dark,[x,1.10,z+.010])
  box(pdu,[.060,1.623,.010],[x,1.10,z-.030],m.dark,.003)
  for(const dx of [-.028,.028])box(pdu,[.004,1.623,.045],[x+dx,1.10,z-.011],m.dark,.001)
  for(const height of [.291,1.909])box(pdu,[.059,.011,.044],[x,height,z-.010],m.rail,.002)
}

function rackPdu(parent:Group,id:RackId,branch:BranchId,detail:boolean) {
  const r=racks[id], side=branches[branch].board
  const [x,y,z]=rackPort(id,branch)
  const localX=x-r.x, localZ=z-r.z
  const {rear,positions}=rackHardware(id)
  const band=m[side]
  const name='PDU_'+r.code+'_'+side.toUpperCase()
  const pdu=group(name,parent)
  pdu.userData={branch:branches[branch].code,side, servedLoads:positions.length}

  const occupied=positions.map(level=>level-.049)
  const sockets=[.408,...occupied]
  if(detail) {
    const vacant=occupied.slice(1).flatMap(height=>[height+.068,height+.133])
    pduHousing(pdu,localX,localZ,[...sockets,.344,1.732,...vacant])
  } else {
    box(pdu,[.060,1.623,.051],[localX,1.100,localZ-.015],m.dark,.007)
  }
  for(const yy of [.302,1.894]){
    box(pdu,[.074,.042,.059],[localX,yy,localZ-.020],m.rail,.003)
    cylinder(pdu,.006,.006,[localX,yy,localZ+.013],m.steel,[0,0,1],8)
  }
  box(pdu,[.047,.036,.005],[localX,1.868,localZ+.012],band)
  mesh(pdu,boardLetter(side),m.white,[localX-.010,1.855,localZ+.016]).scale.setScalar(.204)
  box(pdu,[.048,.068,.010],[localX,1.800,localZ+.014],m.screen,.004)
  const meter=group(name+'_Display',pdu)
  box(meter,[.031,.022,.003],[localX,1.804,localZ+.021],m.display,.002)
  cylinder(pdu,.004,.005,[localX,1.773,localZ+.022],m.rail,[0,0,1],8)

  // The inlet tail is separate from the PDU housing and its load outputs.
  const supply=group('Inlet_'+r.code+'_'+side.toUpperCase(),parent)
  tube(supply,[[localX,y-.018,localZ],[localX,1.997,localZ],[localX,1.944,localZ-.015],[localX,1.906,localZ-.015]],.017,m.jacket,.022)
  cylinder(supply,.035,.034,[localX,y-.016,localZ],m.rail)
  cylinder(supply,.024,.036,[localX,1.922,localZ-.015],m.jacket)
  batch(supply)

  if(!detail)for(const yy of sockets){
    box(pdu,[.047,.035,.008],[localX,yy,localZ+.013],m.rail,.003)
    box(pdu,[.034,.025,.004],[localX,yy,localZ+.019],m.slot,.003)
    for(const [dx,dy] of [[-.007,-.004],[.007,-.004],[0,.005]])
      box(pdu,[.003,.005,.002],[localX+dx,yy+dy,localZ+.022],m.jacket)
  }
  batch(pdu)

  const cords=group('Cords_'+r.code+'_'+side.toUpperCase(),parent)
  cords.userData={branch:branches[branch].code, connections:positions.length}
  for(const level of positions){
    const startY=level-.049, terminalY=level-.011, terminalZ=rear+.040
    const terminalX=psuX[side]
    const lead=side==='a'?.564:.548
    const endZ=terminalZ+.012
    const elbowZ=Math.max(endZ+.045,lead-.015)
    const plug=detail?m.connector:m.jacket
    box(cords,[.035,.027,.035],[localX,startY,localZ+.036],plug,.004)
    box(cords,[.039,.027,.028],[terminalX,terminalY,terminalZ],plug,.004)
    if(detail){
      box(cords,[.029,.020,.014],[localX,startY,localZ+.015],plug,.003)
      for(const dz of [.052,.057,.062])
        cylinder(cords,.009,.003,[localX,startY,localZ+dz],plug,[0,0,1])
      for(const dz of [.011,.016,.021])
        cylinder(cords,.009,.003,[terminalX,terminalY,terminalZ+dz],plug,[0,0,1])
    }
    tube(cords,[[localX,startY,localZ+.052],[localX,startY,lead],
      [terminalX,startY,lead],[terminalX,terminalY,elbowZ],[terminalX,terminalY,endZ]],.0063,m.jacket,.022)
    if(side==='a'&&id!=='r02')
      box(cords,[.030,.014,.015],[-.096,startY,lead+.002],m.dark,.004)
  }
  batch(cords)
}

export function rackModel(root:Group,id:RackId,detailedFeed=false) {
  const r=racks[id], node=group('Rack_'+r.code,root)
  const {positions}=rackHardware(id)
  node.userData={rack:id, inputs:[...rackInputs(id)], installedLoads:positions.length}
  box(node,[.78,.067,1.14],[0,.082,0],m.dark,.011)
  if(detailedFeed){
    const roof=new Shape()
    roof.moveTo(-.395,-.57).lineTo(.395,-.57).lineTo(.395,.57).lineTo(-.395,.57).closePath()
    for(const branch of rackInputs(id)){
      const [x,,z]=rackPort(id,branch)
      const hole=new Path()
      hole.absarc(x-r.x,r.z-z,.024,0,Math.PI*2,true)
      roof.holes.push(hole)
    }
    mesh(node,new ExtrudeGeometry(roof,{depth:.050,bevelEnabled:false,curveSegments:20}),m.dark,[0,r.height-.048,0]).rotation.x=-Math.PI/2
  }else box(node,[.79,.050,1.14],[0,r.height-.023,0],m.dark,.010)
  for(const side of [-1,1]){
    const x=side*.378
    box(node,[.026,1.94,1.095],[x,1.071,0],m.dark,.009)
    box(node,[.019,.905,1.043],[x*1.036,.590,0],m.side,.009)
    box(node,[.019,.921,1.043],[x*1.036,1.530,0],m.side,.009)
    box(node,[.014,.036,.119],[x*1.064,1.899,-.34],m.dark,.005)
    for(const z of [-.54,.54]){
      box(node,[.057,2.015,.061],[x,1.053,z],m.dark,.007)
      cylinder(node,.042,.050,[x*.85,.027,z*.86],m.jacket)
    }
    for(const z of [-.528,.427]){
      const railX=side*.233
      box(node,[.024,1.87,.023],[railX,1.09,z],m.rail)
      for(let i=0;i<39;i++)box(node,[.008,.009,.003],[railX,.222+i*.043,z+Math.sign(z)*.013],m.slot)
    }
    // Rear zero-U side channels support PDU buttons and keep the chassis opening available.
    box(node,[.071,1.766,.017],[side*.327,1.087,.400],m.side,.003)
    for(let i=0;i<14;i++)
      box(node,[.011,.015,.003],[side*.350,.295+i*.115,.410],m.slot,.002)
  }
  box(node,[.67,.077,.046],[0,1.985,.530],m.dark,.007)
  box(node,[.67,.071,.046],[0,.187,.530],m.dark,.007)
  box(node,[.64,1.846,.028],[0,1.094,-.556],m.slot,.006)
  for(let y=.22;y<1.98;y+=.042)box(node,[.575,.012,.015],[0,y,-.577],m.dark)
  box(node,[.034,.142,.019],[.279,1.06,-.575],m.dark,.004)
  positions.forEach((height,index)=>loadModel(node,id,height,index))
  for(const branch of rackInputs(id))rackPdu(node,id,branch,detailedFeed)
  batch(node)
  node.position.set(r.x,0,r.z)
  return node
}

function circuitModel(root:Group,id:BranchId) {
  const d=branches[id]
  const node=group('Circuit_'+d.code,root)
  node.userData={branch:d.code,kind:d.kind,loads:branchRacks(id)}
  const band=d.board==='a'?m.a:m.b
  const whole=mainRun(id)
  if(d.kind==='conduit'){
    tube(node,whole,.031,m.jacket,.14)
    for(const x of [-3.32,-1.30,.66,1.72]){
      cylinder(node,.038,.045,[x,d.y,d.z],m.rail,[1,0,0])
      box(node,[.064,.023,.143],[x,d.y-.041,d.z],m.rail)
      cylinder(node,.009,room.height-d.y+.042,[x,(room.height+d.y-.042)/2,d.z+.059],m.steel,[0,1,0],8)
      cylinder(node,.026,.021,[x,room.height,d.z+.059],m.rail)
    }
    const [x,y,z]=rackPort('r03',id)
    cylinder(node,.039,.054,[x,y+.037,z],m.rail,[0,1,0],12)
  }else{
    tube(node,whole.slice(0,-1),.042,m.jacket,.15)
    const span=d.end-d.inletX
    const center=(d.end+d.inletX)/2
    box(node,[span,.126,.207],[center,d.y,d.z],m.steel,.009)
    box(node,[span-.041,.014,.052],[center,d.y-.067,d.z],m.slot)
    for(const side of [-1,1]){
      box(node,[span-.034,.015,.014],[center,d.y+.048,d.z+side*.100],m.rail)
      box(node,[span-.034,.012,.012],[center,d.y-.040,d.z+side*.104],band)
    }
    box(node,[.266,.203,.249],[d.inletX+.069,d.y-.015,d.z],m.fascia,.010)
    box(node,[.075,.134,.216],[d.end-.027,d.y,d.z],m.trim,.006)
    for(let x=d.inletX+1.13;x<d.end-.20;x+=1.26){
      box(node,[.063,.142,.223],[x,d.y,d.z],m.rail,.006)
      box(node,[.072,.036,.023],[x,d.y+.024,d.z+.109],m.dark,.005)
      box(node,[.041,.010,.321],[x,d.y+.067,d.z],m.rail)
      for(const z of [d.z-.152,d.z+.152]){
        cylinder(node,.010,room.height-d.y-.061,[x,(room.height+d.y+.061)/2,z],m.steel,[0,1,0],8)
        cylinder(node,.028,.022,[x,room.height,z],m.rail)
      }
    }
    for(const member of branchRacks(id)){
      const [x,y,z]=rackPort(member,id)
      box(node,[.219,.158,.258],[x,d.y-.123,d.z],m.fascia,.012)
      box(node,[.114,.079,.018],[x,d.y-.114,d.z+.133],m.dark,.005)
      box(node,[.041,.027,.017],[x,d.y-.113,d.z+.148],band,.004)
      cylinder(node,.048,.043,[x,d.y-.213,d.z],m.rail)
      tube(node,tapRun(id,member).slice(1),.029,m.jacket,.10)
      cylinder(node,.039,.052,[x,y+.035,z],m.rail)
    }
  }
  batch(node)
}

export function buildRoom() {
  const root=group('Dual_Feed_Sample')
  root.userData={units:'metres', purpose:'distribution branch impact review sample', room}
  architecture(root)
  for(const id of boardIds)boardModel(root,id)
  for(const id of rackIds)rackModel(root,id)
  for(const id of branchIds)circuitModel(root,id)
  return root
}

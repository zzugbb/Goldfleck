import { BoxGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial, Path, Shape, ShapeGeometry, Vector3, type BufferGeometry } from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { makeTube } from '../hybrid-room/routes.ts'
import {
  boardIds, boards, branchIds, branchRacks, branches, inlet, mainRun, rackIds, rackInputs,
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
  jacket:finish('Insulated cable graphite','#343e42',.06),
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

function rackModel(root:Group,id:RackId) {
  const r=racks[id], node=group('Rack_'+r.code,root)
  const network=id==='r02'
  node.userData={rack:id, inputs:[...rackInputs(id)]}
  box(node,[.78,.067,1.14],[0,.082,0],m.dark,.011)
  box(node,[.79,.050,1.14],[0,r.height-.023,0],m.dark,.010)
  for(const x of [-.378,.378]){
    box(node,[.026,1.94,1.095],[x,1.071,0],m.dark,.009)
    box(node,[.019,.905,1.043],[x*1.036,.590,0],m.side,.009)
    box(node,[.019,.921,1.043],[x*1.036,1.530,0],m.side,.009)
    box(node,[.014,.036,.119],[x*1.064,1.899,-.34],m.dark,.005)
    for(const z of [-.54,.54]){
      box(node,[.057,2.015,.061],[x,1.053,z],m.dark,.007)
      box(node,[.022,1.88,.020],[x*.852,1.11,z*1.047],m.rail)
      for(let i=0;i<37;i++)box(node,[.010,.010,.003],[x*.852,.234+i*.046,z*1.07],m.slot)
      cylinder(node,.042,.050,[x*.85,.027,z*.86],m.jacket)
    }
  }
  box(node,[.67,.077,.046],[0,1.985,.530],m.dark,.007)
  box(node,[.67,.071,.046],[0,.187,.530],m.dark,.007)
  box(node,[.64,1.846,.028],[0,1.094,-.556],m.slot,.006)
  for(let y=.22;y<1.98;y+=.042)box(node,[.575,.012,.015],[0,y,-.577],m.dark)
  box(node,[.034,.142,.019],[.279,1.06,-.575],m.dark,.004)
  for(const y of network?[1.61,1.33,1.04,.77]:[1.71,1.49,1.25,1.02,.79,.56]){
    const depth=network?.69:.92
    const back=network?.32:.442
    box(node,[.527,network?.09:.16,depth],[0,y,back-depth/2],m.dark,.009)
    box(node,[.519,network?.075:.145,.021],[0,y,back+.008],m.rear,.004)
    for(let i=0;i<5;i++)
      box(node,[.073,.012,.005],[-.179+(i%2)*.103,y-.031+Math.floor(i/2)*.026,back+.020],m.slot)
    for(const side of [-1,1]){
      box(node,[.05,.040,.008],[side*.222,y+.009,back+.021],m.slot,.002)
      box(node,[.014,.011,.004],[side*.234,y-.043,back+.022],m.display)
    }
    box(node,[.085,.014,.026],[0,y-.065,back+.019],m.rail)
  }
  for(const branch of rackInputs(id)){
    const side=branches[branch].board==='a'?-1:1
    const [x,y,z]=rackPort(id,branch)
    const localX=x-r.x, localZ=z-r.z
    cylinder(node,.042,.032,[localX,y-.024,localZ],m.rail)
    cylinder(node,.031,.045,[localX,y-.008,localZ],m.jacket)
    const pdu=group('PDU_'+r.code+'_'+branches[branch].board.toUpperCase(),node)
    const band=side===-1?m.a:m.b
    box(pdu,[.070,1.497,.069],[localX,1.097,localZ-.004],m.dark,.008)
    box(pdu,[.081,.038,.082],[localX,1.85,localZ-.004],m.rail,.004)
    box(pdu,[.068,.013,.005],[localX,1.802,localZ+.034],band)
    box(pdu,[.054,.067,.007],[localX,1.726,localZ+.035],m.screen,.004)
    box(pdu,[.035,.024,.006],[localX,1.735,localZ+.039],m.display)
    for(let j=0;j<9;j++){
      const yy=.49+j*.126
      box(pdu,[.047,.047,.011],[localX,yy,localZ+.034],m.rail,.004)
      box(pdu,[.032,.032,.006],[localX,yy,localZ+.041],m.slot,.004)
    }
    const terminalY=network?1.33:1.25
    const terminalZ=network?.340:.465
    const plugY=side===-1?1.246:1.372
    box(pdu,[.033,.033,.047],[localX,plugY,localZ+.053],m.jacket,.004)
    tube(pdu,[[localX,plugY,localZ+.068],[localX,plugY,localZ+.108],
      [side*.153,terminalY+.012,localZ+.117],[side*.222,terminalY+.008,terminalZ]],.010,m.jacket,.030)
    batch(pdu)
  }
  batch(node)
  node.position.set(r.x,0,r.z)
}

function circuitModel(root:Group,id:BranchId) {
  const d=branches[id]
  const node=group('Circuit_'+d.code,root)
  node.userData={branch:d.code,kind:d.kind,loads:branchRacks(id)}
  const band=d.board==='a'?m.a:m.b
  const whole=mainRun(id)
  if(d.kind==='conduit'){
    tube(node,whole,.031,m.jacket,.14)
    for(const x of [-3.32,-1.30,.66,1.83]){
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

import {
  BoxGeometry, CylinderGeometry, ExtrudeGeometry, Group, LatheGeometry, Mesh, MeshStandardMaterial, Path,
  RingGeometry, Shape, TubeGeometry, Vector2, Vector3, type BufferGeometry,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { mountFieldIsolation } from '../cdu-loop/field-isolation.ts'
import { closeHeaderEnd, hoseRadius, mountCduFlange, mountFacilityEnd, mountHoseEnd, mountTakeoff, pipeRadius, rubberHose } from '../cdu-loop/pipe-fittings.ts'
import { faceWidth, pitch, rackBase, rackSize, railCenter } from '../rack-headroom/data.ts'
import { cableSupports, createCable, roundedPath } from '../rack-wiring/cable-geometry.ts'
import { acFace, acLeadRadius } from '../rack-wiring/power.ts'
import {
  cableDropPath, cableLines, cablePort, cabinetHeaderRadius, cabinetPort, coilJacket, coilJacketPath, coilPort, coilWater, deviceIds, devices,
  door, duct, facilityWater, headerTail, room, roofPort, supplyPort, liquidRacks, rackIds, rackWater, rackWorldPoint, trays, waterLines, type LiquidRack, type Point,
} from './data.ts'
import { gb300NetworkHandoff, gb300NetworkWires, gb300PowerTails, xduPower } from './equipment.ts'
import { makeCoilTube, makeTube, makeWaterTube } from './routes.ts'

const coating = (name:string, color:string, metalness=.12, roughness=.68) =>
  new MeshStandardMaterial({name,color,metalness,roughness})

const materials = {
  plinth:coating('Cut slab / basalt','#42515b'),
  floorJoint:coating('Floor / recessed joint','#697776',.03),
  floor:['#a8b1ae','#a3aeab','#adb5b1','#a6afac','#aab3ae'].map((color,index)=>coating('Floor panel '+(index+1),color,.06)),
  cold:['#9baeb3','#9fb1b5','#99abb1'].map((color,index)=>coating('Cold aisle floor panel '+(index+1),color,.07)),
  wall:coating('Walls / soft gray painted panel','#c8ccbf',.02),
  wallLine:coating('Walls / aluminum sill and trims','#8d9d9a',.32),
  cut:coating('Cut walls / graphite edge','#586e72',.25),
  door:coating('Steel door / muted blue','#6b878a',.19),
  safety:coating('Floor markings / ivory epoxy','#ede4bf',.02),
  dark:coating('Rack / graphite powder coat','#2e4049',.36,.59),
  side:coating('Rack / blue graphite side sheet','#4e6166',.30),
  rail:coating('Rack mounting rails / zinc','#839092',.58,.46),
  cage:coating('Switch cages / nickel-plated steel','#8c9999',.69,.37),
  switchCase:coating('Switch cover / graphite steel','#374144',.40,.53),
  release:coating('Power module release / red-orange','#a24f36',.16,.58),
  fiber:coating('Optical fibre / aqua jacket','#438c8e',.04,.67),
  handle:coating('Recess and handles / black nylon','#202b2e',.06),
  recess:coating('Openings / dark shadow','#111d23',.10),
  gear:coating('Equipment doors / cool gray steel','#819395',.32),
  gearFront:coating('Equipment upper panel / painted gray','#6b8084',.29),
  sticker:coating('Equipment label stock','#d6d8be',.04),
  panel:coating('HMI / smoked glass','#223d46',.36,.29),
  led:coating('Status indicators / green','#80ae87',.04),
  ledBlue:coating('Equipment display / blue-gray','#75a7b2',.04),
  pipe:coating('Liquid pipes / brushed stainless steel','#a4aeab',.73,.36),
  joint:coating('Pipe unions and flanges / stainless steel','#727f80',.72,.33),
  insulation:coating('Chilled water / elastomeric insulation','#3e4c51',.07,.76),
  clampBand:coating('Insulation clamps / galvanized steel','#a2acac',.76,.37),
  valveBrass:coating('Coil valves / forged brass','#957a50',.75,.37),
  valveHandle:coating('Isolation lever / baked enamel','#385265',.20,.46),
  rubber:coating('Cable and gasket / graphite elastomer','#344248',.09),
  duct:coating('Duct / galvanized steel','#bec7bd',.49,.46),
  flange:coating('Duct seams and hangers / zinc steel','#829292',.63,.43),
  cable:coating('Power jacket / carbon gray','#39424a',.08),
  data:coating('Data jacket / desaturated slate','#50556c',.10),
}
type Material = MeshStandardMaterial

function named(name:string, parent?:Group) {
  const group=new Group()
  group.name=name
  parent?.add(group)
  return group
}

function part(parent:Group, geometry:BufferGeometry, material:Material, at:Point, yaw=0) {
  const mesh=new Mesh(geometry,material)
  mesh.position.fromArray(at)
  mesh.rotation.y=yaw
  parent.add(mesh)
  return mesh
}

function box(parent:Group, size:Point, at:Point, material:Material, bevel=0, yaw=0) {
  const geometry=bevel ? new RoundedBoxGeometry(...size,1,bevel) : new BoxGeometry(...size)
  return part(parent,geometry,material,at,yaw)
}

function cylinder(parent:Group, radius:number, height:number, at:Point, material:Material, axis:Point=[0,1,0], sides=16) {
  const mesh=part(parent,new CylinderGeometry(radius,radius,height,sides),material,at)
  mesh.quaternion.setFromUnitVectors(new Vector3(0,1,0),new Vector3().fromArray(axis).normalize())
  return mesh
}

function tube(parent:Group, points:Point[], radius:number, material:Material, elbow=.16) {
  part(parent,makeTube(points,radius,elbow).geometry,material,[0,0,0])
}

function mergeParts(group:Group) {
  const buckets=new Map<Material,BufferGeometry[]>()
  for (const child of [...group.children]) {
    if (!(child instanceof Mesh)) continue
    const material=child.material as Material
    const original=child.geometry as BufferGeometry
    child.updateMatrix()
    const buffer=original.index ? original.toNonIndexed() : original
    buffer.applyMatrix4(child.matrix)
    buffer.deleteAttribute('uv')
    const shapes=buckets.get(material)??[]
    shapes.push(buffer)
    buckets.set(material,shapes)
    group.remove(child)
    if(buffer!==original)original.dispose()
  }
  for(const [material,shapes] of buckets) {
    const geometry=mergeGeometries(shapes)
    if(!geometry)throw new Error('Cannot merge '+group.name)
    part(group,mergeVertices(geometry),material,[0,0,0]).name=material.name
    geometry.dispose()
    shapes.forEach(shape=>shape.dispose())
  }
  return group
}

function architecture(root:Group) {
  const structure=named('Architecture',root)
  const floor=named('Floor_and_aisles',structure)
  box(floor,[12.66,.25,9.66],[0,-.178,0],materials.plinth,.023)
  box(floor,[12.57,.053,9.57],[0,-.045,0],materials.floorJoint)
  const cols=21, rows=16, pitch=.6
  for(let i=0;i<cols;i++)for(let j=0;j<rows;j++){
    const x=(i+.5)*pitch-room.width/2
    const z=(j+.5)*pitch-room.depth/2
    const tile=Math.abs(z)<1.02 ? materials.cold[(i+2*j)%3] : materials.floor[(i*13+j*7)%5]
    box(floor,[.593,.028,.593],[x,-.014,z],tile)
  }
  for(const side of [-1,1]){
    box(floor,[6.02,.002,.027],[-.77,.001,side*1.01],materials.safety)
    for(const x of [-3.96,2.41]) {
      box(floor,[.36,.002,.027],[x,.001,side*1.01],materials.safety)
      box(floor,[.027,.002,.27],[x+Math.sign(x)*.167,.001,side*1.315],materials.safety)
    }
  }
  mergeParts(floor)

  const walls=named('Cutaway_walls_and_service_entries',structure)
  const thickness=.14, top=2.66, [west,east]=[-room.width/2,room.width/2]
  const leftDoor=door.x-door.width/2, rightDoor=door.x+door.width/2
  const back=(start:number,end:number,bottom:number,high:number,material=materials.wall)=>{
    box(walls,[end-start,high-bottom,thickness],[(start+end)/2,(bottom+high)/2,door.z],material)
  }
  const lowSleeves=coilWater.map(({x,y})=>({x,y}))
  const highSleeves=facilityWater.map(({index,y})=>({x:roofPort('facility',index)[0],y}))
  for(const [start,end] of [[west,leftDoor],[rightDoor,east]]){
    let edge=start
    for(const {x,y} of lowSleeves.filter(sleeve=>sleeve.x>start&&sleeve.x<end)){
      back(edge,x-.071,0,top)
      back(x-.071,x+.071,0,y-.071)
      back(x-.071,x+.071,y+.071,top)
      edge=x+.071
    }
    back(edge,end,0,top)
  }
  back(leftDoor,rightDoor,door.height,top)
  const waterPanelLeft=-4.64, waterPanelRight=-3.98, waterPanelTop=3.82
  back(west,waterPanelLeft,top,top+.036,materials.cut)
  back(waterPanelRight,leftDoor,top,top+.036,materials.cut)
  back(rightDoor,east,top,top+.036,materials.cut)
  back(leftDoor,rightDoor,top,2.87)
  back(leftDoor,rightDoor,2.87,2.906,materials.cut)
  for(const [a,b] of [[west,leftDoor],[rightDoor,east]]) {
    back(a,b,.04,.14,materials.wallLine)
    for(let x=a+.76;x<b-.10;x+=1.20)
      box(walls,[.011,2.45,.012],[x,1.37,door.z+.076],materials.wallLine)
  }
  const wallFace=door.z+.084
  for(const x of [leftDoor,rightDoor])box(walls,[.052,door.height+.02,.052],[x,door.height/2,wallFace],materials.cut)
  box(walls,[door.width+.058,.051,.052],[door.x,door.height,wallFace],materials.cut)
  for(const side of [-1,1]){
    const x=door.x+side*door.width/4
    box(walls,[door.width/2-.021,door.height-.046,.041],[x,door.height/2,wallFace-.012],materials.door,.012)
    box(walls,[.23,.49,.015],[x,1.76,wallFace+.015],materials.cut,.007)
    box(walls,[.185,.441,.012],[x,1.76,wallFace+.024],materials.panel)
    box(walls,[.59,.041,.032],[x,1.02,wallFace+.039],materials.wallLine,.01)
  }
  box(walls,[.29,.092,.027],[door.x,2.57,wallFace],materials.gearFront,.011)
  box(walls,[.21,.027,.004],[door.x,2.57,wallFace+.016],materials.led)

  box(walls,[thickness,1.21,room.depth], [west,.605,0],materials.wall)
  box(walls,[.174,.036,room.depth], [west,1.227,0],materials.cut)
  box(walls,[.021,.096,room.depth-.10], [west+.08,.074,0],materials.wallLine)
  for(let z=-3.89;z<4.4;z+=1.20)
    box(walls,[.014,1.08,.012],[west+.072,.58,z],materials.wallLine)
  // Wall-head apron for the two high cable exits and two facility water sleeves.
  for(const t of trays) {
    const lower=t.y-.07, upper=t.y+.104
    const base=2.906, peak=t.y+.205
    back(t.end-.228,t.end+.228,base,lower)
    back(t.end-.228,t.end-.161,lower,upper,materials.flange)
    back(t.end+.161,t.end+.228,lower,upper,materials.flange)
    back(t.end-.228,t.end+.228,upper,peak)
    back(t.end-.228,t.end+.228,peak,peak+.025,materials.cut)
  }
  let apronY=top
  for(const {x,y} of highSleeves){
    back(waterPanelLeft,waterPanelRight,apronY,y-.057)
    back(waterPanelLeft,x-.057,y-.057,y+.057)
    back(x+.057,waterPanelRight,y-.057,y+.057)
    apronY=y+.057
  }
  back(waterPanelLeft,waterPanelRight,apronY,waterPanelTop)
  back(waterPanelLeft,waterPanelRight,waterPanelTop,waterPanelTop+.025,materials.cut)
  for(const {x,y} of [...lowSleeves,...highSleeves]){
    for(const side of [-1,1]){
      const collar=part(walls,new RingGeometry(.048,.086,24),materials.flange,[x,y,door.z+side*.078],side===1?0:Math.PI)
      collar.name='Sleeve flange'
    }
  }
  mergeParts(walls)
}

const networkFront = .495
const networkRailBack = -.247
const unitCenter = (u:number) => rackBase+(u-.5)*pitch
export function sn4700Port(port:number):Point {
  return [-.194+Math.floor((port-1)/2)*.0222,port%2===1?.0102:-.0102,networkFront]
}

function rectangle<T extends Shape|Path>(shape:T,x:number,y:number,w:number,h:number) {
  shape.moveTo(x-w/2,y-h/2).lineTo(x+w/2,y-h/2).lineTo(x+w/2,y+h/2).lineTo(x-w/2,y+h/2).closePath()
  return shape
}

function networkMountingRails(group:Group) {
  const height=rackSize*pitch+.032
  const middle=rackBase+rackSize*pitch/2
  const profile=rectangle(new Shape(),0,middle,.029,height)
  for(let u=1;u<=rackSize;u++) for(const spacing of [-.015875,0,.015875])
    profile.holes.push(rectangle(new Path(),0,unitCenter(u)+spacing,.0092,.0092))
  const holes=new ExtrudeGeometry(profile,{depth:.002,bevelEnabled:false})
  for(const x of [-railCenter,railCenter]) for(const z of [networkFront-.005,networkRailBack]){
    part(group,holes.clone(),materials.rail,[x,0,z])
    box(group,[.002,height,.026],[x+Math.sign(x)*.0135,middle,z-.011],materials.rail)
    for(const y of [.15,1.948])
      box(group,[.115,.035,.037],[Math.sign(x)*.294,y,z],materials.dark)
  }
  holes.dispose()
}

function networkSwitch(group:Group,unit:number,wired=true) {
  const sw=named(`SN4700_U${unit}`,group)
  const y=unitCenter(unit)
  const rear=networkFront-.566
  sw.position.y=y
  // Chassis lips and cage walls leave clear sight through the front apertures.
  box(sw,[.428,.0437,.509],[0,0,(networkFront+rear)/2-.016],materials.switchCase,.0018)
  const fascia=rectangle(new Shape(),0,0,faceWidth,.0437)
  const ports=Array.from({length:32},(_,i)=>{
    const [x,y]=sn4700Port(i+1)
    return {x,y}
  })
  const controls=[{x:.164,y:.010,w:.008,h:.006},{x:.189,y:.011,w:.014,h:.010},{x:.189,y:-.009,w:.014,h:.010}]
  for(const port of ports)fascia.holes.push(rectangle(new Path(),port.x,port.y,.0196,.0101))
  for(const port of controls)fascia.holes.push(rectangle(new Path(),port.x,port.y,port.w,port.h))
  part(sw,new ExtrudeGeometry(fascia,{depth:.0023,bevelEnabled:false}),materials.switchCase,[0,0,networkFront-.0008])
  const patched=[28,30]
  for(const [index,port] of ports.entries()){
    const {x,y:slotY}=port
    box(sw,[.019,.0096,.004],[x,slotY,networkFront-.027],materials.recess)
    for(const side of [-1,1]){
      box(sw,[.0201,.0010,.027],[x,slotY+side*.0053,networkFront-.011],materials.cage)
      box(sw,[.0009,.010,.027],[x+side*.0100,slotY,networkFront-.011],materials.cage)
    }
    if(!wired||!patched.includes(index))continue
    box(sw,[.0184,.0087,.041],[x,slotY,networkFront+.006],materials.cage,.0006)
    box(sw,[.012,.0082,.018],[x,slotY,networkFront+.032],materials.handle,.0007)
    cylinder(sw,.0038,.018,[x,slotY,networkFront+.047],materials.handle,[0,0,1],10)
    box(sw,[.0028,.0011,.002],[x,slotY+.007,networkFront+.002],materials.led)
    const lane=(index===28?-.005:.005)+(unit===39?-.003:.003)
    const cableY=y+slotY, guideX=.289+lane
    tube(group,[[x,cableY,networkFront+.054],[x,cableY,networkFront+.099+lane],
      [guideX,cableY,networkFront+.099+lane],[guideX,cableY,.342+lane],[guideX,2.016,.342+lane],
      [.23+lane,2.039,.108],[.23+lane,2.152,.060]],.00235,materials.fiber,.032)
  }
  for(const port of controls){
    box(sw,[port.w,port.h,.009],[port.x,port.y,networkFront-.008],materials.recess)
    box(sw,[port.w+.001,.0011,.004],[port.x,port.y-port.h/2,networkFront+.001],materials.cage)
  }
  for(const x of [-railCenter,railCenter])
    cylinder(sw,.0038,.0035,[x,0,networkFront+.0027],materials.cage,[0,0,1],10)

  box(sw,[.427,.041,.021],[0,0,rear+.009],materials.switchCase,.001)
  for(let i=0;i<6;i++){
    const x=(i-2.5)*.043
    box(sw,[.040,.039,.012],[x,0,rear-.004],materials.dark,.001)
    cylinder(sw,.016,.003,[x,0,rear-.011],materials.recess,[0,0,1],18)
    for(const h of [-.011,-.0055,0,.0055,.011])
      box(sw,[2*Math.sqrt(.016**2-h**2),.0014,.002],[x,h,rear-.013],materials.cage)
  }
  for(const side of [-1,1]){
    const x=side*.172
    box(sw,[.077,.039,.016],[x,0,rear-.006],materials.rail,.0016)
    box(sw,[.024,.017,.0025],[x+side*.013,0,rear-.015],materials.recess,.0009)
    box(sw,[.006,.025,.009],[x-side*.027,0,rear-.017],materials.release,.001)
    if(wired&&side<0)box(sw,[.022,.015,.024],[x-.013,0,rear-.027],materials.handle,.002)
  }
  if(wired){
    tube(group,[[-.185,y,rear-.038],[-.185,y,rear-.128],[-.288,y,rear-.162],[-.31,y-.049,-.305]],.0053,materials.cable,.034)
    box(group,[.023,.015,.023],[-.31,y-.049,-.303],materials.handle,.0015)
  }
  mergeParts(sw)
  return sw
}

export function buildSn4700(){
  const sw=networkSwitch(new Group(),1,false)
  sw.removeFromParent()
  sw.position.y=0
  return sw
}
function rackBody(group:Group, height:number) {
  box(group,[.78,.073,1.14],[0,.064,0],materials.dark,.016)
  const roof=rectangle(new Shape(),0,0,.78,1.14)
  for(const x of [-.23,.23]){
    const hole=new Path()
    hole.absarc(x,-.060,.025,0,Math.PI*2,true)
    roof.holes.push(hole)
  }
  const roofSheet=part(group,new ExtrudeGeometry(roof,{depth:.002,bevelEnabled:false,curveSegments:10}),materials.dark,[0,height-.002,0])
  roofSheet.rotation.x=-Math.PI/2
  for(const z of [-.547,.547])box(group,[.78,.052,.043],[0,height-.028,z],materials.dark,.004)
  networkMountingRails(group)
  for(const x of [-.373,.373]){
    box(group,[.045,2.025,1.11],[x,1.105,0],materials.side,.009)
    for(const y of [.57,1.56]){
      box(group,[.015,.935,1.019],[x*1.056,y,0],materials.dark,.009)
      box(group,[.021,.917,1.002],[x*1.061,y,0],materials.side,.009)
      box(group,[.014,.035,.123],[x*1.10,y+.389,-.37],materials.handle,.005)
    }
    for(const z of [-.545,.545])box(group,[.050,2.048,.067],[x,1.088,z],materials.dark,.008)
    const channelX=Math.sign(x)*.294
    box(group,[.064,1.874,.026],[channelX,1.073,.318],materials.dark,.004)
    for(let u=4;u<42;u+=2){
      const y=unitCenter(u)
      box(group,[.011,.010,.068],[channelX+.030,y,.361],materials.handle,.002)
      box(group,[.069,.010,.009],[channelX,y,.390],materials.handle,.002)
    }
  }
  for(const x of [-.321,.321]) for(const z of [-.48,.48])
    cylinder(group,.047,.041,[x,.022,z],materials.rubber)
  for(const z of [-.545,.545]) for(const y of [.118,2.027])
    box(group,[.684,.055,.052],[0,y,z],materials.dark,.007)
  box(group,[.58,.035,.22],[0,2.100,-.125],materials.rail,.006)
  for(let i=0;i<11;i++)box(group,[.033,.004,.158],[-.237+i*.047,2.119,-.125],materials.recess)

  networkSwitch(group,39)
  networkSwitch(group,34)
  for(const u of [38,33]){
    const y=unitCenter(u)
    box(group,[faceWidth,.042,.024],[0,y,networkFront],materials.handle,.002)
    for(const x of [-.209,.209])box(group,[.040,.018,.066],[x,y,networkFront+.027],materials.dark,.003)
  }
  for(const [low,high] of [[1,11],[12,22],[23,32],[35,37],[40,42]]){
    const span=(high-low+1)*pitch
    const y=(unitCenter(low)+unitCenter(high))/2
    box(group,[faceWidth,span-.003,.014],[0,y,networkFront-.003],materials.dark,.002)
    for(const x of [-railCenter,railCenter]) for(const u of [low,high])
      cylinder(group,.0035,.003,[x,unitCenter(u),networkFront+.005],materials.cage,[0,0,1],8)
  }
  box(group,[.050,1.64,.048],[-.31,1.074,-.280],materials.switchCase,.003)
  box(group,[.036,.041,.004],[-.31,1.834,-.306],materials.ledBlue,.002)
  for(let i=0;i<18;i++){
    const y=unitCenter(39)-.049-i*pitch
    box(group,[.026,.021,.005],[-.31,y,-.306],materials.rail,.0013)
    box(group,[.017,.012,.002],[-.31,y,-.309],materials.recess,.0009)
  }
  tube(group,[[-.23,2.152,.060],[-.23,2.060,.060],[-.310,2.025,-.13],[-.310,1.897,-.280]],.009,materials.cable,.047)
}

function equipmentPanels(group:Group) {
  const d=devices.acu, front=d.depth/2
  box(group,[d.width,d.height-.08,d.depth],[0,d.height/2+.04,0],materials.gear,.022)
  box(group,[d.width-.074,.10,d.depth-.059],[0,.058,0],materials.dark,.01)
  box(group,[d.width-.10,d.height-.19,.037],[0,(d.height+.045)/2,front-.003],materials.dark,.012)
  box(group,[d.width-.116,.423,.045],[0,d.height-.282,front+.01],materials.gearFront,.012)
  box(group,[.26,.14,.020],[-d.width*.20,d.height-.27,front+.041],materials.panel,.009)
  box(group,[.202,.083,.007],[-d.width*.20,d.height-.269,front+.056],materials.ledBlue,.002)
  for(let i=0;i<3;i++){
    box(group,[.111+i*.021,.006,.002],[-d.width*.20-.006,d.height-.294+i*.022,front+.061],materials.panel)
  }
  cylinder(group,.016,.009,[d.width*.196,d.height-.29,front+.045],materials.led,[0,0,1],12)
  box(group,[.109,.035,.008],[d.width*.243,d.height-.414,front+.039],materials.sticker,.003)
  box(group,[d.width-.136,1.45,.023],[0,.856,front+.014],materials.recess,.013)
  for(const side of [-1,1]){
    for(let y=.18;y<1.55;y+=.053)
      box(group,[.584,.018,.047],[side*.304,y,front+.033],materials.gearFront,.004)
    box(group,[.036,1.47,.037],[side*.607,.857,front+.028],materials.gearFront,.004)
  }
  box(group,[.024,1.46,.044],[0,.86,front+.035],materials.gearFront,.004)
  box(group,[.85,.025,.63],[0,d.height-.003,0],materials.flange,.006)
  for(const {index} of coilWater){
    const [x,y,z]=coilPort(index)
    const side=x-d.x
    const gasketZ=z-d.z
    cylinder(group,.057,.010,[side-.027,y,gasketZ],materials.joint,[1,0,0],28)
    cylinder(group,.036,.020,[side-.019,y,gasketZ],materials.rubber,[1,0,0],24)
    cylinder(group,.021,.064,[side,y,gasketZ],materials.pipe,[1,0,0],20)
    for(const offset of [-.038,.038]){
      cylinder(group,.0044,.005,[side-.020,y+offset,gasketZ],materials.clampBand,[1,0,0],8)
      cylinder(group,.0044,.005,[side-.020,y,gasketZ+offset],materials.clampBand,[1,0,0],8)
    }
  }
  for(const x of [-d.width/2,d.width/2]){
    for(const h of [.215,d.height-.145])
      cylinder(group,.009,.009,[x-Math.sign(x)*.045,h,front+.023],materials.joint,[0,0,1],8)
    box(group,[.020,d.height-.23,d.depth-.095],[x-.010*Math.sign(x),d.height/2+.032,0],materials.gearFront,.008)
    box(group,[.011,d.height-.258,d.depth-.120],[x,d.height/2+.032,0],materials.gear,.006)
  }
}

function gb300FieldWiring() {
  const assembly=named('GB300_field_wiring')
  const optical=named('Front_network_handoff',assembly)
  const support=cableSupports()
  support.name='Top_ladder_and_vertical_guides'
  optical.add(support)
  for(const x of [-.253,.305]){
    box(optical,[.040,.024,.298],[x,2.356,.600],materials.dark,.003)
    box(optical,[.039,.040,.066],[x,2.332,.472],materials.rail,.003)
  }
  for(const {wire,handoff} of gb300NetworkWires){
    const {group,material}=createCable(wire,0,handoff)
    material.color.lerp(materials.data.color,.43)
    group.name='Front_'+wire.id
    optical.add(group)
  }
  const [x,y,z]=gb300NetworkHandoff
  cylinder(optical,.030,.059,[x,y+.008,z],materials.rubber,[0,1,0],20).name='Optical_bundle_sleeve'

  const ac=named('Rear_AC_power_shelves',assembly)
  for(const {input,points} of gb300PowerTails){
    const lead=named('AC_U'+input.slot,ac)
    const path=roundedPath(points.map(point=>new Vector3(...point)),.048)
    part(lead,new TubeGeometry(path,68,acLeadRadius,8,false),materials.cable,[0,0,0])
    cylinder(lead,.0105,.027,[acFace.x,input.y,-.338],materials.rubber,[0,0,1],14)
  }
  return assembly
}

function buildDevices(root:Group) {
  const harness=gb300FieldWiring()
  for(const id of deviceIds){
    const d=devices[id]
    const group=named('Device_'+id,root)
    group.userData={code:d.code,name:d.name,type:d.kind}
    if(id==='acu')equipmentPanels(group)
    else if(id==='net-a3'||id==='net-b3')rackBody(group,d.height)
    else if(d.kind==='rack')group.add(harness.clone())
    else if(id==='cdu'){
      const [x,y,z]=xduPower.entry
      const r=xduPower.radius
      const profile=[[r,-.003],[.020,-.003],[.022,.001],[.022,.004],[.020,.007],[r,.007],[r,-.003]]
      part(group,new LatheGeometry(profile.map(([radius,height])=>new Vector2(radius,height)),32),materials.rubber,[x,y,z])
    }
    const rotation=d.front===1?1:-1
    const inputs=d.kind==='network'?[false,true]:id==='acu'?[false]:[]
    for(const network of inputs){
      const [x,y,z]=cablePort(id,network)
      const localX=(x-d.x)*rotation, localZ=(z-d.z)*rotation
      if(d.kind==='network'){
        const inner=network?.016:.023
        const collar=[[inner,-.003],[.025,-.003],[.027,.002],[.027,.013],[.024,.018],[inner,.018],[inner,-.003]]
        part(group,new LatheGeometry(collar.map(([r,h])=>new Vector2(r,h)),24),materials.rubber,[localX,d.height,localZ])
      } else {
        box(group,[.10,.026,.079],[localX,y-.021,localZ],materials.dark,.006)
        cylinder(group,.024,.037,[localX,y-.010,localZ],materials.rubber)
      }
    }
    mergeParts(group)
    group.position.set(d.x,0,d.z)
    group.rotation.y=d.front===1?0:Math.PI
  }
}

function mountIsolatedRun(parent:Group, connections:Group, points:Point[], radius:number, facility:boolean, supply:boolean) {
  const {curve}=makeWaterTube(points,radius)
  const valveCenter=facility
    ? new Vector3(points[2][0],points[2][1],-4.51)
    : new Vector3(points[2][0],(points[2][1]+points[3][1])/2,points[2][2])
  const direction=facility?new Vector3(0,0,-1):new Vector3(0,-1,0)
  const stem=facility?new Vector3(supply?1:-1,0,0):new Vector3(-1,0,0)
  const valveName=(facility?'FWS':'TCS')+'_'+(supply?'supply':'return')+'_isolation_valve'
  for(const run of mountFieldIsolation(connections,curve,valveName,valveCenter,direction,radius,stem))part(parent,
    new TubeGeometry(run,Math.max(24,Math.ceil(run.getLength()/.033)),radius,28,false),materials.pipe,[0,0,0])
}

function buildLiquid(root:Group) {
  const group=named('Liquid_piping',root)
  const connections=named('Equipment_mating_fittings',group)
  for(const line of waterLines()){
    if(line.owners[0]==='acu')continue
    const radius=line.radius??.042
    const points=[...line.points]
    const cduLine=line.name==='CDU 设施水'||line.name==='柜侧立管'
    if(cduLine){
      const facility=line.name==='CDU 设施水'
      const startsAtCdu=facility ? points[0][1]<points.at(-1)![1] : points[0][1]>points.at(-1)![1]
      if(!startsAtCdu)points.reverse()
      const supply=line.color===rackWater[0].color || (facility && points.at(-1)![1]===facilityWater[0].y)
      const outlet=mountCduFlange(connections,new Vector3(...points[0]))
      const reducerLength=.066
      part(connections,new CylinderGeometry(radius,pipeRadius,reducerLength,48),materials.pipe,
        [outlet.x,outlet.y+reducerLength/2,outlet.z])
      points[0]=[outlet.x,outlet.y+reducerLength,outlet.z]
      if(facility){
        const outside=mountFacilityEnd(connections,new Vector3(...points[2]),new Vector3(0,0,1),radius)
        points[2]=[outside.x,outside.y,outside.z]
      }
      mountIsolatedRun(group,connections,points,radius,facility,supply)
      continue
    }
    if(line.name.endsWith('柜侧支管')){
      const end=points[0][1]<points.at(-1)![1]?0:points.length-1
      const start=end===0?points.length-1:0
      const outlet=mountHoseEnd(connections,new Vector3(...points[end]))
      const union=points[end][1]+.22
      part(connections,makeWaterTube([[outlet.x,outlet.y,outlet.z],[outlet.x,union,outlet.z]],hoseRadius).geometry,rubberHose,[0,0,0])
      cylinder(connections,.033,.036,[outlet.x,union,outlet.z],materials.joint,[0,1,0],12)
      points[end]=[outlet.x,union,outlet.z]

      const [x,y,z]=points[start]
      const direction=Math.sign(outlet.z-z)
      const fittingPoint=mountTakeoff(connections,new Vector3(x,y,z),new Vector3(0,0,-direction),cabinetHeaderRadius)
      points[start]=[fittingPoint.x,fittingPoint.y,fittingPoint.z]
    }
    part(group,makeWaterTube(points,radius).geometry,materials.pipe,[0,0,0])
  }

  for(const {index,y,outer,riserX} of rackWater){
    const mainTee=named(index===0?'A_row_supply_tee':'A_row_return_tee',connections)
    for(const [axis,at,length] of [
      [[0,0,1],[riserX,y,-outer],.176],
      [[1,0,0],[riserX+.037,y,-outer],.092],
    ] as const)cylinder(mainTee,.0516,length,at,materials.pipe,axis,48)
    for(const id of ['lc-a2','lc-b2'] as const){
      const [x,,z]=cabinetPort(id,index)
      closeHeaderEnd(connections,new Vector3(x+headerTail,y,Math.sign(z)*outer),new Vector3(1,0,0),cabinetHeaderRadius)
    }
  }

  // Clamps bear on steel channels. The rise above each channel follows pipe elevation.
  for(const sign of [-1,1])for(const x of [-3.78,-1.94]){
    const z=sign*3.17
    box(group,[.072,.043,.62],[x,2.58,z],materials.flange)
    for(const {y,outer} of rackWater){
      overheadClamp(group,x,y,sign*outer,true)
    }
    for(const offset of [-.27,.27]){
      cylinder(group,.010,1.38,[x,3.27,z+offset],materials.joint,[0,1,0],8)
      cylinder(group,.038,.026,[x,3.959,z+offset],materials.flange)
    }
  }
  for(const z of [-1.51,1.34]){
    box(group,[.90,.043,.080],[-5.18,2.58,z],materials.flange)
    for(const {riserX:x,y} of rackWater){
      overheadClamp(group,x,y,z,false)
    }
    for(const x of [-5.62,-4.72]){
      cylinder(group,.010,1.38,[x,3.27,z],materials.joint,[0,1,0],8)
      cylinder(group,.038,.026,[x,3.959,z],materials.flange)
    }
  }

  buildCoilWater(group)
  mergeParts(group)
}

function overheadClamp(parent:Group,x:number,y:number,z:number,alongX:boolean) {
  const clamp=named('Split_pipe_support',parent)
  clamp.position.set(x,y,z)
  if(alongX)clamp.rotation.y=Math.PI/2
  const ring=[[cabinetHeaderRadius,-.014],[.054,-.014],[.056,-.012],[.056,.012],[.054,.014],[cabinetHeaderRadius,.014],[cabinetHeaderRadius,-.014]]
  for(const side of [-1,1]){
    const geometry=new LatheGeometry(ring.map(([r,h])=>new Vector2(r,h)),26,.035,Math.PI-.07).rotateX(Math.PI/2)
    part(clamp,geometry,materials.clampBand,[0,0,0]).rotation.z=side===1?Math.PI/2:-Math.PI/2
    box(clamp,[.023,.009,.033],[side*.060,0,0],materials.clampBand,.002)
    cylinder(clamp,.0045,.021,[side*.064,0,0],materials.joint,[0,1,0],6)
  }
  const height=y-.056-2.60
  box(clamp,[.058,height,.038],[0,-.056-height/2,0],materials.flange)
  box(clamp,[.079,.011,.052],[0,-.059,0],materials.flange,.002)
  mergeParts(clamp)
}

function buildCoilWater(parent:Group) {
  const group=named('ACU_chilled_water',parent)
  for(const z of [-4.07,-2.45,-.81,.63,2.18]){
    box(group,[.49,.032,.16],[5.90,.017,z],materials.flange,.005)
    for(const {x,y} of coilWater){
      box(group,[.042,y-.039,.065],[x,(y-.019)/2,z],materials.flange)
      cylinder(group,.047,.029,[x,y,z],materials.clampBand,[0,0,1],24)
      for(const offset of [-.048,.048])
        box(group,[.019,.009,.027],[x+offset,y,z],materials.clampBand,.002)
    }
  }
  for(const {x,y,z,index} of coilWater){
    const jointX=coilPort(index)[0]
    const jacket=coilJacketPath(index)
    const [tail]=jacket[jacket.length-1]
    part(group,makeCoilTube(jacket,coilJacket.radius).geometry,materials.insulation,[0,0,0])
    cylinder(group,.021,tail-jointX,[jointX+(tail-jointX)/2,y,z],materials.pipe,[1,0,0],20)
    cylinder(group,.035,.029,[jointX+.036,y,z],materials.valveBrass,[1,0,0],6)
    cylinder(group,.032,.024,[jointX+.064,y,z],materials.joint,[1,0,0],6)
    cylinder(group,.042,.012,[tail+.004,y,z],materials.rubber,[1,0,0],24)

    const valveZ=index===0?1.54:1.87
    const valve=named(index===0?'Supply_isolation_valve':'Return_isolation_valve',group)
    cylinder(valve,.044,.109,[x,y,valveZ],materials.valveBrass,[0,0,1],12)
    for(const end of [-1,1]){
      cylinder(valve,.049,.025,[x,y,valveZ+end*.066],materials.joint,[0,0,1],12)
      cylinder(valve,.042,.016,[x,y,valveZ+end*.086],materials.rubber,[0,0,1],24)
    }
    cylinder(valve,.025,.034,[x,y+.050,valveZ],materials.valveBrass)
    cylinder(valve,.015,.023,[x,y+.072,valveZ],materials.pipe,[0,1,0],8)
    box(valve,[.022,.009,.128],[x,y+.082,valveZ-.041],materials.valveHandle,.004)
    mergeParts(valve)

    if(index===0){
      const strainer=named('Supply_Y_strainer',group)
      const strainerZ=1.14
      cylinder(strainer,.046,.136,[x,y,strainerZ],materials.valveBrass,[0,0,1],12)
      for(const end of [-1,1])
        cylinder(strainer,.048,.020,[x,y,strainerZ+end*.069],materials.joint,[0,0,1],12)
      const branch:Point=[0,-Math.SQRT1_2,-Math.SQRT1_2]
      cylinder(strainer,.032,.092,[x,y-.049,strainerZ-.049],materials.valveBrass,branch,18)
      cylinder(strainer,.039,.018,[x,y-.087,strainerZ-.087],materials.valveBrass,branch,6)
      mergeParts(strainer)
    }
  }
  mergeParts(group)
}

function buildAir(root:Group) {
  const group=named('Supply_duct',root)
  const {xMin,xMax,y,width,height}=duct
  const ac=devices.acu
  box(group,[xMax-xMin+.40,height,width],[(xMin+xMax)/2+.12,y,0],materials.duct,.035)
  box(group,[.78,height,ac.z+.34],[ac.x,y,ac.z/2+.035],materials.duct,.029)
  box(group,[.78,y-ac.height,.60],[ac.x,(y+ac.height)/2,ac.z],materials.duct,.023)
  for(const x of [-3.46,-2.97,-1.52,-.245,1.46,2.87,4.40])
    box(group,[.030,height+.031,width+.037],[x,y,0],materials.flange,.009)
  for(const z of [.63,1.45,2.35])
    box(group,[.813,height+.030,.025],[ac.x,y,z],materials.flange,.006)
  box(group,[xMax-xMin-.45,.013,.019],[(xMin+xMax)/2-.22,y+height/2+.003,-.29],materials.flange)
  box(group,[.017,.012,ac.z-.38],[ac.x+.31,y+height/2+.003,ac.z/2+.12],materials.flange)
  for(const h of [2.12,2.48,2.95])box(group,[.813,.026,.635],[ac.x,h,ac.z],materials.flange,.008)
  for(const id of rackIds){
    const [x,portY,z]=supplyPort(id)
    box(group,[.550,.088,.255],[x,portY+.046,z],materials.flange,.013)
    box(group,[.493,.015,.208],[x,portY,z],materials.recess,.004)
    for(let i=0;i<5;i++)box(group,[.483,.018,.018],[x,portY-.009,z-.08+i*.040],materials.flange)
  }
  for(const x of [-2.97,-.245,2.87]){
    box(group,[.044,.035,.89],[x,y-height/2-.025,0],materials.flange)
    for(const z of [-.425,.425]){
      cylinder(group,.012,.68,[x,3.63,z],materials.joint,[0,1,0],8)
      cylinder(group,.035,.027,[x,3.969,z],materials.flange)
    }
  }
  mergeParts(group)
}

function ladderSpur(parent:Group,x:number,top:number,start:number,end:number,halfWidth:number) {
  const low=Math.min(start,end), high=Math.max(start,end)
  if(high-low<.36)return
  for(const side of [-1,1])
    box(parent,[.014,.046,high-low],[x+side*halfWidth,top,(low+high)/2],materials.flange)
  for(let z=low+.060;z<high;z+=.193)
    box(parent,[halfWidth*2+.004,.014,.026],[x,top,z],materials.flange)
  const count=Math.max(1,Math.ceil((high-low)/1.20))
  for(let step=0;step<=count;step++){
    const z=low+.13+(high-low-.26)*step/count
    if(Math.abs(z)<.45&&x>duct.xMin-.2&&x<duct.xMax+.42)continue
    box(parent,[halfWidth*2+.068,.023,.039],[x,top-.030,z],materials.flange)
    for(const rodX of [x-halfWidth-.022,x+halfWidth+.022]){
      const ceiling=3.95
      cylinder(parent,.006,ceiling-top,[rodX,(ceiling+top)/2,z],materials.joint,[0,1,0],8)
      cylinder(parent,.021,.017,[rodX,ceiling,z],materials.flange)
    }
  }
}

function buildCables(root:Group) {
  const group=named('Cable_trays_and_drops',root)
  for(const t of trays){
    const y=t.y-.023
    for(const side of [-1,1]){
      box(group,[t.end-t.start+.29,.058,.021],[(t.start+t.end)/2,y,t.z+side*.14],materials.flange)
      box(group,[.021,.058,t.z+room.depth/2+.05],[t.end+side*.14,y,(t.z-room.depth/2)/2],materials.flange)
    }
    for(let x=t.start+.09;x<t.end-.12;x+=.245)
      box(group,[.029,.019,.282],[x,y-.008,t.z],materials.flange)
    for(let z=-room.depth/2+.045;z<t.z-.12;z+=.235)
      box(group,[.282,.019,.029],[t.end,y-.008,z],materials.flange)
    for(const x of [-3.19,.05,2.45]){
      box(group,[.038,.028,.389],[x,y-.055,t.z],materials.flange)
      for(const z of [t.z-.186,t.z+.186]){
        cylinder(group,.010,3.95-y,[x,(y+3.95)/2,z],materials.joint,[0,1,0],8)
        cylinder(group,.028,.021,[x,3.952,z],materials.flange)
      }
    }
  }
  // The CDU feed leaves the main ladder on a supported spur before the final bend.
  const [cduX,,cduZ]=cablePort('cdu',false)
  ladderSpur(group,cduX,trays[0].y-.022,trays[0].z-.14,cduZ+.35,.070)
  for(const id of liquidRacks) for(const tray of trays){
    const network=tray.id==='network'
    const [x,,z]=cablePort(id,network)
    const direction=Math.sign(z-tray.z)
    const lip=tray.z+direction*.14
    if(Math.abs(z-lip)>.70)
      ladderSpur(group,x,tray.y-(network?.033:.015),lip,z-direction*.31,network?.064:.072)
  }
  for(const line of cableLines()){
    const isNetwork=line.name===trays[1].name
    const material=isNetwork?materials.data:materials.cable
    if(line.owners.length>1) {
      for(const offset of [-.054,0,.054]){
        const [a,b,c]=line.points
        tube(group,[[a[0],a[1],a[2]+offset],[b[0]+offset,b[1],b[2]+offset],[c[0]+offset,c[1],c[2]]],.021,material,.135)
      }
    } else {
      const id=line.owners[0]
      if(!isNetwork&&devices[id].kind==='rack'){
        for(const {handoff,index} of gb300PowerTails){
          const path=cableDropPath(trays[0],rackWorldPoint(id as LiquidRack,handoff),(index-3.5)*.016)
          part(group,makeTube(path,acLeadRadius,.19,.16,8).geometry,material,[0,0,0])
        }
      } else {
        const radius=id==='cdu'?xduPower.radius:devices[id].kind==='rack'?.026:isNetwork?.015:.022
        tube(group,line.points,radius,material,.19)
      }
    }
  }
  mergeParts(group)
}

export function buildRoom() {
  const root=named('Hybrid_cooling_room')
  root.userData={units:'metres',type:'illustrative mixed air/liquid cooling room',width:room.width,depth:room.depth,height:room.height}
  architecture(root)
  buildDevices(root)
  buildLiquid(root)
  buildAir(root)
  buildCables(root)
  return root
}

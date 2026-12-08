import {
  BoxGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial, RingGeometry, Vector3, type BufferGeometry,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { hoseRadius, mountCduFlange, mountHoseEnd, pipeRadius, rubberHose } from '../cdu-loop/pipe-fittings.ts'
import {
  cableLines, cablePort, cabinetPort, coilJacket, coilJacketPath, coilPort, coilWater, deviceIds, devices, door, duct, facilityWater, room, roofPort, supplyPort,
  liquidRacks, rackIds, rackWater, trays, waterLines, type Point,
} from './data.ts'
import { makeCoilTube, makeTube } from './routes.ts'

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
  silver:coating('Compute node / formed aluminum','#a0a7a4',.58,.46),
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

function rackBody(group:Group, id:'net-a3'|'net-b3') {
  const d=devices[id]
  box(group,[.78,.073,1.14],[0,.064,0],materials.dark,.016)
  box(group,[.78,.057,1.14],[0,d.height-.028,0],materials.dark,.012)
  box(group,[.727,1.90,.99],[0,1.086,-.017],materials.recess)
  for(const x of [-.373,.373]){
    box(group,[.045,2.025,1.11],[x,1.105,0],materials.side,.009)
    for(const y of [.57,1.56]){
      box(group,[.015,.935,1.019],[x*1.056,y,0],materials.dark,.009)
      box(group,[.021,.917,1.002],[x*1.061,y,0],materials.side,.009)
      box(group,[.014,.035,.123],[x*1.10,y+.389,-.37],materials.handle,.005)
    }
    for(const z of [-.545,.545]){
      box(group,[.050,2.048,.067],[x,1.088,z],materials.dark,.008)
      box(group,[.021,1.935,.015],[x*.847,1.098,z+Math.sign(z)*.034],materials.rail)
      for(let y=.15;y<2.04;y+=.046)
        box(group,[.009,.011,.003],[x*.847,y,z+Math.sign(z)*.043],materials.recess)
    }
  }
  for(const x of [-.321,.321]) for(const z of [-.48,.48])
    cylinder(group,.047,.041,[x,.022,z],materials.rubber)
  for(const y of [.17,2.02])box(group,[.684,.065,.052],[0,y,.545],materials.dark,.007)
  box(group,[.58,.035,.22],[0,2.100,-.125],materials.rail,.006)
  for(let i=0;i<11;i++)box(group,[.033,.004,.158],[-.237+i*.047,2.119,-.125],materials.recess)

  for(const [index,y] of [1.88,1.76,1.57,1.41,1.23,1.03,.82,.63,.42,.255].entries()){
    box(group,[.637,.10,.060],[0,y,.526],materials.dark,.006)
    if(index%3===1){
      box(group,[.54,.042,.018],[0,y,.565],materials.handle)
      continue
    }
    for(let col=0;col<14;col++){
      const x=-.271+col*.032
      box(group,[.024,.029,.013],[x,y,.565],materials.rail)
      box(group,[.017,.017,.005],[x,y,.574],materials.recess)
    }
    box(group,[.027,.007,.008],[.253,y,.563],materials.ledBlue)
  }
  box(group,[.644,1.871,.045],[0,1.105,-.537],materials.dark,.013)
  box(group,[.554,1.726,.020],[0,1.106,-.563],materials.recess,.007)
  for(let y=.28;y<1.97;y+=.038)
    box(group,[.549,.016,.014],[0,y,-.578],materials.side)
  box(group,[.033,.119,.021],[.281,1.17,-.576],materials.handle,.005)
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

function buildDevices(root:Group) {
  for(const id of deviceIds){
    const d=devices[id]
    const group=named('Device_'+id,root)
    group.userData={code:d.code,name:d.name,type:d.kind}
    if(id==='acu')equipmentPanels(group)
    else if(id==='net-a3'||id==='net-b3')rackBody(group,id)
    const rotation=d.front===1?1:-1
    const inputs=id==='cdu'?[]:id==='acu'?[false]:[false,true]
    for(const network of inputs){
      const [x,y,z]=cablePort(id,network)
      box(group,[.10,.026,.079],[(x-d.x)*rotation,y-.021,(z-d.z)*rotation],materials.dark,.006)
      cylinder(group,.024,.037,[(x-d.x)*rotation,y-.010,(z-d.z)*rotation],materials.rubber)
    }
    mergeParts(group)
    group.position.set(d.x,0,d.z)
    group.rotation.y=d.front===1?0:Math.PI
  }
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
      // CDU routes have one endpoint on the original four flange faces.
      const startsHigher=points[0][1]>points[points.length-1][1]
      const startsAtCdu=startsHigher===(line.name==='柜侧立管')
      const end=startsAtCdu?0:points.length-1
      const outlet=mountCduFlange(connections,new Vector3(...points[end]))
      const reducerLength=.066
      part(connections,new CylinderGeometry(radius,pipeRadius,reducerLength,28),materials.pipe,
        [outlet.x,outlet.y+reducerLength/2,outlet.z])
      points[end]=[outlet.x,outlet.y+reducerLength,outlet.z]
    }else if(line.name.endsWith('柜侧支管')){
      const end=points[0][1]<points[points.length-1][1]?0:points.length-1
      const outlet=mountHoseEnd(connections,new Vector3(...points[end]))
      const union=points[end][1]+.22
      tube(connections,[[outlet.x,outlet.y,outlet.z],[outlet.x,union,outlet.z]],hoseRadius,rubberHose)
      cylinder(connections,.039,.036,[outlet.x,union,outlet.z],materials.joint,[0,1,0],12)
      points[end]=[outlet.x,union,outlet.z]
    }
    tube(group,points,radius,materials.pipe)
  }

  for(const id of liquidRacks)for(const {index,y:trunkY,outer} of rackWater){
    const [x,,z]=cabinetPort(id,index)
    const trunkZ=Math.sign(z)*outer
    cylinder(group,.055,.095,[x,trunkY,trunkZ],materials.pipe,[1,0,0],16)
    cylinder(group,.040,.086,[x,trunkY,trunkZ-Math.sign(z)*.05],materials.joint,[0,0,1],12)
  }

  // Clamps bear on steel channels. The rise above each channel follows pipe elevation.
  for(const sign of [-1,1])for(const x of [-3.78,-1.94]){
    const z=sign*3.17
    box(group,[.072,.043,.62],[x,2.58,z],materials.flange)
    for(const {y,outer} of rackWater){
      const bottom=y-.052
      const pipeZ=sign*outer
      box(group,[.040,bottom-2.58,.058],[x,(bottom+2.58)/2,pipeZ],materials.flange)
      cylinder(group,.060,.034,[x,y,pipeZ],materials.joint,[1,0,0],18)
    }
    for(const offset of [-.27,.27]){
      cylinder(group,.010,1.38,[x,3.27,z+offset],materials.joint,[0,1,0],8)
      cylinder(group,.038,.026,[x,3.959,z+offset],materials.flange)
    }
  }
  for(const z of [-1.51,1.34]){
    box(group,[.90,.043,.080],[-5.18,2.58,z],materials.flange)
    for(const {riserX:x,y} of rackWater){
      box(group,[.058,y-.052-2.58,.040],[x,(y-.052+2.58)/2,z],materials.flange)
      cylinder(group,.062,.034,[x,y,z],materials.joint,[0,0,1],18)
    }
    for(const x of [-5.62,-4.72]){
      cylinder(group,.010,1.38,[x,3.27,z],materials.joint,[0,1,0],8)
      cylinder(group,.038,.026,[x,3.959,z],materials.flange)
    }
  }

  buildCoilWater(group)
  mergeParts(group)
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
  for(const line of cableLines()){
    const isNetwork=line.name==='网络桥架'
    const material=isNetwork?materials.data:materials.cable
    if(line.owners.length>1) {
      for(const offset of [-.054,0,.054]){
        const [a,b,c]=line.points
        tube(group,[[a[0],a[1],a[2]+offset],[b[0]+offset,b[1],b[2]+offset],[c[0]+offset,c[1],c[2]]],.021,material,.135)
      }
    } else {
      tube(group,line.points,isNetwork?.015:.022,material,.19)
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

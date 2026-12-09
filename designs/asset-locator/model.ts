import {
  BoxGeometry,CylinderGeometry,DataTexture,Group,LinearFilter,LinearMipmapLinearFilter,Mesh,MeshStandardMaterial,
  PlaneGeometry,SRGBColorSpace,TubeGeometry,Vector3,type BufferGeometry,
} from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {buildSn4700,sn4700Port} from '../hybrid-room/model.ts'
import {pitch,rackBase} from '../rack-headroom/data.ts'
import {roundedPath} from '../rack-wiring/cable-geometry.ts'
import {
  buildingIds,buildings,coldAisleWidth,floors,floorY,networkPowerLoss,nodeId,rackLocal,racks,roomCode,roomThreshold,sampleUplink,
  type Building,type Floor,type Point,type Rack,
} from './data.ts'

const finish=(name:string,color:string,roughness=.73,metalness=.06)=>new MeshStandardMaterial({name,color,roughness,metalness})
const m={
  base:finish('Compacted cut fill','#716c59',.96), asphalt:finish('Aggregate asphalt','#4f5855',.96),
  concrete:finish('Precast concrete','#a39e8c',.90),walk:finish('Broom finished concrete','#93958d',.94),
  grass:finish('Mown verge','#78846d',.96),line:finish('Traffic and bay paint','#c0b995',.89),
  zinc:finish('Folded zinc cladding','#76838a',.58,.33),deepZinc:finish('Brushed graphite cladding','#47545c',.62,.32),
  fibre:finish('Precast facade concrete','#918d80',.94),roof:finish('Low roof gravel field','#596266',.96),
  trim:finish('Powder coated aluminum trim','#414951',.58,.38),glass:finish('Smoked laminated glass','#22363c',.21,.26),
  dark:finish('Cabinet dark recess','#17191c',.81),cabinet:finish('Powder coated cabinet wall','#303338',.58,.35),
  mesh:finish('Perforated steel door','#4b5056',.52,.43),steel:finish('Brushed rail and handle','#83888c',.43,.61),
  tileA:finish('Conductive access floor A','#92958c',.83),tileB:finish('Conductive access floor B','#8c9290',.84),
  partition:finish('Painted mineral partition','#a5aaa4',.86),led:finish('Dim equipment indicator','#6b9a77',.44,.10),
  seam:finish('Setback facade joint and underlayment','#555651',.96),
  rackTop:finish('Textured powder coated cabinet top','#282d33',.82,.1),
  black:finish('Rubber levelling pad','#202327',.94),
  powerA:finish('Power cord A graphite jacket','#37393a',.83,.02),
  powerB:finish('Power cord B muted blue jacket','#3b5367',.82,.02),
  fibreJacket:finish('Single-mode optical jumper jacket','#c9a547',.78,.02),
  duplexLc:finish('LC duplex pull boot','#38637f',.68,.03),
}
const roofCableEntry={z:-.431,slotWidth:.349,slotDepth:.074}
const cache=new Map<string,BufferGeometry>()
function node(parent:Group,name:string,p:Point=[0,0,0]){
  const group=new Group()
  group.name=name;group.position.set(...p);parent.add(group)
  return group
}
function part(parent:Group,name:string,p:Point,geometry:BufferGeometry,material:MeshStandardMaterial){
  const mesh=new Mesh(geometry,material)
  mesh.name=name;mesh.position.set(...p);parent.add(mesh)
  return mesh
}
function box(parent:Group,name:string,p:Point,s:Point,material:MeshStandardMaterial,r=0){
  const k=s.join('/')+'/'+r
  let geo=cache.get(k)
  if(!geo){geo=r?new RoundedBoxGeometry(...s,1,r):new BoxGeometry(...s);cache.set(k,geo)}
  return part(parent,name,p,geo,material)
}
function cylinder(parent:Group,name:string,p:Point,r:number,h:number,material:MeshStandardMaterial){
  const k='cylinder/'+r+'/'+h
  let geo=cache.get(k)
  if(!geo){geo=new CylinderGeometry(r,r,h,18);cache.set(k,geo)}
  return part(parent,name,p,geo,material)
}
function bar(parent:Group,name:string,a:Point,b:Point,w:number,material:MeshStandardMaterial){
  const start=new Vector3(...a),end=new Vector3(...b),d=end.clone().sub(start)
  const mesh=box(parent,name,start.lerp(end,.5).toArray(),[w,d.length(),w],material)
  mesh.quaternion.setFromUnitVectors(new Vector3(0,1,0),d.normalize())
}

const glyphs:Record<string,string[]>={
  A:['01110','10001','10001','11111','10001','10001','10001'],
  B:['11110','10001','10001','11110','10001','10001','11110'],
  R:['11110','10001','10001','11110','10100','10010','10001'],
  0:['01110','10001','10011','10101','11001','10001','01110'],
  1:['00100','01100','00100','00100','00100','00100','01110'],
  2:['01110','10001','00001','00010','00100','01000','11111'],
  3:['11110','00001','00001','01110','00001','00001','11110'],
  4:['00010','00110','01010','10010','11111','00010','00010'],
  5:['11111','10000','10000','11110','00001','00001','11110'],
  6:['01110','10000','10000','11110','10001','10001','01110'],
  7:['11111','00001','00010','00100','01000','01000','01000'],
  8:['01110','10001','10001','01110','10001','10001','01110'],
}
const signs=new Map<string,MeshStandardMaterial>()
function sign(parent:Group,text:string,p:Point,w:number,h:number){
  let surface=signs.get(text)
  if(!surface){
    const width=(text.length*6+3)*4,height=44
    const pixels=new Uint8Array(width*height*4)
    for(let y=0;y<height;y++)for(let x=0;x<width;x++){
      const col=Math.floor(x/4)-2,row=8-Math.floor(y/4)
      const ink=glyphs[text[Math.floor(col/6)]]?.[row]?.[col%6]==='1'
      pixels.set(ink?[231,232,220,255]:[45,53,59,255],(y*width+x)*4)
    }
    const map=new DataTexture(pixels,width,height)
    map.colorSpace=SRGBColorSpace
    map.minFilter=LinearMipmapLinearFilter
    map.magFilter=LinearFilter
    map.generateMipmaps=true
    map.needsUpdate=true
    surface=new MeshStandardMaterial({map,roughness:.83,name:'Printed asset identifier '+text})
    signs.set(text,surface)
  }
  return part(parent,'Identity plaque '+text,p,new PlaneGeometry(w,h),surface)
}

function site(root:Group){
  const g=node(root,'Campus_paving')
  box(g,'Cut terrain base',[0,-.397,1.0],[33.8,.69,17.8],m.base,.047)
  box(g,'Paved plot',[0,-.039,1.0],[33.76,.078,17.76],m.asphalt)
  for(const id of buildingIds){
    const b=buildings[id],width=b.width+.96,front=b.z+b.depth/2
    const depth=5.57-front,step=width/9
    for(let i=0;i<9;i++)box(g,'Broom finished apron slab',[b.x+(i-4)*step,.032,front+depth/2],
      [step-.012,.067,depth],m.walk,.006)
  }
  for(const [x,z,w,d] of [[0,-6.65,32.7,1.52],[0,8.73,32.7,1.11],[0,.40,2.24,7.66]] as const){
    box(g,'Verge soil and grass',[x,.054,z],[w,.107,d],m.grass,.025)
    for(const sign of [-1,1])for(let i=0;i<Math.floor(w/.95);i++){
      const px=x-w/2+.48+i*.95
      box(g,'Jointed concrete verge curb',[px,.085,z+sign*d/2],[.935,.17,.128],m.concrete,.011)
    }
  }
  for(let i=0;i<12;i++)box(g,'Service road dash',[(i-5.5)*2.56,.009,6.85],[1.2,.017,.078],m.line)
  for(const x of [-15.0,-1.46,1.41,15.02]){
    box(g,'Recessed storm inlet',[x,.008,5.79],[.49,.017,.284],m.trim,.007)
    for(let j=0;j<9;j++)box(g,'Storm grate rib',[x+(j-4)*.046,.018,5.79],[.014,.010,.263],m.steel)
  }
  for(const x of [-11.9,4.25]){
    const pole=x-2.09
    cylinder(g,'Feed-through light plinth',[pole,.09,7.91],.128,.18,m.concrete)
    cylinder(g,'Facility street light post',[pole,1.75,7.91],.046,3.45,m.steel)
    bar(g,'Street light arm',[pole,3.33,7.91],[pole,3.56,7.32],.058,m.steel)
    box(g,'Downward cut-off luminaire',[pole,3.55,7.26],[.19,.087,.36],m.trim,.019)
  }
}

function frontSkin(parent:Group,building:Building,h:number,width:number,depth:number,floor:Floor){
  const zi=depth/2-.10,realWidth=width-.24,bay=realWidth/7
  const skin=building==='a'?m.zinc:m.fibre
  for(let i=0;i<7;i++){
    const x=(i-3)*bay
    const isDoor=floor===1&&(i===(building==='a'?5:1))
    const isLouvre=building==='b'&&i===5||building==='a'&&i===2&&floor===1
    const glazed=building==='a'?(i>=1&&i<=4):i===3||i===4
    box(parent,'Recessed rainscreen joint backing',[x,h/2,zi-.111],[bay,h-.02,.048],m.seam)
    if(isLouvre){
      const vent=node(parent,'Recessed facade plant louvre',[x,2.04,zi+.062])
      louvre(vent,bay-.21,1.06,14)
      for(const [y,sz] of [[.72,1.39],[2.985,.68]])box(parent,'Louvre spandrel',[x,y,zi],[bay-.023,sz,.168],skin,.006)
      for(const side of [-1,1])box(parent,'Louvre jamb cassette',[x+side*(bay-.125)/2,2.03,zi],[.10,1.24,.168],skin,.005)
      continue
    }
    if(glazed){
      box(parent,'Recessed ribbon window backing',[x,2.04,zi-.020],[bay-.019,1.25,.116],m.trim,.008)
      for(const s of [-1,1]){
        box(parent,'Thermal-break glazing pane',[x+s*(bay-.075)/4,2.04,zi+.040],[(bay-.12)/2,1.09,.033],m.glass,.006)
      }
      box(parent,'Frame transom',[x,2.04,zi+.060],[bay-.020,.034,.045],m.steel)
      box(parent,'Window jamb and head cap',[x,2.66,zi+.036],[bay-.017,.073,.123],m.trim,.008)
      box(parent,'Folded rainwater sill',[x,1.41,zi+.089],[bay-.023,.072,.186],m.steel,.009)
      for(const [y,sz] of [[.72,1.38],[2.99,.56]])box(parent,'Rainscreen spandrel',[x,y,zi],[bay-.014,sz,.168],skin,.012)
      continue
    }
    if(isDoor){
      box(parent,'Steel access door frame',[x,1.20,zi+.016],[1.16,2.40,.185],m.trim,.012)
      box(parent,'Insulated personnel door leaf',[x,1.19,zi+.121],[1.02,2.277,.047],skin,.011)
      box(parent,'Door vision insert',[x,1.65,zi+.153],[.374,.466,.019],m.glass,.022)
      box(parent,'Brushed door hardware',[x+.347,1.03,zi+.161],[.144,.050,.040],m.steel,.008)
      box(parent,'Sloped formed entry canopy',[x,2.62,zi+.454],[1.64,.120,.875],m.deepZinc,.021).rotation.x=-.064
      box(parent,'Raised entry landing',[x,-.073,zi+.43],[1.50,.144,.78],m.concrete,.010)
      box(parent,'First entry tread',[x,-.111,zi+.90],[1.50,.071,.20],m.concrete,.008)
      box(parent,'Door rainscreen head',[x,2.89,zi],[bay-.027,1.017,.16],skin,.006)
      for(const side of [-1,1]){
        const infill=(bay-1.18)/2-.012
        box(parent,'Packed rainscreen door reveal',[x+side*(.59+infill/2),1.19,zi],[infill,2.39,.164],skin,.006)
      }
      box(parent,'Entry access reader',[x+.64,1.21,zi+.100],[.068,.124,.036],m.trim,.004)
      sign(parent,building.toUpperCase(),[x-.67,1.69,zi+.093],.160,.196)
      continue
    }
    if(building==='b'){
      for(const y of [.55,1.665,2.78])box(parent,'Jointed precast facade panel',[x,y,zi],[bay-.029,1.084,.178],skin,.004)
    }else{
      box(parent,'Rainscreen cassette',[x,1.665,zi],[bay-.020,3.32,.178],skin,.013)
      for(const dx of [-.50,0,.50])box(parent,'Vertical standing seam edge',[x+dx,1.82,zi+.102],[.023,2.91,.046],m.deepZinc,.006)
    }
  }
  for(const x of [-width*.47,width*.47])box(parent,'Folded metal external corner',[x,h/2,zi+.018],[.128,h,.186],m.trim,.012)
  box(parent,'Horizontal facade closure',[0,3.39,zi+.031],[width-.035,.142,.238],m.deepZinc,.017)
}

function louvre(g:Group,width:number,height:number,blades:number){
  box(g,'Recessed dark louvre cavity',[0,0,-.028],[width,height,.044],m.dark,.006)
  for(const s of [-1,1]){
    box(g,'Folded louvre jamb',[s*(width-.045)/2,0,.012],[.042,height,.092],m.deepZinc,.005)
    box(g,'Folded louvre perimeter rail',[0,s*(height-.044)/2,.012],[width-.08,.042,.092],m.deepZinc,.005)
  }
  const spacing=(height-.095)/blades
  for(let i=0;i<blades;i++)box(g,'Inclined galvanized louvre blade',
    [0,(i-(blades-1)/2)*spacing,.023],[width-.092,.014,spacing*.96],m.deepZinc,.003).rotation.x=.5
}

const grating=(()=>{
  const bars:BoxGeometry[]=[]
  for(let i=0;i<=58;i++)bars.push(new BoxGeometry(.0022,1.760,.0037).translate((i-29)*.00813,.99,.6083))
  for(let i=0;i<=216;i++)bars.push(new BoxGeometry(.473,.0022,.0037).translate(0,.11+i*.00815,.608))
  const geometry=mergeGeometries(bars)
  bars.forEach(g=>g.dispose())
  return geometry
})()

const exhaust=(()=>{
  const bars:BoxGeometry[]=[]
  for(let i=0;i<=20;i++)bars.push(new BoxGeometry(.005,.087,.008).translate((i-10)*.016,0,0))
  for(let i=0;i<=3;i++)bars.push(new BoxGeometry(.325,.006,.008).translate(0,(i-1.5)*.027,.001))
  const geometry=mergeGeometries(bars)
  bars.forEach(g=>g.dispose())
  return geometry
})()

function computeEquipment(g:Group){
  box(g,'Server chassis depth behind both doors',[0,1.048,0],[.437,1.942,.952],m.dark,.005)
  for(let i=0;i<8;i++){
    const y=rackBase+(i*5+2)*pitch
    box(g,'Recessed four-unit chassis fascia',[0,y,.539],[.469,.173,.034],m.cabinet,.004)
    for(let drawer=0;drawer<8;drawer++){
      const x=-.177+(drawer%4)*.064,faceY=y+(drawer<4?.039:-.039)
      box(g,'Drive carrier face',[x,faceY,.558],[.057,.066,.012],m.trim,.004)
      box(g,'Drive carrier latch',[x+.020,faceY,.566],[.009,.045,.007],m.dark,.002)
    }
    box(g,'Status lens',[.179,y+.027,.561],[.015,.010,.007],m.led)
    box(g,'Recessed server exhaust chamber',[0,y,-.524],[.425,.151,.071],m.dark,.003)
    for(const side of [-1,1]){
      box(g,'Server rear flange',[side*.193,y,-.577],[.056,.146,.027],m.trim,.003)
      box(g,'Server rear folded edge',[0,y+side*.059,-.580],[.329,.024,.026],m.trim,.003)
    }
    part(g,'Open server exhaust slots',[0,y,-.589],exhaust,m.steel)
  }
}

let switchTemplate:Group|undefined
const networkTemplates=new Map<boolean,Group>()

function installUplink(switchGroup:Group){
  const {unit,port}=sampleUplink
  const [x,y,z]=sn4700Port(port)
  const connector=node(switchGroup,'Optical_uplink_QSFP_DD_'+port,[x,y,z])
  connector.userData={unit,port,media:'QSFP-DD 400GBASE-FR4 / duplex LC / OS2'}
  box(connector,'Inserted QSFP-DD transceiver',[0,0,.008],[.0183,.009,.041],m.steel,.001)
  for(const tx of [-.0035,.0035]){
    box(connector,'Duplex LC connector body',[tx,0,.030],[.0066,.0075,.015],m.duplexLc,.001)
    box(connector,'LC flexible strain relief',[tx,0,.039],[.0047,.0052,.008],m.duplexLc,.001)
  }
  box(connector,'Port link indicator',[.001,.008,.003],[.0038,.0018,.002],m.led)
  // Follow the front mounting rail and cross above the equipment to the roof opening.
  const top=1.994-switchGroup.position.y
  const entryZ=roofCableEntry.z-z
  const points:Point[]=[
    [0,0,.042],[0,0,.059],[.127,.006,.066],[.127,top-y,.066],
    [.127,top-y,entryZ],[.111-x,top-y,entryZ],[.111-x,2.114-switchGroup.position.y-y,entryZ],
  ]
  const jumper=roundedPath(points.map(p=>new Vector3(...p)),.024)
  const cord=part(connector,'Duplex LC fiber to cabinet roof opening',[0,0,0],
    new TubeGeometry(jumper,72,.0028,8,false),m.fibreJacket)
  cord.userData={exit:'Cabinet_roof_entry',end:points.at(-1)}
}

function networkEquipment(failedB:boolean){
  const existing=networkTemplates.get(failedB)
  if(existing)return existing.clone()
  const equipment=new Group()
  equipment.name='Network_equipment'
  const switches=[34,38].map(unit=>{
    switchTemplate??=buildSn4700()
    const sw=switchTemplate.clone()
    sw.name='SN4700_U'+unit
    sw.position.y=rackBase+(unit-.5)*pitch
    sw.userData={unit,ports:32,fans:6}
    equipment.add(sw)
    if(unit===sampleUplink.unit)installUplink(sw)
    return sw
  })
  for(const [low,high] of [[1,10],[11,20],[21,29],[30,33],[35,37],[39,42]]){
    const height=(high-low+1)*pitch-.004
    box(equipment,'Airflow blanking plate',[0,rackBase+(low+high-1)*pitch/2,.485],
      [.475,height,.022],m.cabinet,.003)
  }
  for(const side of [-1,1]){
    const feed=side<0?'B':'A'
    const cable=side<0?m.powerB:m.powerA
    const x=side*.261
    const strip=node(equipment,'Rear_vertical_PDU_'+feed,[x,0,-.393])
    strip.userData={feed,input:feed==='B'&&failedB?'lost':'available'}
    box(strip,'Zero-U vertical PDU',[0,1.045,0],[.050,1.726,.061],m.cabinet,.004)
    for(let i=0;i<12;i++){
      const outletY=.343+i*.126
      box(strip,'Recessed IEC outlet surround',[0,outletY,-.033],[.029,.023,.006],m.trim,.003)
      box(strip,'IEC outlet recess',[0,outletY,-.037],[.021,.016,.004],m.black,.002)
    }
    box(strip,'PDU input indicator',[0,1.862,-.035],[.013,.009,.006],
      strip.userData.input==='lost'?m.black:m.led)
    sign(strip,feed,[0,1.908,-.036],.036,.040).rotation.y=Math.PI
    for(const [index,sw] of switches.entries()){
      // The strip label is read from the rear, so feed B is on the viewer's right.
      const inletX=side*.185,y=sw.position.y,outletY=.343+(8+index*2)*.126
      box(equipment,'Switch IEC power cord plug',[inletX,y,-.100],[.022,.016,.035],m.black,.003)
      box(strip,'PDU IEC power cord plug',[0,outletY,-.055],[.021,.015,.034],m.black,.003)
      const points:Point[]=[
        [inletX,y,-.118],[inletX,y,-.211],[x,y-.063,-.270],
        [x,outletY-.058,-.499],[x,outletY,-.500],[x,outletY,-.464],
      ]
      const curve=roundedPath(points.map(p=>new Vector3(...p)),.038)
      part(equipment,'Switch-to-PDU '+feed+' cord',[0,0,0],new TubeGeometry(curve,36,.0048,8,false),cable)
    }
  }
  networkTemplates.set(failedB,equipment)
  return equipment.clone()
}

function rack(parent:Group,building:Building,floor:Floor,rack:Rack){
  const ref={building,floor,rack},at=rackLocal(building,rack)
  const g=node(parent,'Rack_'+nodeId(ref),[at.x,.00,at.z])
  g.rotation.y=at.yaw
  g.userData={building,floor,room:roomCode(building,floor),rack}
  for(const x of [-.293,.293]){
    box(g,'Powder coated cabinet side',[x,1.05,0],[.036,2.003,1.204],m.cabinet,.009)
    box(g,'Side panel horizontal split',[x+(x<0?-.021:.021),1.04,-.004],[.013,.012,1.112],m.dark)
    box(g,'Raised steel door rail',[x,1.06,.596],[.079,2.104,.048],m.cabinet,.009)
  }
  box(g,'Upper cabinet cover',[0,2.063,.16],[.614,.074,.901],m.rackTop,.010)
  const entry=node(g,'Cabinet_roof_entry',[0,2.09,roofCableEntry.z])
  const {slotWidth,slotDepth}=roofCableEntry
  const railWidth=(.614-slotWidth)/2
  for(const side of [-1,1]){
    box(entry,'Roof plate beside the cable opening',[side*(slotWidth+railWidth)/2,-.033,-.014],
      [railWidth,.058,.309],m.rackTop,.005)
    box(entry,'Brush surround side rail',[side*(slotWidth+.0205)/2,0,0],[.0205,.012,.109],m.trim,.002)
    box(entry,'Cable brush strip',[0,.001,side*(slotDepth+.015)/4],[slotWidth,.006,(slotDepth-.015)/2],m.black,.001)
    box(entry,'Brush surround end rail',[0,0,side*(slotDepth+.0175)/2],[slotWidth,.012,.0175],m.trim,.002)
  }
  box(entry,'Rear roof closure',[0,-.033,-.10275],[slotWidth,.058,.1315],m.rackTop,.004)
  box(entry,'Joining roof closure',[0,-.033,.08875],[slotWidth,.058,.1035],m.rackTop,.004)
  box(g,'Lower cabinet assembly',[0,.071,0],[.608,.132,1.19],m.cabinet,.013)
  for(const s of [-1,1]){
    const railX=building==='b'?.233:.221
    box(g,'Inset steel mounting post',[s*railX,1.047,building==='b'?.478:.512],[.024,1.855,.030],m.steel,.004)
    box(g,'Rear steel mounting post',[s*railX,1.047,building==='b'?-.107:-.516],[.024,1.855,.032],m.steel,.004)
  }
  if(building==='a')computeEquipment(node(g,'Compute_equipment'))
  else g.add(networkEquipment(nodeId(ref)===nodeId(networkPowerLoss)))
  const frontDoor=node(g,'Front_door_'+nodeId(ref))
  part(frontDoor,'Continuous open mesh of front door',[0,.03,0],grating,m.mesh)
  const rearDoor=node(g,'Rear_door_'+nodeId(ref))
  rearDoor.rotation.y=Math.PI
  // The centre stile obscures the mesh where the two rear leaves meet.
  part(rearDoor,'Continuous open mesh of rear doors',[0,.03,0],grating,m.mesh)
  box(rearDoor,'Rear paired door centre stile',[0,1.032,.613],[.031,1.801,.019],m.cabinet,.004)
  for(const s of [-1,1]){
    box(rearDoor,'Rear outer steel stile',[s*.273,1.055,.599],[.061,2.041,.044],m.cabinet,.007)
    box(rearDoor,'Rear flush leaf handle',[s*.049,1.062,.632],[.029,.131,.025],m.trim,.004)
    for(const y of [.36,1.71])box(rearDoor,'Rear cabinet hinge',[s*.285,y,.616],[.040,.074,.021],m.steel,.003)
  }
  box(rearDoor,'Rear door upper rail',[0,1.995,.609],[.478,.103,.035],m.cabinet,.005)
  box(rearDoor,'Rear door lower rail',[0,.109,.608],[.478,.066,.035],m.cabinet,.005)
  sign(rearDoor,rack,[-.113,1.990,.629],.117,.052)
  box(frontDoor,'Door header label channel',[0,1.990,.61],[.456,.079,.023],m.cabinet,.007)
  sign(frontDoor,rack,[-.113,1.990,.625],.117,.052)
  box(frontDoor,'Recessed swing handle pocket',[.243,1.077,.624],[.054,.206,.028],m.dark,.005)
  box(frontDoor,'Swing handle lever',[.243,1.062,.641],[.027,.118,.025],m.trim,.004)
  cylinder(frontDoor,'Swing handle lock cylinder',[.243,1.158,.641],.011,.009,m.steel).rotation.x=Math.PI/2
  for(const y of [.38,1.73])box(frontDoor,'Flush door hinge',[-.283,y,.625],[.045,.077,.026],m.trim,.004)
  for(const z of [-.479,.479])for(const x of [-.225,.225])cylinder(g,'Levelling cabinet foot',[x,.024,z],.036,.047,m.black)
}

function room(interior:Group,building:Building,floor:Floor){
  const g=node(interior,'Room_'+roomCode(building,floor).replace('-','_'))
  const surface=building==='a'?m.tileA:m.tileB
  for(let i=0;i<11;i++)for(let j=0;j<10;j++){
    const inAisle=(j===4||j===5)&&i>=1&&i<=5
    box(g,'Jointed conductive raised floor tile',[-3.08+i*.60,-.018,-2.70+j*.60],
      [.592,.036,.592],inAisle?m.walk:surface)
  }
  const partitions=node(g,'Partitions_'+building+'_'+floor)
  box(partitions,'Back partition panel',[-.08,.66,-3.035],[6.72,1.32,.132],m.partition,.006)
  box(partitions,'Left service separation panel',[-3.44,.66,-.09],[.132,1.32,5.96],m.partition,.006)
  box(partitions,'Right service separation panel',[3.28,.66,-.05],[.132,1.32,5.85],m.partition,.006)
  box(partitions,'Rear partition fitted skirting',[-.08,.047,-2.961],[6.59,.094,.018],m.deepZinc,.002)
  for(const x of [-2.83,-1.58,-.33,.92,2.17]){
    box(partitions,'Back wall panel seam',[x,.69,-2.964],[.009,1.225,.010],m.seam)
  }
  const [openingX,thresholdY,thresholdZ]=roomThreshold
  box(partitions,'Cut room wall by corridor',[-1.26,.46,2.957],[4.22,.92,.124],m.partition,.005)
  box(partitions,'Cut room wall end return',[2.844,.46,2.957],[.72,.92,.124],m.partition,.005)
  for(const x of [openingX-.76,openingX+.76]){
    box(partitions,'Cut steel door frame jamb',[x,.49,thresholdZ],[.059,.978,.141],m.trim,.005)
  }
  box(partitions,'Room doorway threshold',[openingX,thresholdY-.009,thresholdZ],[1.46,.018,.197],m.steel,.003)
  box(partitions,'Secured room swipe reader',[2.527,.833,3.028],[.061,.104,.032],m.dark,.004)
  for(const z of [-coldAisleWidth/2,coldAisleWidth/2]){
    box(g,'Working aisle boundary stripe',[-.86,.002,z],[3.75,.004,.038],m.line)
  }
  for(const r of racks)rack(g,building,floor,r)
  box(partitions,'Wall distribution enclosure',[.73,.759,-2.79],[.70,1.18,.277],m.deepZinc,.023)
  box(partitions,'Enclosure panel seam',[.73,.764,-2.643],[.608,.981,.022],m.steel,.012)
  box(partitions,'Distribution panel latch',[.963,.781,-2.626],[.029,.137,.022],m.trim,.004)
}

function storey(parent:Group,building:Building,floor:Floor){
  const {width:w,depth:d}=buildings[building],h=3.41
  const g=node(parent,'Floor_'+building+'_'+floor,[0,floorY(floor),0])
  g.userData={floor,room:roomCode(building,floor)}
  box(g,'Continuous structural slab',[0,-.111,0],[w,.218,d],m.concrete,.013)
  const skin=node(g,'Skin_'+building+'_'+floor)
  frontSkin(skin,building,h,w,d,floor)
  for(const side of [-1,1]){
    const x=side*(w/2-.075)
    box(skin,'Side enclosure joint backing',[x-side*.09,h/2,0],[.034,h-.023,d-.13],m.seam)
    for(let j=0;j<6;j++){
      const step=(d-.14)/6
      if(building==='b'){
        for(const y of [.563,1.70,2.837])box(skin,'Side precast panel',[x,y,(j-2.5)*step],[.15,1.112,step-.028],m.fibre,.004)
      }else{
        box(skin,'Side zinc cassette',[x,h/2,(j-2.5)*step],[.15,h-.020,step-.017],m.zinc,.012)
      }
    }
  }
  box(skin,'Rear enclosure cladding',[0,h/2,-d/2+.052],[w-.165,h-.024,.108],m.deepZinc,.012)
  for(const x of [-w*.445,w*.445]){
    box(skin,'Stormwater vertical stack',[x,1.76,d/2+.076],[.060,3.48,.069],m.steel,.011)
    for(const y of [.80,2.61])box(skin,'Downpipe retention clip',[x,y,d/2+.068],[.086,.043,.091],m.trim,.009)
  }
  const inside=node(g,'Interior_'+building+'_'+floor)
  room(inside,building,floor)
  const corridor=node(inside,'Corridor_'+building+'_'+floor)
  box(corridor,'Service corridor slab',[0,-.018,(3.018+d/2-.04)/2],
    [w-.19,.036,d/2-3.058],m.walk,.006)
  for(const x of [-4.75,4.43])box(corridor,'Service corridor setout stripe',[x,.004,3.23],[.65,.009,.060],m.line)
  box(corridor,'Maintenance bay side partition',[4.11,.67,-.07],[.142,1.34,5.71],m.partition,.011)
  box(corridor,'Rear maintenance wall',[4.85,.67,-2.83],[1.44,1.34,.145],m.partition,.011)
  for(const x of [-w*.439,w*.439])for(const z of [-d*.423,d*.423]){
    box(corridor,'Exposed structural column',[x,1.67,z],[.296,3.34,.306],m.concrete,.018)
  }
}

function building(root:Group,id:Building){
  const b=buildings[id]
  const g=node(root,'Building_'+id,[b.x,0,b.z])
  g.userData={building:id,label:b.label}
  box(g,'Foundations and grade plinth',[0,.087,0],[b.width+.11,.175,b.depth+.11],m.concrete,.023)
  for(const floor of floors)storey(g,id,floor)
  const roof=node(g,'Roof_'+id,[0,floorY(2)+3.41,0])
  box(roof,'Roof slab and edge flashing',[0,.094,0],[b.width+.12,.256,b.depth+.07],m.deepZinc,.020)
  box(roof,'Roof gravel between parapets',[0,.23,0],[b.width-.35,.057,b.depth-.348],m.roof,.012)
  for(const s of [-1,1]){
    box(roof,'Long folded parapet coping',[0,.342,s*(b.depth/2-.107)],[b.width+.069,.133,.234],m.zinc,.019)
    box(roof,'End folded parapet coping',[s*(b.width/2-.097),.342,0],[.230,.133,b.depth-.25],m.zinc,.019)
  }
  const units=id==='a'?[[-2.49,-1.30,1.54],[1.20,-1.30,1.54]]:[[-2.8,1.14,1.12],[.15,1.14,1.12],[3.05,.42,1.12]]
  for(const [x,z,w] of units){
    box(roof,'Equipment curb and base flashing',[x,.309,z],[w+.10,.113,1.00],m.trim,.013)
    box(roof,'Folded ventilation cabinet',[x,.613,z],[w,.497,.88],m.zinc,.015)
    louvre(node(roof,'Weather-protected intake',[x,.608,z+.453]),w-.16,.392,8)
    box(roof,'Overhanging folded weather cap',[x,.893,z],[w+.12,.064,.98],m.deepZinc,.010)
    box(roof,'Roof duct adapter curb',[x,.328,z-1.02],[.73,.154,.44],m.trim,.011)
    box(roof,'Seamed rectangular duct riser',[x,.448,z-.96],[.62,.34,.35],m.zinc,.012)
    box(roof,'Horizontal rectangular duct',[x,.496,z-.646],[.61,.21,.45],m.deepZinc,.011)
    box(roof,'Gasketed duct flange',[x,.496,z-.800],[.665,.265,.041],m.steel,.004)
  }
  box(roof,'Gasketed roof access curb',[-b.width*.32,.311,-b.depth*.24],[.89,.120,.92],m.trim,.008)
  box(roof,'Hinged roof access hatch',[-b.width*.32,.402,-b.depth*.24],[.93,.073,.96],m.deepZinc,.011)
}

export function buildModel(){
  const root=new Group()
  root.name='Asset_locator_campus_m'
  root.userData={units:'metres',dataset:'sample campus'}
  site(root)
  for(const id of buildingIds)building(root,id)
  return root
}

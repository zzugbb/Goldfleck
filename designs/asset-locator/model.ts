import {
  BoxGeometry,CylinderGeometry,Group,Mesh,MeshStandardMaterial,Vector3,type BufferGeometry,
} from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {
  buildingIds,buildings,floors,floorY,nodeId,rackLocal,racks,roomCode,type Building,type Floor,type Point,type Rack,
} from './data.ts'

const finish=(name:string,color:string,roughness=.73,metalness=.06)=>new MeshStandardMaterial({name,color,roughness,metalness})
const m={
  base:finish('Compacted cut fill','#716c59',.96), asphalt:finish('Aggregate asphalt','#4f5855',.96),
  concrete:finish('Precast concrete','#a39e8c',.90),walk:finish('Broom finished concrete','#93958d',.94),
  grass:finish('Mown verge','#78846d',.96),line:finish('Traffic and bay paint','#c0b995',.89),
  zinc:finish('Folded zinc cladding','#818b8f',.52,.49),deepZinc:finish('Brushed graphite cladding','#545d64',.58,.49),
  fibre:finish('Matte cement facade panel','#9d9888',.86),roof:finish('Low roof gravel field','#687275',.96),
  trim:finish('Powder coated aluminum trim','#414951',.58,.38),glass:finish('Smoked laminated glass','#22363c',.21,.26),
  dark:finish('Cabinet dark recess','#17191c',.81),cabinet:finish('Powder coated cabinet wall','#303338',.58,.35),
  mesh:finish('Perforated steel door','#4b5056',.52,.43),steel:finish('Brushed rail and handle','#83888c',.43,.61),
  tileA:finish('Conductive concrete access floor A','#a9a99a',.88),tileB:finish('Conductive concrete access floor B','#9da397',.88),
  partition:finish('Light concrete service wall','#adb2a6',.86),led:finish('Dim equipment indicator','#6b9a77',.44,.10),
  black:finish('Rubber levelling pad','#202327',.94),
}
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

function site(root:Group){
  const g=node(root,'Campus_paving')
  box(g,'Cut terrain base',[0,-.397,1.0],[33.8,.69,17.8],m.base,.047)
  box(g,'Paved plot',[0,-.039,1.0],[33.76,.078,17.76],m.asphalt)
  for(const [x,w] of [[-8.15,13.27],[8.2,12.84]] as const){
    box(g,'Cast concrete apron',[x,.018,4.57],[w,.045,1.12],m.walk,.016)
    for(let i=0;i<8;i++)box(g,'Apron cut joint',[x+(i-3.5)*w/8,.043,4.57],[.016,.006,1.09],m.trim)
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
    box(g,'Recessed storm inlet',[x,.006,5.31],[.49,.018,.284],m.trim,.013)
    for(let j=0;j<9;j++)box(g,'Storm grate rib',[x+(j-4)*.046,.024,5.31],[.014,.025,.263],m.steel)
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
    const glazed=building==='a'?(i>=1&&i<=4):i===3||i===4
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
      box(parent,'Cast access step',[x,.072,zi+.42],[1.50,.161,.71],m.concrete,.019)
      box(parent,'Door rainscreen head',[x,3.01,zi],[bay-.014,.50,.16],skin,.011)
      continue
    }
    if(building==='b'){
      for(const y of [.55,1.665,2.78])box(parent,'Jointed precast facade panel',[x,y,zi],[bay-.020,1.09,.178],skin,.013)
    }else{
      box(parent,'Rainscreen cassette',[x,1.665,zi],[bay-.020,3.32,.178],skin,.013)
      for(const dx of [-.50,0,.50])box(parent,'Vertical standing seam edge',[x+dx,1.82,zi+.102],[.023,2.91,.046],m.deepZinc,.006)
    }
  }
  for(const x of [-width*.47,width*.47])box(parent,'Folded metal external corner',[x,h/2,zi+.018],[.128,h,.186],m.trim,.012)
  box(parent,'Horizontal facade closure',[0,3.39,zi+.031],[width-.035,.142,.238],m.deepZinc,.017)
}

const grating=(()=>{
  const bars:BoxGeometry[]=[]
  for(let i=0;i<=58;i++)bars.push(new BoxGeometry(.0022,1.760,.0037).translate((i-29)*.00813,.99,.6083))
  for(let i=0;i<=216;i++)bars.push(new BoxGeometry(.473,.0022,.0037).translate(0,.11+i*.00815,.608))
  const geometry=mergeGeometries(bars)
  bars.forEach(g=>g.dispose())
  return geometry
})()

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
  box(g,'Upper cabinet cap',[0,2.063,0],[.614,.074,1.214],m.cabinet,.013)
  box(g,'Lower cabinet assembly',[0,.071,0],[.608,.132,1.19],m.cabinet,.013)
  box(g,'Solid rear closure',[0,1.052,-.60],[.568,1.990,.049],m.cabinet,.008)
  box(g,'Rack equipment setback',[0,1.048,.490],[.524,1.942,.114],m.dark)
  for(let i=0;i<8;i++){
    const y=.22+i*.222
    box(g,'Recessed chassis fascia',[0,y,.556],[.473,.162,.027],m.cabinet,.005)
    box(g,'Pull latch edge',[-.197,y,.573],[.027,.121,.017],m.steel,.003)
    box(g,'Power status lens',[.173,y,.575],[.025,.016,.007],m.led)
  }
  part(g,'Continuous open mesh of front door',[0,.03,0],grating,m.mesh)
  box(g,'Door header label channel',[0,1.990,.61],[.456,.079,.023],m.cabinet,.007)
  box(g,'Replaceable cabinet identity strip',[-.101,1.995,.625],[.168,.038,.009],m.steel,.003)
  box(g,'Recessed three-point latch',[.243,1.077,.631],[.052,.211,.041],m.steel,.006)
  for(const y of [.38,1.73])box(g,'Flush door hinge',[-.283,y,.625],[.045,.077,.026],m.trim,.004)
  for(const z of [-.479,.479])for(const x of [-.225,.225])cylinder(g,'Levelling cabinet foot',[x,.024,z],.036,.047,m.black)
}

function room(interior:Group,building:Building,floor:Floor){
  const g=node(interior,'Room_'+roomCode(building,floor).replace('-','_'))
  const surface=building==='a'?m.tileA:m.tileB
  for(let i=0;i<11;i++)for(let j=0;j<9;j++){
    box(g,'Jointed conductive raised floor tile',[-3.08+i*.580,-.017,-2.31+j*.580],[.574,.034,.574],surface)
  }
  const partitions=node(g,'Partitions_'+building+'_'+floor)
  box(partitions,'Back partition panel',[-.18,.693,-2.93],[6.63,1.386,.137],m.partition,.009)
  box(partitions,'Left service separation panel',[-3.44,.693,-.24],[.139,1.386,5.26],m.partition,.009)
  box(partitions,'Right service separation panel',[3.04,.693,-.73],[.139,1.386,4.40],m.partition,.009)
  for(const x of [-2.83,-1.58,-.33,.92,2.17]){
    box(partitions,'Back wall panel seam',[x,.714,-2.856],[.018,1.382,.018],m.zinc)
  }
  for(const x of [-3.13,2.65]){
    box(partitions,'Steel approach door jamb',[x,.472,2.55],[.091,.944,.097],m.zinc,.007)
  }
  for(const z of [-.365,.365]){
    box(g,'Cold aisle strip',[-.86,.004,z],[3.78,.008,.059],m.line)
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
    for(let j=0;j<6;j++){
      const step=(d-.14)/6
      if(building==='b'){
        for(const y of [.56,1.70,2.84])box(skin,'Side precast panel',[x,y,(j-2.5)*step],[.15,1.11,step-.017],m.fibre,.012)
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
  box(corridor,'Service corridor slab',[0,-.017,3.31],[w-.19,.033,1.31],m.walk,.009)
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
  for(const x of [-2.49,1.20,3.40]){
    const z=id==='a'?-1.3:1.1
    box(roof,'Sealed rooftop unit curb',[x,.305,z],[1.22,.160,.826],m.trim,.020)
    box(roof,'Folded ventilation cabinet',[x,.625,z],[1.106,.507,.743],m.zinc,.031)
    box(roof,'Weather louvre recessed bed',[x,.659,z+.377],[.858,.301,.019],m.trim,.008)
    for(let i=0;i<6;i++)box(roof,'Pressed weather louvre blade',[x,.538+i*.047,z+.398],
      [.816,.018,.061],m.steel,.004).rotation.x=.31
    box(roof,'Folded cowl cap',[x,.906,z],[1.151,.069,.801],m.zinc,.015)
    box(roof,'Roof duct curb',[x,.32,z-.84],[.78,.16,.38],m.trim,.015)
    box(roof,'Seamed discharge duct',[x,.453,z-.62],[.69,.267,.735],m.deepZinc,.018)
    box(roof,'Raised duct flange',[x,.453,z-.79],[.718,.29,.032],m.steel,.008)
  }
}

export function buildModel(){
  const root=new Group()
  root.name='Asset_locator_campus_m'
  root.userData={units:'metres',dataset:'sample campus'}
  site(root)
  for(const id of buildingIds)building(root,id)
  return root
}

import {
  BoxGeometry, BufferGeometry, Color, CylinderGeometry, DoubleSide, Float32BufferAttribute, Group, LatheGeometry, LineBasicMaterial,
  LineSegments, Mesh, MeshStandardMaterial, Object3D, ShapeUtils, TorusGeometry, Vector2, Vector3,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { aisleDepth, axis, basketEnvelope, cabinetFront, cases, screenLength, shellMouth } from './data'

const v=(x:number,y:number,z:number)=>new Vector3(x,y,z)
const steel=new MeshStandardMaterial({color:'#8d9698',metalness:.84,roughness:.34})
const turnedSteel=new MeshStandardMaterial({color:'#b8beb9',metalness:.90,roughness:.24})
const edge=new MeshStandardMaterial({color:'#666d70',metalness:.77,roughness:.43})
const rubber=new MeshStandardMaterial({color:'#2d3336',roughness:.79})
const dark=new MeshStandardMaterial({color:'#39474f',metalness:.49,roughness:.56})
const painted=new MeshStandardMaterial({color:'#647680',metalness:.47,roughness:.55})
const floor=new MeshStandardMaterial({color:'#556166',roughness:.89})
const seam=new MeshStandardMaterial({color:'#4e6067',roughness:.89})
const obstacle=new MeshStandardMaterial({color:'#9e5746',metalness:.45,roughness:.50})
const tape=new MeshStandardMaterial({color:'#91c3c3',roughness:.63})
const meshed=new MeshStandardMaterial({color:'#879495',metalness:.77,roughness:.40,side:DoubleSide})
const liner=new MeshStandardMaterial({color:'#495457',roughness:.72,metalness:.55,side:DoubleSide})
const up=v(0,1,0), front=v(0,0,1), sideways=v(1,0,0)
export const seatedClamp=[axis[0],axis[1],shellMouth+.004] as const
export const parkedClamp=[-.062,1.347,.671] as const

function box(parent:Group,name:string,p:Vector3,size:Vector3,material:MeshStandardMaterial,bevel=.004) {
  const mesh=new Mesh(bevel?new RoundedBoxGeometry(size.x,size.y,size.z,2,bevel):new BoxGeometry(size.x,size.y,size.z),material)
  mesh.name=name;mesh.position.copy(p);parent.add(mesh);return mesh
}
function cylinder(parent:Group,name:string,p:Vector3,axis:Vector3,r:number,length:number,material:MeshStandardMaterial,faces=48) {
  const mesh=new Mesh(new CylinderGeometry(r,r,length,faces),material)
  mesh.name=name;mesh.position.copy(p);mesh.quaternion.setFromUnitVectors(up,axis);parent.add(mesh);return mesh
}
function turn(parent:Group,name:string,profile:readonly (readonly [number,number])[],material:MeshStandardMaterial) {
  const geometry=new LatheGeometry(profile.map(([r,z])=>new Vector2(r,z)),72)
  geometry.rotateX(Math.PI/2)
  const mesh=new Mesh(geometry,material);mesh.name=name;parent.add(mesh);return mesh
}
function torus(parent:Group,name:string,z:number,r:number,t:number,material:MeshStandardMaterial,angle=2*Math.PI) {
  const mesh=new Mesh(new TorusGeometry(r,t,10,72,angle),material)
  mesh.name=name;mesh.position.z=z;parent.add(mesh)
  return mesh
}

function perforatedScreen(parent:Group) {
  const start=-screenLength+.022, end=-.022
  const columns=60, rows=43, outer=.0935, inner=.0923
  const positions:number[]=[], indices:number[]=[]
  const tau=2*Math.PI
  // Each repeat has an octagonal opening with a real edge into the wall.
  const perimeter=[[-.5,-.5],[0,-.5],[.5,-.5],[.5,0],[.5,.5],[0,.5],[-.5,.5],[-.5,0]]
  for(let row=0;row<rows;row++) for(let col=0;col<columns;col++) {
    const startVertex=positions.length/3
    for(const [band,r] of [[0,outer],[1,outer],[1,inner]] as const) {
      for(const [i,[x,y]] of perimeter.entries()) {
        const theta=(col+.5+(band?Math.cos((i-3)*tau/8)*.302:x))*tau/columns
        const z=start+(end-start)*(row+.5+(band?Math.sin((i-3)*tau/8)*.302:y))/rows
        positions.push(r*Math.cos(theta),r*Math.sin(theta),z)
      }
    }
    for(let i=0;i<8;i++){
      const a=startVertex+i,b=startVertex+(i+1)%8
      indices.push(a,b,a+8,b,b+8,a+8,a+8,b+8,a+16,b+8,b+16,a+16)
    }
  }
  const geometry=new BufferGeometry()
  geometry.setAttribute('position',new Float32BufferAttribute(positions,3));geometry.setIndex(indices);geometry.computeVertexNormals()
  const mesh=new Mesh(geometry,meshed);mesh.name='Perforated outer support screen';parent.add(mesh)
  const sleeve=new CylinderGeometry(.086,.086,end-start,72,1,true).rotateX(Math.PI/2)
  const lining=new Mesh(sleeve,liner)
  lining.name='Recessed filter liner';lining.position.z=(start+end)/2;parent.add(lining)
}

function basket() {
  const root=new Group();root.name='Moving filter basket and T handle'
  perforatedScreen(root)
  turn(root,'Rear reinforced screen rim',[[0,-screenLength],[.087,-screenLength],[.094,-.450],[.097,-.445],[.097,-.428],[.093,-.424],[.089,-.424],[.089,-.442],[0,-.442]],steel)
  turn(root,'Basket shoulder and machined cap',[[0,-.029],[.087,-.029],[.094,-.025],[.100,-.015],[.109,-.012],[.111,-.008],[.111,.009],[.108,.013],[.091,.015],[0,.015]],turnedSteel)
  torus(root,'Screen to endplate weld',-.425,.092,.0013,edge)
  torus(root,'Screen to cap weld',-.027,.092,.0013,edge)
  torus(root,'Machined cap shoulder',.012,.104,.0014,steel)
  cylinder(root,'Handle base hex',v(0,0,.023),front,.022,.017,edge,6)
  cylinder(root,'Handle stem',v(0,0,.047),front,.0095,.046,turnedSteel)
  cylinder(root,'T grip',v(0,0,.074),sideways,.011,.140,turnedSteel)
  return root
}

function housing(parent:Group,x:number) {
  const root=new Group();root.name='Horizontal secondary filter housing';root.position.set(x,axis[1],0);parent.add(root)
  const mouth=shellMouth
  turn(root,'Open welded stainless housing',[
    [0,-.092],[.091,-.092],[.103,-.079],[.108,-.058],[.108,mouth-.031],[.116,mouth-.024],
    [.126,mouth-.014],[.126,mouth-.005],[.122,mouth],[.104,mouth],[.101,mouth-.008],[.101,-.060],[0,-.060],
  ],steel)
  torus(root,'Machined face bevel',mouth-.005,.117,.0048,turnedSteel)
  torus(root,'Recessed filter seat seal',mouth-.006,.104,.003,rubber)
  torus(root,'Rolled housing seam',.009,.108,.0019,edge)
  const feed=cylinder(root,'Filter inlet neck',v(0,.136,.19),up,.047,.096,steel)
  feed.castShadow=true
  cylinder(root,'Inlet clamp flange',v(0,.168,.19),up,.063,.018,turnedSteel)
  cylinder(root,'Inlet isolation valve body',v(0,.205,.19),up,.062,.056,steel)
  box(root,'Inlet isolation lever',v(.078,.217,.232),v(.123,.012,.022),dark,.003)
  cylinder(root,'Rear connection shoulder',v(0,0,-.111),front,.066,.054,turnedSteel)
  cylinder(root,'Rear isolation valve body',v(0,0,-.174),front,.082,.080,steel)
  cylinder(root,'Rear valve stem',v(0,.086,-.174),up,.019,.031,turnedSteel,32)
  box(root,'Rear isolation lever',v(.044,.108,-.174),v(.131,.014,.024),dark)
  cylinder(root,'Drain barb',v(0,-.132,.365),up,.013,.052,turnedSteel)
  box(root,'Drain valve handle',v(.022,-.137,.365),v(.052,.012,.018),dark,.003)
}

function createClamp(open=false) {
  const clamp=new Group();clamp.name='Split V-band filter clamp'
  // The inner groove cups the housing and cap flanges. Both halves rotate around the hinge pin.
  const profile=[[.116,-.024],[.129,-.024],[.135,-.018],[.136,-.014],[.136,.018],[.131,.023],
    [.110,.023],[.110,.018],[.129,.002],[.129,-.004],[.116,-.019],[.116,-.024]]
  for(const side of [1,-1]){
    const half=new Group();half.position.x=.138;clamp.add(half)
    const band=new Group();band.position.x=-.138;half.add(band)
    const start=side===1?.055:Math.PI+.055
    const span=Math.PI-.110
    const section=profile.map(([r,z])=>new Vector2(r,z))
    const geometry=new LatheGeometry(section,64,start,span)
    geometry.rotateX(Math.PI/2).rotateZ(Math.PI/2)
    const ring=new Mesh(geometry,turnedSteel);ring.name='Formed clamp band and inner seating groove';band.add(ring)
    const triangles=ShapeUtils.triangulateShape(section,[])
    for(const angle of [start,start+span]){
      const face=new BufferGeometry()
      const vertices=section.flatMap(({x,y})=>[x*Math.cos(angle),x*Math.sin(angle),y])
      face.setAttribute('position',new Float32BufferAttribute(vertices,3))
      face.setIndex(triangles.flatMap(([a,b,c])=>angle===start?[a,b,c]:[a,c,b]))
      face.computeVertexNormals()
      band.add(new Mesh(face,steel))
    }
    const bevel=new TorusGeometry(.132,.0013,8,64,span)
    const rolledEdge=new Mesh(bevel,steel);rolledEdge.position.z=.021;rolledEdge.rotation.z=start;band.add(rolledEdge)
    box(band,'Hinge leaf',v(.133,side*.011,side*.008),v(.039,.025,.014),steel)
    cylinder(band,'Hinge knuckle',v(.144,0,side*.010),front,.009,.017,steel,28)
    box(band,side===1?'Slotted clamp ear':'Swing bolt clevis',v(-.133,side*.013,0),v(.043,.017,.028),steel)
    if(side===-1){
      cylinder(band,'Swing bolt pivot',v(-.149,-.014,0),front,.008,.038,turnedSteel,24)
      cylinder(band,'Swing bolt shank',v(-.149,.011,0),up,.0046,.066,edge,24)
      for(let i=0;i<8;i++)cylinder(band,'Exposed thread ridge',v(-.149,.011+i*.0029,0),up,.0057,.0012,turnedSteel,18)
      cylinder(band,'Clamp nut washer',v(-.149,.025,0),up,.012,.0035,turnedSteel,24)
      cylinder(band,'Hexagonal clamp nut',v(-.149,.033,0),up,.0095,.013,steel,6)
      const nutMarker=new Object3D();nutMarker.name='Clamp latch marker';nutMarker.position.set(-.149,.033,.005);band.add(nutMarker)
    }
    const bandMarker=new Object3D()
    bandMarker.name=side===1?'Upper clamp marker':'Lower clamp marker'
    bandMarker.position.set(-.086,side*.102,.021);band.add(bandMarker)
    if(open)half.rotation.z=-side*.22
  }
  cylinder(clamp,'Clamp hinge pin',v(.144,0,0),front,.005,.050,edge,24)
  for(const z of [-.026,.026])cylinder(clamp,'Hinge pin head',v(.144,0,z),front,.007,.003,turnedSteel,24)
  return clamp
}

function inletHeader(parent:Group) {
  const y=1.786,z=.095
  cylinder(parent,'Shared stainless inlet header',v(0,y,z),sideways,.057,.898,steel)
  for(const x of [-.448,.448])cylinder(parent,'Welded end cap',v(x,y,z),sideways,.058,.017,turnedSteel)
  for(const x of [-axis[0],axis[0]]) {
    cylinder(parent,'Header takeoff',v(x,y-.048,.158),up,.046,.108,steel)
    cylinder(parent,'Isolation valve upper flange',v(x,y-.052,.19),up,.059,.018,turnedSteel)
  }
  cylinder(parent,'Air vent base',v(-.36,y+.065,z),up,.018,.042,turnedSteel,32)
  cylinder(parent,'Air vent cap',v(-.36,y+.088,z),up,.020,.011,dark,32)
}

function pumps(root:Group) {
  for(const x of [-axis[0],axis[0]]) {
    const motor=new Group();motor.position.set(x,.964,.242);root.add(motor)
    cylinder(motor,'Secondary pump motor body',v(0,0,0),front,.146,.326,painted)
    for(let i=0;i<28;i++){
      const angle=i/28*2*Math.PI
      const fin=box(motor,'Cast motor cooling rib',v(Math.cos(angle)*.145,Math.sin(angle)*.145,0),v(.026,.012,.254),dark,.002)
      fin.rotation.z=angle
    }
    cylinder(motor,'Pump end cover',v(0,0,.171),front,.151,.026,painted)
    cylinder(motor,'Pump end cover recessed plate',v(0,0,.188),front,.127,.012,dark)
    cylinder(motor,'Rear pump flange',v(0,0,-.185),front,.158,.034,steel)
    box(motor,'Motor terminal box',v(0,.148,-.031),v(.136,.064,.127),dark)
    for(const offset of [-.087,.087])box(motor,'Motor foot',v(offset,-.151,-.009),v(.074,.026,.152),dark)
  }
}

function tray(parent:Group) {
  const y=1.312,z=.564
  box(parent,'Stainless pull-out drip tray',v(0,y,z),v(1.048,.013,.594),steel,.004)
  for(const x of [-.516,.516])box(parent,'Folded tray guide edge',v(x,y+.020,z),v(.014,.033,.596),turnedSteel,.003)
  box(parent,'Folded forward drip edge',v(0,y+.011,z+.297),v(1.038,.023,.012),turnedSteel,.003)
  box(parent,'Recessed tray grip',v(0,y-.010,z+.307),v(.136,.025,.028),edge,.004)
  for(const x of [-.46,.46]) {
    box(parent,'Tray slide',v(x,y-.017,z-.04),v(.033,.027,.49),edge)
    for(const offset of [-.22,.21])cylinder(parent,'Tray guide fastener',v(x,y+.009,z+offset),up,.008,.006,turnedSteel,16)
  }
}

function chassisRails(parent:Group) {
  for(const z of [-.559,.549]){
    box(parent,'Upper chassis crossmember',v(0,2.223,z),v(1.102,.071,.054),dark)
    box(parent,'Crossmember return flange',v(0,2.192,z),v(1.102,.009,.075),painted,.002)
    for(const x of [-.525,.525])cylinder(parent,'Crossmember fastener',v(x,2.222,z+.029),front,.007,.006,edge,16)
  }
}

function serviceFloor(parent:Group) {
  const depth=2.58
  box(parent,'Service area floor',v(0,-.039,.516),v(2.38,.078,depth),floor,.009)
  for(const x of [-.6,0,.6])box(parent,'Floor panel joint',v(x,.001,.505),v(.007,.002,2.53),seam,0)
  for(const z of [-.017,.588,1.192])box(parent,'Floor panel joint',v(0,.001,z),v(2.37,.002,.007),seam,0)
  for(const z of [cabinetFront,cabinetFront+aisleDepth])box(parent,'Sample clearance boundary',v(0,.003,z),v(1.22,.003,.015),tape,0)
  for(const x of [-.61,.61]) box(parent,'Sample aisle edge',v(x,.003,cabinetFront+aisleDepth/2),v(.013,.003,aisleDepth),tape,0)
}

function obstructions() {
  const overhead=new Group(), cart=new Group()
  const pipe=cases.overhead.obstacle
  const x=(pipe.min[0]+pipe.max[0])/2, y=(pipe.min[1]+pipe.max[1])/2, z=(pipe.min[2]+pipe.max[2])/2
  const pipeBody=cylinder(overhead,'Overhead pipe crossing the lift envelope',v(x,y,z),sideways,.042,pipe.max[0]-pipe.min[0],obstacle)
  for(const end of [pipe.min[0]+.027,pipe.max[0]-.027]){
    cylinder(overhead,'Overhead grooved coupling',v(end,y,z),sideways,.047,.025,steel)
    box(overhead,'Drop-rod hanger',v(end,y+.176,z),v(.014,.265,.014),dark,.002)
  }
  const b=cases.cart.obstacle, p=v((b.min[0]+b.max[0])/2,(b.min[1]+b.max[1])/2,(b.min[2]+b.max[2])/2)
  const caseWidth=b.max[0]-b.min[0],caseDepth=b.max[2]-b.min[2]
  const join=1.617
  box(cart,'Tool case body',v(p.x,(b.min[1]+join)/2,p.z),v(caseWidth-.009,join-b.min[1],caseDepth-.009),obstacle,.010)
  const caseLid=box(cart,'Tool case lid',v(p.x,(join+b.max[1])/2+.003,p.z),v(caseWidth,b.max[1]-join-.006,caseDepth),obstacle,.010)
  box(cart,'Recessed tool case gasket',v(p.x,join+.003,p.z),v(caseWidth-.020,.009,caseDepth-.021),rubber,.003)
  for(const dx of [-.174,.174])box(cart,'Over-centre lid latch',v(p.x+dx,join,b.max[2]+.001),v(.047,.054,.012),edge)
  box(cart,'Recessed carry grip base',v(p.x,1.568,b.max[2]),v(.168,.051,.009),rubber)
  box(cart,'Folded carry grip',v(p.x,1.564,b.max[2]+.009),v(.130,.019,.014),dark)
  box(cart,'Tool-cart top shelf',v(p.x,1.386,p.z),v(.545,.024,.46),dark,.005)
  box(cart,'Tool-cart lower shelf',v(p.x,.245,p.z),v(.545,.025,.46),dark,.005)
  for(const dx of [-.237,.237])for(const dz of [-.181,.181]){
    box(cart,'Square trolley upright',v(p.x+dx,.763,p.z+dz),v(.030,1.232,.030),painted,.004)
    cylinder(cart,'Rubber cart caster',v(p.x+dx,.066,p.z+dz),sideways,.060,.042,rubber,28)
    box(cart,'Caster fork',v(p.x+dx,.137,p.z+dz),v(.064,.075,.068),steel,.006)
  }
  const obstacleTags={
    overhead:{part:pipeBody,name:'上方横管',points:[v(axis[0],y-.013,z+.040),v(axis[0],y+.025,z-.034)]},
    cart:{part:caseLid,name:'推车工具箱',points:[v(p.x,b.max[1],p.z),v(p.x+.10,b.max[1]-.027,b.max[2])]},
  }
  return {overhead,cart,obstacleTags}
}

function outline() {
  const {min,max}=basketEnvelope
  const positions:number[]=[]
  for(const x of [min[0],max[0]])for(const y of [min[1],max[1]])positions.push(x,y,min[2],x,y,max[2])
  for(const x of [min[0],max[0]])for(const z of [min[2],max[2]])positions.push(x,min[1],z,x,max[1],z)
  for(const y of [min[1],max[1]])for(const z of [min[2],max[2]])positions.push(min[0],y,z,max[0],y,z)
  const geometry=new BufferGeometry().setAttribute('position',new Float32BufferAttribute(positions,3))
  return new LineSegments(geometry,new LineBasicMaterial({color:new Color('#8ad6d6'),transparent:true,opacity:.78,depthWrite:false}))
}

export function createModel() {
  const root=new Group();root.name='Filter service access example'
  const cabinet=new Group();root.add(cabinet)
  const moving=basket(), reference=basket(), envelope=outline()
  moving.position.set(...axis);reference.position.set(-axis[0],axis[1],axis[2]);root.add(moving,reference,envelope)
  housing(root,axis[0]);housing(root,-axis[0]);inletHeader(root);pumps(root);tray(root)
  const workingClamp=createClamp(), restingClamp=createClamp(true), referenceClamp=createClamp()
  workingClamp.position.set(...seatedClamp);referenceClamp.position.set(-seatedClamp[0],seatedClamp[1],seatedClamp[2])
  restingClamp.position.set(...parkedClamp);restingClamp.rotation.x=-Math.PI/2;restingClamp.visible=false
  root.add(workingClamp,restingClamp,referenceClamp)
  chassisRails(root);serviceFloor(root)
  const blocks=obstructions();root.add(blocks.overhead,blocks.cart)
  return {root,cabinet,moving,workingClamp,restingClamp,envelope,blocks}
}

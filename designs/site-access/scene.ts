import {
  ACESFilmicToneMapping, BoxGeometry, DirectionalLight, Float32BufferAttribute, Group, HemisphereLight, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, OrthographicCamera, PCFSoftShadowMap, PMREMGenerator, Raycaster, Scene, Vector2, Vector3, WebGLRenderer,
  BufferGeometry, type Intersection,
} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js'
import {
  bottleneck,crossZ,distance,dock,dockDoorPose,dockPanelCount,frontWheelAngles,gateVehicleZ,gateZ,loads,pointOnTurn,routes,site,status,stopPoint,stops,sweepAngles,sweepAtAngle,sweptRadii,turnPose,vehicle,
  type LoadId,type Point,type RouteId,type Stop,type View,
} from './data.ts'

export const modelUrl=new URL('./site-access.glb',import.meta.url).href
export type State={route:RouteId;load:LoadId;view:View;angle:number}
export type Graphics='loading'|'ready'|'unavailable'
export const initialState:State={route:'west',load:'tall',view:'overview',angle:48}
const green='#8de2a0', red='#ee957c', amber='#efd38b', quiet='#dbdfce'
const up=new Vector3(0,1,0)
const contextBounds=[
  [site.left,-.9,site.north],[site.right,-.9,site.north],[site.left,-.9,site.south],[site.right,-.9,site.south],
  [-12,6.45,site.north],[14,6.45,site.north],[-22,4.96,gateZ],[21.6,4.05,gateZ],
].map(p=>new Vector3(...p))
const flatBounds=contextBounds.slice(0,4)

type Frame={target:Point;eye:Point;width:number;height:number}
type LabelBox={x:number;y:number;w:number;h:number}
type Dimension={anchor:Point;ruler:Group}
function frame(state:State):Frame {
  const lane=routes[state.route]
  if(state.view==='plan')return {target:[0,0,2.5],eye:[0,61,2.502],width:55,height:46}
  if(state.view==='gate')return {target:[lane.x,2.20,gateZ+1.12],
    eye:[lane.x-lane.side*6.3,6.26,gateZ+11.9],width:11.0,height:7.8}
  if(state.view==='turn'){
    const [x,,z]=pointOnTurn(state.route,lane.radius,Math.PI/4)
    return {target:[x+lane.side*.57,.46,z],eye:[x+lane.side*9.6,22,z+17],width:18.5,height:15.0}
  }
  if(state.view==='dock')return {target:[dock.x+.32,1.21,dock.z+2.22],
    eye:[dock.x+6.7,7.0,dock.z+12.6],width:13.95,height:9.1}
  return {target:[0,.48,2.45],eye:[24,42,61],width:57,height:43.0}
}

function line(group:Group,a:Point,b:Point,color:MeshBasicMaterial,w=.08) {
  const from=new Vector3(...a),to=new Vector3(...b),delta=to.clone().sub(from)
  if(delta.lengthSq()<1e-8)return
  const strip=new Mesh(new BoxGeometry(w,.023,delta.length()),color)
  strip.position.copy(from).lerp(to,.5)
  strip.quaternion.setFromUnitVectors(new Vector3(0,0,1),delta.normalize())
  group.add(strip)
}
function surface(color:string,opacity=1){
  return new MeshBasicMaterial({color,transparent:opacity<1,opacity,depthWrite:false,toneMapped:false})
}
function groundStrip(group:Group,vertices:number[],index:number[],material:MeshBasicMaterial){
  const geo=new BufferGeometry()
  geo.setAttribute('position',new Float32BufferAttribute(vertices,3))
  geo.setIndex(index)
  const patch=new Mesh(geo,material)
  patch.renderOrder=1
  group.add(patch)
}
function rectangle(group:Group,left:number,right:number,near:number,far:number,y:number,face:MeshBasicMaterial,edge:MeshBasicMaterial) {
  groundStrip(group,[left,y,near,left,y,far,right,y,near,right,y,far],[0,1,2,1,3,2],face)
  const outline:Point[]=[[left,y+.013,near],[left,y+.013,far],[right,y+.013,far],[right,y+.013,near]]
  outline.forEach((p,i)=>line(group,p,outline[(i+1)%4],edge,.068))
}
function arc(group:Group,id:RouteId,face:MeshBasicMaterial,edge:MeshBasicMaterial){
  const verts:number[]=[],faces:number[]=[]
  const d=routes[id].side,[start,end]=sweepAngles(id),samples=90
  let previous:readonly [Point,Point]|null=null
  for(let i=0;i<=samples;i++){
    const angle=start+(end-start)*i/samples
    const bounds=sweepAtAngle(id,angle)!
    const p=pointOnTurn(id,bounds.inner,angle,.043),q=pointOnTurn(id,bounds.outer,angle,.043)
    verts.push(...p,...q)
    if(i>0){
      const n=2*i
      if(d===-1)faces.push(n-2,n-1,n,n,n-1,n+1)
      else faces.push(n-2,n,n-1,n,n+1,n-1)
      line(group,previous![0],p,edge,.063)
      line(group,previous![1],q,edge,.063)
    }
    previous=[p,q]
  }
  groundStrip(group,verts,faces,face)
}
function dashed(group:Group,a:Point,b:Point,material:MeshBasicMaterial){
  const origin=new Vector3(...a),dest=new Vector3(...b),length=origin.distanceTo(dest)
  for(let i=0;i<length;i+=.76){
    line(group,origin.clone().lerp(dest,i/length).toArray(),origin.clone().lerp(dest,Math.min(i+.39,length)/length).toArray(),material,.116)
  }
}
function measure(group:Group,a:Point,b:Point,color:MeshBasicMaterial,w=.045) {
  line(group,a,b,color,w)
  for(const p of [a,b]){
    line(group,[p[0]-.09,p[1],p[2]],[p[0]+.09,p[1],p[2]],color,w)
    line(group,[p[0],p[1]-.075,p[2]],[p[0],p[1]+.075,p[2]],color,w)
  }
}
function disposeLayers(parent:Group){
  const finishes=new Set<MeshBasicMaterial>()
  parent.traverse(mesh=>{
    if(mesh instanceof Mesh){mesh.geometry.dispose();finishes.add(mesh.material)}
  })
  finishes.forEach(m=>m.dispose())
  parent.clear()
}

export async function createScene(host:HTMLElement,markers:Map<Stop,HTMLButtonElement>,
  measurement:HTMLElement,onStatus:(value:Graphics)=>void,onZoom:(percentage:number)=>void){
  const renderer=new WebGLRenderer({alpha:true,antialias:true})
  renderer.setClearColor(0,0)
  renderer.toneMapping=ACESFilmicToneMapping
  renderer.toneMappingExposure=1.03
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=PCFSoftShadowMap
  renderer.shadowMap.autoUpdate=false
  const canvas=renderer.domElement
  canvas.tabIndex=0
  canvas.setAttribute('aria-label','园区三维模型，可旋转和缩放')
  const scene=new Scene()
  const sun=new DirectionalLight('#fff1d9',2.24)
  sun.position.set(-27,45,27)
  sun.castShadow=true
  Object.assign(sun.shadow.camera,{left:-37,right:37,top:37,bottom:-37,near:.2,far:113})
  sun.shadow.mapSize.set(2048,2048)
  sun.shadow.normalBias=.055
  sun.shadow.bias=-.00015
  const fill=new DirectionalLight('#d4e8f2',.83)
  fill.position.set(25,19,-30)
  scene.add(sun,fill,new HemisphereLight('#f0f3e8','#77735d',1.18))

  const env=new RoomEnvironment(),baker=new PMREMGenerator(renderer)
  let asset:Group
  try{
    asset=(await new GLTFLoader().loadAsync(modelUrl)).scene
    scene.environment=baker.fromScene(env,.04).texture
    scene.environmentIntensity=.62
  }catch(error){
    renderer.dispose()
    throw error
  }finally{
    env.dispose()
    baker.dispose()
  }
  host.replaceChildren(canvas)
  scene.add(asset)
  const anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy())
  asset.traverse(object=>{
    if(object instanceof Mesh){
      object.castShadow=!/Painted|kerb|island|asphalt|picket|traction/i.test(object.name)
      object.receiveShadow=true
      if(object.material instanceof MeshStandardMaterial){
        if(object.material.map)object.material.map.anisotropy=anisotropy
        if(object.material.normalMap)object.material.normalMap.anisotropy=anisotropy
      }
    }
  })
  function required(name:string){
    const node=asset.getObjectByName(name)
    if(!node)throw Error('模型缺少节点 '+name)
    return node
  }
  const truck=required('Vehicle'),cargo=required('Height_adjustable_cargo')
  const steering={left:required('Steering_left'),right:required('Steering_right')}
  const doorPanels=Array.from({length:dockPanelCount},(_,index)=>required('Dock_door_panel_'+index))
  const overlay=new Group()
  scene.add(overlay)
  const camera=new OrthographicCamera(-1,1,1,-1,.065,165)
  const controls=new OrbitControls(camera,canvas)
  controls.enablePan=false
  controls.minZoom=.78
  controls.maxZoom=2.70
  controls.maxPolarAngle=1.43
  canvas.style.touchAction='pan-y'
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  const leaders=new Map([...markers].map(([id,button])=>{
    const lead=document.createElement('span')
    lead.className='leader';lead.hidden=true;lead.setAttribute('aria-hidden','true')
    button.before(lead)
    return [id,lead]
  }))
  const dimensionLead=document.createElement('span')
  dimensionLead.className='leader measurement-leader'
  dimensionLead.hidden=true
  dimensionLead.setAttribute('aria-hidden','true')
  measurement.before(dimensionLead)
  const sight=new Raycaster(),ndc=new Vector2(),anchorPoint=new Vector3()
  const obstructions:Intersection[]=[]
  const projected=new Vector3(),basisY=new Vector3(),basisX=new Vector3(),temp=new Vector3()
  let state:State={...initialState}
  let width=1,height=1,span=1,raf=0,failed=false
  let motion:{at:number;eye:Vector3;target:Vector3;span:number;zoom:number}|undefined
  const dimensions:Dimension[]=[]

  function addDimension(a:Point,b:Point,material:MeshBasicMaterial,anchor?:Point){
    const ruler=new Group()
    overlay.add(ruler)
    measure(ruler,a,b,material)
    ruler.visible=false
    dimensions.push({anchor:anchor??[(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2],ruler})
    return ruler
  }

  function drawDetails(){
    disposeLayers(overlay)
    const {route,load,view}=state
    const lane=routes[route],radii=sweptRadii(route)
    const bad=status(route,load,'gate')==='blocked'
    const muted=bad&&(view==='overview'||view==='plan')
    const active=surface(muted?'#bcc6b5':green)
    const activeFace=surface(muted?'#9aa996':green,muted?.21:.36)
    const blocked=surface(red),blockedFace=surface(red,.39)
    const neutral=surface(quiet), gold=surface(amber)
    const start=pointOnTurn(route,lane.radius,0)
    const end=pointOnTurn(route,lane.radius,Math.PI/2)
    dimensions.length=0
    measurement.hidden=dimensionLead.hidden=true
    const half=vehicle.width/2
    if(view==='overview'||view==='plan'||view==='gate'){
      rectangle(overlay,lane.x-half,lane.x+half,start[2],site.south-.20,.041,activeFace,active)
      if(bad)rectangle(overlay,lane.x-half,lane.x+half,gateZ-.45,gateZ+.63,.063,blockedFace,blocked)
    }
    if(view==='overview'||view==='plan'||view==='turn'){
      arc(overlay,route,activeFace,active)
    }
    if(view==='overview'||view==='plan'){
      dashed(overlay,[end[0],.095,end[2]],[dock.x,.095,crossZ],neutral)
    }
    if(view==='overview'||view==='plan'||view==='dock'){
      const parkX=dock.x+dock.offset, parkZ=dock.bumperZ+dock.gap
      rectangle(overlay,parkX-half,parkX+half,parkZ,parkZ+vehicle.front+vehicle.rear,.042,surface(green,.14),active)
    }
    if(view==='gate'){
      const z=gateZ+.32
      const high=loads[load].height
      const limiting=bottleneck(route,load,'gate')
      line(overlay,[lane.x-lane.width/2,lane.height,z],[lane.x+lane.width/2,lane.height,z],neutral,.058)
      if(limiting.label==='顶部净空'){
        for(const side of [-1,1]){
          const x=lane.x+side*(lane.width/2-.30),color=bad?blocked:active
          const ruler=addDimension([x,lane.height,z+.10],[x,high,z+.10],color)
          line(ruler,[lane.x+side*half,high,z+.10],[x,high,z+.10],color,.053)
        }
        measurement.textContent='顶部 '+distance(limiting.margin,true)
      }else{
        for(const side of [-1,1])addDimension([lane.x+side*lane.width/2,.34,z+.24],[lane.x+side*half,.34,z+.24],gold)
        measurement.textContent='单侧 '+distance(limiting.margin,true)
      }
    }
    if(view==='turn'){
      for(const part of [.27,.15,.36]){
        const a=Math.PI*part
        const p=pointOnTurn(route,lane.inner,a,.184),q=pointOnTurn(route,radii.inner,a,.184)
        addDimension(p,q,gold)
      }
      measurement.textContent='内缘 '+distance(radii.inner-lane.inner,true)
    }
    if(view==='dock'){
      const x=dock.x+dock.width/2,inner=dock.x+dock.offset+half
      for(const z of [2.2,4.65].map(offset=>dock.bumperZ+offset))addDimension([inner,.08,z],[x,.08,z],gold)
      measurement.textContent='单侧 '+distance(x-inner,true)
    }
    // These materials are shared by the lines at each stop and disposed above.
    const used=new Set()
    overlay.traverse(n=>{if(n instanceof Mesh)used.add(n.material)})
    for(const material of [active,activeFace,blocked,blockedFace,neutral,gold])if(!used.has(material))material.dispose()
  }

  function placeVehicle(){
    const lane=routes[state.route],turning=state.view==='turn'
    truck.visible=state.view!=='dock'
    cargo.scale.y=(loads[state.load].height-vehicle.bed)/(loads.tall.height-vehicle.bed)
    if(turning){
      const pose=turnPose(state.route,state.angle*Math.PI/180)
      truck.position.fromArray(pose.position)
      truck.rotation.y=pose.yaw
    }else{
      const waiting=state.view==='gate'||status(state.route,state.load,'gate')==='blocked'
      truck.position.set(lane.x,0,gateVehicleZ(waiting))
      truck.rotation.y=0
    }
    const {left,right}=frontWheelAngles(state.route)
    steering.left.rotation.y=turning?-lane.side*left:0
    steering.right.rotation.y=turning?-lane.side*right:0
    for(const [index,panel] of doorPanels.entries()){
      const {position,pitch}=dockDoorPose(index,state.view==='dock')
      panel.position.fromArray(position)
      panel.rotation.x=pitch
    }
    renderer.shadowMap.needsUpdate=true
  }

  function request(){if(!failed&&!raf)raf=requestAnimationFrame(render)}
  function resize(){
    width=Math.max(1,host.clientWidth);height=Math.max(1,host.clientHeight)
    renderer.setPixelRatio(Math.min(devicePixelRatio,1.85,Math.sqrt(2_500_000/(width*height))))
    renderer.setSize(width,height,false)
    request()
  }
  function screen(point:Point){
    projected.set(...point).project(camera)
    return {x:(1+projected.x)*width/2,y:(1-projected.y)*height/2}
  }
  function connect(lead:HTMLElement,x:number,y:number,pos:LabelBox){
    const dx=Math.max(pos.x-pos.w/2,Math.min(pos.x+pos.w/2,x))-x
    const dy=Math.max(pos.y-pos.h/2,Math.min(pos.y+pos.h/2,y))-y
    const length=Math.hypot(dx,dy)
    lead.hidden=length<1
    lead.style.left=x+'px';lead.style.top=y+'px';lead.style.width=length+'px'
    lead.style.transform='rotate('+Math.atan2(dy,dx)+'rad)'
  }
  function clearSight(anchor:Point,x:number,y:number){
    sight.setFromCamera(ndc.set(2*x/width-1,1-2*y/height),camera)
    anchorPoint.set(...anchor)
    sight.far=Math.max(0,anchorPoint.distanceTo(sight.ray.origin)-.075)
    obstructions.length=0
    sight.intersectObject(asset,true,obstructions)
    return !obstructions.some(({object})=>{
      for(let node:typeof object|null=object;node;node=node.parent)if(!node.visible)return false
      return true
    })
  }
  function layoutDimension(busy:LabelBox[]){
    measurement.hidden=dimensionLead.hidden=true
    for(const {ruler} of dimensions)ruler.visible=false
    if(motion||!dimensions.length)return
    const options=state.view==='gate'&&camera.position.x>routes[state.route].x?[...dimensions].reverse():dimensions
    for(const {anchor,ruler} of options){
      const {x,y}=screen(anchor)
      if(x<4||x>width-4||y<37||y>height-43||!clearSight(anchor,x,y))continue
      measurement.hidden=false
      const w=measurement.offsetWidth,h=measurement.offsetHeight
      const pos=[[34,-29],[-34,-29],[38,24],[-38,24]].map(([dx,dy])=>({
        x:Math.max(w/2+6,Math.min(width-w/2-6,x+dx)),
        y:Math.max(51,Math.min(height-49,y+dy)),w,h,
      })).find(candidate=>busy.every(b=>Math.abs(candidate.x-b.x)>(candidate.w+b.w)/2+5||Math.abs(candidate.y-b.y)>(candidate.h+b.h)/2+4))
      if(!pos)continue
      ruler.visible=true
      measurement.style.left=pos.x+'px';measurement.style.top=pos.y+'px'
      connect(dimensionLead,x,y,pos)
      return
    }
    measurement.hidden=true
  }
  function layout(){
    const busy:LabelBox[]=[]
    const isOverall=state.view==='overview'||state.view==='plan'
    for(const id of stops){
      const button=markers.get(id)!,lead=leaders.get(id)!
      if(motion||(!isOverall&&id!==state.view)){button.hidden=lead.hidden=true;continue}
      const point=stopPoint(state.route,id)
      const {x,y}=screen(state.view==='plan'?[point[0],.075,point[2]]:point)
      if(x<4||x>width-4||y<4||y>height-4){button.hidden=lead.hidden=true;continue}
      button.hidden=false
      const w=button.offsetWidth,h=button.offsetHeight
      const offsets=id==='gate'?[[-34,-30],[30,-32],[-21,30]]:id==='turn'?[[-39,-29],[32,21],[44,-34]]:[[-41,-25],[39,-28],[24,25]]
      const pos=offsets.map(([dx,dy])=>({x:Math.max(w/2+7,Math.min(width-w/2-7,x+dx)),y:Math.max(h/2+42,Math.min(height-h/2-54,y+dy))}))
        .find(candidate=>busy.every(b=>Math.abs(candidate.x-b.x)>(w+b.w)/2+5||Math.abs(candidate.y-b.y)>(h+b.h)/2+4))
      if(!pos){button.hidden=lead.hidden=true;continue}
      button.style.left=pos.x+'px';button.style.top=pos.y+'px'
      connect(lead,x,y,{...pos,w,h})
      busy.push({...pos,w,h})
    }
    layoutDimension(busy)
  }
  function stopMotion(){motion=undefined;host.dataset.camera='settled';request()}
  function render(now:number){
    raf=0
    const pose=frame(state)
    let progress=1
    if(motion){
      const amount=Math.min(1,(now-motion.at)/360)
      progress=1-(1-amount)**3
      camera.position.copy(motion.eye).lerp(temp.fromArray(pose.eye),progress)
      controls.target.copy(motion.target).lerp(temp.fromArray(pose.target),progress)
      camera.zoom=motion.zoom+(1-motion.zoom)*progress
      controls.update()
      if(amount===1){motion=undefined;host.dataset.camera='settled'}
      else request()
    }
    let targetSpan=Math.max(pose.width,pose.height*width/height)
    if(state.view==='plan'||state.view==='overview'){
      camera.updateMatrixWorld()
      basisX.setFromMatrixColumn(camera.matrixWorld,0)
      basisY.setFromMatrixColumn(camera.matrixWorld,1)
      for(const corner of state.view==='plan'?flatBounds:contextBounds){
        const r=temp.copy(corner).sub(controls.target)
        targetSpan=Math.max(targetSpan,2*Math.abs(r.dot(basisX))*width/Math.max(width-46,width*.82),
          2*Math.abs(r.dot(basisY))*width/Math.max(height-67,height*.77))
      }
    }
    span=motion?motion.span+(targetSpan-motion.span)*progress:targetSpan
    camera.left=-span/2;camera.right=span/2;camera.top=span*height/(2*width);camera.bottom=-camera.top
    camera.updateProjectionMatrix()
    scene.updateMatrixWorld()
    camera.updateMatrixWorld()
    layout()
    renderer.render(scene,camera)
    onZoom(Math.round(camera.zoom*100))
  }

  function change(next:State,animate=true,refit=true){
    const rebuild=state.view!==next.view||state.route!==next.route||state.load!==next.load||!overlay.children.length
    state=next
    const plan=state.view==='plan'
    controls.enableRotate=!plan
    controls.minPolarAngle=plan?0:.085
    canvas.style.cursor=plan?'default':''
    canvas.setAttribute('aria-label',plan?'园区俯视图，可缩放':'园区三维模型，方向键旋转')
    if(rebuild)drawDetails()
    placeVehicle()
    if(!refit){request();return}
    const pose=frame(state)
    if(animate&&!reduced.matches){
      motion={at:performance.now(),eye:camera.position.clone(),target:controls.target.clone(),span,zoom:camera.zoom}
      host.dataset.camera='moving'
    }else{
      camera.position.fromArray(pose.eye);controls.target.fromArray(pose.target);camera.zoom=1
      controls.update()
      stopMotion()
    }
    request()
  }
  function zoom(factor:number){
    stopMotion()
    camera.zoom=Math.min(controls.maxZoom,Math.max(controls.minZoom,camera.zoom*factor))
    request()
  }
  controls.addEventListener('change',request)
  controls.addEventListener('start',stopMotion)
  canvas.addEventListener('keydown',event=>{
    if(state.view==='plan'||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key))return
    event.preventDefault()
    stopMotion()
    temp.copy(camera.position).sub(controls.target)
    if(event.key==='ArrowLeft'||event.key==='ArrowRight')temp.applyAxisAngle(up,event.key==='ArrowLeft'?-.14:.14)
    else{
      const polar=Math.atan2(Math.hypot(temp.x,temp.z),temp.y)
      temp.setFromSphericalCoords(temp.length(),Math.min(1.43,Math.max(.085,polar+(event.key==='ArrowUp'?-.082:.082))),Math.atan2(temp.x,temp.z))
    }
    camera.position.copy(controls.target).add(temp)
    controls.update();request()
  })
  canvas.addEventListener('webglcontextlost',event=>{
    event.preventDefault();failed=true;cancelAnimationFrame(raf);raf=0
    for(const button of markers.values())button.hidden=true
    for(const lead of leaders.values())lead.hidden=true
    measurement.hidden=dimensionLead.hidden=true
    onStatus('unavailable')
  })
  canvas.addEventListener('webglcontextrestored',()=>{
    failed=false
    renderer.shadowMap.needsUpdate=true
    onStatus('ready');request()
  })

  new ResizeObserver(resize).observe(host)
  resize()
  change(state,false)
  onStatus('ready')
  return {change,zoom}
}

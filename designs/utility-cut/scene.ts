import {
  ACESFilmicToneMapping, BoxGeometry, DirectionalLight, Group, HemisphereLight, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  OrthographicCamera, PCFSoftShadowMap, PMREMGenerator, Scene, Vector3, WebGLRenderer,
} from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import {
  areas, bays, buildings, colors, entryAConnection, ground, inspectionBays, roadResult, routeIds, routes, wellIds, wells,
  type Area, type Focus, type Point, type RouteId, type View, type WellId,
} from './data.ts'

export type Graphics = 'loading' | 'ready' | 'unavailable'
export type Marker = WellId | 'a' | 'b'
export type State = {area:Area;view:View;focus:Focus;close:boolean}
export const modelUrl=new URL('./campus-utilities.glb',import.meta.url).href
type Frame={target:Point;eye:Point;width:number;height:number}
const allMarkers=[...wellIds,'a','b'] as const
const up=new Vector3(0,1,0)
const viewBounds=[
  [-11.82,0,ground.north],[11.82,0,ground.north],[-11.82,-2.77,6.48],[11.82,-2.77,6.48],
  [-8.17,5.08,-8.65],[8.20,5.46,-8.36],[8.20,5.46,-4.18],[-8.17,5.08,-4.18],
].map(p=>new Vector3(...p))
const flatBounds=[
  [-11.82,0,ground.north],[11.82,0,ground.north],[-11.82,0,6.48],[11.82,0,6.48],
].map(p=>new Vector3(...p))

function frame(state:State):Frame {
  if(state.close&&state.focus?.type==='route'&&state.focus.id==='entryA'){
    const {x,y,z}=entryAConnection
    return {target:[x,y+.24,z+.52],eye:[x+1.84,y+1.25,z+4.11],width:2.45,height:1.72}
  }
  if(state.close&&state.focus?.type==='well'){
    const w=wells[state.focus.id]
    const rightWell=state.focus.id==='t02'||state.focus.id==='r02'
    return {target:[w.x,w.kind==='fiber'?-.72:-1.12,w.z],
      eye:[w.x+(rightWell?1.62:-1.62),2.08,w.z+5.5],width:3.32,height:3.24}
  }
  if(state.view==='plan')return {target:[0,0,-1.26],eye:[0,30,-1.259],width:26.35,height:16.25}
  return {target:[0,.41,-1.55],eye:[16.7,25,32],width:27.9,height:17.6}
}

function guide(parent:Group,a:Point,b:Point,color:MeshBasicMaterial,width:number) {
  const first=new Vector3(...a),last=new Vector3(...b)
  const direction=last.clone().sub(first)
  const line=new Mesh(new BoxGeometry(width,.024,direction.length()),color)
  line.position.copy(first).lerp(last,.5)
  line.quaternion.setFromUnitVectors(new Vector3(0,0,1),direction.normalize())
  parent.add(line)
  return line
}

function markPoint(id:Marker,state:State):Point {
  if(id==='a'&&state.view==='cut'&&state.focus?.id==='entryA'){
    const {x,y,z}=entryAConnection
    return [x,y,z+.024]
  }
  if(id==='a'||id==='b'){
    const b=buildings[id]
    return [b.x,state.view==='plan'?.07:b.height+.36,b.z+.57]
  }
  const w=wells[id]
  return [w.x,.071,w.z]
}

export async function createScene(host:HTMLElement,markers:Map<Marker,HTMLButtonElement>,onStatus:(status:Graphics)=>void) {
  const renderer=new WebGLRenderer({alpha:true,antialias:true})
  renderer.setClearColor(0,0)
  renderer.toneMapping=ACESFilmicToneMapping
  renderer.toneMappingExposure=.973
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=PCFSoftShadowMap
  renderer.shadowMap.autoUpdate=false
  const canvas=renderer.domElement
  canvas.tabIndex=0
  canvas.setAttribute('aria-label','园区三维模型，方向键旋转')
  const camera=new OrthographicCamera(-1,1,1,-1,.05,110)
  const scene=new Scene()
  const sun=new DirectionalLight('#fff2dc',2.30)
  sun.position.set(-13,25,13)
  sun.castShadow=true
  Object.assign(sun.shadow.camera,{left:-18,right:18,top:16,bottom:-16,near:.2,far:65})
  sun.shadow.mapSize.set(2048,2048)
  sun.shadow.normalBias=.034
  sun.shadow.bias=-.00016
  const fill=new DirectionalLight('#dce8f1',.88)
  fill.position.set(14,10,-13)
  scene.add(sun,fill,new HemisphereLight('#eff1e8','#796d5d',1.06))
  const room=new RoomEnvironment(),pmrem=new PMREMGenerator(renderer)
  let asset
  try {
    asset=(await new GLTFLoader().loadAsync(modelUrl)).scene
    scene.environment=pmrem.fromScene(room,.034).texture
    scene.environmentIntensity=.57
  }catch(error){
    renderer.dispose()
    throw error
  }finally{
    pmrem.dispose()
    room.dispose()
  }
  host.replaceChildren(canvas)
  scene.add(asset)
  asset.traverse(part=>{
    if(part instanceof Mesh){
      part.castShadow=!/Lawn|Paving|centre marking|traction|cross-hatch/.test(part.name)
      part.receiveShadow=true
      if(part.material instanceof MeshStandardMaterial){
        if(part.material.map)part.material.map.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy())
        if(part.material.normalMap)part.material.normalMap.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy())
      }
    }
  })
  const visibility = (name:string)=>{
    const node=asset.getObjectByName(name)
    if(!node)throw new Error('模型缺少节点 '+name)
    return node
  }
  const covers=new Map(wellIds.map(id=>[id,visibility('Cover_'+id)]))
  const fronts=new Map(wellIds.map(id=>[id,visibility('Section_face_'+id)]))
  const verge=visibility('Foreground_verge')
  const strata=new Map(Object.keys(bays).map(id=>[id,visibility('Ground_'+id)]))
  const planColors={fiber:'#eab57b',rain:'#88c6cc',unknown:'#eb9cd9'} as const
  const plans=new Map<RouteId,{group:Group;material:MeshBasicMaterial}>()
  const pipes=new Map<RouteId,{asset:ReturnType<typeof visibility>; jackets:MeshStandardMaterial[]}>()
  for(const id of routeIds){
    const route=routes[id]
    const line=new Group()
    line.renderOrder=1
    const material=new MeshBasicMaterial({toneMapped:false,depthTest:false,depthWrite:false})
    const {plan}=route
    for(const [i,p] of plan.entries()){
      if(i===0)continue
      const q=plan[i-1]
      const from=new Vector3(q[0],.041,q[1]),to=new Vector3(p[0],.041,p[1])
      const span=from.distanceTo(to)
      if(route.pipes)guide(line,from.toArray(),to.toArray(),material,.110)
      else for(let d=0;d<span-.019;d+=.38){
        const end=Math.min(d+.25,span)
        guide(line,from.clone().lerp(to,d/span).toArray(),from.clone().lerp(to,end/span).toArray(),material,.132)
      }
    }
    scene.add(line)
    plans.set(id,{group:line,material})
    if(route.pipes){
      const mats:MeshStandardMaterial[]=[]
      const pipe=visibility('Pipe_'+id)
      pipe.traverse(part=>{
        if(part instanceof Mesh&&part.name.startsWith('Pipe_jacket')&&part.material instanceof MeshStandardMaterial){
          part.material=part.material.clone()
          mats.push(part.material)
        }
      })
      if(!mats.length)throw new Error('缺少实体管段 '+id)
      pipes.set(id,{asset:pipe,jackets:mats})
    }
  }
  const scopes=new Map<Area,Group>()
  for(const a of ['west','east'] as const){
    const {left,right,near,far}=areas[a]
    const group=new Group()
    const mark=new MeshBasicMaterial({color:'#ead496',transparent:true,opacity:.93})
    const corners:Point[]=[[left,.075,near],[right,.075,near],[right,.075,far],[left,.075,far]]
    corners.forEach((p,i)=>guide(group,p,corners[(i+1)%4],mark,.065))
    scopes.set(a,group)
    scene.add(group)
  }

  const controls=new OrbitControls(camera,canvas)
  controls.enablePan=false
  controls.minZoom=.74;controls.maxZoom=2.72
  controls.minPolarAngle=.073;controls.maxPolarAngle=1.39
  canvas.style.touchAction='pan-y'
  const leaders=new Map([...markers].map(([id,button])=>{
    const line=document.createElement('span')
    line.className='mark-line';line.hidden=true;line.setAttribute('aria-hidden','true')
    button.before(line)
    return [id,line]
  }))
  const motion=matchMedia('(prefers-reduced-motion: reduce)')
  const q=new Vector3(),offset=new Vector3(),right=new Vector3(),vertical=new Vector3()
  let state:State={area:'east',view:'cut',focus:null,close:false}
  let width=1,height=1,span=1,loop=0,failed=false
  let travel:{at:number;eye:Vector3;target:Vector3;span:number;zoom:number}|undefined

  function request() {
    if(!failed&&!loop)loop=requestAnimationFrame(render)
  }
  function resize() {
    width=Math.max(1,host.clientWidth);height=Math.max(1,host.clientHeight)
    renderer.setPixelRatio(Math.min(devicePixelRatio,1.8,Math.sqrt(2_050_000/(width*height))))
    renderer.setSize(width,height,false)
    request()
  }

  function projection(pose:Frame,progress:number) {
    let fitted=Math.max(pose.width,pose.height*width/height)
    if(!state.close){
      camera.updateMatrixWorld()
      right.setFromMatrixColumn(camera.matrixWorld,0)
      vertical.setFromMatrixColumn(camera.matrixWorld,1)
      for(const v of state.view==='plan'?flatBounds:viewBounds){
        offset.copy(v).sub(controls.target)
        fitted=Math.max(fitted,2*Math.abs(offset.dot(right))*width/Math.max(width-62,width*.72),
          2*Math.abs(offset.dot(vertical))*width/Math.max(height-73,height*.74))
      }
    }
    span=travel?travel.span+(fitted-travel.span)*progress:fitted
    camera.left=-span/2;camera.right=span/2;camera.top=span*height/(2*width);camera.bottom=-camera.top
    camera.updateProjectionMatrix()
  }

  function layout() {
    const occupied:{x:number;y:number;w:number;h:number}[]=[]
    const selected:Marker|null=state.focus?.type==='well'?state.focus.id
      :state.focus?.id==='entryA'?'a':state.focus?.id==='entryB'?'b':null
    const planEnds=state.view==='plan'&&state.focus?.type==='route'?routes[state.focus.id].ends:[]
    const endpointIds=new Set<Marker>(planEnds)
    const preferred=new Set<Marker>(selected?[selected,...endpointIds]:endpointIds)
    const ordered=[...preferred,...allMarkers.filter(id=>!preferred.has(id))]
    for(const id of ordered){
      const button=markers.get(id)!
      const leader=leaders.get(id)!
      if(travel||(state.close&&id!==selected)){
        button.hidden=leader.hidden=true;continue
      }
      q.set(...markPoint(id,state))
      if(state.close&&state.focus?.type==='well')q.y=-.56
      q.project(camera)
      const x=(1+q.x)*width/2,y=(1-q.y)*height/2
      if(x<5||x>width-5||y<5||y>height-5){
        button.hidden=leader.hidden=true;continue
      }
      button.hidden=false
      const w=button.offsetWidth,h=button.offsetHeight
      const flank=endpointIds.has(id)?[[w*.65+9,0],[-w*.65-9,0]]:[]
      const options=state.close?[[-93,-65],[93,-65],[0,-70]]
        :[...flank,[0,-24],[0,23],[0,-54],[0,55],[-w*.7,-30],[w*.7,-30],[-w-13,12],[w+13,12],[-w-24,41],[w+23,41],[0,-78],[0,81]]
      const pos=options.map(([dx,dy])=>({
        x:Math.max(w/2+5,Math.min(width-w/2-5,x+dx)),
        y:Math.max(36+h/2,Math.min(height-h/2-36,y+dy)),
      })).find(p=>occupied.every(o=>Math.abs(o.x-p.x)>=(w+o.w)/2+5||Math.abs(o.y-p.y)>=(h+o.h)/2+4))
      if(!pos){button.hidden=leader.hidden=true;continue}
      button.style.left=pos.x+'px';button.style.top=pos.y+'px'
      const dx=Math.min(pos.x+w/2,Math.max(pos.x-w/2,x))-x
      const dy=Math.min(pos.y+h/2,Math.max(pos.y-h/2,y))-y
      const length=Math.hypot(dx,dy)
      leader.hidden=length<1
      leader.style.left=x+'px';leader.style.top=y+'px';leader.style.width=length+'px'
      leader.style.transform='rotate('+Math.atan2(dy,dx)+'rad)'
      occupied.push({...pos,w,h})
    }
  }

  function stop() { travel=undefined;host.dataset.camera='settled' }
  function render(now:number) {
    loop=0
    const pose=frame(state)
    let k=1
    if(travel){
      const t=Math.min(1,(now-travel.at)/390)
      k=1-(1-t)**3
      camera.position.copy(travel.eye).lerp(q.fromArray(pose.eye),k)
      controls.target.copy(travel.target).lerp(q.fromArray(pose.target),k)
      camera.zoom=travel.zoom+(1-travel.zoom)*k
      controls.update()
      if(t===1)stop()
      else request()
    }
    projection(pose,k)
    renderer.render(scene,camera)
    layout()
  }

  function change(next:State,animate=true) {
    state=next
    const plan=state.view==='plan'
    controls.minPolarAngle=plan?0:.073
    controls.enableRotate=!plan
    canvas.style.cursor=plan?'default':''
    canvas.setAttribute('aria-label',plan?'园区管线平面台账，可缩放':'园区三维模型，方向键旋转')
    const exposed=inspectionBays(state.focus,state.area)
    for(const id of Object.keys(bays) as (keyof typeof bays)[]){
      strata.get(id)!.visible=state.view!=='cut'||!exposed.includes(id)
    }
    verge.visible=!state.close
    for(const [id,lid] of covers)lid.visible=!(state.view==='cut'&&state.focus?.type==='well'&&state.focus.id===id)
    for(const [id,front] of fronts)front.visible=!(state.close&&state.focus?.type==='well'&&state.focus.id===id)
    for(const [id,outline] of scopes)outline.visible=id===state.area&&!state.close
    const hits=roadResult(state.area)
    for(const [id,line] of plans){
      const selected=state.focus?.type==='route'?state.focus.id===id:state.focus?.type==='well'?
        routes[id].ends.some(w=>w===state.focus?.id):hits.includes(id)
      const color=routes[id].pipes?colors[routes[id].kind]:colors.unknown
      line.group.visible=plan
      line.material.color.set(selected?planColors[routes[id].pipes?routes[id].kind:'unknown']:'#95a09a')
      for(const stroke of line.group.children)stroke.scale.x=selected?1.5:1
      const pipe=pipes.get(id)
      if(!pipe)continue
      pipe.asset.visible=!state.close||selected
      for(const mat of pipe.jackets){
        mat.color.set(routes[id].kind==='fiber'
          ?(selected?'#b08157':'#8b7660')
          :(selected?'#737e78':'#777a70'))
        mat.emissive.set(color)
        mat.emissiveIntensity=selected?.032:0
      }
    }
    renderer.shadowMap.needsUpdate=true
    const pose=frame(state)
    if(animate&&!motion.matches){
      travel={at:performance.now(),eye:camera.position.clone(),target:controls.target.clone(),span,zoom:camera.zoom}
      host.dataset.camera='moving'
    }else{
      stop()
      camera.position.fromArray(pose.eye);controls.target.fromArray(pose.target);camera.zoom=1
      controls.update()
    }
    request()
  }

  function zoom(factor:number) {
    stop()
    camera.zoom=Math.min(controls.maxZoom,Math.max(controls.minZoom,camera.zoom*factor))
    request()
  }

  controls.addEventListener('change',request)
  controls.addEventListener('start',stop)
  canvas.addEventListener('keydown',event=>{
    if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key))return
    if(state.view==='plan')return
    event.preventDefault()
    stop()
    offset.copy(camera.position).sub(controls.target)
    if(event.key==='ArrowLeft'||event.key==='ArrowRight'){
      offset.applyAxisAngle(up,event.key==='ArrowLeft'?-.13:.13)
    }else{
      const old=Math.atan2(Math.hypot(offset.x,offset.z),offset.y)
      const phi=Math.min(1.39,Math.max(.073,old+(event.key==='ArrowUp'?-.074:.074)))
      offset.setFromSphericalCoords(offset.length(),phi,Math.atan2(offset.x,offset.z))
    }
    camera.position.copy(controls.target).add(offset)
    controls.update();request()
  })
  canvas.addEventListener('webglcontextlost',event=>{
    event.preventDefault();failed=true;cancelAnimationFrame(loop);loop=0
    for(const marker of markers.values())marker.hidden=true
    for(const line of leaders.values())line.hidden=true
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

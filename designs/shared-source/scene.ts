import {
  ACESFilmicToneMapping, DirectionalLight, HemisphereLight, Mesh, MeshStandardMaterial, OrthographicCamera,
  PCFSoftShadowMap, PMREMGenerator, Scene, Vector3, WebGLRenderer,
} from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import {
  feedIds, feedPath, feeds, modelUrl, racks, rackIds, sources, sourceIds, trails, type Feed, type Focus, type Point,
  type Rack, type View, type evaluate,
} from './data.ts'
import { makeWaterTube } from '../hybrid-room/routes.ts'

export type Graphics = 'loading' | 'ready' | 'unavailable'
type Marker = Exclude<Focus,null>
type Frame = { center:Point; eye:Point; width:number; height:number }
const up=new Vector3(0,1,0)
const tint={A:'#aa753b',B:'#438d86'}
const feedPoints=feedIds.flatMap(id=>feedPath(id).map(p=>new Vector3(...p)))
const surveyPoints=[
  ...feedPoints,
  ...rackIds.flatMap(id=>[-.4,.4].flatMap(x=>[0,2.07].flatMap(y=>[-.57,.57].map(z=>new Vector3(racks[id].x+x,y,z))))),
  ...sourceIds.flatMap(id=>[-.42,.42].flatMap(x=>[0,2.16].flatMap(y=>[-.35,.35].map(z=>new Vector3(sources[id].x+x,y,sources[id].z+z))))),
]

function foundRack(focus:Focus):Rack {
  if(focus==='r2'||focus==='r2a'||focus==='r2b')return 'r2'
  return 'r1'
}

function cameraFrame(view:View,focus:Focus):Frame {
  if(view!=='rear')return trails[view]
  const {x}=racks[foundRack(focus)]
  return {center:[x,1.095,.47],eye:[x+.13,1.50,4.32],width:1.72,height:2.24}
}

function guide(id:Feed) {
  const { curve }=makeWaterTube(feedPath(id).map(p=>[...p]),feeds[id].radius,.123)
  const length=curve.getLength()
  const strips=[]
  for(let a=.15;a<length-.08;a+=.216){
    const b=Math.min(a+.107,length-.075)
    if(b-a<.038)continue
    const points=[]
    const samples=Math.max(2,Math.ceil((b-a)/.021))
    for(let i=0;i<=samples;i++)points.push(curve.getPointAt((a+(b-a)*i/samples)/length).toArray())
    strips.push(makeWaterTube(points,feeds[id].radius+.0016,.014).geometry)
  }
  return strips
}

export async function createScene(host:HTMLElement,markers:Map<Marker,HTMLButtonElement>,onStatus:(state:Graphics)=>void) {
  const renderer=new WebGLRenderer({alpha:true,antialias:true})
  renderer.setClearColor(0,0)
  renderer.toneMapping=ACESFilmicToneMapping
  renderer.toneMappingExposure=1.015
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=PCFSoftShadowMap
  renderer.shadowMap.autoUpdate=false
  const canvas=renderer.domElement
  canvas.tabIndex=0
  canvas.setAttribute('aria-label','三维配电模型，可用方向键旋转')
  const camera=new OrthographicCamera(-1,1,1,-1,.04,60)
  const scene=new Scene()
  const key=new DirectionalLight('#fff0d6',2.32)
  key.position.set(-4.5,8.2,6.0)
  key.castShadow=true
  Object.assign(key.shadow.camera,{left:-6.5,right:6.5,top:6,bottom:-6,near:.2,far:22})
  key.shadow.mapSize.set(2048,2048)
  key.shadow.normalBias=.012
  key.shadow.bias=-.00014
  const rim=new DirectionalLight('#d5eeff',1.62)
  rim.position.set(4.5,6,-6)
  scene.add(key,rim,new HemisphereLight('#e8f3fa','#82796c',1.4))
  const load=new GLTFLoader()
  const environment=new RoomEnvironment()
  const pmrem=new PMREMGenerator(renderer)
  let asset
  try {
    asset=(await load.loadAsync(modelUrl)).scene
    scene.environment=pmrem.fromScene(environment,.032).texture
    scene.environmentIntensity=.81
  }catch(error){
    renderer.dispose()
    throw error
  }finally{
    pmrem.dispose()
    environment.dispose()
  }
  host.replaceChildren(canvas)
  scene.add(asset)
  asset.traverse(part=>{if(part instanceof Mesh){part.castShadow=true;part.receiveShadow=true}})
  const lines=new Map<Feed,MeshStandardMaterial>()
  const cordJackets=new Map<Feed,MeshStandardMaterial>()
  const broken=new Map<Feed,Mesh[]>()
  const lighting=new Map<Marker,Mesh[]>()
  const led=new MeshStandardMaterial({color:'#83ac9e',emissive:'#63bfa1',emissiveIntensity:.27,roughness:.28})
  const darkLed=new MeshStandardMaterial({color:'#203139',roughness:.42})
  const signal=new MeshStandardMaterial({color:'#b7443a',emissive:'#dc6259',emissiveIntensity:.10,roughness:.79})
  const register=(id:Marker,name:string)=>{
    const matches:Mesh[]=[]
    const node=asset.getObjectByName(name)
    if(!node)throw new Error('模型缺少节点 '+name)
    node.traverse(part=>{if(part instanceof Mesh)matches.push(part)})
    lighting.set(id,matches)
  }
  for(const id of feedIds){
    const part=asset.getObjectByName('Jacket_'+id)
    if(!(part instanceof Mesh)||!(part.material instanceof MeshStandardMaterial))throw new Error('模型缺少馈线 '+id)
    part.material=part.material.clone()
    lines.set(id,part.material)
    const f=feeds[id]
    register(id,'PDU_'+racks[f.rack].code+'_'+f.side+'_Display')
    const cords=asset.getObjectByName('Cords_'+racks[f.rack].code+'_'+f.side)
    cords?.traverse(cord=>{
      if(cord instanceof Mesh&&cord.material instanceof MeshStandardMaterial&&cord.material.name==='Insulated cable graphite'){
        cord.material=cord.material.clone()
        cordJackets.set(id,cord.material)
      }
    })
    if(!cordJackets.has(id))throw new Error('模型缺少柜后电源线 '+id)
    const redraw=guide(id).map(geometry=>{
      const segment=new Mesh(geometry,signal)
      segment.visible=false
      scene.add(segment)
      return segment
    })
    broken.set(id,redraw)
  }
  for(const id of sourceIds)register(id,'Meter_'+sources[id].code)

  const controls=new OrbitControls(camera,canvas)
  controls.enablePan=false
  controls.minZoom=.71
  controls.maxZoom=2.59
  controls.minPolarAngle=.07
  controls.maxPolarAngle=1.55
  canvas.style.touchAction='pan-y'
  const leaders = new Map([...markers].map(([id,button])=>{
    const leader=document.createElement('span')
    leader.className='marker-line'
    leader.hidden=true
    leader.setAttribute('aria-hidden','true')
    button.before(leader)
    return [id,leader]
  }))
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  const q=new Vector3(), d=new Vector3(), side=new Vector3(), vertical=new Vector3()
  let width=1, height=1, tick=0, unavailable=false
  let view:View='room', focus:Focus=null, span=1
  let travel:{from:Vector3;target:Vector3;span:number;zoom:number;at:number}|undefined

  function request() {
    if(!unavailable&&!tick)tick=requestAnimationFrame(render)
  }

  function resize() {
    width=Math.max(1,host.clientWidth);height=Math.max(1,host.clientHeight)
    renderer.setPixelRatio(Math.min(devicePixelRatio,1.75,Math.sqrt(2_000_000/(width*height))))
    renderer.setSize(width,height,false)
    request()
  }

  function projection(pose:Frame,progress:number) {
    const basic=Math.max(pose.width,pose.height*width/height)
    let fitted=basic
    if(view!=='rear'){
      camera.updateMatrixWorld()
      side.setFromMatrixColumn(camera.matrixWorld,0)
      vertical.setFromMatrixColumn(camera.matrixWorld,1)
      const points=view==='plan'?feedPoints:surveyPoints
      for(const point of points){
        d.copy(point).sub(controls.target)
        fitted=Math.max(fitted,2*Math.abs(d.dot(side))*width/Math.max(width-52,width*.70),
          2*Math.abs(d.dot(vertical))*width/Math.max(height-83,height*.72))
      }
    }
    const frameSpan=travel ? travel.span+(fitted-travel.span)*progress : fitted
    span=frameSpan
    camera.left=-frameSpan/2;camera.right=frameSpan/2
    camera.top=frameSpan*height/(2*width);camera.bottom=-camera.top
    camera.updateProjectionMatrix()
  }

  function anchor(id:Marker) {
    if(id==='s1'||id==='s2'){
      const s=sources[id]
      q.set(s.x,view==='plan'?2.16:1.99,s.z+.36)
    }else if(id==='r1'||id==='r2'){
      q.set(racks[id].x,2.07,view==='plan' ? -.18 : .02)
    }else{
      const f=feeds[id]
      q.set(racks[f.rack].x+(f.side==='A'?-.326:.326),1.804,.474)
    }
  }

  function drawMarkers() {
    const occupied:{x:number;y:number;w:number;h:number}[]=[]
    for(const [id,button] of markers){
      const leader=leaders.get(id)!
      const isFeed=id in feeds
      const relevant=view==='rear' ? isFeed&&feeds[id as Feed].rack===foundRack(focus)&&camera.position.z>.50 : !isFeed
      if(travel||!relevant){button.hidden=leader.hidden=true;continue}
      anchor(id);q.project(camera)
      const x=(1+q.x)*width/2, y=(1-q.y)*height/2
      if(x<5||x>width-5||y<5||y>height-5){button.hidden=leader.hidden=true;continue}
      button.hidden=false
      const w=button.offsetWidth,h=button.offsetHeight
      const attempts=[[0,-26],[0,26],[-w*.6,-31],[w*.6,-31],[0,-59],[0,59],[-w-6,12],[w+6,12],[-w-17,39],[w+17,39]]
      const p=attempts.map(([dx,dy])=>({
        x:Math.max(w/2+4,Math.min(width-w/2-4,x+dx)),
        y:Math.max(39+h/2,Math.min(height-h/2-35,y+dy)),
      })).find(candidate=>occupied.every(item=>Math.abs(item.x-candidate.x)>=(item.w+w)/2+5||Math.abs(item.y-candidate.y)>=(item.h+h)/2+4))
      if(!p){button.hidden=leader.hidden=true;continue}
      button.style.left=p.x+'px';button.style.top=p.y+'px'
      const ex=Math.min(p.x+w/2,Math.max(p.x-w/2,x)),ey=Math.min(p.y+h/2,Math.max(p.y-h/2,y))
      const dx=ex-x,dy=ey-y,length=Math.hypot(dx,dy)
      leader.hidden=length<1
      leader.style.left=x+'px';leader.style.top=y+'px';leader.style.width=length+'px'
      leader.style.transform='rotate('+Math.atan2(dy,dx)+'rad)'
      occupied.push({...p,w,h})
    }
  }

  function render(now:number) {
    tick=0
    const pose=cameraFrame(view,focus)
    let progress=1
    if(travel){
      const step=Math.min(1,(now-travel.at)/400)
      progress=1-(1-step)**3
      camera.position.copy(travel.from).lerp(q.fromArray(pose.eye),progress)
      controls.target.copy(travel.target).lerp(q.fromArray(pose.center),progress)
      camera.zoom=travel.zoom+(1-travel.zoom)*progress
      controls.update()
      if(step===1)stop()
      else request()
    }
    projection(pose,progress)
    renderer.render(scene,camera)
    drawMarkers()
  }

  function stop() {
    travel=undefined
    host.dataset.camera='settled'
  }

  function setFrame(next:View,id:Focus,animate=true) {
    view=next;focus=id
    const pose=cameraFrame(view,focus)
    if(animate&&!reduced.matches){
      travel={from:camera.position.clone(),target:controls.target.clone(),span,zoom:camera.zoom,at:performance.now()}
      host.dataset.camera='moving'
    }else{
      stop()
      camera.position.fromArray(pose.eye)
      controls.target.fromArray(pose.center)
      camera.zoom=1
      controls.update()
    }
    request()
  }

  function magnify(multiplier:number) {
    stop()
    camera.zoom=Math.max(controls.minZoom,Math.min(controls.maxZoom,camera.zoom*multiplier))
    request()
  }

  function setState(state:ReturnType<typeof evaluate>,active:Focus) {
    for(const id of feedIds){
      const f=feeds[id]
      const on=state.powered[id]
      const chosen=active===null||active===id||active===f.rack||active===f.source
      const mat=lines.get(id)!
      mat.color.set(on&&chosen?tint[f.side]:'#30383a')
      mat.emissive.set(on&&chosen?tint[f.side]:'#000000')
      mat.emissiveIntensity=on&&chosen ? .035 : 0
      for(const segment of broken.get(id)!)segment.visible=!on&&chosen
      for(const part of lighting.get(id)!) part.material=on?led:darkLed
      const cord=cordJackets.get(id)!
      cord.color.set(view==='rear'&&active===id ? (on?tint[f.side]:'#a64c45') : '#343e42')
    }
    for(const id of sourceIds)
      for(const part of lighting.get(id)!)part.material=state.outage===id?darkLed:led
    request()
  }

  controls.addEventListener('change',request)
  controls.addEventListener('start',stop)
  canvas.addEventListener('keydown',event=>{
    if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key))return
    event.preventDefault()
    stop()
    d.copy(camera.position).sub(controls.target)
    if(event.key==='ArrowLeft'||event.key==='ArrowRight'){
      d.applyAxisAngle(up,event.key==='ArrowLeft'?-.13:.13)
    }else{
      const current=Math.atan2(Math.hypot(d.x,d.z),d.y)
      const angle=Math.max(.07,Math.min(1.55,current+(event.key==='ArrowUp'?-.075:.075)))
      d.setFromSphericalCoords(d.length(),angle,Math.atan2(d.x,d.z))
    }
    camera.position.copy(controls.target).add(d)
    controls.update()
    request()
  })
  canvas.addEventListener('webglcontextlost',event=>{
    event.preventDefault()
    unavailable=true
    cancelAnimationFrame(tick);tick=0
    for(const button of markers.values())button.hidden=true
    for(const leader of leaders.values())leader.hidden=true
    onStatus('unavailable')
  })
  canvas.addEventListener('webglcontextrestored',()=>{
    unavailable=false
    renderer.shadowMap.needsUpdate=true
    onStatus('ready')
    request()
  })
  new ResizeObserver(resize).observe(host)
  renderer.shadowMap.needsUpdate=true
  resize()
  setFrame('room',null,false)
  onStatus('ready')
  return {setFrame,setState,magnify}
}

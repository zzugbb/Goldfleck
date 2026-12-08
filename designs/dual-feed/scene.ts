import {
  ACESFilmicToneMapping, AmbientLight, Box3, BoxGeometry, DirectionalLight, Group, HemisphereLight, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, OrthographicCamera, PCFShadowMap, PlaneGeometry,
  PMREMGenerator, Raycaster, Scene, TubeGeometry, Vector2, Vector3, WebGLRenderer, type Object3D,
} from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { makeTube } from '../hybrid-room/routes.ts'
import {
  branchIds, branches, colors, rackIds, rackInputs, racks,
  type BranchId, type Focus, type Point, type RackId, type Trace, type View,
} from './data.ts'

export const modelUrl=new URL('./room.glb',import.meta.url).href
export type GraphicsState='loading'|'ready'|'recovering'|'unavailable'
export type SceneMarkers={ rack:Map<RackId,HTMLButtonElement>; branch:Map<BranchId,HTMLButtonElement> }

const poses={
  iso:{camera:new Vector3(12,13,22),target:new Vector3(0,1.30,-.21)},
  plan:{camera:new Vector3(0,24,.001),target:new Vector3(0,0,0)},
}

function bakeEnvironment(renderer:WebGLRenderer) {
  const generator=new PMREMGenerator(renderer)
  const room=new RoomEnvironment()
  try { return generator.fromScene(room,.029) }
  finally { room.dispose(); generator.dispose() }
}

function lights(scene:Scene) {
  const sun=new DirectionalLight('#fff0d2',2.10)
  sun.position.set(-5.4,12.6,8.6)
  sun.castShadow=true
  Object.assign(sun.shadow.camera,{left:-10,right:10,bottom:-9,top:9,far:33})
  sun.shadow.mapSize.set(2048,2048)
  sun.shadow.normalBias=.025
  sun.shadow.bias=-.00025
  sun.shadow.radius=3
  const rim=new DirectionalLight('#c9e8ee',1.55)
  rim.position.set(6.1,6.9,-7.2)
  scene.add(sun,rim,new AmbientLight('#dae0da',.25),new HemisphereLight('#e4f4ff','#797a66',1.25))
}

function traceGeometry(trace:Trace,failed:boolean) {
  const b=branches[trace.branch]
  const radius=trace.rack ? .036 : b.kind==='busway' ? .044 : .041
  const points:Point[]=trace.points.map(([x,y,z],i)=>[x,y+(i===0?(trace.rack ? .068 : 0):.048),z])
  // Move the indication above the busway enclosure so the rail remains visible underneath.
  if(!trace.rack&&b.kind==='busway')
    for(let i=1;i<points.length;i++)points[i]=[points[i][0],points[i][1]+.04,points[i][2]]
  const {curve,geometry}=makeTube(points,radius,.13)
  if(!failed)return geometry
  geometry.dispose()
  const length=curve.getLength()
  const count=Math.max(18,Math.ceil(length/.037))
  const broken=new TubeGeometry(curve,count,radius,8,false)
  const full=broken.index!.array
  const index:number[]=[]
  for(let i=0;i<count;i++){
    if(((i+.5)*length/count)%.255>.147)continue
    for(let j=i*48;j<(i+1)*48;j++)index.push(full[j])
  }
  broken.setIndex(index)
  return broken
}

export async function createScene(
  stage:HTMLElement,
  markers:SceneMarkers,
  select:(focus:Focus)=>void,
  setStatus:(state:GraphicsState)=>void,
) {
  const scene=new Scene()
  const renderer=new WebGLRenderer({antialias:true,powerPreference:'high-performance'})
  const canvas=renderer.domElement
  canvas.setAttribute('aria-hidden','true')
  stage.prepend(canvas)
  renderer.setPixelRatio(Math.min(devicePixelRatio,2))
  renderer.setClearColor('#294346')
  renderer.toneMapping=ACESFilmicToneMapping
  renderer.toneMappingExposure=.96
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=PCFShadowMap
  renderer.shadowMap.autoUpdate=false
  let environment:ReturnType<typeof bakeEnvironment>|null=null
  let asset:Object3D
  let feedDisplays:{branch:BranchId;group:Object3D}[]
  try {
    environment=bakeEnvironment(renderer)
    asset=(await new GLTFLoader().loadAsync(modelUrl)).scene
    for(const name of [...rackIds.map(id=>'Rack_'+racks[id].code),...branchIds.map(id=>'Circuit_'+branches[id].code)])
      if(!asset.getObjectByName(name))throw new Error('模型缺少节点 '+name)
    feedDisplays=rackIds.flatMap(id=>rackInputs(id).map(branch=>{
      const label='PDU_'+racks[id].code+'_'+branches[branch].board.toUpperCase()+'_Display'
      const group=asset.getObjectByName(label)
      if(!group?.children.length)throw new Error('模型缺少 PDU 显示件 '+label)
      return {branch,group}
    }))
  } catch(error) {
    environment?.dispose()
    renderer.dispose()
    canvas.remove()
    throw error
  }
  scene.environment=environment.texture
  scene.environmentIntensity=.64
  lights(scene)
  scene.add(asset)
  const ground=new Mesh(new PlaneGeometry(285,285),new MeshStandardMaterial({color:'#315052',roughness:.91}))
  ground.position.y=-.271
  ground.rotation.x=-Math.PI/2
  ground.receiveShadow=true
  scene.add(ground)
  asset.traverse(object=>{
    if(object instanceof Mesh){
      object.castShadow=object.parent?.name!=='Floor'
      object.receiveShadow=true
    }
  })
  const overlays=new Group()
  const outline=new Group()
  const accent=new MeshBasicMaterial({color:'#f5d499'})
  for(const sideX of [-1,1])for(const sideZ of [-1,1]){
    const across=new Mesh(new BoxGeometry(.17,.004,.026),accent)
    const along=new Mesh(new BoxGeometry(.026,.004,.17),accent)
    across.position.set(sideX*.401,.008,sideZ*.61)
    along.position.set(sideX*.475,.008,sideZ*.539)
    outline.add(across,along)
  }
  outline.visible=false
  scene.add(overlays,outline)
  const materials={
    a:new MeshBasicMaterial({color:colors.a,toneMapped:false}),
    b:new MeshBasicMaterial({color:colors.b,toneMapped:false}),
    failed:new MeshBasicMaterial({color:colors.outage,toneMapped:false}),
  }
  const meterOn=new MeshStandardMaterial({color:'#84ab94',emissive:'#355849',emissiveIntensity:.30,roughness:.48})
  const meterOff=new MeshStandardMaterial({color:'#273c41',roughness:.49})
  const camera=new OrthographicCamera(-1,1,1,-1,.05,280)
  const controls=new OrbitControls(camera,canvas)
  controls.enableZoom=false
  controls.enablePan=false
  controls.rotateSpeed=.62
  controls.minPolarAngle=.56
  controls.maxPolarAngle=Math.PI*.405
  controls.minAzimuthAngle=-.30
  controls.maxAzimuthAngle=1.07
  asset.updateMatrixWorld(true)
  const corners:Vector3[]=[]
  const parts=asset.getObjectByName('Dual_Feed_Sample')?.children??asset.children
  for(const part of parts){
    const bounds=new Box3().setFromObject(part)
    for(const x of [bounds.min.x,bounds.max.x])for(const y of [bounds.min.y,bounds.max.y])for(const z of [bounds.min.z,bounds.max.z])
      corners.push(new Vector3(x,y,z))
  }
  const ray=new Raycaster()
  const location=new Vector2()
  const projected=new Vector3()
  let frame=0, width=1, height=1, zoom=1
  let view:View='iso'
  let focus:Focus|null=null
  let ready=true
  let pointer:{id:number;x:number;y:number}|null=null
  const labelAnchors={a01:-3.22,a02:-1.88,b01:-.43}
  const captions=[...stage.querySelectorAll('.stage-caption,.legend')]

  function rearRack() {
    return view==='rear'&&focus?.kind==='rack'?racks[focus.id]:null
  }

  function fit() {
    const ratio=width/height
    const orientation=camera.quaternion.clone().invert()
    const r=rearRack()
    let field=0
    if(r)field=Math.max((r.height+.32)/2,(r.width+.25)/(2*ratio))
    else {
      const target=poses[view==='plan'?'plan':'iso'].target
      for(const corner of corners){
        projected.copy(corner).sub(target).applyQuaternion(orientation)
        field=Math.max(field,Math.abs(projected.x)/ratio,Math.abs(projected.y))
      }
      field*=width<550?1.11:1.12
    }
    camera.left=-field*ratio
    camera.right=field*ratio
    camera.top=field
    camera.bottom=-field
    camera.zoom=zoom
    stage.dataset.zoomed=String(zoom>1)
    camera.updateProjectionMatrix()
  }

  function placeMarkers() {
    const items=[
      ...rackIds.map(id=>({element:markers.rack.get(id)!,position:[racks[id].x,racks[id].height+(view==='rear'?.05:.15),racks[id].z+.15] as Point,id})),
      ...branchIds.map(id=>({element:markers.branch.get(id)!,position:[labelAnchors[id],branches[id].y+.11,branches[id].z] as Point,id})),
    ].sort((a,b)=>Number(b.id===focus?.id)-Number(a.id===focus?.id))
    const visible:{x:number;y:number;halfWidth:number}[]=[]
    const stageBox=stage.getBoundingClientRect()
    const occupied=captions.map(node=>node.getBoundingClientRect())
    for(const {element,position,id} of items){
      if(view==='rear'&&id!==focus?.id){
        element.hidden=true
        continue
      }
      projected.fromArray(position).project(camera)
      const x=(projected.x*.5+.5)*width, y=(.5-projected.y*.5)*height
      const halfWidth=id.length>3?18:width<=550?15:17
      const shift=[0,-17,17,-29,29,-42,42,-53,53].find(value=>{
        const cy=y+value
        return x>=halfWidth+3&&x<=width-halfWidth-3&&y>=10&&y<=height-9&&cy>=16&&cy<=height-18&&
          !visible.some(other=>Math.abs(other.x-x)<other.halfWidth+halfWidth+3&&Math.abs(other.y-cy)<25)&&
          !occupied.some(rect=>x+halfWidth+3>rect.left-stageBox.left&&x-halfWidth-3<rect.right-stageBox.left&&
            cy+13>rect.top-stageBox.top&&cy-13<rect.bottom-stageBox.top)
      })
      element.hidden=shift===undefined
      if(shift===undefined)continue
      element.style.left=x+'px'
      element.style.top=y+shift+'px'
      element.style.setProperty('--lead',Math.max(5,Math.abs(shift)-9)+'px')
      element.dataset.leader=shift>0?'above':'below'
      visible.push({x,y:y+shift,halfWidth})
    }
  }

  function paint() {
    frame=0
    if(!ready)return
    camera.updateMatrixWorld()
    placeMarkers()
    renderer.render(scene,camera)
  }

  function invalidate() {
    if(!frame)frame=requestAnimationFrame(paint)
  }

  function center() {
    const r=rearRack()
    const next=poses[view==='plan'?'plan':'iso'].target.clone()
    if(r)next.set(r.x,r.height*.53,r.z)
    else if(focus?.kind==='rack'&&zoom>1){
      const selected=racks[focus.id]
      next.lerp(new Vector3(selected.x,1.48,selected.z),Math.min(1,(zoom-1)*2.0))
    }
    camera.position.add(next.clone().sub(controls.target))
    controls.target.copy(next)
    controls.update()
  }

  function setView(next:View,reset=false) {
    if(next===view&&!reset)return
    if(next==='rear'&&focus?.kind!=='rack')return
    view=next
    zoom=1
    const r=rearRack()
    if(r){
      camera.position.set(r.x,r.height*.53+.22,r.z+12)
      controls.target.set(r.x,r.height*.53,r.z)
    }else{
      const pose=poses[view==='plan'?'plan':'iso']
      camera.position.copy(pose.camera)
      if(view==='iso')camera.position.sub(pose.target).multiplyScalar(1.75).add(pose.target)
      controls.target.copy(pose.target)
    }
    controls.enableRotate=view==='iso'
    controls.minPolarAngle=view==='iso'?.56:0
    controls.maxPolarAngle=view==='rear'?Math.PI*.499:Math.PI*.405
    controls.update()
    fit()
    invalidate()
  }

  function maxZoom() {
    return view==='rear'?2.10:focus?.kind==='rack'?4.2:2.3
  }

  function update(failed:BranchId|null,selected:Focus|null,runs:Trace[]) {
    if(zoom>2.3&&selected?.kind!=='rack')zoom=1
    focus=selected
    zoom=Math.min(zoom,maxZoom())
    center()
    fit()
    for(const {branch,group} of feedDisplays){
      group.traverse(object=>{
        if(object instanceof Mesh)object.material=branch===failed?meterOff:meterOn
      })
    }
    outline.visible=selected?.kind==='rack'
    if(selected?.kind==='rack'){
      const r=racks[selected.id]
      outline.position.set(r.x,0,r.z)
    }
    for(const child of [...overlays.children]){
      if(child instanceof Mesh)child.geometry.dispose()
      overlays.remove(child)
    }
    for(const trace of runs){
      const fault=trace.branch===failed
      const material=fault?materials.failed:materials[branches[trace.branch].board]
      overlays.add(new Mesh(traceGeometry(trace,fault),material))
    }
    invalidate()
  }

  controls.addEventListener('change',()=>{fit();invalidate()})
  canvas.addEventListener('pointerdown',event=>{
    if(event.isPrimary&&event.button===0)pointer={id:event.pointerId,x:event.clientX,y:event.clientY}
  })
  canvas.addEventListener('pointermove',event=>{
    if(pointer?.id===event.pointerId&&Math.hypot(pointer.x-event.clientX,pointer.y-event.clientY)>6)
      pointer=null
  })
  canvas.addEventListener('pointercancel',event=>{if(pointer?.id===event.pointerId)pointer=null})
  canvas.addEventListener('pointerup',event=>{
    if(!ready||pointer?.id!==event.pointerId||event.button!==0)return
    pointer=null
    const rect=canvas.getBoundingClientRect()
    location.set((event.clientX-rect.left)/rect.width*2-1,1-(event.clientY-rect.top)/rect.height*2)
    ray.setFromCamera(location,camera)
    const nearest=ray.intersectObject(asset,true)[0]
    for(let node:Object3D|null=nearest?.object??null;node;node=node.parent){
      const rack=rackIds.find(id=>node!.name==='Rack_'+racks[id].code)
      if(rack){select({kind:'rack',id:rack});return}
      const branch=branchIds.find(id=>node!.name==='Circuit_'+branches[id].code)
      if(branch){select({kind:'branch',id:branch});return}
    }
  })
  canvas.addEventListener('webglcontextlost',()=>{
    ready=false
    pointer=null
    setStatus('recovering')
  })
  canvas.addEventListener('webglcontextrestored',()=>{
    try {
      const restored=bakeEnvironment(renderer)
      environment?.dispose()
      environment=restored
      scene.environment=restored.texture
      renderer.shadowMap.needsUpdate=true
      ready=true
      setStatus('ready')
      invalidate()
    } catch {
      setStatus('unavailable')
    }
  })

  function resize() {
    width=Math.max(1,stage.clientWidth)
    height=Math.max(1,stage.clientHeight)
    renderer.setSize(width,height,false)
    fit()
    invalidate()
  }
  new ResizeObserver(resize).observe(stage)
  resize()
  renderer.shadowMap.needsUpdate=true
  setView('iso',true)
  return {
    setView,update,
    zoomBy(amount:number){
      zoom=Math.min(maxZoom(),Math.max(1,zoom*amount))
      center()
      fit()
      invalidate()
    },
  }
}

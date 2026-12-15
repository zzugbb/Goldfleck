import { modelProgress, offerRetry } from '../../src/model-loading'
import {
  ACESFilmicToneMapping, AmbientLight, Box3, BoxGeometry, Color, ConeGeometry, DirectionalLight, Group,
  HemisphereLight, Mesh, MeshBasicMaterial, MeshStandardMaterial, OrthographicCamera,
  PCFShadowMap, PlaneGeometry, PMREMGenerator, Raycaster, Scene, Vector2, Vector3, WebGLRenderer,
  type Object3D, type Quaternion,
} from 'three'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import {
  cabinetPort, canInspectCabinet, coilPort, deviceIds, devices, liquidRacks, roofPort, room, showsTrace, traces,
  type Device, type Layer, type Line, type CabinetSide, type View,
} from './data.ts'
import { routeGeometry } from './routes.ts'

export const assetUrl=new URL('./room.glb',import.meta.url).href
const inspectionUrls={
  fittings:new URL('../cdu-loop/rack-inspection.glb',import.meta.url).href,
  front:new URL('./rack-wiring-inspection.glb',import.meta.url).href,
}
type Inspection=keyof typeof inspectionUrls

const layerModels:Partial<Record<Layer,string>>={
  liquid:'Liquid_piping', air:'Supply_duct', cables:'Cable_trays_and_drops',
}
const views={
  iso:{position:new Vector3(8.3,9.6,12.8), target:new Vector3(0,1.0,-.14)},
  plan:{position:new Vector3(0,21,.001), target:new Vector3(0,.8,0)},
}

function deviceOutline() {
  const mark=new Group()
  const material=new MeshBasicMaterial({color:'#e8b968'})
  for(const x of [-1,1])for(const z of [-1,1]){
    const a=new Mesh(new BoxGeometry(.25,.009,.031),material)
    const b=new Mesh(new BoxGeometry(.031,.009,.25),material)
    a.position.set(x*.375,.013,z*.5)
    b.position.set(x*.485,.013,z*.39)
    mark.add(a,b)
  }
  mark.visible=false
  return mark
}

type GraphicsStatus = 'recovering'|'ready'|'unavailable'

function bakeEnvironment(renderer:WebGLRenderer) {
  const generator=new PMREMGenerator(renderer)
  const room=new RoomEnvironment()
  try {
    return generator.fromScene(room,.03)
  } finally {
    room.dispose()
    generator.dispose()
  }
}

function lighting(scene:Scene) {
  scene.environmentIntensity=.61
  scene.add(new HemisphereLight('#e6f1ff','#7d7864',1.36),new AmbientLight('#aab7b7',.24))
  const key=new DirectionalLight('#fff3d9',2.65)
  key.position.set(-4.4,15.3,6.2)
  key.castShadow=true
  key.shadow.camera.left=-10
  key.shadow.camera.right=10
  key.shadow.camera.top=10
  key.shadow.camera.bottom=-10
  key.shadow.mapSize.set(2048,2048)
  key.shadow.normalBias=.024
  key.shadow.bias=-.00011
  key.shadow.radius=3
  const fill=new DirectionalLight('#d5eafa',1.48)
  fill.position.set(6,5,-8)
  scene.add(key,fill)
}

function routes() {
  const result=new Group()
  const closeupMaterials:MeshStandardMaterial[]=[]
  for(const line of traces){
    const air=line.system==='air'
    const arrowMaterial=new MeshBasicMaterial({color:line.color})
    const material=air?arrowMaterial:new MeshStandardMaterial({color:line.color,metalness:.47,roughness:.43})
    if(material instanceof MeshStandardMaterial && (line.system==='liquid'||line.owners.length===1)){
      material.transparent=true
      material.depthWrite=false
      closeupMaterials.push(material)
    }
    const node=new Group()
    node.userData={line}
    const {curve,geometry}=routeGeometry(line)
    const mesh=new Mesh(geometry,material)
    mesh.renderOrder=2
    node.add(mesh)
    const length=curve.getLength()
    if(line.system!=='cables' && length>.70){
      const steps=air && length>3 ? Math.max(2,Math.round(length/2.3)) : 1
      for(let index=0;index<steps;index++){
        const t=(index+1)/(steps+1)
        const arrow=new Mesh(new ConeGeometry(air?.075:.057,air?.22:.18,12),arrowMaterial)
        arrow.position.copy(curve.getPointAt(t))
        arrow.quaternion.setFromUnitVectors(new Vector3(0,1,0),curve.getTangentAt(t))
        arrow.renderOrder=3
        node.add(arrow)
      }
    }
    node.visible=false
    result.add(node)
  }
  return { overlay:result,closeupMaterials }
}

export async function createRoomScene(
  host:HTMLElement,
  markers:ReadonlyMap<Device,HTMLButtonElement>,
  select:(id:Device)=>void,
  setGraphicsStatus:(status:GraphicsStatus)=>void,
) {
  const scene=new Scene()
  const renderer=new WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'})
  renderer.setPixelRatio(Math.min(2,window.devicePixelRatio))
  renderer.setClearColor(new Color('#a5b7b8'))
  renderer.toneMapping=ACESFilmicToneMapping
  renderer.toneMappingExposure=.92
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=PCFShadowMap
  renderer.shadowMap.autoUpdate=false
  renderer.domElement.setAttribute('aria-hidden','true')
  host.prepend(renderer.domElement)
  let environment:ReturnType<typeof bakeEnvironment>
  try {
    environment=bakeEnvironment(renderer)
  } catch(error) {
    renderer.domElement.remove()
    renderer.dispose()
    throw error
  }

  scene.environment=environment.texture
  lighting(scene)

  const floor=new Mesh(new PlaneGeometry(400,400),new MeshStandardMaterial({color:'#7e9c9d',roughness:1}))
  floor.rotation.x=-Math.PI/2
  floor.position.y=-.309
  floor.receiveShadow=true
  scene.add(floor)

  const camera=new OrthographicCamera(-1,1,1,-1,.05,300)
  const controls=new OrbitControls(camera,renderer.domElement)
  controls.enablePan=false
  controls.enableZoom=false
  controls.maxPolarAngle=Math.PI*.45
  controls.minPolarAngle=.55
  controls.minAzimuthAngle=-Math.PI*.12
  controls.maxAzimuthAngle=Math.PI*.47
  controls.rotateSpeed=.67
  const highlight=deviceOutline()
  const { overlay,closeupMaterials }=routes()
  scene.add(highlight,overlay)
  const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  let asset:Object3D
  try {
    asset=(await loader.loadAsync(assetUrl,modelProgress(host.querySelector<HTMLElement>('#room-notice')!))).scene
  } catch(error) {
    controls.dispose()
    environment.dispose()
    renderer.domElement.remove()
    renderer.dispose()
    throw error
  }
  scene.add(asset)
  const assetBounds=new Box3().setFromObject(asset)
  const referenceBounds=new Box3(
    new Vector3(-room.width/2,-.30,-room.depth/2),
    new Vector3(room.width/2,3.67,5.18),
  )
  const referenceCamera=new OrthographicCamera()
  const frustumPoint=new Vector3()
  const models=new Map(deviceIds.map(id=>[id,asset.getObjectByName('Device_'+id)] as const))
  if([...models.values()].some(model=>!model)){
    controls.dispose()
    environment.dispose()
    renderer.domElement.remove()
    renderer.dispose()
    throw new Error('缺少机房设备节点')
  }
  const objects=[...models.entries()].flatMap(([id,model])=>model?[{id,model}]:[])
  asset.traverse(object=>{
    if(object instanceof Mesh){
      object.castShadow=!['Floor_and_aisles'].includes(object.parent?.name??'')
      object.receiveShadow=true
    }
  })

  const ray=new Raycaster()
  const pointer=new Vector2()
  const projected=new Vector3()
  let view:View='iso'
  let activeLayer:Layer='room'
  let selection:Device|null=null
  let cabinetSide:CabinetSide|null=null
  let zoom=1
  let frame=0
  let graphicsReady=true
  let dragStart:Vector2|null=null
  let width=1,height=1
  let activeInspection:Object3D|undefined
  let overview:Object3D|undefined
  const detailNotice=host.querySelector<HTMLElement>('#cabinet-detail-status')!
  const inspections=new Map<Inspection,Object3D>()
  const inspectionRequests=new Map<Inspection,Promise<void>>()
  const unavailableInspections=new Set<Inspection>()
  const inspectionCovers:Object3D[]=[]

  function maxZoom() {
    return view==='iso'&&selection ? 5.5 : 2.2
  }

  function syncInspection() {
    const rack=view==='iso'&&(zoom>=2.2||cabinetSide)&&selection&&devices[selection].kind==='rack'
      ? models.get(selection) : undefined
    const nextOverview=rack?.getObjectByName('CAD_'+selection)
    const mode=cabinetSide==='front'?'front':'fittings'
    const inspection=nextOverview?inspections.get(mode):undefined
    if(nextOverview&&!inspection&&!inspectionRequests.has(mode)){
      const progress=modelProgress(detailNotice)
      const request=loader.loadAsync(inspectionUrls[mode],event=>{
        if(cabinetSide && (cabinetSide==='front'?'front':'fittings')===mode)progress(event)
      }).then(({scene})=>{
        inspections.set(mode,scene)
        scene.traverse(object=>{
          if(object instanceof Mesh)object.castShadow=object.receiveShadow=true
          if(mode==='fittings'&&/CASTREARSUPPORT|ICARTRIDGE_CVR/.test(object.name))inspectionCovers.push(object)
        })
        syncInspection()
      }).catch(()=>{
        unavailableInspections.add(mode)
        syncInspection()
      })
      inspectionRequests.set(mode,request)
    }
    const loading=!!(cabinetSide&&nextOverview&&!inspection)
    const status=loading?(unavailableInspections.has(mode)?'fallback':'loading'):cabinetSide?'ready':''
    host.dataset.cabinetDetail=status
    detailNotice.hidden=!loading
    if(loading && status==='fallback'){
      detailNotice.textContent='当前显示概览精度'
      offerRetry(detailNotice,()=>{
        unavailableInspections.delete(mode)
        inspectionRequests.delete(mode)
        detailNotice.textContent='正在载入端口细节…'
        syncInspection()
      })
    }else if(loading && detailNotice.dataset.mode!==mode){
      detailNotice.textContent='正在载入端口细节…'
    }
    detailNotice.dataset.mode=mode
    for(const cover of inspectionCovers)cover.visible=cabinetSide!=='rear'
    if(nextOverview===overview&&inspection===activeInspection)return
    if(overview)overview.visible=true
    overview=nextOverview
    activeInspection?.removeFromParent()
    activeInspection=inspection
    if(rack&&overview&&inspection){
      overview.visible=false
      rack.add(inspection)
    }
    renderer.shadowMap.needsUpdate=true
    invalidate()
  }

  function paint() {
    frame=0
    if(!graphicsReady)return
    camera.updateMatrixWorld()
    const known: {x:number;y:number;halfWidth:number}[]=[]
    const priority=(id:Device)=>selection===id?0:markers.get(id)===document.activeElement?1:2
    const hits=[...objects].sort((a,b)=>priority(a.id)-priority(b.id))
    const top=host.querySelector('.stage-heading')?.getBoundingClientRect()
    const key=host.querySelector<HTMLElement>('.scene-key')
    const bottom=key?.hidden?null:key?.getBoundingClientRect()
    const area=host.getBoundingClientRect()
    const hasTextAt=(x:number,y:number,halfWidth:number)=>{
      const collides=(rect:DOMRect|null|undefined)=>rect && x+halfWidth>rect.left-area.left-4 &&
        x-halfWidth<rect.right-area.left+4 && y+12>rect.top-area.top-3 && y-12<rect.bottom-area.top+3
      return collides(top)||collides(bottom)
    }
    for(const {id} of hits){
      const marker=markers.get(id)
      if(!marker)continue
      if(cabinetSide){
        marker.hidden=true
        continue
      }
      const device=devices[id]
      const markerY=view==='plan' ? device.height+.21 : device.height+(id==='acu'?.09:.23)
      projected.set(device.x,markerY,device.z+.14*device.front).project(camera)
      const x=(projected.x*.5+.5)*width
      const y=(-projected.y*.5+.5)*height
      const halfWidth=marker.textContent.length>2?(width<=340?15:18):(width<=550?13:15)
      // Slide crowded badges along their vertical leaders before dropping any labels.
      const fixedX=x>halfWidth+3&&x<width-halfWidth-3
      const anchored=y>=13&&y<=height-13
      const offset=fixedX&&anchored?[0,-12,12,-22,22,-32,32,-42,42].find(shift=>{
        const candidate=y+shift
        return candidate>=13&&candidate<=height-13 && !hasTextAt(x,candidate,halfWidth) &&
          !known.some(point=>Math.abs(point.x-x)<point.halfWidth+halfWidth+2 && Math.abs(point.y-candidate)<25)
      }):undefined
      marker.hidden=offset===undefined
      if (offset!==undefined) {
        marker.style.left=x+'px'
        marker.style.top=y+offset+'px'
        marker.style.setProperty('--leader-size',Math.max(4,Math.abs(offset)-8)+'px')
        marker.dataset.leader=offset>0?'above':'below'
        known.push({x,y:y+offset,halfWidth})
      }
    }
    renderer.render(scene,camera)
  }

  function invalidate() {
    if(!frame)frame=requestAnimationFrame(paint)
  }

  function projectedSize(bounds:Box3, rotation:Quaternion, aspect:number, plan=false) {
    const yValues=plan?[0]:[bounds.min.y,bounds.max.y]
    const target=views[view].target
    let extentX=0,extentY=0
    for(const x of [bounds.min.x,bounds.max.x])for(const y of yValues)for(const z of [bounds.min.z,bounds.max.z]){
      frustumPoint.set(x,y,z).sub(target).applyQuaternion(rotation)
      extentX=Math.max(extentX,Math.abs(frustumPoint.x))
      extentY=Math.max(extentY,Math.abs(frustumPoint.y))
    }
    return Math.max(extentY,extentX/aspect)
  }

  function fit() {
    const aspect=width/height
    if(cabinetSide){
      const compute=selection&&devices[selection].kind==='rack'
      const closeHeight=compute?(cabinetSide==='rear'?1.14:.485):.43
      const height=Math.max(closeHeight,.45/aspect)
      camera.left=-height*aspect
      camera.right=height*aspect
      camera.bottom=-height
      camera.top=height
      camera.zoom=zoom
      for(const material of closeupMaterials)material.opacity=.27
      camera.updateProjectionMatrix()
      return
    }
    const pose=views[view]
    referenceCamera.position.copy(pose.position)
    referenceCamera.lookAt(pose.target)
    const plan=view==='plan'
    const margin=width<=550?1.069:1.085
    const reference=projectedSize(referenceBounds,referenceCamera.quaternion.clone().invert(),aspect,plan)*margin
    const current=projectedSize(assetBounds,camera.quaternion.clone().invert(),aspect,plan)*1.035
    const extent=Math.max(reference,current)
    camera.left=-extent*aspect
    camera.right=extent*aspect
    camera.bottom=-extent
    camera.top=extent
    camera.zoom=zoom
    const opacity=1-.68*Math.min(1,Math.max(0,(zoom-2.2)/1.45))
    for(const material of closeupMaterials)material.opacity=opacity
    host.classList.toggle('is-zoomed',zoom>1)
    camera.updateProjectionMatrix()
  }

  function setView(next:View) {
    cabinetSide=null
    view=next
    zoom=1
    const pose=views[next]
    camera.position.copy(pose.position)
    // Keep the orthographic near plane above the studio floor even at low pitch.
    if(next==='iso')camera.position.sub(pose.target).multiplyScalar(3.15).add(pose.target)
    controls.target.copy(pose.target)
    controls.enableRotate=next==='iso'
    controls.enabled=true
    controls.minPolarAngle=next==='iso'?.55:0
    controls.update()
    fit()
    syncInspection()
    invalidate()
  }

  function setCabinetSide(side:CabinetSide|null) {
    if(!side){
      setView(view)
      return
    }
    if(!selection||!canInspectCabinet(selection,activeLayer))return
    cabinetSide=side
    zoom=1
    const d=devices[selection]
    const direction=d.front*(side==='front'?1:-1)
    controls.enabled=false
    const focusY=d.kind==='rack'?(side==='rear'?1.43:2.052):1.68
    controls.target.set(d.x,focusY,d.z+direction*.24)
    camera.position.copy(controls.target).add(new Vector3(.085,.105,direction*.92))
    camera.lookAt(controls.target)
    host.classList.remove('is-zoomed')
    fit()
    syncInspection()
    invalidate()
  }

  function centerView() {
    const target=views[view].target.clone()
    if(selection&&zoom>1){
      const d=devices[selection]
      const equipmentCenter=new Vector3(d.x,d.height*.62,d.z)
      if(view==='iso'&&activeLayer==='liquid'&&zoom>2){
        const rack=liquidRacks.find(id=>id===selection)
        const ports=selection==='cdu'
          ? [roofPort('cabinet',0),roofPort('cabinet',1),roofPort('facility',0),roofPort('facility',1)]
          : selection==='acu' ? [coilPort(0),coilPort(1)]
          : rack ? [cabinetPort(rack,0),cabinetPort(rack,1)] : []
        if(ports.length){
          const connectionCenter=new Vector3()
          for(const port of ports)connectionCenter.add(new Vector3(...port))
          connectionCenter.divideScalar(ports.length)
          connectionCenter.y+=.12
          equipmentCenter.lerp(connectionCenter,Math.min(1,(zoom-2)/2.4))
        }
      }
      target.lerp(equipmentCenter,Math.min(1,(zoom-1)*2.4))
    }
    camera.position.add(target.clone().sub(controls.target))
    controls.target.copy(target)
    controls.update()
  }

  function update(layer:Layer,id:Device|null) {
    const moved=selection!==id
    const changed=selection!==id||activeLayer!==layer
    selection=id
    activeLayer=layer
    if(cabinetSide&&(moved||!canInspectCabinet(id,layer))){
      setCabinetSide(canInspectCabinet(id,layer)?cabinetSide:null)
    }else if(!cabinetSide&&changed&&zoom>1){
      zoom=Math.min(zoom,maxZoom())
      centerView()
    }
    syncInspection()
    for(const [key,name] of Object.entries(layerModels)){
      const object=asset.getObjectByName(name)
      if(object)object.visible=layer==='room'||layer===key
    }
    for(const node of overlay.children){
      node.visible=showsTrace(node.userData.line as Line,layer,id)
    }
    highlight.visible=!!id
    if(id){
      const d=devices[id]
      highlight.scale.set((d.width+.15)/1.0,1,(d.depth+.15)/1.04)
      highlight.position.set(d.x,0,d.z)
    }
    renderer.shadowMap.needsUpdate=true
    invalidate()
  }

  function resize() {
    width=Math.max(1,host.clientWidth)
    height=Math.max(1,host.clientHeight)
    renderer.setSize(width,height,false)
    fit()
    invalidate()
  }

  function bufferReady() {
    renderer.shadowMap.needsUpdate=true
    resize()
    setView('iso')
  }
  controls.addEventListener('change',()=>{
    fit()
    invalidate()
  })
  renderer.domElement.addEventListener('pointerdown',event=>{dragStart=new Vector2(event.clientX,event.clientY)})
  renderer.domElement.addEventListener('pointercancel',()=>{dragStart=null})
  renderer.domElement.addEventListener('pointerup',event=>{
    const start=dragStart
    dragStart=null
    if(!start||start.distanceTo(new Vector2(event.clientX,event.clientY))>5)return
    const area=renderer.domElement.getBoundingClientRect()
    pointer.set((event.clientX-area.left)/area.width*2-1, -(event.clientY-area.top)/area.height*2+1)
    ray.setFromCamera(pointer,camera)
    const nearest=ray.intersectObject(asset,true).find(hit=>{
      for(let object:Object3D|null=hit.object;object;object=object.parent)
        if(!object.visible)return false
      return true
    })
    if(!nearest)return
    for(let object:Object3D|null=nearest.object;object;object=object.parent){
      const entry=objects.find(device=>device.model===object)
      if(entry){
        select(entry.id)
        return
      }
    }
  })
  renderer.domElement.addEventListener('webglcontextlost',()=>{
    graphicsReady=false
    setGraphicsStatus('recovering')
  })
  renderer.domElement.addEventListener('webglcontextrestored',()=>{
    try {
      const restored=bakeEnvironment(renderer)
      environment.dispose()
      environment=restored
      scene.environment=environment.texture
      renderer.shadowMap.needsUpdate=true
      graphicsReady=true
      setGraphicsStatus('ready')
      invalidate()
    } catch(error) {
      console.error(error)
      setGraphicsStatus('unavailable')
    }
  })
  const observer=new ResizeObserver(resize)
  observer.observe(host)
  bufferReady()
  return {
    setView,
    setCabinetSide,
    update,
    zoomBy(amount:number){
      if(cabinetSide){
        zoom=Math.max(.8,Math.min(2.5,zoom*amount))
        fit()
        invalidate()
        return
      }
      zoom=Math.max(1,Math.min(maxZoom(),zoom*amount))
      centerView()
      fit()
      syncInspection()
      invalidate()
    },
  }
}

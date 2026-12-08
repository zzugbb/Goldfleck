import {
  ACESFilmicToneMapping, DirectionalLight, HemisphereLight, Mesh, OrthographicCamera, PCFSoftShadowMap, PMREMGenerator,
  Raycaster, Scene, Spherical, Vector2, Vector3, WebGLRenderer, type Object3D, type WebGLRenderTarget,
} from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { components, initialState, levels, readings, showFlowMarks, type Component, type Point, type Reading, type Selection, type State } from './data'
import { createModel, focusPoints } from './model'

const views = {
  overview: { target:[0,1.15,0], eye:[.68,.31,1], width:1.95, height:2.63 },
  bay: { target:[.38,.67,.330], eye:[1,.36,.48], width:1.46, height:1.50 },
  port: { target:[.49,.925,.56], eye:[.30,.24,1], width:.34, height:.34 },
  p5: { target:[.441,.906,.325], eye:[1,.30,.26], width:.43, height:.39 },
  tank: { target:[.425,.442,.215], eye:[1,.22,.68], width:.53, height:.61 },
  level: { target:[.475,.427,.251], eye:[1,.14,.51], width:.49, height:.51 },
  p4: { target:[.44,.906,.084], eye:[1,.32,.62], width:.43, height:.39 },
  outlet: { target:[.385,.90,-.243], eye:[1,.23,.45], width:.43, height:.45 },
} as const

const directions = { ArrowLeft:[-.13,0],ArrowRight:[.13,0],ArrowUp:[0,-.10],ArrowDown:[0,.10] }

export function mountScene(host:HTMLElement, onPick:(value:Selection)=>void, onLoss:()=>void) {
  const label=host.querySelector<HTMLElement>('#model-label')!, line=host.querySelector<HTMLElement>('#model-leader')!
  let renderer:WebGLRenderer
  try { renderer=new WebGLRenderer({ alpha:true,antialias:true }) }
  catch { host.dataset.renderState='failed';return }
  renderer.toneMapping=ACESFilmicToneMapping
  renderer.toneMappingExposure=.97
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=PCFSoftShadowMap
  renderer.shadowMap.autoUpdate=false

  const scene=new Scene(), model=createModel()
  scene.add(model.root)
  function applyShadows(root:Object3D) {
    root.traverse(object=>{
      if(!(object instanceof Mesh))return
      object.receiveShadow=true
      object.castShadow=object.name!=='Workshop floor'
    })
  }
  applyShadows(model.root)
  for(const flow of Object.values(model.flow))flow.traverse(object=>{object.castShadow=false;object.receiveShadow=false})
  const key=new DirectionalLight('#fff2e3',2.4)
  key.position.set(2.1,3.2,3.4);key.castShadow=true
  key.shadow.mapSize.set(1536,1536)
  Object.assign(key.shadow.camera,{left:-2,right:2,top:2,bottom:-2,far:9})
  key.shadow.normalBias=.005
  const rim=new DirectionalLight('#c9e7f3',1.35);rim.position.set(-1.5,1.8,-2)
  scene.add(key,rim,new HemisphereLight('#dce9ea','#6b6a62',.9))
  let environment:WebGLRenderTarget|undefined
  function configureEnvironment(){
    const room=new RoomEnvironment(),pmrem=new PMREMGenerator(renderer)
    try {
      environment?.dispose()
      environment=pmrem.fromScene(room,.04)
      scene.environment=environment.texture
      scene.environmentIntensity=.95
    } finally { pmrem.dispose();room.dispose() }
    renderer.shadowMap.needsUpdate=true
  }

  const canvas=renderer.domElement
  canvas.className='model-canvas';canvas.tabIndex=0
  canvas.setAttribute('aria-label','补液组件三维模型，可用方向键旋转。')
  canvas.setAttribute('aria-keyshortcuts','ArrowLeft ArrowRight ArrowUp ArrowDown')
  host.prepend(canvas)
  const camera=new OrthographicCamera(-1,1,1,-1,.01,25)
  const controls=new OrbitControls(camera,canvas)
  controls.enablePan=controls.enableZoom=false
  controls.enableDamping=true;controls.dampingFactor=.23;controls.rotateSpeed=.52
  controls.minPolarAngle=.53;controls.maxPolarAngle=1.56
  canvas.style.touchAction='pan-y'
  const eye=new Vector3(), spherical=new Spherical(), point=new Vector3(), pointer=new Vector2()
  const raycaster=new Raycaster()
  const owners=new Map<Object3D,Selection>()
  for(const [key,group] of Object.entries(model.parts))owners.set(group,{part:key as Component})
  for(const [key,group] of Object.entries(model.tank.sensorParts))owners.set(group,{part:'level',reading:key as Reading})
  let state:State={...initialState}
  let exterior:Object3D|undefined
  let width=1,height=1,pending=0,failed=false
  let down:PointerEvent|undefined

  function queue() { if(!pending&&!failed)pending=requestAnimationFrame(draw) }
  function fit(reset:boolean) {
    if(reset){ controls.enableDamping=false;controls.update() }
    else eye.copy(camera.position).sub(controls.target)
    const id=state.selection?.part??state.scope
    const view=views[id], ratio=width/height
    camera.left=-ratio/2;camera.right=ratio/2;camera.top=.5;camera.bottom=-.5
    camera.zoom=Math.min(.94*ratio/view.width,.89/view.height)
    camera.updateProjectionMatrix()
    const [x,y,z]=view.target
    controls.target.set(x,y,z)
    if(reset)eye.set(view.eye[0],view.eye[1],view.eye[2]).normalize().multiplyScalar(4.8)
    camera.position.copy(controls.target).add(eye)
    controls.update();controls.enableDamping=true
  }

  function visiblePart(at:Vector2) {
    raycaster.setFromCamera(at,camera)
    for(const {object} of raycaster.intersectObject(model.root,true)){
      if(!(object instanceof Mesh))continue
      let owner:Selection|undefined, visible=true
      for(let entry:Object3D|null=object;entry;entry=entry.parent) {
        if(!entry.visible){visible=false;break}
        if(entry===model.flow.intake||entry===model.flow.makeup){visible=false;break}
        owner??=owners.get(entry)
      }
      if(visible)return owner
    }
  }

  function drawLabel() {
    const selected=state.selection
    label.hidden=line.hidden=true
    if(!selected)return
    const reading=selected.reading
    const anchors:readonly Point[]=reading
      ? [[.523,readings[reading].height,.322],[.495,readings[reading].height+.003,.326]]
      : focusPoints[selected.part]
    for(const [x,y,z] of anchors) {
      point.set(x,y,z).project(camera)
      if(Math.max(Math.abs(point.x),Math.abs(point.y))>.93)continue
      pointer.set(point.x,point.y)
      const part=visiblePart(pointer)
      if(part?.part!==selected.part||(reading&&part.reading!==reading))continue
      const sx=(point.x+1)*width/2,sy=(1-point.y)*height/2
      label.textContent=reading?readings[reading].name:
        selected.part==='p4'||selected.part==='p5'?`${components[selected.part].tag} · ${components[selected.part].name}`:components[selected.part].name
      label.hidden=line.hidden=false
      const left=Math.min(width-label.offsetWidth-9,Math.max(9,sx+20))
      const top=Math.min(height-label.offsetHeight-49,Math.max(48,sy-label.offsetHeight-28))
      label.style.left=`${left}px`;label.style.top=`${top}px`
      const dx=Math.max(left+3,Math.min(sx,left+label.offsetWidth-3))-sx
      const dy=top+label.offsetHeight-sy
      line.style.left=`${sx}px`;line.style.top=`${sy}px`
      line.style.width=`${Math.hypot(dx,dy)}px`;line.style.transform=`rotate(${Math.atan2(dy,dx)}rad)`
      break
    }
  }

  function draw() {
    pending=0;if(failed)return
    if(controls.update())queue()
    try{
      renderer.render(scene,camera);drawLabel()
      if(host.dataset.renderState!=='ready')host.dataset.renderState='ready'
    }catch{fail()}
  }

  function fail() {
    failed=true;controls.enabled=false
    if(pending)cancelAnimationFrame(pending)
    pending=0;label.hidden=line.hidden=true
    host.dataset.renderState='failed'
    if(document.activeElement===canvas)onLoss()
  }

  function setState(next:State, focus=false) {
    const switched=next.selection?.part!==state.selection?.part||next.scope!==state.scope
    state={...next}
    const cutaway=state.selection?.part==='level'
    const whole=state.scope==='overview'
    model.bay.visible=!whole
    if(exterior)exterior.visible=whole
    model.tank.panel.visible=!cutaway;model.tank.inside.visible=cutaway;model.tank.back.visible=cutaway
    const depth=levels[state.level].surface-model.tank.base
    model.tank.inside.scale.y=depth
    model.tank.inside.position.y=model.tank.base+depth/2
    for(const route of ['intake','makeup'] as const)model.flow[route].visible=state.route===route&&showFlowMarks(state)
    if(switched||focus)fit(true)
    host.dataset.focus=state.selection?.reading??state.selection?.part??state.scope
    renderer.shadowMap.needsUpdate=true
    queue()
  }

  function resize(){
    width=Math.max(1,host.clientWidth);height=Math.max(1,host.clientHeight)
    renderer.setPixelRatio(Math.min(devicePixelRatio,2,Math.sqrt(2_000_000/(width*height))))
    renderer.setSize(width,height,false);fit(false);queue()
  }
  canvas.addEventListener('pointerdown', event=>{ if(event.isPrimary)down=event })
  canvas.addEventListener('pointerup',event=>{
    const start=down;down=undefined
    if(!start||failed||start.pointerId!==event.pointerId||Math.hypot(start.clientX-event.clientX,start.clientY-event.clientY)>6)return
    const bounds=canvas.getBoundingClientRect()
    pointer.set(2*(event.clientX-bounds.left)/bounds.width-1,1-2*(event.clientY-bounds.top)/bounds.height)
    const match=visiblePart(pointer)
    if(match)onPick(match)
  })
  canvas.addEventListener('pointercancel',()=>{down=undefined})
  canvas.addEventListener('keydown',event=>{
    const direction=directions[event.key as keyof typeof directions]
    if(!direction||failed||event.altKey||event.ctrlKey||event.metaKey)return
    event.preventDefault()
    spherical.setFromVector3(eye.copy(camera.position).sub(controls.target))
    spherical.theta+=direction[0];spherical.phi+=direction[1]
    camera.position.copy(eye.setFromSpherical(spherical).add(controls.target));controls.update();queue()
  })
  canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();scene.environment=null;environment=undefined;fail()})
  canvas.addEventListener('webglcontextrestored',()=>{try{configureEnvironment();failed=false;controls.enabled=true;queue()}catch{fail()}})
  controls.addEventListener('change',queue)
  configureEnvironment();new ResizeObserver(resize).observe(host);fit(true);resize();setState(state)
  void new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(new URL('./chassis.glb',import.meta.url).href).then(gltf=>{
    exterior=gltf.scene.getObjectByName('Exterior_panels')
    if(!exterior)throw new Error('Missing cabinet exterior')
    exterior.visible=state.scope==='overview'
    applyShadows(gltf.scene);model.chassis.add(gltf.scene)
    host.dataset.frame='ready';renderer.shadowMap.needsUpdate=true;queue()
  }).catch(()=>{host.dataset.frame='failed';queue()})
  return { setState, reset:()=>{fit(true);queue()} }
}

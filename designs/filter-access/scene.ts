import {
  ACESFilmicToneMapping, DirectionalLight, HemisphereLight, Mesh, OrthographicCamera, PCFSoftShadowMap, PMREMGenerator,
  Object3D, Raycaster, Scene, Spherical, Vector2, Vector3, WebGLRenderer, type WebGLRenderTarget,
} from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { pointsAt, type Case } from './data'
import { createModel } from './model'

export type SceneState = { condition: Case; progress:number; near:boolean; envelope:boolean }
const overview = new Vector3(-.76,.42,1).normalize()
const closeup = new Vector3(-.72,.27,1).normalize()
const directions = { ArrowLeft:[-.13,0],ArrowRight:[.13,0],ArrowUp:[0,-.12],ArrowDown:[0,.12] }

export function mountScene(host:HTMLElement,onLoss:()=>void){
  const badge=host.querySelector<HTMLElement>('#filter-badge')!, leader=host.querySelector<HTMLElement>('#filter-leader')!
  let renderer:WebGLRenderer
  try { renderer=new WebGLRenderer({alpha:true,antialias:true}) }
  catch { host.dataset.renderState='failed';return }
  const canvas=renderer.domElement
  canvas.className='model-canvas';canvas.tabIndex=0
  canvas.setAttribute('aria-label','CDU 滤网三维模型，方向键可旋转。')
  canvas.setAttribute('aria-keyshortcuts','ArrowLeft ArrowRight ArrowUp ArrowDown')
  host.prepend(canvas)
  renderer.toneMapping=ACESFilmicToneMapping;renderer.toneMappingExposure=.94
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=PCFSoftShadowMap;renderer.shadowMap.autoUpdate=false
  const scene=new Scene(), model=createModel()
  scene.add(model.root)
  model.root.traverse(object=>{
    if(!(object instanceof Mesh))return
    object.receiveShadow=true;object.castShadow=!/floor|aisle edge|clearance boundary/i.test(object.name)
  })
  const key=new DirectionalLight('#fff1e0',2.20)
  key.position.set(-2.7,3.9,3.6);key.castShadow=true
  key.shadow.mapSize.set(1536,1536)
  Object.assign(key.shadow.camera,{left:-2.5,right:2.5,top:2.5,bottom:-2.5,far:10})
  key.shadow.normalBias=.008
  const rim=new DirectionalLight('#cfe6f6',1.45);rim.position.set(1.7,1.8,-1.5)
  scene.add(key,rim,new HemisphereLight('#dfebf4','#69767c',.82))
  let environment:WebGLRenderTarget|undefined
  function rebuildLight(){
    const room=new RoomEnvironment(),pmrem=new PMREMGenerator(renderer)
    try{environment?.dispose();environment=pmrem.fromScene(room,.04);scene.environment=environment.texture;scene.environmentIntensity=.94}
    finally{pmrem.dispose();room.dispose()}
    renderer.shadowMap.needsUpdate=true
  }
  const camera=new OrthographicCamera(-1,1,1,-1,.01,25), controls=new OrbitControls(camera,canvas)
  controls.enablePan=controls.enableZoom=false;controls.enableDamping=true;controls.dampingFactor=.21
  controls.rotateSpeed=.54;controls.minPolarAngle=.37;controls.maxPolarAngle=1.60
  canvas.style.touchAction='pan-y'
  const eye=new Vector3(), spherical=new Spherical(), point=new Vector3()
  const ray=new Raycaster(), pointer=new Vector2()
  const faceAnchors=[[.04,.005,.082],[0,.072,.015],[-.05,-.025,.015]] as const
  const basketAnchors=[[-.088,.027,-.22],[.088,.027,-.22]] as const
  let width=1,height=1,pending=0,failed=false
  let state:SceneState={condition:'clear',progress:0,near:false,envelope:true}

  function redraw(){if(!pending&&!failed)pending=requestAnimationFrame(draw)}
  function frame(reset:boolean){
    const ratio=width/height
    camera.left=-ratio/2;camera.right=ratio/2;camera.top=.5;camera.bottom=-.5
    camera.zoom=state.near ? Math.min(.94*ratio/1.27,.83/.86) : Math.min(.92*ratio/2.82,.92/2.82)
    camera.updateProjectionMatrix()
    if(reset)eye.copy(state.near?closeup:overview).multiplyScalar(4.8)
    else eye.copy(camera.position).sub(controls.target)
    controls.target.set(state.near?.206:0,state.near?1.50:1.15,state.near?.70+state.progress*.095:.49)
    camera.position.copy(controls.target).add(eye);controls.update()
  }
  function visibleAnchor(){
    const anchors=state.condition==='cart'&&state.progress>2
      ? [...basketAnchors,...faceAnchors] : [...faceAnchors,...basketAnchors]
    for(const [x,y,z] of anchors){
      point.set(x,y,z).add(model.moving.position).project(camera)
      if(Math.max(Math.abs(point.x),Math.abs(point.y))>.94)continue
      pointer.set(point.x,point.y);ray.setFromCamera(pointer,camera)
      for(const {object} of ray.intersectObject(model.root,true)){
        if(!(object instanceof Mesh))continue
        let visible=true, belongsToFilter=false
        for(let node:Object3D|null=object;node;node=node.parent){
          if(!node.visible){visible=false;break}
          if(node===model.moving)belongsToFilter=true
        }
        if(visible){if(belongsToFilter)return pointer;break}
      }
    }
  }
  function placeBadge(){
    const anchor=visibleAnchor()
    badge.hidden=leader.hidden=!anchor
    if(!anchor)return
    const x=(anchor.x+1)*width/2, y=(1-anchor.y)*height/2
    const left=Math.min(width-badge.offsetWidth-8,Math.max(8,x+21))
    const top=Math.min(height-badge.offsetHeight-52,Math.max(52,y-31-badge.offsetHeight))
    badge.style.left=`${left}px`;badge.style.top=`${top}px`
    const dx=Math.max(left+3,Math.min(x,left+badge.offsetWidth-3))-x,dy=top+badge.offsetHeight-y
    leader.style.left=`${x}px`;leader.style.top=`${y}px`;leader.style.width=`${Math.hypot(dx,dy)}px`;leader.style.transform=`rotate(${Math.atan2(dy,dx)}rad)`
  }
  function draw(){
    pending=0;if(failed)return
    if(controls.update())redraw()
    try{renderer.render(scene,camera);placeBadge();if(host.dataset.renderState!=='ready')host.dataset.renderState='ready'}catch{fail()}
  }
  function fail(){
    const active=host.contains(document.activeElement)
    failed=true;controls.enabled=false;if(pending)cancelAnimationFrame(pending);pending=0
    badge.hidden=leader.hidden=true;host.dataset.renderState='failed';if(active)onLoss()
  }
  function setState(next:SceneState){
    const changedView=next.near!==state.near
    const changedModel=next.progress!==state.progress||next.condition!==state.condition
    state={...next}
    model.moving.position.set(...pointsAt(state.progress));model.envelope.position.copy(model.moving.position)
    model.envelope.visible=state.envelope
    model.workingClamp.visible=state.progress<.004
    model.blocks.overhead.visible=state.condition==='overhead';model.blocks.cart.visible=state.condition==='cart'
    if(changedView||(changedModel&&state.near))frame(changedView)
    if(changedModel)renderer.shadowMap.needsUpdate=true
    redraw()
  }
  function resize(){
    width=Math.max(1,host.clientWidth);height=Math.max(1,host.clientHeight)
    renderer.setPixelRatio(Math.min(devicePixelRatio,2,Math.sqrt(2_100_000/(width*height))))
    renderer.setSize(width,height,false);frame(false);redraw()
  }
  controls.addEventListener('change',redraw)
  canvas.addEventListener('keydown',event=>{
    const move=directions[event.key as keyof typeof directions]
    if(!move||failed||event.altKey||event.ctrlKey||event.metaKey)return
    event.preventDefault()
    spherical.setFromVector3(eye.copy(camera.position).sub(controls.target));spherical.theta+=move[0];spherical.phi+=move[1]
    camera.position.copy(eye.setFromSpherical(spherical).add(controls.target));controls.update();redraw()
  })
  canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();scene.environment=null;environment=undefined;fail()})
  canvas.addEventListener('webglcontextrestored',()=>{try{rebuildLight();failed=false;controls.enabled=true;redraw()}catch{fail()}})
  rebuildLight();new ResizeObserver(resize).observe(host);frame(true);resize();setState(state)
  const source=new URL('./frame.glb',import.meta.url).href
  void new GLTFLoader().loadAsync(source).then(gltf=>{
    gltf.scene.traverse(object=>{if(object instanceof Mesh){object.castShadow=true;object.receiveShadow=true}})
    model.cabinet.add(gltf.scene);host.dataset.frame='ready';renderer.shadowMap.needsUpdate=true;redraw()
  }).catch(()=>{host.dataset.frame='failed'})
  return {setState,reset:()=>{frame(true);redraw()}}
}

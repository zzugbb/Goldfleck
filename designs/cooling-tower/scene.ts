import {
  ACESFilmicToneMapping, Color, DirectionalLight, HemisphereLight, Mesh, OrthographicCamera, PCFShadowMap,
  PlaneGeometry, PMREMGenerator, Raycaster, Scene, ShadowMaterial, Vector2, Vector3, WebGLRenderer,
} from 'three'
import type { Group } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'

type Point=readonly [number,number,number]
type Frame={target:Point;eye:Point;width:number;height:number}
const frames = {
  overview: { target: [.02, 1.87, .07], eye: [6.5, 5.1, 8.65], width: 3.97, height: 4.63 },
  ports: { target: [.91, 2.80, 1.02], eye: [1.80, 3.08, 6.55], width: 2.0, height: 1.94 },
  intake: { target: [1.27, 1.13, .08], eye: [6.72, 1.64, 1.58], width: 2.23, height: 1.65 },
  fan: { target: [-.18, 3.62, .12], eye: [4.4, 8.8, 4.7], width: 3.15, height: 2.36 },
  pump: { target: [-.01, .50, 1.10], eye: [2.3, 1.58, 5.45], width: 2.20, height: 1.44 },
  door: { target: [-.59, 1.10, .96], eye: [-2.1, 1.74, 5.90], width: 1.63, height: 1.73 },
} satisfies Record<string, Frame>
export type View=keyof typeof frames

type PortLabels = { inlet: HTMLElement; outlet: HTMLElement }

export async function createScene(host:HTMLElement,labels:PortLabels,onStatus:(status:'ready'|'unavailable')=>void){
  const renderer=new WebGLRenderer({alpha:true,antialias:true})
  renderer.setPixelRatio(Math.min(devicePixelRatio,2))
  renderer.toneMapping=ACESFilmicToneMapping
  renderer.toneMappingExposure=.91
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=PCFShadowMap
  const canvas=renderer.domElement
  canvas.tabIndex=0
  canvas.setAttribute('aria-label','冷塔三维模型，方向键可旋转')
  host.append(canvas)
  const stage=new Scene()
  const camera=new OrthographicCamera(-1,1,1,-1,.02,35)
  const controls=new OrbitControls(camera,canvas)
  controls.enablePan=false
  controls.enableZoom=false
  controls.minPolarAngle=.18
  controls.maxPolarAngle=Math.PI*.495
  const pmrem=new PMREMGenerator(renderer)
  const room=new RoomEnvironment()
  const reflections=pmrem.fromScene(room,.018)
  stage.environment=reflections.texture
  stage.environmentIntensity=.78
  room.dispose()
  pmrem.dispose()
  let asset: Group
  try{
    asset=(await new GLTFLoader().loadAsync(new URL('./bac-fxv-0806.glb',import.meta.url).href)).scene
  }catch(error){
    controls.dispose()
    reflections.dispose()
    renderer.dispose()
    canvas.remove()
    throw error
  }
  asset.traverse(object=>{
    if(object instanceof Mesh){
      object.castShadow=true
      object.receiveShadow=true
    }
  })
  const portPins = [
    { element: labels.outlet, anchor: asset.getObjectByName('PROCESS_OUTLET')! },
    { element: labels.inlet, anchor: asset.getObjectByName('PROCESS_INLET')! },
  ].map(pin => ({
    element: pin.element,
    tip: pin.anchor.localToWorld(new Vector3(0, 0, .130)),
    base: pin.anchor.getWorldPosition(new Vector3()),
  }))
  stage.add(asset,new HemisphereLight('#f1f5ff','#7d857e',.94))
  const sun=new DirectionalLight('#fff5e7',2.12)
  sun.position.set(-4.8,8.4,4.3)
  sun.castShadow=true
  sun.shadow.mapSize.set(2048,2048)
  sun.shadow.camera.left=sun.shadow.camera.bottom=-4.2
  sun.shadow.camera.right=sun.shadow.camera.top=4.2
  sun.shadow.camera.far=15
  sun.shadow.normalBias=.010
  sun.shadow.bias=-.00013
  stage.add(sun)
  const rim=new DirectionalLight('#e5f0ff',.93)
  rim.position.set(4,3,-4)
  stage.add(rim)
  const floor=new Mesh(new PlaneGeometry(28,28),new ShadowMaterial({color:new Color('#151b1e'),opacity:.38}))
  floor.rotation.x=-Math.PI/2
  floor.position.y=-.005
  floor.receiveShadow=true
  stage.add(floor)

  let current:View='overview'
  let pending=false
  let contextLost = false
  const projected = new Vector3()
  const projectedBase = new Vector3()
  const screenPosition = new Vector2()
  const sight = new Raycaster()

  function drawPortLabels() {
    const facing = camera.position.z - controls.target.z > 2
    const { clientWidth: width, clientHeight: height } = host
    for (const { element, tip, base } of portPins) {
      if (current !== 'ports' || !facing || contextLost) {
        element.hidden = true
        continue
      }
      projected.copy(tip).project(camera)
      projectedBase.copy(base).project(camera)
      const x = (projected.x + 1) * width / 2
      const y = (1 - projected.y) * height / 2
      const visibleLeft = x > 90 && x < width - 12
      const visibleRight = x > 12 && x < width - 90
      if ((!visibleLeft && !visibleRight) || y < 54 || y > height - 18) {
        element.hidden = true
        continue
      }

      screenPosition.set(projected.x, projected.y)
      sight.setFromCamera(screenPosition, camera)
      sight.far = sight.ray.origin.distanceTo(tip) - .012
      element.hidden = sight.intersectObject(asset).length > 0
      if (!element.hidden) {
        element.dataset.side = visibleLeft && (!visibleRight || projected.x < projectedBase.x - 12 / width)
          ? 'left'
          : 'right'
        element.style.setProperty('--port-x', `${x}px`)
        element.style.setProperty('--port-y', `${y}px`)
      }
    }
  }

  const queuedDraw=()=>{
    if(pending)return
    pending=true
    requestAnimationFrame(()=>{
      pending=false
      renderer.render(stage,camera)
      drawPortLabels()
    })
  }

  function fit(){
    const width=host.clientWidth,height=host.clientHeight
    if(!width||!height)return
    const ratio=width/height
    const frame=frames[current]
    const vertical=Math.max(frame.height,frame.width/ratio)/2
    camera.left=-vertical*ratio
    camera.right=vertical*ratio
    camera.top=vertical
    camera.bottom=-vertical
    camera.updateProjectionMatrix()
    queuedDraw()
  }

  function frame(view:View){
    current=view
    const {target,eye}=frames[view]
    camera.position.set(...eye)
    controls.target.set(...target)
    camera.zoom=1
    controls.update()
    fit()
  }

  const observer=new ResizeObserver(()=>{
    renderer.setSize(host.clientWidth,host.clientHeight,false)
    fit()
  })
  observer.observe(host)
  controls.addEventListener('change',queuedDraw)
  canvas.addEventListener('keydown',event=>{
    const {key}=event
    if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(key))return
    event.preventDefault()
    const arm=new Vector3().subVectors(camera.position,controls.target)
    if(key==='ArrowLeft'||key==='ArrowRight'){
      arm.applyAxisAngle(camera.up,key==='ArrowLeft'?.13:-.13)
    }else{
      const axis=new Vector3().crossVectors(arm,camera.up).normalize()
      arm.applyAxisAngle(axis,key==='ArrowUp'?.096:-.096)
    }
    camera.position.copy(controls.target).add(arm)
    controls.update()
    queuedDraw()
  })
  canvas.addEventListener('webglcontextlost',event=>{
    event.preventDefault()
    contextLost = true
    onStatus('unavailable')
  })
  canvas.addEventListener('webglcontextrestored',()=>{
    contextLost = false
    onStatus('ready')
    queuedDraw()
  })
  frame('overview')
  onStatus('ready')
  return {
    frame,
    zoom(factor:number){
      camera.zoom=Math.max(.66,Math.min(3.8,camera.zoom*factor))
      camera.updateProjectionMatrix()
      queuedDraw()
    },
  }
}

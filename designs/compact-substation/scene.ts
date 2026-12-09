import {
  ACESFilmicToneMapping, Color, DirectionalLight, HemisphereLight, Mesh, OrthographicCamera, PCFShadowMap,
  PlaneGeometry, PMREMGenerator, Scene, ShadowMaterial, Vector3, WebGLRenderer,
} from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'

type Point=readonly [number,number,number]
type Frame={target:Point;eye:Point;width:number;height:number}
const frames={
  overview:{target:[0,.97,0],eye:[4.55,2.38,5.1],width:3.85,height:2.72},
  door:{target:[1.32,1.09,-.10],eye:[5.0,1.69,.68],width:1.98,height:1.75},
  vent:{target:[-.48,1.31,.717],eye:[-.22,1.25,4.3],width:1.18,height:.79},
  roof:{target:[0,1.87,.01],eye:[3.55,4.30,4.40],width:3.55,height:1.84},
  base:{target:[.36,.265,.30],eye:[3.72,1.59,4.90],width:2.85,height:1.42},
} satisfies Record<string,Frame>
export type View=keyof typeof frames

export async function createScene(host:HTMLElement,onStatus:(status:'ready'|'unavailable')=>void){
  const renderer=new WebGLRenderer({alpha:true,antialias:true})
  renderer.setPixelRatio(Math.min(devicePixelRatio,2))
  renderer.toneMapping=ACESFilmicToneMapping
  renderer.toneMappingExposure=.98
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=PCFShadowMap
  const canvas=renderer.domElement
  canvas.tabIndex=0
  canvas.setAttribute('aria-label','箱变三维模型，方向键可旋转')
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
  stage.environmentIntensity=.82
  room.dispose()
  pmrem.dispose()
  let asset
  try{
    asset=(await new GLTFLoader().loadAsync(new URL('./terra-6c.glb',import.meta.url).href)).scene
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
  stage.add(asset,new HemisphereLight('#f1f5ff','#97877a',1.35))
  const sun=new DirectionalLight('#fff5ec',1.85)
  sun.position.set(-3.25,8.5,5.2)
  sun.castShadow=true
  sun.shadow.mapSize.set(1536,1536)
  sun.shadow.camera.left=sun.shadow.camera.bottom=-3.1
  sun.shadow.camera.right=sun.shadow.camera.top=3.1
  sun.shadow.camera.far=16
  sun.shadow.normalBias=.008
  sun.shadow.bias=-.0001
  stage.add(sun)
  const rim=new DirectionalLight('#e5f0ff',1.05)
  rim.position.set(4,3,-4)
  stage.add(rim)
  const floor=new Mesh(new PlaneGeometry(28,28),new ShadowMaterial({color:new Color('#151b1e'),opacity:.46}))
  floor.rotation.x=-Math.PI/2
  floor.position.y=-.005
  floor.receiveShadow=true
  stage.add(floor)

  let current:View='overview'
  let pending=false
  const queuedDraw=()=>{
    if(pending)return
    pending=true
    requestAnimationFrame(()=>{
      pending=false
      renderer.render(stage,camera)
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
    onStatus('unavailable')
  })
  canvas.addEventListener('webglcontextrestored',()=>{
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

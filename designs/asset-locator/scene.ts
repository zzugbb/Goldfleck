import {
  ACESFilmicToneMapping,BoxGeometry,Color,DataTexture,DirectionalLight,EdgesGeometry,HemisphereLight,
  LinearFilter,LinearMipmapLinearFilter,LineBasicMaterial,LineSegments,Mesh,MeshStandardMaterial,OrthographicCamera,
  PCFShadowMap,PlaneGeometry,PMREMGenerator,RepeatWrapping,Scene,Vector3,WebGLRenderer,type Object3D,
} from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js'
import {
  buildingIds,buildings,floors,floorY,markersFor,nodeId,rackLocal,rackPoint,racks,type Place,type Point,type RackAddress,
} from './data.ts'

export type CameraState={eye:Point;target:Point;zoom:number}
export type Graphics='loading'|'ready'|'unavailable'
type Marker=ReturnType<typeof markersFor>[number]
type Framing={eye:Point;target:Point;width:number;height:number}
const assetUrl=new URL('./asset-locator.glb',import.meta.url).href

function grilleCoverage(){
  // Mipmaps preserve the wire coverage when a complete grille cell falls below a few screen pixels.
  const size=64
  const pixels=new Uint8Array(size*size*4)
  pixels.fill(255)
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const wire=x%16<4||y%16<4
    pixels[(y*size+x)*4+3]=wire?255:0
  }
  const map=new DataTexture(pixels,size,size)
  map.wrapS=map.wrapT=RepeatWrapping
  map.repeat.set(58/4,217/4)
  map.minFilter=LinearMipmapLinearFilter
  map.magFilter=LinearFilter
  map.generateMipmaps=true
  map.needsUpdate=true
  return map
}

function framing(place:Place,back=false):Framing{
  if(place.level==='campus')return {target:[0,3,.65],eye:[-13,17,37],width:41,height:18.6}
  const {x,z}=buildings[place.building]
  if(place.level==='building')return {target:[x,3.68,z],eye:[x+5,11.4,z+22],width:15.7,height:10.6}
  const y=floorY(place.floor)
  if(place.level==='floor')return {target:[x,y+.60,z],eye:[x+6,y+14,z+12],width:15.0,height:12.2}
  if(place.level==='room')return {target:[x-.44,y+.77,z],eye:[x+4.8,y+13,z+10.2],width:8.7,height:7.25}
  const [rx,ry,rz]=rackPoint(place)
  const front=rackLocal(place.building,place.rack).yaw===0?1:-1
  const side=back?-front:front
  const offset=place.building==='b'?(back?0:.69):1.42
  const height=place.building==='b'?1.90:2.25
  return {target:[rx,ry+1.09,rz],eye:[rx+side*offset,ry+height,rz+side*5.6],width:3.05,height:2.88}
}

export async function createScene(
  host:HTMLElement,markerHost:HTMLElement,initialPlace:Place,onStatus:(status:Graphics)=>void,
){
  const renderer=new WebGLRenderer({alpha:true,antialias:true})
  renderer.setPixelRatio(Math.min(window.devicePixelRatio,2))
  renderer.toneMapping=ACESFilmicToneMapping
  renderer.toneMappingExposure=1.15
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=PCFShadowMap
  renderer.domElement.tabIndex=0
  renderer.domElement.setAttribute('aria-label','三维园区模型，方向键可旋转')
  host.append(renderer.domElement)

  const world=new Scene()
  const environment=new RoomEnvironment()
  const pmrem=new PMREMGenerator(renderer)
  const lighting=pmrem.fromScene(environment,.02)
  world.environment=lighting.texture
  world.environmentIntensity=.62
  environment.dispose()
  pmrem.dispose()

  world.add(new HemisphereLight('#ebf4ff','#927d6b',1.37))
  const key=new DirectionalLight('#fff2de',2.45)
  key.position.set(-14,24,13)
  key.castShadow=true
  key.shadow.mapSize.set(2048,2048)
  key.shadow.camera.left=key.shadow.camera.bottom=-23
  key.shadow.camera.right=key.shadow.camera.top=23
  key.shadow.camera.far=65
  key.shadow.normalBias=.035
  key.shadow.bias=-.000075
  world.add(key)
  const fill=new DirectionalLight('#d7eaff',.66)
  fill.position.set(12,9,-10)
  world.add(fill)

  const camera=new OrthographicCamera(-1,1,1,-1,.05,140)
  const controls=new OrbitControls(camera,renderer.domElement)
  controls.enablePan=false
  controls.enableZoom=false
  controls.minPolarAngle=.14
  controls.maxPolarAngle=Math.PI*.495
  const box=new BoxGeometry(.69,2.165,1.33)
  const edges=new EdgesGeometry(box)
  box.dispose()
  const outlineMaterial=new LineBasicMaterial({color:'#ffc572',toneMapped:false})
  const outline=new LineSegments(edges,outlineMaterial)
  outline.visible=false
  world.add(outline)
  const point=new Vector3()
  let place=initialPlace
  let markerItems:{marker:Marker;element:HTMLButtonElement}[]=[]
  let height=0,width=0,pending=false
  let root:Object3D
  try{
    root=(await new GLTFLoader().loadAsync(assetUrl)).scene
  }catch(error){
    controls.dispose()
    lighting.dispose()
    edges.dispose()
    outlineMaterial.dispose()
    renderer.dispose()
    renderer.domElement.remove()
    throw error
  }
  world.add(root)
  const named=new Map<string,Object3D>()
  const grilleMeshes:Mesh[]=[]
  root.traverse(item=>{
    named.set(item.name,item)
    if(item instanceof Mesh&&item.name.startsWith('Continuous_open_mesh_of_'))grilleMeshes.push(item)
  })
  const show=(name:string,visible:boolean)=>{
    const item=named.get(name)
    if(item)item.visible=visible
  }
  root.traverse(item=>{
    if(!('isMesh' in item))return
    item.castShadow=!/floor tile|stripe|seal|marking/i.test(item.name)
    item.receiveShadow=true
  })
  const coverage=grilleCoverage()
  coverage.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy())
  const surface=new PlaneGeometry(.473,1.760)
  const source=grilleMeshes[0]?.material
  const filtered=source instanceof MeshStandardMaterial?source.clone():new MeshStandardMaterial({color:'#4b5056'})
  filtered.map=coverage
  filtered.transparent=true
  filtered.depthWrite=false
  const grilles=grilleMeshes.map(mesh=>{
    const flat=new Mesh(surface,filtered)
    flat.position.copy(mesh.position).add(new Vector3(0,.99,.6105))
    flat.receiveShadow=true
    mesh.parent?.add(flat)
    return {mesh,flat}
  })
  const ray=new Vector3()
  const normal=new Vector3()
  const orientation=outline.quaternion.clone()

  function fit(){
    const bounds=framing(place)
    const aspect=width/Math.max(height,1)
    if(!aspect)return
    const vertical=Math.max(bounds.height,bounds.width/aspect)/2
    camera.left=-vertical*aspect
    camera.right=vertical*aspect
    camera.top=vertical
    camera.bottom=-vertical
    camera.updateProjectionMatrix()
  }

  function layoutMarkers(){
    const occupied:{left:number;top:number;right:number;bottom:number}[]=[]
    for(const {marker,element} of markerItems){
      point.set(...marker.anchor).project(camera)
      const x=(point.x+1)*width/2,y=(1-point.y)*height/2
      if(point.z>1||point.z< -1||x<3||x>width-3||y<3||y>height-3){
        element.hidden=true
        continue
      }
      element.hidden=false
      if(!element.offsetWidth)continue
      const half=element.offsetWidth/2
      const size=element.offsetHeight
      const at={left:x-half,top:y-size-14}
      const positions=[0,-1,1,-2,2,-3,3,-4,4].flatMap(column=>
        [0,-1,1,-2,2,-3,3].map(row=>({
          left:Math.max(5,Math.min(width-half*2-5,at.left+column*(half+5))),
          top:Math.max(5,Math.min(height-size-5,at.top+row*(size+6))),
        })),
      )
      const distance=({left,top}:{left:number;top:number})=>Math.abs(left-at.left)+1.4*Math.abs(top-at.top)
      positions.sort((a,b)=>distance(a)-distance(b))
      const slot=positions.find(({left,top:row})=>{
        const coversAnchor=x>=left-4&&x<=left+half*2+4&&y>=row-4&&y<=row+size+4
        return !coversAnchor&&occupied.every(rect=>
          left+half*2+5<=rect.left||left>=rect.right+5||row+size+5<=rect.top||row>=rect.bottom+5,
        )
      })??positions[0]
      occupied.push({...slot,right:slot.left+half*2,bottom:slot.top+size})
      element.style.left=slot.left+'px'
      element.style.top=slot.top+'px'
      const leader=element.querySelector<HTMLElement>('.leader')!
      const clamp=(value:number,min:number,max:number)=>Math.min(max,Math.max(min,value))
      const fromX=clamp(x-slot.left,0,half*2)
      const fromY=clamp(y-slot.top,0,size)
      const dx=x-slot.left-fromX,dy=y-slot.top-fromY
      const length=Math.hypot(dx,dy)
      // Start at the label edge so a short leader never crosses the cabinet number.
      leader.hidden=length<3
      leader.style.left=fromX+'px'
      leader.style.top=fromY+'px'
      leader.style.width=length+'px'
      leader.style.transform='rotate('+Math.atan2(dy,dx)+'rad)'
    }
  }
  function draw(){
    if(!pending){
      pending=true
      requestAnimationFrame(()=>{
        pending=false
        if(!width||!height)return
        camera.getWorldDirection(ray)
        const grillePixels=.473*height*renderer.getPixelRatio()*camera.zoom/(camera.top-camera.bottom)
        for(const {mesh,flat} of grilles){
          flat.getWorldQuaternion(orientation)
          normal.set(0,0,1).applyQuaternion(orientation)
          mesh.visible=grillePixels*Math.abs(normal.dot(ray))>=300
          flat.visible=!mesh.visible
        }
        renderer.render(world,camera)
        layoutMarkers()
      })
    }
  }
  function resize(){
    width=host.clientWidth
    height=host.clientHeight
    renderer.setSize(width,height,false)
    fit()
    draw()
  }
  const observer=new ResizeObserver(resize)
  observer.observe(host)
  controls.addEventListener('change',draw)
  renderer.domElement.addEventListener('keydown',event=>{
    const {key}=event
    if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(key))return
    event.preventDefault()
    const move=new Vector3().subVectors(camera.position,controls.target)
    if(key==='ArrowLeft'||key==='ArrowRight'){
      move.applyAxisAngle(camera.up,key==='ArrowLeft'?.105:-.105)
    }else{
      const axis=new Vector3().crossVectors(move,camera.up).normalize()
      move.applyAxisAngle(axis,key==='ArrowUp'?.085:-.085)
    }
    camera.position.copy(controls.target).add(move)
    controls.update()
    draw()
  })
  renderer.domElement.addEventListener('webglcontextlost',event=>{
    event.preventDefault()
    onStatus('unavailable')
  })
  renderer.domElement.addEventListener('webglcontextrestored',()=>{
    onStatus('ready')
    draw()
  })
  function reset(saved?:CameraState,back=false,zoom=1){
    const view=saved??{...framing(place,back),zoom}
    camera.position.set(...view.eye)
    controls.target.set(...view.target)
    camera.zoom=view.zoom
    centerNetworkEquipment()
    fit()
    controls.update()
    draw()
  }

  function centerNetworkEquipment(){
    if(place.level!=='rack'||place.building!=='b')return
    const targetY=floorY(place.floor)+1.09+Math.min(.56,Math.max(0,(camera.zoom-1)*.44))
    camera.position.y+=targetY-controls.target.y
    controls.target.y=targetY
  }

  function setDoors(visible:boolean){
    if(place.level!=='rack')return
    const key=nodeId(place)
    show('Front_door_'+key,visible)
    show('Rear_door_'+key,visible)
    draw()
  }

  function set(next:Place,target?:RackAddress,tone?:string,saved?:CameraState,inspectBack=false){
    place=next
    const close=place.level==='room'||place.level==='rack'
    const isolatedRack=next.level==='rack'?next.rack:undefined
    show('Campus_paving',!close)
    for(const building of buildingIds){
      const active=place.level!=='campus'&&place.building===building
      show('Building_'+building,place.level==='campus'||active)
      show('Roof_'+building,place.level==='campus')
      for(const floor of floors){
        const selected=active&&('floor' in place?place.floor===floor:true)
        const key=building+'_'+floor
        const lower=place.level==='floor'&&place.floor===2&&floor===1
        show('Floor_'+key,place.level==='campus'||selected||(active&&lower))
        show('Skin_'+key,!selected)
        show('Interior_'+key,selected)
        show('Partitions_'+key,place.level!=='rack')
        show('Corridor_'+key,!close)
        for(const rack of racks){
          // Rack inspection isolates the target. Return to the room to see all neighbours.
          const rackKey=nodeId({building,floor,rack})
          show('Rack_'+rackKey,!isolatedRack||rack===isolatedRack)
          show('Front_door_'+rackKey,!isolatedRack)
          show('Rear_door_'+rackKey,!isolatedRack)
        }
      }
    }
    const located=place.level==='rack'?place:place.level==='room'?target:undefined
    outline.visible=located!==undefined
    if(located){
      const [x,y,z]=rackPoint(located)
      outline.position.set(x,y+1.075,z)
      outlineMaterial.color=new Color(tone==='resolved'?'#96e3ce':'#ffc572')
    }
    setMarkers()
    reset(saved,next.level==='rack'&&inspectBack)
  }

  function setMarkers(){
    markerItems=markersFor(place).flatMap(marker=>{
      const element=markerHost.querySelector<HTMLButtonElement>('[data-marker="'+marker.key+'"]')
      return element?[{marker,element}]:[]
    }).sort((a,b)=>Number(b.element.classList.contains('located'))-Number(a.element.classList.contains('located')))
    draw()
  }
  resize()
  const getCamera=():CameraState=>({eye:camera.position.toArray(),target:controls.target.toArray(),zoom:camera.zoom})
  return {
    set,setMarkers,getCamera,reset,setDoors,
    setRackView(back:boolean){
      if(place.level==='rack')reset(undefined,back,camera.zoom)
    },
    zoom(factor:number){
      camera.zoom=Math.max(.76,Math.min(3.4,camera.zoom*factor))
      centerNetworkEquipment()
      controls.update()
      camera.updateProjectionMatrix()
      draw()
    },
  }
}

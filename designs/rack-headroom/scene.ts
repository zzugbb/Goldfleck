import {
  ACESFilmicToneMapping, AmbientLight, Box3, BoxGeometry, Color, DirectionalLight, EdgesGeometry, Group,
  HemisphereLight, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial, MeshStandardMaterial, OrthographicCamera,
  PCFShadowMap, PMREMGenerator, Raycaster, Scene, Vector2, Vector3, WebGLRenderer, type Object3D,
} from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import {
  busY, cdus, cduHeight, cduZ, circuit, colors, faceWidth, faceZ,
  panelHeight, panels, panelZ, pitch, rackBase, rackHeight, rackIds, racks, rackZ, sides, water,
  type CduId, type Focus, type Mode, type Point, type RackId, type Range,
} from './data.ts'

export type View = 'iso' | 'plan' | 'front'
type State = 'ready' | 'unavailable' | 'recovering'
export type MarkerId = RackId | CduId | 'A' | 'B'
export const modelUrl = new URL('./room.glb',import.meta.url).href
const markers: Record<MarkerId,Point> = {
  R01: [racks.R01.x,rackHeight-.12,rackZ+.64],
  R02: [racks.R02.x,rackHeight-.12,rackZ+.64],
  R03: [racks.R03.x,rackHeight-.12,rackZ+.64],
  A: [panels.A,panelHeight+.08,panelZ+.01],
  B: [panels.B,panelHeight+.08,panelZ+.01],
  'CDU-01': [cdus['CDU-01'].x,cduHeight+.08,cduZ+.25],
  'CDU-02': [cdus['CDU-02'].x,cduHeight+.08,cduZ+.25],
}

export async function createScene(
  stage: HTMLElement, labels: Map<MarkerId,HTMLButtonElement>,
  select: (id:MarkerId) => void, setStatus: (state:State) => void,
) {
  const renderer = new WebGLRenderer({antialias:true, powerPreference:'high-performance'})
  const canvas = renderer.domElement
  const scene = new Scene()
  try {
    const generator = new PMREMGenerator(renderer)
    const environment = new RoomEnvironment()
    try { scene.environment = generator.fromScene(environment,.035).texture }
    finally { environment.dispose(); generator.dispose() }
    const model = (await new GLTFLoader().loadAsync(modelUrl)).scene
    scene.add(model)
  } catch (error) {
    scene.environment?.dispose()
    renderer.dispose()
    throw error
  }

  canvas.setAttribute('aria-hidden','true')
  stage.prepend(canvas)
  renderer.setPixelRatio(Math.min(devicePixelRatio,2))
  renderer.setClearColor('#172329')
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.14
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFShadowMap
  renderer.shadowMap.autoUpdate = false
  scene.environmentIntensity = .70
  const light = new DirectionalLight('#fff1dc',2.55)
  light.position.set(-3.8,10,7)
  light.castShadow = true
  Object.assign(light.shadow.camera,{left:-8,right:8,top:8,bottom:-8,far:24})
  light.shadow.mapSize.set(2048,2048)
  light.shadow.normalBias = .016
  light.shadow.bias = -.00035
  light.shadow.radius = 3
  const rim = new DirectionalLight('#c2e2fa',2.1)
  rim.position.set(5,7,-5)
  scene.add(light,rim,new AmbientLight('#c2d6db',.18),new HemisphereLight('#e7f3ff','#7e6b56',.95))
  const sample = scene.getObjectByName('Rack_Headroom_Sample')!
  sample.traverse(item => {
    if (!(item instanceof Mesh)) return
    item.castShadow = item.parent?.name !== 'Floor'
    item.receiveShadow = true
  })
  const bounds = new Box3()
  const corners: Vector3[] = []
  for (const child of sample.children) {
    bounds.setFromObject(child)
    if (bounds.isEmpty()) continue
    for (const x of [bounds.min.x,bounds.max.x]) for (const y of [bounds.min.y,bounds.max.y]) for (const z of [bounds.min.z,bounds.max.z])
      corners.push(new Vector3(x,y,z))
  }
  function pathTint(root: Object3D | undefined, names: readonly string[], tint: string) {
    const color = new Color(tint)
    const meshes: { mesh: Mesh; normal: MeshStandardMaterial; active: MeshStandardMaterial }[] = []
    root?.traverse(mesh => {
      if (!(mesh instanceof Mesh) || !(mesh.material instanceof MeshStandardMaterial)) return
      const sourceName = typeof mesh.userData.name === 'string' ? mesh.userData.name : mesh.name
      if (!names.includes(sourceName)) return
      const normal = mesh.material
      const active = normal.clone()
      active.color.lerp(color, .64)
      active.emissive.copy(color)
      active.emissiveIntensity = .12
      meshes.push({mesh,normal,active})
    })
    return (selected: boolean) => {
      for (const {mesh,normal,active} of meshes) mesh.material = selected ? active : normal
    }
  }

  const powerPaths = sides.map(side => {
    const {x,z,tapX} = circuit(side)
    const busway = sample.getObjectByName('Busway_'+side)
    const tintFeeder = pathTint(busway,['Panel_feed'],colors[side])
    const tintDrops = rackIds.map(id => ({
      id,
      select:pathTint(busway?.getObjectByName(`Tap_off_${id}_${side}`),['Rack_drop','Circuit_marker'],colors[side]),
    }))
    const strip = new Mesh(new BoxGeometry(1,.002,.022),new MeshBasicMaterial({color:colors[side],toneMapped:false}))
    scene.add(strip)
    return {
      side,
      select(id: RackId, active: boolean) {
        const length = tapX(id)-x
        strip.position.set(x+length/2,busY+.057,z+.031)
        strip.scale.x = length
        strip.visible = active
        tintFeeder(active)
        for (const drop of tintDrops) drop.select(active && drop.id===id)
      },
    }
  })
  const coolantPaths = new Map<CduId, ((active: boolean) => void)[]>()
  for (const id of Object.keys(cdus) as CduId[]) {
    coolantPaths.set(id,water.map(kind => pathTint(sample.getObjectByName(id+'_'+kind),
      ['Rigid_distribution_header','Flexible_hose'],colors[kind])))
  }

  const footprint = new Group()
  const accent = new MeshBasicMaterial({color:'#f0db9e',toneMapped:false})
  for (const x of [-1,1]) for (const z of [-1,1]) {
    const across = new Mesh(new BoxGeometry(.21,.008,.024),accent)
    const along = new Mesh(new BoxGeometry(.024,.008,.21),accent)
    across.position.set(x*.365,.012,z*.676)
    along.position.set(x*.458,.012,z*.58)
    footprint.add(across,along)
  }
  const ghost = new Group()
  const volume = new BoxGeometry(faceWidth,pitch*.975,.044)
  const fill = new Mesh(volume,new MeshBasicMaterial({color:'#e8cd82',opacity:.38,transparent:true,toneMapped:false,depthWrite:false}))
  const edges = new LineSegments(new EdgesGeometry(volume),new LineBasicMaterial({color:'#ffe3a0',toneMapped:false}))
  ghost.add(fill,edges)
  const intake = new Group()
  const intakeMaterial = new MeshBasicMaterial({color:colors.air,toneMapped:false})
  const intakeHeight = 42*pitch
  for (const x of [-1,1]) for (const y of [-1,1]) {
    const tick = new Mesh(new BoxGeometry(.052,.008,.014),intakeMaterial)
    tick.position.set(x*(faceWidth/2+.013),y*intakeHeight/2,0)
    const border = new Mesh(new BoxGeometry(.006,intakeHeight,.013),intakeMaterial)
    border.position.x = x*(faceWidth/2+.04)
    intake.add(tick)
    if (y===1) intake.add(border)
  }
  intake.visible = false
  scene.add(footprint,ghost,intake)

  const camera = new OrthographicCamera(-1,1,1,-1,.05,100)
  const controls = new OrbitControls(camera,canvas)
  controls.enablePan = false
  controls.enableZoom = false
  controls.rotateSpeed = .55
  controls.minAzimuthAngle = -.62
  controls.maxAzimuthAngle = .82
  const overview = new Vector3(0,1.21,-.18)
  const point = new Vector3()
  const nearest = new Raycaster()
  const mouse = new Vector2()
  let width = 1, height = 1, frame = 0, zoom = 1, ready = true
  let view: View = 'iso', selected: RackId = 'R01', mode: Mode = 'cooling', focus: Focus = null
  let pointer: {id:number; x:number; y:number} | null = null

  function fit() {
    const ratio = width/height
    const rotation = camera.quaternion.clone().invert()
    let field = 0
    for (const corner of corners) {
      point.copy(corner).sub(overview).applyQuaternion(rotation)
      field = Math.max(field,Math.abs(point.x)/ratio,Math.abs(point.y))
    }
    field = view === 'front' ? Math.max(1.24,.64/ratio) : field*(width < 550 ? 1.09 : 1.16)
    camera.left = -field*ratio
    camera.right = field*ratio
    camera.top = field
    camera.bottom = -field
    camera.zoom = zoom
    camera.updateProjectionMatrix()
  }

  function placeMarkers() {
    const rect = stage.getBoundingClientRect()
    const blocked = [...stage.querySelectorAll('.stage-caption,.legend')].map(node => node.getBoundingClientRect())
    const placements: {x:number;y:number;w:number}[] = []
    const ids = [...labels.keys()].sort((a,b) => Number(b===selected)-Number(a===selected))
    for (const id of ids) {
      const label = labels.get(id)!
      const isRack = rackIds.includes(id as RackId)
      const isCdu = id.startsWith('CDU')
      const show = view === 'front' ? id === selected
        : isRack || (isCdu ? mode === 'cooling' && focus !== 'air' && racks[selected].cdu === id
          : mode === 'power' && (!focus || focus === id))
      point.fromArray(markers[id])
      if (view === 'plan' && isRack) point.z -= .65
      point.project(camera)
      const x = (point.x*.5+.5)*width, y = (.5-point.y*.5)*height
      const w = isCdu ? 34 : 25
      const shift = show && [0,24,-24,46,-46].find(d => {
        const cy = y+d
        return x>w+2 && x<width-w-2 && cy>16 && cy<height-16 && y>0 && y<height &&
          !placements.some(other => Math.abs(other.x-x)<other.w+w+4 && Math.abs(other.y-cy)<28) &&
          !blocked.some(item => x+w>item.left-rect.left && x-w<item.right-rect.left &&
            cy+12>item.top-rect.top && cy-12<item.bottom-rect.top)
      })
      label.hidden = shift === false || shift === undefined
      if (shift === false || shift === undefined) continue
      label.style.left = x+'px'
      label.style.top = y+shift+'px'
      label.style.setProperty('--stem',Math.abs(shift)+'px')
      label.dataset.stem = shift > 0 ? 'above' : 'below'
      placements.push({x,y:y+shift,w})
    }
  }

  function invalidate() {
    if (frame || !ready) return
    frame = requestAnimationFrame(() => {
      frame = 0
      if (!ready) return
      camera.updateMatrixWorld()
      placeMarkers()
      renderer.render(scene,camera)
    })
  }

  function recenter() {
    const next = overview.clone()
    if (view === 'front') next.set(racks[selected].x,1.06,rackZ)
    else if (zoom>1) {
      const rack = racks[selected]
      const target = mode === 'cooling' && focus !== 'air'
        ? new Vector3(cdus[rack.cdu].x,cduHeight+.41,cduZ)
        : new Vector3(rack.x,mode === 'power' ? rackHeight+.30 : 1.05,rackZ)
      next.lerp(target,Math.min(1,(zoom-1)*.68))
    }
    camera.position.add(next.clone().sub(controls.target))
    controls.target.copy(next)
    controls.update()
    fit()
    invalidate()
  }
  function setView(next: View) {
    view = next
    zoom = 1
    const position: Point = view === 'iso' ? [9.3,12.6,22] : view === 'plan' ? [0,25,-.179] : [racks[selected].x,1.09,14]
    camera.position.set(...position)
    if (view === 'front') controls.target.set(racks[selected].x,1.06,rackZ)
    else controls.target.copy(overview)
    controls.enableRotate = view === 'iso'
    controls.minAzimuthAngle = view === 'iso' ? -.62 : 0
    controls.maxAzimuthAngle = view === 'iso' ? .82 : 0
    controls.minPolarAngle = view === 'iso' ? .48 : 0
    controls.maxPolarAngle = view === 'iso' ? 1.22 : view === 'plan' ? .001 : Math.PI/2
    controls.update()
    fit()
    invalidate()
  }

  function update(id: RackId, nextMode: Mode, placement: Range|null, nextFocus: Focus) {
    if (selected !== id || mode !== nextMode || focus !== nextFocus) zoom = 1
    selected = id
    mode = nextMode
    focus = nextFocus
    stage.dataset.focus = focus ?? mode
    footprint.position.set(racks[id].x,0,rackZ)
    ghost.visible = mode === 'space' && !!placement
    if (placement) {
      ghost.scale.y = placement[1]-placement[0]+1
      ghost.position.set(racks[id].x,rackBase+(placement[0]-1+ghost.scale.y*.5)*pitch,rackZ+faceZ+.046)
    }
    intake.visible = mode === 'cooling' && focus === 'air'
    intake.position.set(racks[id].x,rackBase+intakeHeight/2,rackZ+faceZ+.049)
    for (const path of powerPaths) path.select(id,mode === 'power' && (!focus || focus === path.side))
    for (const [cdu,paths] of coolantPaths)
      for (const select of paths) select(mode === 'cooling' && focus !== 'air' && racks[id].cdu === cdu)
    recenter()
  }

  const resourceNames: [string,MarkerId][] = [
    ...rackIds.map(id => ['Rack_'+id,id] as [string,MarkerId]),
    ['Panel_A','A'],['Panel_B','B'],['CDU-01','CDU-01'],['CDU-02','CDU-02'],
  ]
  canvas.addEventListener('pointerdown',event => {
    if (event.isPrimary && event.button===0) pointer = {id:event.pointerId,x:event.clientX,y:event.clientY}
  })
  canvas.addEventListener('pointermove',event => {
    if (pointer?.id===event.pointerId && Math.hypot(pointer.x-event.clientX,pointer.y-event.clientY)>6) pointer = null
  })
  canvas.addEventListener('pointercancel',() => { pointer = null })
  canvas.addEventListener('pointerup',event => {
    if (pointer?.id!==event.pointerId || !ready) return
    pointer = null
    const rect = canvas.getBoundingClientRect()
    nearest.setFromCamera(mouse.set((event.clientX-rect.left)/width*2-1,1-(event.clientY-rect.top)/height*2),camera)
    const closest = nearest.intersectObject(sample,true)[0]
    for (let node:Object3D|null = closest?.object??null; node; node = node.parent) {
      const marker = resourceNames.find(([name]) => name === node!.name)
      if (marker) { select(marker[1]); break }
    }
  })

  controls.addEventListener('change',() => { fit(); invalidate() })
  const resize = () => {
    width = Math.max(stage.clientWidth,1)
    height = Math.max(stage.clientHeight,1)
    renderer.setSize(width,height)
    fit()
    invalidate()
  }
  new ResizeObserver(resize).observe(stage)
  renderer.shadowMap.needsUpdate = true
  canvas.addEventListener('webglcontextlost',event => {
    event.preventDefault()
    ready = false
    labels.forEach(label => { label.hidden = true })
    setStatus('recovering')
  })
  canvas.addEventListener('webglcontextrestored',() => {
    ready = true
    renderer.shadowMap.enabled = true
    renderer.shadowMap.needsUpdate = true
    setStatus('ready')
    resize()
  })
  setView('iso')
  resize()
  setStatus('ready')
  return {
    update,setView,
    zoom: (scale: number) => {
      zoom = Math.min(view === 'front' ? 1.8 : mode === 'space' ? 3.6 : 2.25,Math.max(1,zoom*scale))
      recenter()
    },
  }
}

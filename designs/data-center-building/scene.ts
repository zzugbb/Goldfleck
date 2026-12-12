import {
  ACESFilmicToneMapping, Box3, BoxGeometry, BufferGeometry, DirectionalLight, Float32BufferAttribute,
  Group, HemisphereLight, Mesh, MeshStandardMaterial, Object3D, OrthographicCamera,
  PCFSoftShadowMap, PlaneGeometry, PMREMGenerator, Raycaster, Scene, ShadowMaterial,
  Vector2, Vector3, WebGLRenderer,
} from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import layout from './layout.json' with { type: 'json' }

export type Entry = keyof typeof layout.entries
export type View = 'whole' | 'upper' | 'ground' | 'roof' | Entry

const modelUrl = new URL('./building.glb', import.meta.url)

type GroundPoint = [number, number, number]
type GroundQuad = [GroundPoint, GroundPoint, GroundPoint, GroundPoint]

/** The approaches belong to the placement example and use the model's embedded concrete maps. */
export function demoGround(concrete?: MeshStandardMaterial) {
  const site = new Group()
  const base = new MeshStandardMaterial({ color: '#968f7e', roughness: .97 })
  const path = new MeshStandardMaterial({
    color: '#bdc2c1', map: concrete?.map ?? null, normalMap: concrete?.normalMap ?? null,
    normalScale: new Vector2(.14,.14), roughness: .87,
  })
  const road = path.clone()
  road.color.set('#818989')
  road.normalScale.set(.20,.20)
  const paint = new MeshStandardMaterial({ color: '#e5dfca', roughness: .88 })
  function block(name: string, x: number, y: number, z: number, w: number, h: number, d: number, material: MeshStandardMaterial) {
    const piece = new Mesh(new BoxGeometry(w, h, d), material)
    piece.name = name
    piece.position.set(x, y, z)
    piece.receiveShadow = true
    site.add(piece)
  }
  function surface(name: string, quads: GroundQuad[], material: MeshStandardMaterial, scale: number, onPavement = false) {
    const positions: number[] = [], uv: number[] = []
    for (const quad of quads) {
      for (const triangle of [[0,1,2],[0,2,3]]) {
        if (onPavement && triangle.every(i => quad[i][1] === 0)) continue
        for (const i of triangle) {
          const [x,y,z] = quad[i]
          positions.push(x,y,z)
          uv.push(x/scale,-z/scale)
        }
      }
    }
    const geometry = new BufferGeometry()
    geometry.setAttribute('position',new Float32BufferAttribute(positions,3))
    geometry.setAttribute('uv',new Float32BufferAttribute(uv,2))
    geometry.computeVertexNormals()
    const mesh = new Mesh(geometry,material)
    mesh.name = name
    mesh.castShadow = mesh.receiveShadow = true
    site.add(mesh)
  }
  // A continuous bed is visible through the 8 mm recessed pavement joints.
  block('Pavement bed',1.45,-.181,1.15,36,.346,23.4,base)
  const panels: GroundQuad[] = []
  const west = -16.55, east = 15.56, north = 9.60, south = 12.85
  surface('Building bearing surface',[[[west,0,-10.55],[west,0,north],[east,0,north],[east,0,-10.55]]],path,1.36)
  for (let i = 0; i < 16; i++) {
    const left = west+(east-west)*i/16+.004
    const right = west+(east-west)*(i+1)/16-.004
    for (let j = 0; j < 2; j++) {
      const back = north+(south-north)*j/2+.004
      const front = north+(south-north)*(j+1)/2-.004
      panels.push([[left,0,back],[left,0,front],[right,0,front],[right,0,back]])
    }
  }
  surface('Walkway panels',panels,path,1.36)
  surface('Service approach pavement',[[[east,0,-10.55],[east,0,south],[19.45,0,south],[19.45,0,-10.55]]],road,1.65)
  const delivery = layout.entries.service
  const half = delivery.opening[0]/2+.42, flare = .65, dash = 1.17
  for (let z = -8.85; z < 12.4; z += 2.64) {
    if (Math.abs(z-delivery.position[2]) > half+flare+dash/2) {
      block('Service road marking',18.63,.0006,z,.073,.0012,dash,paint)
    }
  }

  const [x,y,z] = layout.entries.walk.position
  const width = layout.entries.walk.opening[0]/2+.32
  const stations = [[-width-2.28,0],[-width,y-.003],[width,y-.003],[width+2.28,0]]
  const walk: GroundQuad[] = []
  for (let i = 1; i < stations.length; i++) {
    const [a,ha] = stations[i-1], [b,hb] = stations[i]
    // A landing in front of the door meets the walkway in both directions.
    walk.push([[x+a,ha,z+.02],[x+a,ha*.96,z+1.68],[x+b,hb*.96,z+1.68],[x+b,hb,z+.02]])
    walk.push([[x+a,ha*.96,z+1.68],[x+a,0,z+3.05],[x+b,0,z+3.05],[x+b,hb*.96,z+1.68]])
  }
  surface('Walk entrance landing and slopes',walk,path,1.12,true)

  const [sx,sy,sz] = delivery.position
  const toe = sx+3.19, at = sx+.02
  surface('Equipment apron and side flares',[
    [[at,sy-.003,sz-half],[at,sy-.003,sz+half],[toe,0,sz+half],[toe,0,sz-half]],
    [[at,0,sz-half-flare],[at,sy-.003,sz-half],[toe,0,sz-half],[toe,0,sz-half-flare]],
    [[at,sy-.003,sz+half],[at,0,sz+half+flare],[toe,0,sz+half+flare],[toe,0,sz+half]],
  ],path,1.29,true)
  return site
}

const corners = (box: Box3) => [box.min.x, box.max.x].flatMap(x =>
  [box.min.y, box.max.y].flatMap(y => [box.min.z, box.max.z].map(z => new Vector3(x,y,z))),
)

export async function mount(host: HTMLElement, onPick: (e: Entry) => void) {
  const { scene: imported } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(modelUrl.href)
  const find = (name: string) => {
    const item = imported.getObjectByName(name)
    if (!item) throw new Error('Missing building node ' + name)
    return item
  }
  const ground = find('LEVEL_01'), upper = find('LEVEL_02'), roof = find('ROOF')
  const entries = { walk: find(layout.entries.walk.node), service: find(layout.entries.service.node) }
  imported.updateMatrixWorld(true)
  // Pick the opening as well as its hardware, including when the shutter is raised.
  const apertures = (Object.keys(entries) as Entry[]).map(key => {
    const [width,height] = layout.entries[key].opening
    const target = new Mesh(new PlaneGeometry(width,height))
    entries[key].getWorldPosition(target.position)
    entries[key].getWorldQuaternion(target.quaternion)
    target.position.y += height/2
    target.userData.entry = key
    target.updateMatrixWorld(true)
    return target
  })
  const scene = new Scene()
  let concrete: MeshStandardMaterial | undefined
  find('Ground_slab').traverse(part => {
    if (part instanceof Mesh && part.material instanceof MeshStandardMaterial && part.material.map) concrete = part.material
  })
  const site = demoGround(concrete)
  const pickable = [imported,site,...apertures]
  const groundShadow = new Mesh(new PlaneGeometry(125,125), new ShadowMaterial({ opacity: .23, color: '#27372e' }))
  groundShadow.rotation.x = -Math.PI/2
  groundShadow.position.y = -.356
  groundShadow.receiveShadow = true
  scene.add(imported, site, groundShadow)
  scene.updateMatrixWorld(true)
  const fullBounds = new Box3().setFromObject(imported).union(new Box3().setFromObject(site))
  const groundBounds = new Box3().setFromObject(ground)
  const floorsBounds = groundBounds.clone().union(new Box3().setFromObject(upper))
  imported.traverse(item => {
    if (!(item instanceof Mesh)) return
    item.receiveShadow = true
    item.castShadow = !item.userData.noShadow && !item.userData.name?.includes('replaceable graphic')
  })

  const renderer = new WebGLRenderer({ antialias: true, alpha: true })
  renderer.setClearAlpha(0)
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.85))
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.toneMappingExposure = .97
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFSoftShadowMap
  const anisotropy = Math.min(8,renderer.capabilities.getMaxAnisotropy())
  imported.traverse(node => {
    if (node instanceof Mesh && node.material instanceof MeshStandardMaterial && node.material.map) {
      node.material.map.anisotropy = anisotropy
    }
  })
  const env = new RoomEnvironment()
  const pmrem = new PMREMGenerator(renderer)
  scene.environment = pmrem.fromScene(env,.04).texture
  scene.environmentIntensity = .51
  env.dispose()
  pmrem.dispose()
  const sun = new DirectionalLight('#fff0d3', 2.3)
  sun.position.set(17,29,22)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048,2048)
  sun.shadow.camera.left = sun.shadow.camera.bottom = -24
  sun.shadow.camera.right = sun.shadow.camera.top = 24
  sun.shadow.camera.far = 95
  sun.shadow.normalBias = .018
  sun.shadow.bias = -.00023
  const fill = new DirectionalLight('#cfe1f4',.48)
  fill.position.set(-9,14,-8)
  scene.add(sun,fill,new HemisphereLight('#f8f7e4','#787e70',.95))
  const canvas = renderer.domElement
  canvas.tabIndex = 0
  canvas.title = '拖动旋转，Shift 拖动平移，滚轮缩放。触屏可双指平移或缩放。'
  canvas.setAttribute('aria-label','机房楼三维模型。方向键旋转，Shift 加方向键平移，加号和减号缩放。')
  host.append(canvas)
  const camera = new OrthographicCamera(-1,1,1,-1,.06,230)
  const controls = new OrbitControls(camera,canvas)
  controls.zoomToCursor = true
  controls.maxPolarAngle = Math.PI/2-.028
  controls.minPolarAngle = .015
  controls.minZoom = .49
  controls.maxZoom = 5.5
  controls.rotateSpeed = .62

  const framing = new Box3(), projected = new Vector3()
  const ray = new Raycaster(), spot = new Vector2()
  let width = host.clientWidth || 1, height = host.clientHeight || 1, frame = 0
  let boundary = fullBounds
  function schedule() {
    if (!frame) frame = requestAnimationFrame(() => { frame=0; renderer.render(scene,camera) })
  }
  function fit() {
    camera.updateMatrixWorld(true)
    framing.makeEmpty()
    for (const p of corners(boundary)) framing.expandByPoint(projected.copy(p).applyMatrix4(camera.matrixWorldInverse))
    const aspect = width/height
    const padding = width < 560 ? 1.17 : 1.10
    const half = Math.max(.5, (framing.max.x-framing.min.x)/2, (framing.max.y-framing.min.y)/2*aspect)*padding
    const [x,y] = framing.getCenter(projected).toArray()
    camera.left=x-half
    camera.right=x+half
    camera.bottom=y-half/aspect
    camera.top=y+half/aspect
    camera.updateProjectionMatrix()
  }
  function show(view: View) {
    const entry = view === 'walk' || view === 'service' ? entries[view] : undefined
    upper.visible = view !== 'ground'
    roof.visible = view !== 'ground' && view !== 'upper'
    const offset = new Vector3(25,22,34)
    boundary = fullBounds
    if (view === 'upper' || view === 'ground') {
      boundary = view === 'upper' ? floorsBounds : groundBounds
      offset.set(16,39,20)
    }
    if (view === 'roof') {
      boundary = new Box3().setFromObject(roof)
      offset.set(16,38,-22)
    }
    if (entry) {
      boundary = new Box3().setFromObject(entry)
      if (view === 'walk') {
        boundary.max.z += 1.10
        offset.set(4.2,2.45,11.4)
      } else {
        boundary.max.x += 1.50
        offset.set(12.0,3.9,5.6)
      }
    }
    boundary.getCenter(controls.target)
    camera.position.copy(controls.target).add(offset)
    controls.update()
    camera.zoom=1
    fit()
    schedule()
  }
  function zoom(factor: number) {
    camera.zoom = Math.min(controls.maxZoom,Math.max(controls.minZoom,camera.zoom*factor))
    camera.updateProjectionMatrix()
    schedule()
  }
  function resize() {
    width=host.clientWidth || 1
    height=host.clientHeight || 1
    renderer.setSize(width,height,false)
    fit()
    schedule()
  }

  controls.addEventListener('change',schedule)
  let pointer: { x: number; y: number; id: number } | undefined
  canvas.addEventListener('pointerdown',e => {
    pointer = e.isPrimary && e.button === 0 ? { x:e.clientX,y:e.clientY,id:e.pointerId } : undefined
  })
  canvas.addEventListener('pointercancel',() => { pointer=undefined })
  canvas.addEventListener('pointermove',e => {
    if (pointer?.id === e.pointerId && Math.hypot(e.clientX-pointer.x,e.clientY-pointer.y)>6) pointer=undefined
  })
  canvas.addEventListener('pointerup',e => {
    const start=pointer
    pointer=undefined
    if (!start || e.pointerId !== start.id || Math.hypot(e.clientX-start.x,e.clientY-start.y)>6) return
    const rectangle=canvas.getBoundingClientRect()
    spot.set((e.clientX-rectangle.left)/rectangle.width*2-1,1-(e.clientY-rectangle.top)/rectangle.height*2)
    ray.setFromCamera(spot,camera)
    const hit=ray.intersectObjects(pickable,true).find(({object}) => {
      for (let current: Object3D | null = object; current; current=current.parent) if (!current.visible) return false
      return true
    })
    for (let current=hit?.object; current; current=current.parent ?? undefined) {
      const entry=current.userData.entry
      if (entry === 'walk' || entry === 'service') { onPick(entry); return }
    }
  })
  canvas.addEventListener('keydown',e => {
    if (['+','=','-'].includes(e.key)) {
      e.preventDefault()
      zoom(e.key === '-' ? 1/1.22 : 1.22)
      return
    }
    const azimuth=['ArrowLeft','ArrowRight'].indexOf(e.key)
    const altitude=['ArrowUp','ArrowDown'].indexOf(e.key)
    if (azimuth < 0 && altitude < 0) return
    e.preventDefault()
    if (e.shiftKey) {
      const stride = .07*Math.min(camera.right-camera.left,camera.top-camera.bottom)/camera.zoom
      const shift = new Vector3(azimuth < 0 ? 0 : azimuth ? 1 : -1, altitude < 0 ? 0 : altitude ? -1 : 1, 0)
        .applyQuaternion(camera.quaternion).multiplyScalar(stride)
      camera.position.add(shift)
      controls.target.add(shift)
      controls.update()
      schedule()
      return
    }
    const orbit=camera.position.clone().sub(controls.target)
    const radius=orbit.length()
    const theta=Math.atan2(orbit.x,orbit.z)+ (azimuth < 0 ? 0 : azimuth ? .10 : -.10)
    const phi=Math.min(controls.maxPolarAngle,Math.max(controls.minPolarAngle,
      Math.acos(orbit.y/radius)+ (altitude < 0 ? 0 : altitude ? .081 : -.081)))
    camera.position.setFromSphericalCoords(radius,phi,theta).add(controls.target)
    controls.update()
    schedule()
  })
  show('whole')
  resize()
  new ResizeObserver(resize).observe(host)
  return {show,zoom}
}

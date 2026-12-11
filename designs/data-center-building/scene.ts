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
import layout from './layout.json'

export type Entry = keyof typeof layout.entries
export type View = 'whole' | 'upper' | 'ground' | 'roof' | Entry

const modelUrl = new URL('./building.glb', import.meta.url)

function demoGround() {
  const site = new Group()
  const slab = new MeshStandardMaterial({ color: '#9e9989', roughness: .98 })
  const road = new MeshStandardMaterial({ color: '#63706a', roughness: .97 })
  const path = new MeshStandardMaterial({ color: '#b8b2a1', roughness: .93 })
  const metal = new MeshStandardMaterial({ color: '#657168', roughness: .70, metalness: .36 })
  const mark = new MeshStandardMaterial({ color: '#d8d3bc', roughness: .90 })
  function block(x: number, y: number, z: number, w: number, h: number, d: number, mat: MeshStandardMaterial) {
    const piece = new Mesh(new BoxGeometry(w, h, d), mat)
    piece.position.set(x, y, z)
    piece.castShadow = piece.receiveShadow = true
    site.add(piece)
  }
  block(1.45, -.179, 1.15, 36.0, .35, 23.4, slab)
  block(17.50, -.018, 1.15, 3.89, .029, 23.4, road)
  block(-.25, -.009, 11.65, 32.02, .013, 2.38, path)
  block(-.25, .006, 12.09, 32.02, .016, .062, metal)
  for (let i = 0; i < 16; i++) {
    block(-15.3 + i * 2, .005, 11.56, .029, .014, 1.01, metal)
  }
  for (let z = -8.85; z < 12.4; z += 2.64) {
    const delivery = layout.entries.service
    if (Math.abs(z - delivery.position[2]) > delivery.opening[0]/2+.82) {
      block(18.63, .002, z, .073, .008, 1.17, mark)
    }
  }

  for (const [key, entry] of Object.entries(layout.entries)) {
    const [x, y, z] = entry.position
    const outward = new Vector3(entry.direction[0], 0, entry.direction[2])
    const across = new Vector3(outward.z, 0, -outward.x).multiplyScalar((key === 'walk' ? 2.38 : 4.46) / 2)
    const near = new Vector3(x, y, z).addScaledVector(outward, -.035)
    const far = new Vector3(x, .005, z).addScaledVector(outward, key === 'walk' ? 2.16 : 3.19)
    const corners = [near.clone().add(across), near.clone().sub(across), far.clone().sub(across), far.clone().add(across)]
    const bottom = corners.map(point => point.clone().setY(-.021))
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new Float32BufferAttribute([...corners, ...bottom].flatMap(point => point.toArray()), 3))
    geometry.setIndex([0,1,2, 0,2,3, 1,0,4, 1,4,5, 2,1,5, 2,5,6, 3,2,6, 3,6,7, 0,3,7, 0,7,4])
    const surface = geometry.toNonIndexed()
    surface.computeVertexNormals()
    const ramp = new Mesh(surface, path)
    ramp.castShadow = ramp.receiveShadow = true
    site.add(ramp)
  }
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
  const pickable = [imported,...apertures]
  const scene = new Scene()
  const site = demoGround()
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
  renderer.toneMappingExposure = 1.03
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFSoftShadowMap
  const env = new RoomEnvironment()
  const pmrem = new PMREMGenerator(renderer)
  scene.environment = pmrem.fromScene(env,.04).texture
  scene.environmentIntensity = .72
  env.dispose()
  pmrem.dispose()
  const sun = new DirectionalLight('#fff0d3', 2.3)
  sun.position.set(17,29,22)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048,2048)
  sun.shadow.camera.left = sun.shadow.camera.bottom = -24
  sun.shadow.camera.right = sun.shadow.camera.top = 24
  sun.shadow.camera.far = 95
  sun.shadow.normalBias = .045
  sun.shadow.bias = -.00023
  const fill = new DirectionalLight('#cfe1f4',.66)
  fill.position.set(-9,14,-8)
  scene.add(sun,fill,new HemisphereLight('#f8f7e4','#787e70',1.65))
  const canvas = renderer.domElement
  canvas.tabIndex = 0
  canvas.setAttribute('aria-label','机房楼三维模型。方向键旋转，加号和减号缩放。')
  host.append(canvas)
  const camera = new OrthographicCamera(-1,1,1,-1,.06,230)
  const controls = new OrbitControls(camera,canvas)
  controls.enablePan = false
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

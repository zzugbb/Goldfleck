import {
  ACESFilmicToneMapping, Box3, DirectionalLight, HemisphereLight, Mesh, OrthographicCamera, PCFSoftShadowMap,
  PMREMGenerator, PlaneGeometry, Raycaster, Scene, ShadowMaterial, Spherical, Vector2, Vector3, WebGLRenderer,
  type Object3D, type WebGLRenderTarget,
} from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { cabinetSide, firstSpot, spotIds, spots, type Point, type Spot, type View } from './data'
import { createModel } from './model'

export type CameraPose = { eye: Point; scale: number }

const directions = {
  ArrowLeft: [-.15, 0], ArrowRight: [.15, 0], ArrowUp: [0, -.11], ArrowDown: [0, .11],
} as const

function facing(camera: Vector3, target: Vector3) {
  const x = camera.x - target.x, z = camera.z - target.z
  const alignment = z / Math.hypot(x, z)
  return alignment > .19 ? 'front' : alignment < -.19 ? 'rear' : 'side'
}

export function mountScene(host: HTMLElement, onPick: (id: Spot) => void, onLoss: () => void) {
  let renderer: WebGLRenderer
  try { renderer = new WebGLRenderer({ alpha: true, antialias: true }) }
  catch { host.dataset.state = 'failed'; return }
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.toneMappingExposure = .99
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFSoftShadowMap
  renderer.shadowMap.autoUpdate = false

  const scene = new Scene(), model = createModel()
  scene.add(model.root)
  function shadows(root: Object3D) {
    root.traverse(object => {
      if (!(object instanceof Mesh)) return
      object.castShadow = object.receiveShadow = true
    })
  }
  shadows(model.root)
  const ground = new Mesh(new PlaneGeometry(6, 5), new ShadowMaterial({ opacity: .15 }))
  ground.rotation.x = -Math.PI / 2
  ground.position.y = -.006
  ground.receiveShadow = true
  scene.add(ground)
  const key = new DirectionalLight('#fff2df', 2.25)
  key.position.set(-2, 4, 2.7)
  key.castShadow = true
  key.shadow.mapSize.set(2048, 2048)
  Object.assign(key.shadow.camera, { left: -1.8, right: 1.8, top: 1.8, bottom: -1.8, far: 8 })
  key.shadow.bias = -.00007
  key.shadow.normalBias = .0015
  const back = new DirectionalLight('#dce8ff', 1.65)
  back.position.set(2, 3.4, -3)
  scene.add(key, back, new HemisphereLight('#e4e8ed', '#454744', .85))

  let environment: WebGLRenderTarget | undefined
  function configureEnvironment() {
    const room = new RoomEnvironment(), generator = new PMREMGenerator(renderer)
    try {
      environment?.dispose()
      environment = generator.fromScene(room, .035)
      scene.environment = environment.texture
      scene.environmentIntensity = 1.03
    } finally { generator.dispose(); room.dispose() }
    renderer.shadowMap.needsUpdate = true
  }

  const canvas = renderer.domElement
  canvas.className = 'model-canvas'
  canvas.tabIndex = 0
  canvas.setAttribute('aria-label', '排气阀三维模型，方向键旋转')
  canvas.setAttribute('aria-keyshortcuts', 'ArrowLeft ArrowRight ArrowUp ArrowDown')
  host.prepend(canvas)
  const camera = new OrthographicCamera(-1, 1, 1, -1, .01, 20)
  const controls = new OrbitControls(camera, canvas)
  controls.enablePan = controls.enableZoom = false
  controls.enableDamping = true
  controls.dampingFactor = .25
  controls.rotateSpeed = .58
  controls.minPolarAngle = .45
  controls.maxPolarAngle = 1.57
  canvas.style.touchAction = 'pan-y'
  const raycaster = new Raycaster(), pointer = new Vector2(), point = new Vector3(), neighbor = new Vector3()
  const eye = new Vector3(), sphere = new Spherical()
  const ventBounds = new Map(spotIds.map(id => [id, new Box3().setFromObject(model.vents.get(id)!.root)]))
  const controlsBySpot = new Map(spotIds.map(id => {
    const marker = host.querySelector<HTMLButtonElement>(`[data-marker="${id}"]`)!
    marker.addEventListener('click', () => onPick(id))
    return [id, marker]
  }))
  let active = firstSpot, view: View = 'detail', scale = 1
  let width = 1, height = 1, pending = 0, failed = false
  let down: PointerEvent | undefined

  function queue() {
    if (!pending && !failed) pending = requestAnimationFrame(draw)
  }

  function fit(reset: boolean, savedEye?: Point) {
    if (reset) {
      controls.enableDamping = false
      controls.update()
    } else eye.copy(camera.position).sub(controls.target)
    const { base, eye: direction } = spots[active]
    const ratio = width / height
    const full = view === 'overview'
    const viewWidth = full ? 1.89 : .32
    const viewHeight = full ? 2.58 : .285
    camera.left = -ratio / 2
    camera.right = ratio / 2
    camera.top = .5
    camera.bottom = -.5
    camera.zoom = scale * Math.min(.93 * ratio / viewWidth, .89 / viewHeight)
    camera.updateProjectionMatrix()
    if (full) controls.target.set(0, 1.15, 0)
    else controls.target.set(base[0], base[1] + .045, base[2])
    if (reset) {
      if (savedEye) eye.fromArray(savedEye)
      // The inlet header hides both filter vents in a straight-on view.
      else if (full && cabinetSide(active) === 1) eye.set(-.30, .20, 1)
      else if (full) eye.set(-.36, .22, -1)
      else eye.fromArray(direction)
      eye.normalize().multiplyScalar(4.2)
    }
    camera.position.copy(controls.target).add(eye)
    controls.update()
    controls.enableDamping = true
    syncFace()
  }

  function syncFace() {
    const face = facing(camera.position, controls.target)
    if (view === 'overview' && host.dataset.face !== face) host.dataset.face = face
    return face
  }

  function frontHit() {
    raycaster.setFromCamera(pointer, camera)
    return raycaster.intersectObject(model.root, true)[0]
  }

  function owner(object: Object3D | undefined) {
    for (let node = object; node; node = node.parent ?? undefined) {
      const id = spotIds.find(key => model.vents.get(key)!.root === node)
      if (id) return id
    }
  }

  function drawMarkers(face: ReturnType<typeof facing>) {
    const visible: Spot[] = []
    for (const id of spotIds) {
      const marker = controlsBySpot.get(id)!
      const detail = view === 'detail'
      const markerFace = cabinetSide(id) === 1 ? 'front' : 'rear'
      const eligible = detail ? id === active : face === markerFace
      if (!eligible) { marker.hidden = true; continue }
      const world = model.vents.get(id)!.anchor
      world.getWorldPosition(point)
      const bounds = ventBounds.get(id)!
      const screen = point.clone().project(camera)
      if (Math.abs(screen.x) > .88 || Math.abs(screen.y) > .86) { marker.hidden = true; continue }
      pointer.set(screen.x, screen.y)
      const hit = frontHit()
      const occluded = hit && !bounds.containsPoint(hit.point) && hit.distance + .014 < point.distanceTo(raycaster.ray.origin)
      if (occluded) { marker.hidden = true; continue }
      const x = (screen.x + 1) * width / 2, y = (1 - screen.y) * height / 2
      marker.style.left = `${x}px`
      marker.style.top = `${y}px`
      marker.style.setProperty('--marker-lift', `${Math.max(0, Math.min(13, y - 22))}px`)
      if (!detail && id !== 'pump-header') {
        const other = id === 'filter-left' ? 'filter-right' : 'filter-left'
        model.vents.get(other)!.anchor.getWorldPosition(neighbor).project(camera)
        marker.dataset.align = screen.x < neighbor.x ? 'left' : 'right'
      } else marker.dataset.align = x > width - (detail ? 151 : 55) ? 'left' : 'right'
      marker.hidden = false
      visible.push(id)
    }
    const markers = visible.join(' ')
    if (host.dataset.markers !== markers) host.dataset.markers = markers
  }

  function draw() {
    pending = 0
    if (failed) return
    if (controls.update()) queue()
    try {
      renderer.render(scene, camera)
      drawMarkers(syncFace())
      if (host.dataset.state !== 'ready') host.dataset.state = 'ready'
    } catch { fail() }
  }

  function fail() {
    failed = true
    controls.enabled = false
    if (pending) cancelAnimationFrame(pending)
    pending = 0
    onLoss()
    for (const marker of controlsBySpot.values()) marker.hidden = true
    host.dataset.state = 'failed'
  }

  const minScale = .73
  const maxScale = () => view === 'overview' ? 1.42 : 1.64
  const zoomLimits = () => ({ min: scale === minScale, max: scale === maxScale() })

  function setState(id: Spot, nextView: View, pose?: CameraPose) {
    active = id
    view = nextView
    scale = pose?.scale ?? 1
    host.dataset.spot = id
    host.dataset.view = view
    for (const [key, marker] of controlsBySpot) marker.setAttribute('aria-pressed', String(key === active))
    fit(true, pose?.eye)
    queue()
    return zoomLimits()
  }

  function resize() {
    width = Math.max(1, host.clientWidth)
    height = Math.max(1, host.clientHeight)
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2, Math.sqrt(2_000_000 / (width * height))))
    renderer.setSize(width, height, false)
    fit(false)
    queue()
  }

  canvas.addEventListener('pointerdown', event => { if (event.isPrimary) down = event })
  canvas.addEventListener('pointercancel', () => { down = undefined })
  canvas.addEventListener('pointerup', event => {
    const start = down
    down = undefined
    if (!start || failed || start.pointerId !== event.pointerId || Math.hypot(start.clientX - event.clientX, start.clientY - event.clientY) > 6) return
    const bounds = canvas.getBoundingClientRect()
    pointer.set(2 * (event.clientX - bounds.left) / bounds.width - 1, 1 - 2 * (event.clientY - bounds.top) / bounds.height)
    const id = owner(frontHit()?.object)
    if (id) onPick(id)
  })
  canvas.addEventListener('keydown', event => {
    const direction = directions[event.key as keyof typeof directions]
    if (!direction || failed || event.ctrlKey || event.altKey || event.metaKey) return
    event.preventDefault()
    sphere.setFromVector3(eye.copy(camera.position).sub(controls.target))
    sphere.theta += direction[0]
    sphere.phi += direction[1]
    camera.position.copy(eye.setFromSpherical(sphere).add(controls.target))
    controls.update()
    queue()
  })
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault()
    scene.environment = null
    environment = undefined
    fail()
  })
  canvas.addEventListener('webglcontextrestored', () => {
    try { configureEnvironment(); failed = false; controls.enabled = true; queue() }
    catch { fail() }
  })
  controls.addEventListener('change', queue)
  configureEnvironment()
  new ResizeObserver(resize).observe(host)
  fit(true)
  resize()
  void new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
    .loadAsync(new URL('../filter-access/frame.glb', import.meta.url).href)
    .then(({ scene: frame }) => {
      shadows(frame)
      model.root.add(frame)
      host.dataset.frame = 'ready'
      renderer.shadowMap.needsUpdate = true
      queue()
    }).catch(() => { host.dataset.frame = 'failed' })

  return {
    setState,
    getPose: (): CameraPose => ({
      eye: camera.position.clone().sub(controls.target).toArray(),
      scale,
    }),
    reset: () => { scale = 1; fit(true); queue() },
    zoom: (direction: number) => {
      scale = Math.max(minScale, Math.min(maxScale(), scale * 1.18 ** direction))
      fit(false)
      queue()
      return zoomLimits()
    },
  }
}

import {
  ACESFilmicToneMapping, Box3, BufferGeometry, DirectionalLight, DoubleSide, Float32BufferAttribute,
  Group, HemisphereLight, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, OrthographicCamera, PCFSoftShadowMap,
  PlaneGeometry, PMREMGenerator, Raycaster, Scene, ShadowMaterial, Vector2, Vector3, WebGLRenderer,
} from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { isIsolated, routes, signs, type Part, type Point, type Route, type View } from './data'

const ids = Object.keys(signs) as Part[]
const toWorld = ([x, y, height]: Point) => new Vector3(x, height, -y)
const modelUrl = new URL('./wayfinding.glb', import.meta.url)
const corners = (box: Box3) => [box.min.x, box.max.x].flatMap(x =>
  [box.min.y, box.max.y].flatMap(y => [box.min.z, box.max.z].map(z => new Vector3(x, y, z))),
)

function lane(route: Route) {
  const { points, color } = routes[route]
  const way = points.map(toWorld)
  const layer = new Group()
  const terminal = new Group()
  layer.add(terminal)
  for (const [width, tint, rise] of [[.115, '#f5f3df', 0], [.073, color, .003]] as const) {
    const vertices: number[] = []
    function triangle(...points: Vector3[]) {
      for (const point of points) vertices.push(point.x, point.y + rise, point.z)
    }
    for (let i = 0; i < way.length - 1; i++) {
      const start = way[i], end = way[i + 1]
      const length = start.distanceTo(end)
      const side = new Vector3(end.z - start.z, 0, start.x - end.x).normalize().multiplyScalar(width / 2)
      for (let along = .012; along < length - .055; along += .251) {
        const a = start.clone().lerp(end, along / length)
        const b = start.clone().lerp(end, Math.min(along + .165, length - .044) / length)
        const a1 = a.clone().add(side), a2 = a.clone().sub(side)
        const b1 = b.clone().add(side), b2 = b.clone().sub(side)
        triangle(a1, b1, a2)
        triangle(a2, b1, b2)
      }
    }
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3))
    layer.add(new Mesh(geometry, new MeshBasicMaterial({ color: tint, side: DoubleSide, toneMapped: false })))
    vertices.length = 0
    const end = way.at(-1)!.clone()
    const heading = end.clone().sub(way.at(-2)!).normalize()
    const side = new Vector3(heading.z, 0, -heading.x).normalize().multiplyScalar(width * 1.15)
    const heel = end.clone().addScaledVector(heading, -.20)
    triangle(end, heel.clone().add(side), heel.clone().sub(side))
    const marker = new BufferGeometry()
    marker.setAttribute('position', new Float32BufferAttribute(vertices, 3))
    const tip = new Mesh(marker, new MeshBasicMaterial({ color: tint, side: DoubleSide, toneMapped: false }))
    tip.renderOrder = 3
    terminal.add(tip)
  }
  layer.visible = false
  return { layer, terminal }
}

export async function mount(host: HTMLElement, onPick: (part: Part) => void) {
  const model = (await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(modelUrl.href)).scene
  model.updateMatrixWorld(true)
  const anchors = new Map<Part, Object3D>()
  const all: Vector3[] = []
  model.traverse(node => {
    if (ids.includes(node.userData.part)) anchors.set(node.userData.part, node)
    if (!(node instanceof Mesh)) return
    const face = node.userData.name?.startsWith('Replaceable face')
    const materials = Array.isArray(node.material) ? node.material : [node.material]
    node.castShadow = !face && materials.every(mat => !mat.transparent)
    node.receiveShadow = true
    node.geometry.computeBoundingBox()
    all.push(...corners(node.geometry.boundingBox!).map(point => point.applyMatrix4(node.matrixWorld)))
  })
  if (anchors.size !== ids.length) throw new Error('Missing mounted sign nodes')

  const renderer = new WebGLRenderer({ antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.8))
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.10
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFSoftShadowMap
  renderer.setClearAlpha(0)
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())
  model.traverse(node => {
    if (!(node instanceof Mesh) || !node.userData.name?.startsWith('Replaceable face')) return
    if (node.material instanceof MeshStandardMaterial && node.material.map) {
      node.material.map.anisotropy = anisotropy
      node.material.map.needsUpdate = true
    }
  })
  const canvas = renderer.domElement
  canvas.tabIndex = 0
  canvas.setAttribute('aria-label', '园区导视模型。方向键旋转，加号和减号缩放。')
  host.append(canvas)

  const scene = new Scene()
  const generator = new PMREMGenerator(renderer)
  const interior = new RoomEnvironment()
  scene.environment = generator.fromScene(interior, .032).texture
  scene.environmentIntensity = .64
  interior.dispose()
  generator.dispose()
  const sun = new DirectionalLight('#fff1d9', 2.55)
  sun.position.set(-5.4, 11, 6.75)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.camera.left = sun.shadow.camera.bottom = -8
  sun.shadow.camera.right = sun.shadow.camera.top = 8
  sun.shadow.camera.far = 31
  sun.shadow.normalBias = .009
  sun.shadow.bias = -.00024
  const cool = new DirectionalLight('#c6d7ee', .59)
  cool.position.set(4, 6, -3)
  const floor = new Mesh(new PlaneGeometry(48, 48), new ShadowMaterial({ color: '#23352f', opacity: .23 }))
  floor.rotation.x = -Math.PI / 2
  floor.receiveShadow = true
  const trails = { walk: lane('walk'), service: lane('service') }
  const isolated = new Group()
  scene.add(model, isolated, floor, sun, cool, trails.walk.layer, trails.service.layer, new HemisphereLight('#f5f4e6', '#7b887b', 1.25))

  const camera = new OrthographicCamera(-1, 1, 1, -1, .02, 100)
  const controls = new OrbitControls(camera, canvas)
  controls.enablePan = false
  controls.rotateSpeed = .64
  controls.minZoom = .47
  controls.maxZoom = 7
  controls.minPolarAngle = .002
  let view: View = 'overview', width = 1, height = 1, frame = 0
  let fitPoints = all
  const raycaster = new Raycaster(), cursor = new Vector2()
  const projected = new Vector3()
  const framing = new Box3()
  const bounds = new Box3()
  const unit = new Vector3(0, 1, 0)

  function schedule() {
    if (frame) return
    frame = requestAnimationFrame(() => { frame = 0; renderer.render(scene, camera) })
  }

  function fit() {
    camera.updateMatrixWorld(true)
    framing.makeEmpty()
    for (const point of fitPoints) framing.expandByPoint(projected.copy(point).applyMatrix4(camera.matrixWorldInverse))
    const aspect = width / height
    const isolatedView = isIsolated(view)
    const padding = width < 560 ? (isolatedView ? 1.29 : 1.18) : 1.12
    const halfWidth = Math.max(.25, (framing.max.x - framing.min.x) / 2 * padding,
      (framing.max.y - framing.min.y) / 2 * padding * aspect)
    const x = (framing.min.x + framing.max.x) / 2
    const y = (framing.min.y + framing.max.y) / 2
    camera.left = x - halfWidth
    camera.right = x + halfWidth
    camera.bottom = y - halfWidth / aspect
    camera.top = y + halfWidth / aspect
    camera.updateProjectionMatrix()
  }

  function show(next: View, selected: Part | null, activeRoute: Route | null) {
    view = next
    const detached = isIsolated(view)
    model.visible = !detached
    floor.visible = !detached
    floor.position.y = -.411
    for (const route of ['walk', 'service'] as const) {
      const trail = trails[route]
      trail.layer.visible = !detached && activeRoute === route
      for (const node of trail.terminal.children) {
        if (node instanceof Mesh && node.material instanceof MeshBasicMaterial) node.material.depthTest = view !== 'plan'
      }
    }
    controls.enableRotate = view !== 'plan'
    controls.maxPolarAngle = detached ? 2.27 : 1.57
    isolated.clear()
    const target = new Vector3(0, 1.25, .32)
    let offset = new Vector3(-7.1, 6.05, 12.5)
    fitPoints = all
    if (view === 'plan') offset = new Vector3(0, 18, .016)
    if (selected && view === 'mounted') {
      const part = anchors.get(selected)!
      bounds.setFromObject(part)
      bounds.getCenter(target)
      offset = new Vector3(.16, selected === 'junction' ? .53 : .19, selected === 'junction' ? 4.0 : 1.61)
      offset.applyAxisAngle(unit, signs[selected].rotation * Math.PI / 180)
      fitPoints = corners(bounds)
    }
    if (selected && detached) {
      const part = anchors.get(selected)!.clone()
      part.position.set(0, 0, 0)
      part.quaternion.identity()
      isolated.add(part)
      part.updateMatrixWorld(true)
      let focus = part
      if (view === 'clamp' || view === 'base-plate') {
        const name = view === 'clamp' ? 'Mechanical saddle for panel 1' : 'Four-hole flanged mounting plate'
        part.traverse(node => { if (node.userData.name?.startsWith(name)) focus = node })
      }
      bounds.setFromObject(focus)
      bounds.getCenter(target)
      fitPoints = corners(bounds)
      const behind = view !== 'front'
      offset = new Vector3(behind ? -.40 : .28, .27, behind ? -1.72 : 1.72)
      if (view === 'clamp') offset.set(-.47, .28, -1.07)
      if (view === 'base-plate') offset.set(-.20, .78, -.73)
    }
    controls.target.copy(target)
    camera.position.copy(target).add(offset)
    camera.zoom = 1
    controls.update()
    fit()
    schedule()
  }

  function zoom(factor: number) {
    camera.zoom = Math.max(controls.minZoom, Math.min(controls.maxZoom, camera.zoom * factor))
    camera.updateProjectionMatrix()
    schedule()
  }

  function resize() {
    width = Math.max(1, host.clientWidth)
    height = Math.max(1, host.clientHeight)
    renderer.setSize(width, height, false)
    fit()
    schedule()
  }

  controls.addEventListener('change', schedule)
  let pointer: { x: number; y: number; id: number } | undefined
  canvas.addEventListener('pointerdown', event => {
    pointer = event.isPrimary && event.button === 0 ? { x: event.clientX, y: event.clientY, id: event.pointerId } : undefined
  })
  canvas.addEventListener('pointercancel', () => { pointer = undefined })
  canvas.addEventListener('pointerup', event => {
    const start = pointer
    pointer = undefined
    if (!start || start.id !== event.pointerId || !model.visible ||
      Math.hypot(start.x - event.clientX, start.y - event.clientY) > 6) return
    const bounds = canvas.getBoundingClientRect()
    cursor.set((event.clientX - bounds.left) / bounds.width * 2 - 1, 1 - (event.clientY - bounds.top) / bounds.height * 2)
    raycaster.setFromCamera(cursor, camera)
    const nearest = raycaster.intersectObject(model, true)[0]
    if (!nearest) return
    for (let node: Object3D | null = nearest.object; node; node = node.parent) {
      if (!ids.includes(node.userData.part)) continue
      onPick(node.userData.part)
      return
    }
  })
  canvas.addEventListener('keydown', event => {
    if (['+', '=', '-'].includes(event.key)) {
      event.preventDefault()
      zoom(event.key === '-' ? 1 / 1.23 : 1.23)
      return
    }
    const x = ['ArrowLeft', 'ArrowRight'].indexOf(event.key)
    const y = ['ArrowUp', 'ArrowDown'].indexOf(event.key)
    if (!controls.enableRotate || (x < 0 && y < 0)) return
    event.preventDefault()
    const offset = camera.position.clone().sub(controls.target)
    const radius = offset.length()
    const theta = Math.atan2(offset.x, offset.z) + (x < 0 ? 0 : x ? .10 : -.10)
    const phi = Math.min(controls.maxPolarAngle - .01, Math.max(.02,
      Math.acos(offset.y / radius) + (y < 0 ? 0 : y ? .07 : -.07)))
    camera.position.setFromSphericalCoords(radius, phi, theta).add(controls.target)
    controls.update()
    schedule()
  })
  show('overview', null, null)
  resize()
  new ResizeObserver(resize).observe(host)
  return { show, zoom }
}

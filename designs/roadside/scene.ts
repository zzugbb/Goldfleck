import {
  ACESFilmicToneMapping, Box3, DirectionalLight, HemisphereLight, Mesh, Object3D,
  OrthographicCamera, PCFSoftShadowMap, PlaneGeometry, PropertyBinding, PMREMGenerator, Raycaster,
  Scene, ShadowMaterial, Vector2, Vector3, WebGLRenderer,
} from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { isPart, parts, type Part, type View } from './data'

const partIds = Object.keys(parts) as Part[]
const modelUrl = new URL('./roadside.glb', import.meta.url)
const corners = (box: Box3) => [box.min.x, box.max.x].flatMap(x =>
  [box.min.y, box.max.y].flatMap(y => [box.min.z, box.max.z].map(z => new Vector3(x, y, z))),
)

export async function mountScene(host: HTMLElement, onPick: (part: Part, bounds: Box3) => void, progress: (event: ProgressEvent) => void) {
  const root = (await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(modelUrl.href, progress)).scene
  root.updateMatrixWorld()
  const nodes = new Map<Object3D, Part>()
  const bounds = new Map<Part, Box3>()
  for (const part of partIds) {
    const node = root.getObjectByName(PropertyBinding.sanitizeNodeName(parts[part].node))
    if (!node) throw new Error(`Missing model node: ${parts[part].node}`)
    nodes.set(node, part)
    bounds.set(part, new Box3().setFromObject(node))
  }
  const lamp = root.getObjectByName(parts.lamp.node)!
  const head = lamp.children.find(child => child.name.startsWith('Luminaire-head'))
  const ramp = root.getObjectByName(PropertyBinding.sanitizeNodeName('Dropped approach'))
  if (!head || !ramp) throw new Error('Missing lamp head or dropped approach')
  const detailBounds = { 'lamp-head': new Box3().setFromObject(head), ramp: new Box3().setFromObject(ramp) }
  const extents: Vector3[] = []
  root.traverse(node => {
    if (!(node instanceof Mesh)) return
    const materials = Array.isArray(node.material) ? node.material : [node.material]
    node.castShadow = !materials.some(mat => mat.transparent)
    node.receiveShadow = true
    node.geometry.computeBoundingBox()
    extents.push(...corners(node.geometry.boundingBox!).map(point => point.applyMatrix4(node.matrixWorld)))
    if (/^Parking_curb_(block|east)/.test(node.parent?.name ?? '')) nodes.set(node.parent!, 'straight')
    if (/^Sidewalk-(west|east)/.test(node.parent?.name ?? '')) nodes.set(node.parent!, 'sidewalk')
    if (/^Shrub-\d/.test(node.parent?.name ?? '')) nodes.set(node.parent!, 'shrub')
    if (node.parent?.name === 'Bollard-east') nodes.set(node.parent!, 'bollard')
  })

  const renderer = new WebGLRenderer({ antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.8))
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.03
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFSoftShadowMap
  renderer.setClearAlpha(0)
  const canvas = renderer.domElement
  canvas.tabIndex = 0
  canvas.setAttribute('aria-label', '园区沙盘。方向键旋转，加号和减号缩放。')
  host.append(canvas)

  const scene = new Scene()
  const generator = new PMREMGenerator(renderer)
  const studio = new RoomEnvironment()
  scene.environment = generator.fromScene(studio, .035).texture
  scene.environmentIntensity = .64
  studio.dispose()
  generator.dispose()
  scene.add(root, new HemisphereLight('#f5f4eb', '#8c8a70', 1.22))
  const sun = new DirectionalLight('#fff2db', 2.55)
  sun.position.set(-5.2, 15, 7.0)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.camera.left = sun.shadow.camera.bottom = -9.75
  sun.shadow.camera.right = sun.shadow.camera.top = 9.75
  sun.shadow.camera.far = 34
  sun.shadow.normalBias = .011
  sun.shadow.bias = -.00024
  sun.shadow.radius = 2.0
  scene.add(sun)
  const bounce = new DirectionalLight('#ccd8e4', .66)
  bounce.position.set(5, 4, -6)
  scene.add(bounce)
  const floor = new Mesh(new PlaneGeometry(70, 70), new ShadowMaterial({ color: '#202819', opacity: .23 }))
  floor.rotation.x = -Math.PI / 2
  floor.position.y = -.576
  floor.receiveShadow = true
  scene.add(floor)

  const camera = new OrthographicCamera(-1, 1, 1, -1, .04, 100)
  const controls = new OrbitControls(camera, canvas)
  controls.enablePan = false
  controls.enableDamping = false
  controls.minZoom = .45
  controls.maxZoom = 7
  controls.minPolarAngle = .001
  controls.maxPolarAngle = 1.57
  controls.rotateSpeed = .62
  let active: View = 'overview'
  let width = 1, height = 1
  let requested = 0
  let transition = 0
  let pickables: readonly Vector3[] = extents
  const projected = new Vector3()

  function render() {
    requested = 0
    renderer.render(scene, camera)
  }

  function requestRender() {
    if (!requested) requested = requestAnimationFrame(render)
  }

  function fit(points: readonly Vector3[]) {
    camera.updateMatrixWorld()
    let left = Infinity, right = -Infinity, top = -Infinity, bottom = Infinity
    for (const point of points) {
      projected.copy(point).applyMatrix4(camera.matrixWorldInverse)
      left = Math.min(left, projected.x)
      right = Math.max(right, projected.x)
      bottom = Math.min(bottom, projected.y)
      top = Math.max(top, projected.y)
    }
    const wide = (right - left) * (width < 580 ? 1.16 : 1.12)
    const high = (top - bottom) * (width < 580 ? 1.24 : 1.17)
    const span = Math.max(1.02, wide, high * width / height)
    const centerX = (right + left) / 2
    const centerY = (top + bottom) / 2 - (active === 'plan' ? 0 : .025 * high)
    camera.left = centerX - span / 2
    camera.right = centerX + span / 2
    camera.top = centerY + span * height / width / 2
    camera.bottom = centerY - span * height / width / 2
    camera.updateProjectionMatrix()
  }

  function show(view: View, animate = true, picked?: Box3) {
    if (transition) cancelAnimationFrame(transition)
    transition = 0
    active = view
    const target = new Vector3(0, .45, .45)
    controls.maxPolarAngle = view === 'lamp-head' ? 2.12 : 1.57
    let offset = new Vector3(7.3, 7.9, 12.2)
    pickables = extents
    if (view === 'plan') offset = new Vector3(0, 18, .008)
    else if (view === 'lamp-base') {
      const pole = root.getObjectByName(parts.lamp.node)!
      pole.getWorldPosition(target).add(new Vector3(0, .34, 0))
      offset = new Vector3(.66, .32, .95)
      pickables = corners(new Box3(target.clone().add(new Vector3(-.32, -.35, -.34)),
        target.clone().add(new Vector3(.32, .37, .34))))
    } else if (view === 'ramp' || view === 'lamp-head') {
      const box = detailBounds[view]
      box.getCenter(target)
      offset = view === 'ramp' ? new Vector3(1.48, 1.92, 3.0) : new Vector3(.67, -.58, .83)
      pickables = corners(box)
    } else if (isPart(view)) {
      const box = picked ?? bounds.get(view)!
      box.getCenter(target)
      offset = new Vector3(...parts[view].offset)
      pickables = corners(box)
    }

    const end = target.clone().add(offset)
    const previous = controls.target.clone()
    const start = camera.position.clone()
    const startZoom = camera.zoom
    const instant = !animate || view === 'plan' || matchMedia('(prefers-reduced-motion: reduce)').matches
    controls.enableRotate = view !== 'plan'
    if (instant) {
      controls.target.copy(target)
      camera.position.copy(end)
      camera.zoom = 1
      controls.update()
      fit(pickables)
      requestRender()
      return
    }
    const at = performance.now()
    const frame = (now: number) => {
      const t = Math.min(1, (now - at) / 290)
      const blend = 1 - (1 - t) ** 3
      controls.target.lerpVectors(previous, target, blend)
      camera.position.lerpVectors(start, end, blend)
      camera.zoom = startZoom + (1 - startZoom) * blend
      controls.update()
      fit(pickables)
      requestRender()
      transition = t < 1 ? requestAnimationFrame(frame) : 0
    }
    transition = requestAnimationFrame(frame)
  }

  function resize() {
    width = Math.max(1, host.clientWidth)
    height = Math.max(1, host.clientHeight)
    renderer.setSize(width, height, false)
    fit(pickables)
    requestRender()
  }

  function zoom(by: number) {
    camera.zoom = Math.min(controls.maxZoom, Math.max(controls.minZoom, camera.zoom * by))
    camera.updateProjectionMatrix()
    requestRender()
  }

  controls.addEventListener('change', requestRender)
  controls.addEventListener('start', () => {
    if (transition) cancelAnimationFrame(transition)
    transition = 0
  })
  const raycaster = new Raycaster()
  const pointer = new Vector2()
  let startPointer: { x: number; y: number; id: number } | undefined
  canvas.addEventListener('pointerdown', event => {
    startPointer = event.isPrimary && event.button === 0 ? { x: event.clientX, y: event.clientY, id: event.pointerId } : undefined
  })
  canvas.addEventListener('pointercancel', () => { startPointer = undefined })
  canvas.addEventListener('pointerup', event => {
    const start = startPointer
    startPointer = undefined
    if (!start || event.pointerId !== start.id || Math.hypot(event.clientX - start.x, event.clientY - start.y) > 7) return
    const rect = canvas.getBoundingClientRect()
    pointer.set((event.clientX - rect.left) / rect.width * 2 - 1, 1 - (event.clientY - rect.top) / rect.height * 2)
    raycaster.setFromCamera(pointer, camera)
    const intersection = raycaster.intersectObject(root, true)[0]
    if (!intersection) return
    for (let node: Object3D | null = intersection.object; node; node = node.parent) {
      const part = nodes.get(node)
      if (part) {
        onPick(part, new Box3().setFromObject(node))
        return
      }
    }
  })
  canvas.addEventListener('keydown', event => {
    if (event.key === '+' || event.key === '=' || event.key === '-') {
      event.preventDefault()
      zoom(event.key === '-' ? 1 / 1.23 : 1.23)
      return
    }
    if (!controls.enableRotate) return
    const azimuth = ['ArrowLeft', 'ArrowRight'].indexOf(event.key)
    const elevation = ['ArrowUp', 'ArrowDown'].indexOf(event.key)
    if (azimuth < 0 && elevation < 0) return
    event.preventDefault()
    if (transition) cancelAnimationFrame(transition)
    transition = 0
    const local = camera.position.clone().sub(controls.target)
    const angle = Math.atan2(local.x, local.z) + (azimuth < 0 ? 0 : azimuth === 0 ? -.10 : .10)
    const tilt = Math.min(controls.maxPolarAngle - .02, Math.max(.04, Math.acos(local.y / local.length()) + (elevation < 0 ? 0 : elevation === 0 ? -.08 : .08)))
    const radius = local.length()
    camera.position.setFromSphericalCoords(radius, tilt, angle).add(controls.target)
    controls.update()
    requestRender()
  })

  show('overview', false)
  resize()
  new ResizeObserver(resize).observe(host)
  return { show, zoom }
}

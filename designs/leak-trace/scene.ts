import {
  ACESFilmicToneMapping, Box3, BufferGeometry, Color, DirectionalLight, Group, HemisphereLight,
  Line, LineDashedMaterial, Mesh, MeshBasicMaterial, OrthographicCamera, PlaneGeometry, PMREMGenerator,
  Scene, Vector3, WebGLRenderer,
} from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { buildInstallation, deckHeight } from './installation'
import type { View } from './main'

type CameraAction = 'out' | 'in' | 'reset'
type ModelState = 'loading' | 'ready' | 'error'

interface Frame { target: Vector3; size: Vector3; direction: Vector3; label?: string; point?: Vector3 }

function studio(renderer: WebGLRenderer) {
  const rig = new Scene()
  rig.background = new Color(.23, .26, .25)
  for (const [x, y, z, width, height, intensity] of [
    [-3, 4.6, 2.9, 3.4, 5.3, 2.0],
    [3.2, 3.4, -3.5, 2.5, 4.8, 2.12],
    [.8, 6.1, .65, 3.2, 3.8, 1.7],
  ]) {
    const panel = new Mesh(new PlaneGeometry(width, height), new MeshBasicMaterial({
      color: new Color(intensity * .93, intensity, intensity * .97), toneMapped: false,
    }))
    panel.position.set(x, y, z)
    panel.lookAt(0, .6, 0)
    rig.add(panel)
  }
  const generator = new PMREMGenerator(renderer)
  const result = generator.fromScene(rig, .032)
  generator.dispose()
  for (const panel of rig.children) {
    if (!(panel instanceof Mesh)) continue
    panel.geometry.dispose()
    panel.material.dispose()
  }
  return result
}

function focus(target: Vector3, size: Vector3, direction: Vector3, label?: string, point?: Vector3): Frame {
  return { target, size, direction: direction.normalize(), label, point }
}

function footprint(bounds: Box3) {
  const corners = [
    [bounds.min.x, bounds.min.z], [bounds.max.x, bounds.min.z],
    [bounds.max.x, bounds.max.z], [bounds.min.x, bounds.max.z],
    [bounds.min.x, bounds.min.z],
  ].map(([x, z]) => new Vector3(x, .0013, z))
  const outline = new Line(new BufferGeometry().setFromPoints(corners), new LineDashedMaterial({
    color: '#4a433b', dashSize: .037, gapSize: .021,
  }))
  outline.computeLineDistances()
  return outline
}

export function createScene(host: HTMLElement, pin: HTMLElement, cduUrl: string, onModel: (state: ModelState) => void) {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true })
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.toneMappingExposure = .99
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  renderer.domElement.setAttribute('role', 'img')
  renderer.domElement.setAttribute('aria-label', 'XDU2300 与架空地板下的 LT460 漏液检测回路')
  host.prepend(renderer.domElement)

  const scene = new Scene()
  scene.environment = studio(renderer).texture
  scene.environmentIntensity = .9
  const key = new DirectionalLight('#f4f4e8', 2.65)
  key.position.set(-3.1, 6, 4)
  const rim = new DirectionalLight('#dbf2f3', 1.67)
  rim.position.set(4, 2.4, -3.1)
  scene.add(key, rim, new HemisphereLight('#e7f2ef', '#8c9582', 1.75))

  const installation = buildInstallation()
  const equipment = new Group()
  equipment.position.y = deckHeight
  scene.add(installation.group, equipment)

  const camera = new OrthographicCamera(-1, 1, 1, -1, .005, 35)
  const controls = new OrbitControls(camera, renderer.domElement)
  controls.enablePan = false
  controls.enableDamping = true
  controls.dampingFactor = .16
  controls.zoomSpeed = .7
  controls.maxPolarAngle = Math.PI * .48
  controls.minPolarAngle = .18
  renderer.domElement.style.touchAction = 'pan-y'

  const { modulePosition, clipCenter, endPosition } = installation
  const frames: Record<View, Frame> = {
    overview: focus(new Vector3(0, 1.54, 0), new Vector3(2.86, 3.18, 2.86),
      new Vector3(.74, .49, 1.1), 'XDU2300', new Vector3(0, 1.91, .62)),
    zone: focus(new Vector3(-.15, .13, -.14), new Vector3(2.35, .4, 2.14),
      new Vector3(.41, 1.02, 1.16), 'XDU2300 机位投影', new Vector3(0, .01, .04)),
    module: focus(modulePosition.clone().add(new Vector3(.037, .025, -.002)), new Vector3(.184, .056, .145),
      new Vector3(.28, 1.23, .88)),
    clip: focus(clipCenter.clone().add(new Vector3(0, .002, 0)), new Vector3(.144, .018, .077),
      new Vector3(.18, .72, 1.07)),
    end: focus(endPosition.clone().add(new Vector3(.009, .008, .024)), new Vector3(.111, .028, .151),
      new Vector3(.39, .70, 1.03)),
  }

  let view: View = 'overview'
  let width = 1, height = 1, fitZoom = 1
  let transition: {
    start: number; from: Vector3; origin: Vector3; zoom: number; distance: number;
  } | undefined
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  const coordinate = new Vector3()
  let dirty = true
  let previousBlink = false

  function frameSize(frame: Frame) {
    const right = new Vector3(frame.direction.z, 0, -frame.direction.x).normalize()
    const up = new Vector3().crossVectors(frame.direction, right).normalize()
    const size = frame.size
    const horizontal = Math.abs(right.x) * size.x + Math.abs(right.z) * size.z
    const vertical = Math.abs(up.x) * size.x + Math.abs(up.y) * size.y + Math.abs(up.z) * size.z
    return Math.max(horizontal / (width / height), vertical) * 1.11
  }

  function projection() {
    const ratio = width / height
    camera.left = -ratio / 2
    camera.right = ratio / 2
    camera.bottom = -.5
    camera.top = .5
    camera.updateProjectionMatrix()
    dirty = true
  }

  function positionCamera(frame: Frame, distance: number) {
    controls.target.copy(frame.target)
    camera.position.copy(frame.target).addScaledVector(frame.direction, distance)
    camera.zoom = fitZoom
    controls.update()
    projection()
  }

  function show(next: View, animate = true) {
    view = next
    const frame = frames[next]
    const distance = Math.max(frame.size.length() * 1.42, .22)
    fitZoom = 1 / frameSize(frame)
    controls.minZoom = fitZoom * .63
    controls.maxZoom = fitZoom * 3.2
    equipment.visible = installation.deck.visible = next === 'overview'
    installation.deckContext.visible = next === 'overview' || next === 'zone'
    installation.zone.visible = next === 'zone'
    pin.textContent = frame.label ?? ''
    if (animate && !motion.matches) {
      // Widen the zoom clamp during the change so closeups enter smoothly.
      controls.minZoom = Math.min(camera.zoom, fitZoom) * .63
      controls.maxZoom = Math.max(camera.zoom, fitZoom) * 3.2
      transition = {
        start: performance.now(), from: camera.position.clone(), origin: controls.target.clone(), zoom: camera.zoom, distance,
      }
    } else {
      transition = undefined
      positionCamera(frame, distance)
    }
    dirty = true
  }

  function resize() {
    const newWidth = Math.max(1, host.clientWidth), newHeight = Math.max(1, host.clientHeight)
    if (newWidth === width && newHeight === height) return
    const zoomRatio = camera.zoom / fitZoom
    width = newWidth
    height = newHeight
    renderer.setSize(width, height, false)
    fitZoom = 1 / frameSize(frames[view])
    camera.zoom = fitZoom * zoomRatio
    controls.minZoom = fitZoom * .63
    controls.maxZoom = fitZoom * 3.2
    projection()
  }

  const observer = new ResizeObserver(resize)
  observer.observe(host)
  controls.addEventListener('change', () => { dirty = true })
  controls.addEventListener('start', () => {
    if (transition) show(view, false)
  })

  function cameraAction(action: CameraAction) {
    if (action === 'reset') {
      show(view)
      return
    }
    if (transition) show(view, false)
    const factor = action === 'in' ? 1.3 : 1 / 1.3
    camera.zoom = Math.max(controls.minZoom, Math.min(controls.maxZoom, camera.zoom * factor))
    projection()
  }

  function draw(now: number) {
    requestAnimationFrame(draw)
    const frame = frames[view]
    if (transition) {
      const elapsed = Math.min(1, (now - transition.start) / 490)
      const ease = 1 - Math.pow(1 - elapsed, 3)
      const finalPosition = coordinate.copy(frame.target).addScaledVector(frame.direction, transition.distance)
      camera.position.lerpVectors(transition.from, finalPosition, ease)
      controls.target.lerpVectors(transition.origin, frame.target, ease)
      camera.zoom = Math.exp(Math.log(transition.zoom) * (1 - ease) + Math.log(fitZoom) * ease)
      if (elapsed === 1) {
        transition = undefined
        controls.minZoom = fitZoom * .63
        controls.maxZoom = fitZoom * 3.2
      }
      projection()
    }

    const blink = view === 'module' && (motion.matches || now % 1000 < 710)
    if (blink !== previousBlink) {
      installation.detector.setLeak(true, blink)
      previousBlink = blink
      dirty = true
    }
    controls.update()
    if (!dirty) return
    renderer.render(scene, camera)
    dirty = false

    if (frame.point && !transition && (view !== 'overview' || host.dataset.cdu === 'ready')) {
      const projected = coordinate.copy(frame.point).project(camera)
      const x = (projected.x * .5 + .5) * width, y = (.5 - projected.y * .5) * height
      pin.hidden = x < 54 || x > width - 54 || y < 39 || y > height - 14 || projected.z < -1 || projected.z > 1
      pin.style.left = x + 'px'
      pin.style.top = y + 'px'
    } else pin.hidden = true
  }

  resize()
  show('overview', false)
  requestAnimationFrame(draw)
  onModel('loading')
  void new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(cduUrl).then(({ scene: cdu }) => {
    const bounds = new Box3().setFromObject(cdu)
    cdu.position.y = -bounds.min.y
    equipment.add(cdu)
    installation.zone.add(footprint(bounds))
    onModel('ready')
    dirty = true
  }, () => onModel('error'))

  return { show, cameraAction }
}

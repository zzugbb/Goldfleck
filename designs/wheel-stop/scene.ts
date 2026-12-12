import {
  ACESFilmicToneMapping,
  Box3,
  DirectionalLight,
  HemisphereLight,
  MathUtils,
  Mesh,
  MeshStandardMaterial,
  OrthographicCamera,
  PCFShadowMap,
  PlaneGeometry,
  PMREMGenerator,
  Raycaster,
  Scene,
  ShadowMaterial,
  Spherical,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { bay, parkingAt, setbackRange, vehicle, type View } from './layout'
import profile from './profile.json' with { type: 'json' }
import { parkingScene } from './parking'
import { pickFixingMouth } from './fixing'
import './scene.css'

const assetUrl = new URL('./wheel-stop.glb', import.meta.url)
const screwCentres = profile.fixingXMm.map((x) => new Vector3(x / 1000, 0.1, 0))

export async function mount(host: HTMLElement, onPick?: (view: View, fromBelow?: boolean) => void) {
  const { scene: stop } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(assetUrl.href)
  const renderer = new WebGLRenderer({ antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.toneMappingExposure = 0.98
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFShadowMap

  const scene = new Scene()
  const room = new RoomEnvironment()
  const pmrem = new PMREMGenerator(renderer)
  scene.environment = pmrem.fromScene(room, 0.035).texture
  pmrem.dispose()
  room.dispose()
  scene.environmentIntensity = 0.72
  scene.environmentRotation.y = 0.38
  const maxAnisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())
  const parking = parkingScene()
  scene.add(stop, parking.group)
  const contactOccluders: Mesh[] = []
  scene.traverse((node) => {
    if (!(node instanceof Mesh)) return
    const materials = Array.isArray(node.material) ? node.material : [node.material]
    if (materials.every((mat) => !mat.transparent)) contactOccluders.push(node)
    for (const mat of materials) {
      if (mat instanceof MeshStandardMaterial) {
        for (const map of [mat.map, mat.normalMap, mat.roughnessMap]) if (map) map.anisotropy = maxAnisotropy
      }
    }
  })
  stop.traverse((node) => {
    if (node instanceof Mesh) node.castShadow = node.receiveShadow = true
  })
  const key = new DirectionalLight('#fff0dc', 2.35)
  key.position.set(-2, 4, 2.5)
  key.castShadow = true
  key.shadow.mapSize.set(2048, 2048)
  key.shadow.camera.near = 0.35
  key.shadow.camera.far = 12
  key.shadow.normalBias = 0.00035
  key.shadow.bias = -0.0001
  const fill = new DirectionalLight('#e0e9ef', 0.52)
  fill.position.set(2.5, 0.9, -1.25)
  const bounce = new DirectionalLight('#f0e4c9', 0)
  bounce.position.set(-0.8, -1.4, 1)
  scene.add(key, fill, bounce, new HemisphereLight('#fff8ed', '#8e8e81', 0.49))
  const floor = new Mesh(
    new PlaneGeometry(32, 32),
    new ShadowMaterial({ opacity: 0.25, color: '#53564d', depthWrite: false }),
  )
  floor.rotation.x = -Math.PI / 2
  floor.receiveShadow = true
  scene.add(floor)

  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.003, 45)
  const canvas = renderer.domElement
  canvas.tabIndex = 0
  canvas.setAttribute('aria-label', '挡轮器三维模型，方向键旋转，Shift 加方向键平移，加减号缩放，Home 回到当前视角。')
  canvas.title = '拖动旋转，滚轮缩放；触屏可单指旋转、双指缩放或平移。'
  const measure = document.createElement('span')
  measure.className = 'scene-measure'
  measure.setAttribute('aria-hidden', 'true')
  const contactMark = document.createElement('span')
  contactMark.className = 'scene-contact'
  contactMark.setAttribute('aria-hidden', 'true')
  const caption = document.createElement('span')
  caption.textContent = '胎面接触'
  contactMark.append(caption)
  host.append(canvas, measure, contactMark)
  const controls = new OrbitControls(camera, canvas)
  controls.minPolarAngle = 0.002
  controls.rotateSpeed = 0.74
  controls.zoomToCursor = true
  controls.minZoom = 0.52
  controls.maxZoom = 7

  let view: View = 'object'
  let setback: number = setbackRange.initial
  let hole = screwCentres[2]
  let fixingFromBelow = false
  let labelAt = new Vector3()
  const contactAt = new Vector3()
  const contactRay = new Raycaster()
  const contactScreen = new Vector2()
  let width = 1,
    height = 1,
    frame = 0
  let fittedWidth = 1,
    fittedHeight = 1
  const stopBounds = new Box3().setFromObject(stop, true)
  const border = new Box3(),
    projection = new Box3(),
    projected = new Vector3()
  const direction = new Vector3()
  const groundView = () => view === 'plan' || view === 'side'
  function placeContactCaption(x: number, y: number, measureRect?: DOMRect) {
    const w = caption.offsetWidth, h = caption.offsetHeight
    const right = x < w + 18, above = y + h + 26 > height
    // Keep the original leader direction when possible, then try the other
    // corners around the same contact point without covering the measurement.
    const corners = [[right, above], [!right, above], [right, !above], [!right, !above]]
    const corner = corners.find(([r, t]) => {
      const left = r ? x + 16 : x - 16 - w
      const top = t ? y - 24 - h : y + 24
      if (left < 2 || left + w > width - 2 || top < 2 || top + h > height - 2) return false
      return !measureRect || left > measureRect.right + 2 || left + w < measureRect.left - 2
        || top > measureRect.bottom + 2 || top + h < measureRect.top - 2
    })
    contactMark.toggleAttribute('data-dot-only', !corner)
    if (!corner) return
    const [toRight, toTop] = corner
    contactMark.toggleAttribute('data-right', toRight)
    contactMark.toggleAttribute('data-above', toTop)
  }
  function schedule() {
    if (frame) return
    frame = requestAnimationFrame(() => {
      frame = 0
      bounce.intensity = 0.84 * MathUtils.smoothstep(-Math.cos(controls.getPolarAngle()), 0, 0.76)
      renderer.render(scene, camera)
      let measureRect: DOMRect | undefined
      if (groundView()) {
        projected.copy(labelAt).project(camera)
        const x = ((1 + projected.x) * width) / 2,
          y = ((1 - projected.y) * height) / 2
        measure.hidden = x < 0 || x > width || y < 0 || y > height
        if (!measure.hidden) {
          const w = measure.offsetWidth, h = measure.offsetHeight
          const left = MathUtils.clamp(x, w / 2 + 2, width - w / 2 - 2)
          const top = MathUtils.clamp(y, h + 7, height - 2)
          measure.style.left = left + 'px'
          measure.style.top = top + 'px'
          measureRect = new DOMRect(left - w / 2, top - 5 - h, w, h)
        }
      } else measure.hidden = true
      contactMark.hidden = view !== 'side'
      if (view === 'side') {
        // Either outside tread land touches the stop. Follow the nearer tire
        // as the viewer orbits, and omit the mark when solid geometry hides it.
        const side = camera.position.x < controls.target.x ? -1 : 1
        contactAt.x = side * (vehicle.wheelX + vehicle.contactLandOffset)
        projected.copy(contactAt).project(camera)
        const x = ((1 + projected.x) * width) / 2,
          y = ((1 - projected.y) * height) / 2
        contactMark.hidden = x < 0 || x > width || y < 0 || y > height
        if (!contactMark.hidden) {
          contactRay.setFromCamera(contactScreen.set(projected.x, projected.y), camera)
          contactRay.far = contactRay.ray.origin.distanceTo(contactAt) - 0.0005
          contactMark.hidden = contactRay.intersectObjects(contactOccluders, false).length > 0
        }
        contactMark.style.left = x + 'px'
        contactMark.style.top = y + 'px'
        if (!contactMark.hidden) {
          placeContactCaption(x, y, measureRect)
        }
      }
    })
  }
  function fit() {
    const aspect = width / height
    const half = 0.5 * Math.max(fittedWidth / aspect, fittedHeight)
    camera.left = -half * aspect
    camera.right = half * aspect
    camera.top = half
    camera.bottom = -half
    camera.updateProjectionMatrix()
    schedule()
  }
  function updateParking() {
    stop.position.z = groundView() ? setback : 0
    if (groundView()) {
      labelAt = parking.update(setback, view === 'plan')
      const state = parkingAt(setback)
      contactAt.set(vehicle.wheelX, state.contactY, state.contactZ)
      measure.textContent = '步道净宽 ' + Math.round(state.clearWidth * 1000).toLocaleString('en-US') + ' mm'
    }
  }
  function show(next: View, fromBelow = false) {
    view = next
    fixingFromBelow = view === 'fixing' && fromBelow
    const installed = groundView()
    parking.group.visible = installed
    floor.position.y = installed ? -0.101 : -0.0006
    const shadowRange = installed ? 4.7 : 1.05
    Object.assign(key.shadow.camera, { left: -shadowRange, right: shadowRange, top: shadowRange, bottom: -shadowRange })
    key.shadow.camera.updateProjectionMatrix()
    controls.maxPolarAngle = installed ? Math.PI / 2 - 0.014 : Math.PI - 0.02
    updateParking()
    if (view === 'object') {
      border.copy(stopBounds)
      direction.set(0.76, 0.79, 1.03)
    } else if (view === 'fixing') {
      if (fixingFromBelow) {
        border.set(new Vector3(hole.x - 0.034, 0, -0.020), new Vector3(hole.x + 0.034, 0.012, 0.020))
        direction.set(0.014, -1, 0.041)
      } else {
        border.set(new Vector3(hole.x - 0.05, 0.074, -0.026), new Vector3(hole.x + 0.05, 0.105, 0.026))
        direction.set(0.032, 1, 0.061)
      }
    } else if (view === 'plan') {
      border.set(
        new Vector3(-bay.width / 2 - 0.19, -0.1, -bay.walkWidth),
        new Vector3(bay.width / 2 + 0.19, 0.76, bay.depth),
      )
      direction.set(0.0025, 1, 0)
    } else {
      border.set(new Vector3(-0.98, -0.1, -bay.walkWidth - 0.06), new Vector3(1.12, 0.92, 1.75))
      direction.set(1, 0.018, 0)
    }
    border.getCenter(controls.target)
    camera.position.copy(controls.target).add(direction.normalize().multiplyScalar(8))
    camera.zoom = 1
    controls.update()
    camera.updateMatrixWorld(true)
    projection.makeEmpty()
    for (const x of [border.min.x, border.max.x]) {
      for (const y of [border.min.y, border.max.y]) {
        for (const z of [border.min.z, border.max.z]) {
          projection.expandByPoint(projected.set(x, y, z).applyMatrix4(camera.matrixWorldInverse))
        }
      }
    }
    const size = projection.getSize(projected)
    const margin = view === 'fixing' ? 1.075 : view === 'plan' ? 1.09 : 1.12
    fittedWidth = size.x * margin
    fittedHeight = size.y * margin
    fit()
    if (view === 'fixing') return screwCentres.indexOf(hole) + 1
  }
  function setSetback(value: number) {
    setback = MathUtils.clamp(value, setbackRange.min, setbackRange.max)
    updateParking()
    schedule()
  }
  function zoom(factor: number) {
    camera.zoom = MathUtils.clamp(camera.zoom * factor, controls.minZoom, controls.maxZoom)
    camera.updateProjectionMatrix()
    schedule()
  }
  const ray = new Raycaster(),
    mouse = new Vector2()
  ray.params.Line.threshold = 0.014
  let tap: { x: number; y: number; id: number } | undefined
  canvas.addEventListener('pointerdown', (e) => {
    tap = e.isPrimary && e.button === 0 ? { x: e.clientX, y: e.clientY, id: e.pointerId } : undefined
  })
  canvas.addEventListener('pointercancel', () => {
    tap = undefined
  })
  canvas.addEventListener('pointermove', (e) => {
    if (tap?.id === e.pointerId && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 6) tap = undefined
  })
  canvas.addEventListener('pointerup', (e) => {
    const start = tap
    tap = undefined
    if (!onPick || !start || start.id !== e.pointerId || Math.hypot(e.clientX - start.x, e.clientY - start.y) > 6)
      return
    const rect = canvas.getBoundingClientRect(),
      px = e.clientX - rect.left,
      py = e.clientY - rect.top
    mouse.set((2 * px) / width - 1, 1 - (2 * py) / height)
    ray.setFromCamera(mouse, camera)
    const hits = ray.intersectObjects(groundView() ? [stop, parking.group] : [stop], true).filter((hit) => {
      for (let part = hit.object; part; part = part.parent!) if (!part.visible) return false
      return true
    })
    if (!groundView()) {
      const index = pickFixingMouth(camera, mouse, rect, ray.ray.direction.y, hits[0]?.point.y, e.pointerType === 'touch')
      if (index !== undefined) {
        hole = screwCentres[index]
        onPick('fixing', ray.ray.direction.y > 0)
        return
      }
    }
    for (let node = hits[0]?.object; node; node = node.parent!) {
      if (node === stop || node === parking.plugs) {
        if (view !== 'object') onPick('object')
        return
      }
      if (node === parking.axle) {
        if (view !== 'side') onPick('side')
        return
      }
    }
  })
  const orbit = new Spherical(),
    pan = new Vector3()
  canvas.addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return
    if (e.key === 'Home') {
      e.preventDefault()
      show(view, fixingFromBelow)
      return
    }
    if (['+', '=', '-'].includes(e.key)) {
      e.preventDefault()
      zoom(e.key === '-' ? 1 / 1.25 : 1.25)
      return
    }
    const x = Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft')
    const y = Number(e.key === 'ArrowUp') - Number(e.key === 'ArrowDown')
    if (!x && !y) return
    e.preventDefault()
    if (e.shiftKey) {
      pan
        .set(x, y, 0)
        .applyQuaternion(camera.quaternion)
        .multiplyScalar((0.075 * (camera.top - camera.bottom)) / camera.zoom)
      camera.position.add(pan)
      controls.target.add(pan)
    } else {
      orbit.setFromVector3(pan.copy(camera.position).sub(controls.target))
      orbit.theta += x * 0.12
      orbit.phi = MathUtils.clamp(orbit.phi - y * 0.11, controls.minPolarAngle, controls.maxPolarAngle)
      camera.position.setFromSpherical(orbit).add(controls.target)
    }
    controls.update()
    schedule()
  })
  function resize() {
    width = Math.max(1, host.clientWidth)
    height = Math.max(1, host.clientHeight)
    renderer.setSize(width, height, false)
    fit()
  }
  controls.addEventListener('change', schedule)
  show('object')
  resize()
  new ResizeObserver(resize).observe(host)
  return { show, setSetback, zoom }
}

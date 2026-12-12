import {
  ACESFilmicToneMapping, BackSide, Box3, DirectionalLight, Group, HemisphereLight, MathUtils, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, OrthographicCamera, PlaneGeometry, PMREMGenerator,
  Raycaster, RingGeometry, Scene, ShadowMaterial, SphereGeometry, Spherical, Vector2, Vector3, VSMShadowMap, WebGLRenderer, type Intersection, type Object3D,
} from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { buildWorkbay } from './workbay'
import type { BayReading, Placement } from './layout'
import './scene.css'

export type View = 'object' | 'tray' | 'handle' | 'brake' | Placement

const modelUrl = new URL('./service-cart.glb', import.meta.url)

export async function mount(host: HTMLElement, onPick?: (view: View) => void, onDetailChange?: () => void) {
  const { scene: cart } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(modelUrl.href)
  cart.updateMatrixWorld(true)
  const partBounds = new Map<string, Box3>()
  for (const name of ['UPPER_TRAY', 'LOWER_TRAY', 'PUSH_HANDLE', 'BRAKED_CASTER_NEAR', 'BRAKED_CASTER_FAR']) {
    const part = cart.getObjectByName(name)
    if (!part) throw new Error('推车模型缺少构件 ' + name)
    partBounds.set(name, new Box3().setFromObject(part, true))
  }
  const renderer = new WebGLRenderer({ antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.toneMappingExposure = 1
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = VSMShadowMap
  renderer.shadowMap.autoUpdate = false

  const scene = new Scene()
  const room = new RoomEnvironment()
  const pmrem = new PMREMGenerator(renderer)
  scene.environment = pmrem.fromScene(room, 0.025).texture
  scene.environmentIntensity = 0.74
  scene.environmentRotation.y = -0.45
  pmrem.dispose()
  room.dispose()
  scene.add(cart)
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())
  cart.traverse((node) => {
    if (!(node instanceof Mesh)) return
    node.castShadow = node.receiveShadow = true
    for (const mat of Array.isArray(node.material) ? node.material : [node.material]) {
      if (!(mat instanceof MeshStandardMaterial)) continue
      for (const map of [mat.map, mat.roughnessMap, mat.normalMap]) if (map) map.anisotropy = anisotropy
    }
  })
  // The door sweep is computed from the actual cart triangles on first entering a bay.
  const occluders: Mesh[] = []
  let bay: ReturnType<typeof buildWorkbay> | undefined
  function getBay() {
    if (!bay) {
      bay = buildWorkbay(cart)
      bay.cart.visible = true
      bay.group.traverse(node => { if (node instanceof Mesh) occluders.push(node) })
      scene.add(bay.group)
    }
    return bay
  }
  const ochre = new MeshBasicMaterial({ color: '#a34c21', toneMapped: false })
  const ivory = new MeshBasicMaterial({ color: '#fff3dc', toneMapped: false })
  const contact = new Group()
  contact.name = 'DOOR_CART_CONTACT'
  const dot = new Mesh(new SphereGeometry(0.014, 16, 12), ochre)
  const rim = new Mesh(dot.geometry, new MeshBasicMaterial({ color: '#fff3dc', side: BackSide, toneMapped: false }))
  rim.scale.setScalar(1.33)
  dot.add(rim)
  // Leave the middle clear in the close-up so the two touching silhouettes remain visible.
  // The sightline to the contact decides whether to show the whole reticle.
  // Depth testing separate pixels would clip half the ring against the door.
  const loupe = new Mesh(new RingGeometry(0.009, 0.014, 40), ochre.clone())
  loupe.add(new Mesh(new RingGeometry(0.014, 0.017, 40), ivory))
  loupe.traverse(node => {
    if (node instanceof Mesh) {
      node.material.depthTest = node.material.depthWrite = false
      node.renderOrder = 1
    }
  })
  contact.add(dot, loupe)
  contact.visible = false
  scene.add(contact)
  const key = new DirectionalLight('#fff1d9', 2.25)
  key.position.set(-1.6, 6, 1.95)
  key.castShadow = true
  key.shadow.mapSize.set(1024, 1024)
  key.shadow.radius = 6
  key.shadow.blurSamples = 8
  key.shadow.camera.near = 0.2
  key.shadow.camera.far = 13
  key.shadow.normalBias = 0.00035
  key.shadow.bias = -0.0001
  const fill = new DirectionalLight('#e5efff', 0.7)
  fill.position.set(2.8, 1.8, -2.5)
  const bounce = new DirectionalLight('#eee5d4', 0)
  bounce.position.set(0.2, -2, 0.6)
  const floor = new Mesh(new PlaneGeometry(30, 30), new ShadowMaterial({ color: '#56615d', opacity: 0.14, depthWrite: false }))
  floor.rotation.x = -Math.PI / 2
  floor.position.y = -0.0005
  floor.receiveShadow = true
  scene.add(key, fill, bounce, floor, new HemisphereLight('#fffaf2', '#929289', 0.57))

  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.005, 32)
  const canvas = renderer.domElement
  canvas.tabIndex = 0
  canvas.setAttribute('aria-label', '检修推车三维模型。方向键旋转，Shift 加方向键平移，加减号缩放，Home 归位。')
  const dimension = document.createElement('span')
  dimension.className = 'cart-dimension'
  dimension.hidden = true
  dimension.setAttribute('aria-hidden', 'true')
  host.append(canvas, dimension)
  const controls = new OrbitControls(camera, canvas)
  controls.rotateSpeed = 0.72
  controls.zoomToCursor = true
  controls.minPolarAngle = 0.002
  controls.minZoom = 0.5
  controls.maxZoom = 9

  let view: View = 'object'
  let angle = 90
  let reading: BayReading | undefined
  let width = 1, height = 1, frame = 0
  let fittedWidth = 1, fittedHeight = 1
  let selectedCaster = 'BRAKED_CASTER_NEAR'
  const trayTarget = new Vector3()
  const trayDirection = new Vector3()
  const trayFrame = new Vector3()
  let trayDetail = '上层托盘 · 折边'
  let handleSide = 1
  let contactNear = false
  let picked: { name: string; point: Vector3; below: boolean } | undefined
  const side = (positive: boolean) => positive ? '左侧' : '右侧'
  function getDetail() {
    if (view === 'tray') return trayDetail
    if (view === 'handle') return handleSide ? '推把焊口 · ' + side(handleSide > 0) : '水平推把 · 握杆'
    if (view === 'brake') return '带刹脚轮 · ' + side(selectedCaster.endsWith('NEAR'))
    if (contactNear) return '柜前检修 · 推把碰点'
  }
  const objectBounds = new Box3().setFromObject(cart, true)
  const projected = new Vector3()
  const measurePoint = new Vector3()
  const visibilityRay = new Raycaster()
  const screenPoint = new Vector2()
  const blockers: Intersection[] = []
  function firstBlocker(at: Vector3) {
    projected.copy(at).project(camera)
    visibilityRay.setFromCamera(screenPoint.set(projected.x, projected.y), camera)
    visibilityRay.far = visibilityRay.ray.origin.distanceTo(at) - 0.0005
    blockers.length = 0
    return visibilityRay.intersectObjects(occluders, false, blockers)[0]
  }
  function visibleOnLine(from: Vector3, to: Vector3, t: number) {
    measurePoint.lerpVectors(from, to, t)
    return !firstBlocker(measurePoint)
      && Math.max(Math.abs(projected.x), Math.abs(projected.y), Math.abs(projected.z)) <= 1
  }
  const labelPositions = [0.5, 0.32, 0.68, 0.16, 0.84, 0.04, 0.96]
  function schedule() {
    if (frame) return
    frame = requestAnimationFrame(() => {
      frame = 0
      const under = MathUtils.smoothstep(-Math.cos(controls.getPolarAngle()), 0, 0.8)
      bounce.intensity = 0.2 + under * 0.78
      if (reading?.contact) {
        camera.updateWorldMatrix(true, false)
        // Keep the ring centred on the calculated contact pixel. A small depth
        // offset clears the touching tube skin while the door still occludes it.
        const blocker = firstBlocker(reading.contact)
        const handle = getBay().cart.getObjectByName('PUSH_HANDLE')
        contact.visible = !blocker || Boolean(handle?.getObjectById(blocker.object.id)
          && blocker.point.distanceTo(reading.contact) < 0.033)
        camera.getWorldDirection(projected)
        contact.position.copy(reading.contact).addScaledVector(projected, -0.031)
        const metresPerPixel = (camera.top - camera.bottom) / (height * camera.zoom)
        const radius = Math.min((contactNear ? 5.5 : 3.2) * metresPerPixel, 0.038)
        contact.quaternion.copy(camera.quaternion)
        dot.visible = !contactNear
        loupe.visible = contactNear
        contact.scale.setScalar(radius / 0.014)
      }
      renderer.render(scene, camera)
      if (!reading) {
        dimension.hidden = true
        return
      }
      const { measureFrom, measureTo } = reading
      dimension.hidden = !labelPositions.some(t => visibleOnLine(measureFrom, measureTo, t))
      if (dimension.hidden) return
      const x = (projected.x + 1) * width / 2
      const y = (1 - projected.y) * height / 2
      const half = dimension.offsetWidth / 2
      dimension.style.left = MathUtils.clamp(x, half + 4, width - half - 4) + 'px'
      dimension.style.top = MathUtils.clamp(y - 3, dimension.offsetHeight + 3, height - 3) + 'px'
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
  function setAngle(degrees: number) {
    if (Number.isFinite(degrees)) angle = MathUtils.clamp(degrees, 0, 90)
    reading = view === 'wall' || view === 'service' ? getBay().setPlacement(view, angle) : undefined
    renderer.shadowMap.needsUpdate = true
    contact.visible = Boolean(reading?.contact)
    if (reading) {
      dimension.textContent = Math.round(reading.clearance * 1000).toLocaleString('en-US') + ' mm'
    }
    if (contactNear && !reading?.contact) show(view)
    schedule()
    return reading
  }

  const frameBox = new Box3(), projection = new Box3()
  const centre = new Vector3(), size = new Vector3(), direction = new Vector3()
  function show(next: View) {
    const changed = next !== view
    view = next
    contactNear = false
    const placed = view === 'wall' || view === 'service'
    cart.visible = floor.visible = !placed
    if (bay) bay.group.visible = placed
    const range = placed ? 2.6 : 1.25
    Object.assign(key.shadow.camera, { left: -range, right: range, top: range, bottom: -range })
    key.shadow.camera.updateProjectionMatrix()
    controls.maxPolarAngle = placed ? Math.PI / 2 - 0.04 : Math.PI - 0.009
    setAngle(angle)
    if (placed) {
      frameBox.setFromObject(getBay().group)
      direction.set(0.15, 3.8, 1.9)
    } else if (view === 'tray') {
      if (picked) {
        // Keep the original sightline so a wheel or the other deck cannot
        // cover the picked point when moving in underneath a tray.
        trayTarget.copy(picked.point)
        camera.getWorldDirection(trayDirection).negate()
        const bounds = partBounds.get(picked.name)!
        const label = picked.name === 'UPPER_TRAY' ? '上层托盘' : '下层托盘'
        const aboveFloor = trayTarget.y - (bounds.max.y - 0.04)
        let surface = '盘面'
        if (aboveFloor > 0.001) surface = '折边'
        else if (picked.below || aboveFloor < -0.001) surface = '底面'
        trayDetail = label + ' · ' + surface
        // A close crop of the centre is solid blue. Keep at least one edge
        // or support in view without moving the point away from the centre.
        const edgeDistance = Math.min(trayTarget.x - bounds.min.x, bounds.max.x - trayTarget.x,
          trayTarget.z - bounds.min.z, bounds.max.z - trayTarget.z)
        const span = 2 * (edgeDistance + 0.035)
        trayFrame.set(Math.max(0.37, span), 0.12, Math.max(0.30, span))
      } else if (changed) {
        const box = partBounds.get('UPPER_TRAY')!
        trayTarget.set(box.min.x + 0.11, box.max.y - 0.021, box.max.z - 0.09)
        trayDirection.set(-0.71, 0.69, 1.1)
        trayFrame.set(0.37, 0.12, 0.30)
        trayDetail = '上层托盘 · 折边'
      }
      frameBox.setFromCenterAndSize(trayTarget, trayFrame)
      direction.copy(trayDirection)
    } else if (view === 'handle') {
      const box = partBounds.get('PUSH_HANDLE')!
      box.getCenter(centre)
      if (picked) handleSide = Math.abs(picked.point.z) < box.max.z * 0.67 ? 0 : Math.sign(picked.point.z)
      else if (changed) handleSide = 1
      if (handleSide) {
        // The weld lies at the root of each return, against the upright.
        const tubeRadius = (box.max.y - box.min.y) / 2
        centre.x = box.min.x + tubeRadius * 0.75
        centre.z = handleSide * (box.max.z - tubeRadius)
        frameBox.setFromCenterAndSize(centre, size.set(0.185, 0.13, 0.14))
        direction.set(0.66, 0.34, handleSide * 1.25)
      } else {
        frameBox.copy(box)
        direction.set(1.18, 0.64, 0.67)
      }
    } else if (view === 'brake') {
      if (picked) selectedCaster = picked.name
      else if (changed) selectedCaster = 'BRAKED_CASTER_NEAR'
      frameBox.copy(partBounds.get(selectedCaster)!)
      direction.set(1.42, 0.63, selectedCaster.endsWith('NEAR') ? 0.98 : -0.98)
    } else {
      frameBox.copy(objectBounds)
      direction.set(0.89, 0.63, 1.38)
    }
    picked = undefined
    frameBox.getCenter(controls.target)
    camera.position.copy(direction).normalize().multiplyScalar(7).add(controls.target)
    camera.zoom = 1
    controls.update()
    camera.updateMatrixWorld(true)
    projection.makeEmpty()
    for (const x of [frameBox.min.x, frameBox.max.x]) {
      for (const y of [frameBox.min.y, frameBox.max.y]) {
        for (const z of [frameBox.min.z, frameBox.max.z]) {
          projection.expandByPoint(projected.set(x, y, z).applyMatrix4(camera.matrixWorldInverse))
        }
      }
    }
    projection.getSize(size)
    const margin = placed ? 1.08 : view === 'brake' ? 1.19 : 1.14
    fittedWidth = size.x * margin
    fittedHeight = size.y * margin
    fit()
    onDetailChange?.()
    return reading
  }
  function focusContact() {
    if (!reading?.contact) return false
    contactNear = true
    controls.target.copy(reading.contact)
    camera.position.copy(direction.set(0.25, 5, 0.45).normalize().multiplyScalar(7)).add(controls.target)
    camera.zoom = 1
    controls.update()
    camera.updateMatrixWorld(true)
    fittedWidth = 0.42
    fittedHeight = 0.33
    fit()
    onDetailChange?.()
    return true
  }
  function zoom(factor: number) {
    camera.zoom = MathUtils.clamp(camera.zoom * factor, controls.minZoom, controls.maxZoom)
    camera.updateProjectionMatrix()
    schedule()
  }

  const ray = new Raycaster(), pointer = new Vector2()
  ray.params.Line.threshold = 0.009
  let tap: { x: number; y: number; id: number } | undefined
  canvas.addEventListener('pointerdown', (e) => {
    tap = e.isPrimary && e.button === 0 ? { x: e.clientX, y: e.clientY, id: e.pointerId } : undefined
  })
  canvas.addEventListener('pointermove', (e) => {
    if (tap?.id === e.pointerId && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 6) tap = undefined
  })
  canvas.addEventListener('pointercancel', () => { tap = undefined })
  canvas.addEventListener('pointerup', (e) => {
    const start = tap
    tap = undefined
    if (!onPick || start?.id !== e.pointerId || Math.hypot(e.clientX - start.x, e.clientY - start.y) > 6) return
    const rect = canvas.getBoundingClientRect()
    pointer.set(2 * (e.clientX - rect.left) / rect.width - 1, 1 - 2 * (e.clientY - rect.top) / rect.height)
    ray.setFromCamera(pointer, camera)
    const visibleRoot = cart.visible ? cart : getBay().group
    const hit = ray.intersectObject(visibleRoot, true).find(({ object }) => {
      for (let part: Object3D | null = object; part; part = part.parent) if (!part.visible) return false
      return true
    })
    if (contact.visible && reading?.contact) {
      const dotHit = ray.intersectObject(contact, true)[0]
      if (dotHit && (!hit || dotHit.distance <= hit.distance + 0.0005)) {
        focusContact()
        return
      }
    }
    if (!hit) return
    const visibleCart = cart.visible ? cart : getBay().cart
    for (let node: Object3D | null = hit.object; node; node = node.parent) {
      if (partBounds.has(node.name)) {
        const mode = node.name.endsWith('TRAY') ? 'tray' : node.name === 'PUSH_HANDLE' ? 'handle' : 'brake'
        const below = Boolean(hit.face && hit.face.normal.clone().transformDirection(hit.object.matrixWorld).y < -0.48)
        picked = { name: node.name, point: visibleCart.worldToLocal(hit.point.clone()), below }
        onPick(mode)
        return
      }
      if (node === visibleCart) {
        if (view !== 'object') onPick('object')
        return
      }
    }
  })
  const orbit = new Spherical(), delta = new Vector3()
  canvas.addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return
    if (e.key === 'Home') {
      e.preventDefault()
      show(view)
      return
    }
    if (e.key === '+' || e.key === '=' || e.key === '-') {
      e.preventDefault()
      zoom(e.key === '-' ? 1 / 1.25 : 1.25)
      return
    }
    const x = Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft')
    const y = Number(e.key === 'ArrowUp') - Number(e.key === 'ArrowDown')
    if (!x && !y) return
    e.preventDefault()
    if (e.shiftKey) {
      delta.set(x, y, 0).applyQuaternion(camera.quaternion).multiplyScalar(0.075 * (camera.top - camera.bottom) / camera.zoom)
      controls.target.add(delta)
      camera.position.add(delta)
    } else {
      orbit.setFromVector3(delta.copy(camera.position).sub(controls.target))
      orbit.theta += x * 0.13
      orbit.phi = MathUtils.clamp(orbit.phi - y * 0.12, controls.minPolarAngle, controls.maxPolarAngle)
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
  return { show, setAngle, zoom, getDetail, focusContact }
}

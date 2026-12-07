import {
  ACESFilmicToneMapping, Box3, CanvasTexture, Color, DirectionalLight, HemisphereLight, Mesh,
  MeshBasicMaterial, OrthographicCamera, PlaneGeometry, PMREMGenerator, Raycaster, Scene, Vector2,
  Vector3, WebGLRenderer, type Object3D,
} from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { createModel, type FocusTarget } from './model'

export type { FocusTarget } from './model'

type Frame = { center: Vector3; size: Vector3; direction: Vector3 }

function softbox(renderer: WebGLRenderer) {
  const room = new Scene()
  room.background = new Color(.20, .22, .22)
  const panels = [
    [-3.2, 3.8, 3.1, 4.5, 1.62, 3.05],
    [.6, 4.2, -.8, 3.8, 1.5, 2.4],
    [3.4, 2.8, -3.4, 2.65, 2.62, 1.82],
  ]
  for (const [x, y, z, width, height, intensity] of panels) {
    const pane = new Mesh(new PlaneGeometry(width, height), new MeshBasicMaterial({
      color: new Color(intensity, intensity * .99, intensity * .95), toneMapped: false,
    }))
    pane.position.set(x, y, z)
    pane.lookAt(0, 0, 0)
    room.add(pane)
  }
  const generator = new PMREMGenerator(renderer)
  const map = generator.fromScene(room, .024)
  generator.dispose()
  for (const pane of room.children) {
    if (!(pane instanceof Mesh)) continue
    pane.geometry.dispose()
    pane.material.dispose()
  }
  return map
}

function groundShadow(scene: Scene) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 96
  const ink = canvas.getContext('2d')!
  const fade = ink.createRadialGradient(48, 48, 19, 48, 48, 47)
  fade.addColorStop(0, '#514b35ac')
  fade.addColorStop(.57, '#514b3564')
  fade.addColorStop(1, '#514b3500')
  ink.fillStyle = fade
  ink.fillRect(0, 0, 96, 96)
  const map = new CanvasTexture(canvas)
  for (const [x, y, z, w, d, opacity] of [[0, -.0004, .03, 4.04, 2.06, .62],
    [-.960, .0693, -.021, .93, .82, .47], [.20, .0694, -.23, .76, 1.04, .49]]) {
    const shadow = new Mesh(new PlaneGeometry(w, d), new MeshBasicMaterial({
      map, transparent: true, opacity, depthWrite: false,
    }))
    shadow.rotation.x = -Math.PI / 2
    shadow.position.set(x, y, z)
    scene.add(shadow)
  }
}

const clamped = (v: number, min: number, max: number) => Math.max(min, Math.min(v, max))
const rowDirection = new Vector3(.30, .135, 1.22).normalize()
const compactDirection = new Vector3(.79, .62, 1.17).normalize()
const detailDirection = new Vector3(.44, .43, 1.25).normalize()
const pumpDirection = new Vector3(.85, .43, 1.10).normalize()

function viewAxes(direction: Vector3) {
  const right = new Vector3(direction.z, 0, -direction.x).normalize()
  return { right, up: new Vector3().crossVectors(direction, right) }
}

function frameHeight(frame: Frame, aspect: number) {
  const { right, up } = viewAxes(frame.direction)
  const { size } = frame
  const x = Math.abs(right.x) * size.x + Math.abs(right.z) * size.z
  const y = Math.abs(up.x) * size.x + Math.abs(up.y) * size.y + Math.abs(up.z) * size.z
  return Math.max(x / aspect, y)
}

function overviewOutline(root: Object3D, frame: Frame) {
  // The open frame has empty upper corners. Fit its projected surfaces rather
  // than reserving space for those corners of an enclosing box.
  const { right, up } = viewAxes(frame.direction)
  const vertex = new Vector3()
  let width = 0, height = 0
  root.traverseVisible(node => {
    if (!(node instanceof Mesh)) return
    const positions = node.geometry.attributes.position
    for (let i = 0; i < positions.count; i++) {
      vertex.fromBufferAttribute(positions, i).applyMatrix4(node.matrixWorld).sub(frame.center)
      width = Math.max(width, Math.abs(vertex.dot(right)) * 2)
      height = Math.max(height, Math.abs(vertex.dot(up)) * 2)
    }
  })
  return { width, height }
}

export function mountScene(container: HTMLElement, onPick: (target: FocusTarget) => void) {
  container.dataset.focus = 'overview'
  let renderer: WebGLRenderer | undefined
  let markers: HTMLDivElement | undefined
  try {
    renderer = new WebGLRenderer({ alpha: true, antialias: true })
    const view = renderer
    view.toneMapping = ACESFilmicToneMapping
    view.toneMappingExposure = 1.02
    const canvas = view.domElement
    canvas.setAttribute('role', 'img')
    canvas.setAttribute('aria-label', '柜侧 CDU 水路剖视，回液经回液隔离阀进入板式换热器，随后经循环泵、流量计和供液隔离阀返回机柜。')
    canvas.setAttribute('data-model-canvas', '')
    canvas.style.cssText = 'position:absolute;inset:0;display:block;width:100%;height:100%;'
    container.append(canvas)
    const scene = new Scene()
    let reflection = softbox(view)
    scene.environment = reflection.texture
    scene.environmentIntensity = 1.03
    const daylight = new DirectionalLight('#fff5e6', 1.82)
    daylight.position.set(-3.2, 5.5, 4.8)
    const edge = new DirectionalLight('#e2f0f4', 1.43)
    edge.position.set(3.8, 3.1, -2.3)
    scene.add(daylight, edge, new HemisphereLight('#fbf8ef', '#9d9d90', 1.36))
    groundShadow(scene)

    const { root, components } = createModel()
    scene.add(root)
    const bounds = new Box3().setFromObject(root, true)
    const overview: Frame = { center: bounds.getCenter(new Vector3()), size: bounds.getSize(new Vector3()), direction: rowDirection }
    const compactOverview = { ...overview, direction: compactDirection }
    root.updateMatrixWorld(true)
    const outline = overviewOutline(root, overview)
    const compactOutline = overviewOutline(root, compactOverview)
    const camera = new OrthographicCamera(-.5, .5, .5, -.5, .015, 40)
    const controls = new OrbitControls(camera, canvas)
    controls.enablePan = false
    controls.enableZoom = false
    controls.enableDamping = true
    controls.dampingFactor = .17
    controls.rotateSpeed = .55
    controls.minPolarAngle = .38
    controls.maxPolarAngle = 1.49
    canvas.style.touchAction = 'pan-y'

    markers = document.createElement('div')
    markers.className = 'low-flow-markers'
    markers.style.cssText = 'position:absolute;inset:0;pointer-events:none;overflow:hidden;'
    container.append(markers)
    const overlay = markers
    const labels = (Object.keys(components) as FocusTarget[]).map(target => {
      const leader = document.createElement('span')
      leader.className = 'low-flow-marker-leader'
      leader.style.cssText = 'position:absolute;height:1px;background:var(--model-leader,#716d5b);transform-origin:left center;'
      leader.setAttribute('aria-hidden', 'true')
      const button = document.createElement('button')
      button.type = 'button'
      button.className = 'low-flow-marker'
      button.dataset.modelTarget = target
      button.style.cssText = 'position:absolute;pointer-events:auto;white-space:nowrap;transform:translate(-50%,-50%);'
      button.textContent = target === 'supply' ? '供液阀' : target === 'return' ? '回液阀' : components[target].label
      button.setAttribute('aria-label', `定位${components[target].label}`)
      button.addEventListener('click', () => onPick(target))
      overlay.append(leader, button)
      return { target, leader, button }
    })

    const motion = matchMedia('(prefers-reduced-motion: reduce)')
    const point = new Vector3(), destination = new Vector3()
    const ray = new Raycaster(), pointer = new Vector2()
    let selected: FocusTarget | null = null
    let width = 1, height = 1, pending = 0, failed = false, zoomRatio = 1
    let transition: { time: number; eye: Vector3; center: Vector3; zoom: number } | undefined
    let down: { x: number; y: number; id: number } | undefined

    function frame(): Frame {
      if (!selected) return width < 620 ? compactOverview : overview
      const part = components[selected]
      return { center: part.center, size: part.size, direction: selected === 'pump' ? pumpDirection : detailDirection }
    }

    function zoomFor(target: Frame) {
      const aspect = width / height
      if (selected) return zoomRatio / (frameHeight(target, aspect) * 1.19)
      const compact = width < 620
      const bounds = compact ? compactOutline : outline
      const availableHeight = Math.max(height - 56, height * .69) / height
      return zoomRatio * Math.min((compact ? .915 : .875) * aspect / bounds.width, availableHeight / bounds.height)
    }

    function setMarkerPositions() {
      for (const { target, leader, button } of labels) {
        point.copy(components[target].point).project(camera)
        const x = (point.x + 1) * width / 2, y = (1 - point.y) * height / 2
        const visible = (!selected || target === selected) && point.z >= -1 && point.z <= 1
          && x > 6 && x < width - 6 && y > 6 && y < height - 6
        button.hidden = leader.hidden = !visible
        if (!visible) continue
        const half = button.offsetWidth / 2
        const rise = button.offsetHeight / 2
        const offsets = target === 'flow' ? [-25, -25] : target === 'pump' ? [-28, 30]
          : target === 'supply' ? [30, -22] : [38, 31]
        const tx = clamped(x + offsets[0], half + 5, width - half - 5)
        const ty = clamped(y + offsets[1], rise + 5, height - rise - 5)
        const ex = clamped(x, tx - half + 2, tx + half - 2)
        const ey = clamped(y, ty - rise + 2, ty + rise - 2)
        button.style.left = `${tx}px`
        button.style.top = `${ty}px`
        leader.style.left = `${x}px`
        leader.style.top = `${y}px`
        leader.style.width = `${Math.hypot(ex - x, ey - y)}px`
        leader.style.transform = `rotate(${Math.atan2(ey - y, ex - x)}rad)`
      }
    }

    function draw(now: number) {
      pending = 0
      if (failed) return
      const target = frame()
      if (transition) {
        const progress = Math.min(1, (now - transition.time) / 430)
        const ease = 1 - (1 - progress) ** 3
        destination.copy(target.center).addScaledVector(target.direction, selected ? 2.9 : 8.2)
        camera.position.lerpVectors(transition.eye, destination, ease)
        controls.target.lerpVectors(transition.center, target.center, ease)
        camera.zoom = Math.exp(Math.log(transition.zoom) * (1 - ease) + Math.log(zoomFor(target)) * ease)
        camera.updateProjectionMatrix()
        if (progress === 1) transition = undefined
        else redraw()
      }
      if (controls.update()) redraw()
      try {
        view.render(scene, camera)
        setMarkerPositions()
        if (container.dataset.renderState !== 'ready') container.dataset.renderState = 'ready'
      } catch {
        showFallback()
      }
    }

    function redraw() {
      if (!failed && !pending) pending = requestAnimationFrame(draw)
    }

    function move(target: FocusTarget | null, animate: boolean) {
      selected = target
      zoomRatio = 1
      container.dataset.focus = target ?? 'overview'
      for (const { button, target: key } of labels) button.setAttribute('aria-pressed', String(key === target))
      const f = frame()
      if (animate && !motion.matches) {
        transition = { time: performance.now(), eye: camera.position.clone(), center: controls.target.clone(), zoom: camera.zoom }
      } else {
        transition = undefined
        controls.target.copy(f.center)
        camera.position.copy(f.center).addScaledVector(f.direction, target ? 2.9 : 8.2)
        camera.zoom = zoomFor(f)
        camera.updateProjectionMatrix()
        controls.update()
      }
      redraw()
    }

    function zoom(factor: number) {
      if (failed || !Number.isFinite(factor) || factor <= 0) return
      if (transition) move(selected, false)
      zoomRatio = clamped(zoomRatio * factor, .72, 2.8)
      camera.zoom = zoomFor(frame())
      camera.updateProjectionMatrix()
      redraw()
    }

    function resize() {
      width = Math.max(1, container.clientWidth)
      height = Math.max(1, container.clientHeight)
      const aspect = width / height
      camera.left = -aspect / 2
      camera.right = aspect / 2
      camera.zoom = zoomFor(frame())
      camera.updateProjectionMatrix()
      view.setPixelRatio(Math.min(devicePixelRatio || 1, 1.8, Math.sqrt(2_500_000 / (width * height))))
      view.setSize(width, height, false)
      redraw()
    }

    controls.addEventListener('change', redraw)
    controls.addEventListener('start', () => { transition = undefined })
    canvas.addEventListener('pointerdown', event => {
      if (event.isPrimary && event.button === 0) down = { x: event.clientX, y: event.clientY, id: event.pointerId }
    })
    canvas.addEventListener('pointermove', event => {
      if (down && Math.hypot(event.clientX - down.x, event.clientY - down.y) > 6) down = undefined
    })
    canvas.addEventListener('pointercancel', () => { down = undefined })
    canvas.addEventListener('pointerup', event => {
      const press = down
      down = undefined
      if (!press || press.id !== event.pointerId || Math.hypot(press.x - event.clientX, press.y - event.clientY) > 6) return
      const rect = canvas.getBoundingClientRect()
      ray.setFromCamera(pointer.set((event.clientX - rect.left) / rect.width * 2 - 1,
        1 - (event.clientY - rect.top) / rect.height * 2), camera)
      for (let object = ray.intersectObject(root, true)[0]?.object; object; ) {
        if (object.userData.focusTarget) {
          onPick(object.userData.focusTarget as FocusTarget)
          break
        }
        if (!object.parent) break
        object = object.parent
      }
    })
    function showFallback() {
      failed = overlay.hidden = true
      transition = undefined
      if (pending) cancelAnimationFrame(pending)
      pending = 0
      container.dataset.renderState = 'failed'
    }
    canvas.addEventListener('webglcontextlost', event => {
      event.preventDefault()
      showFallback()
    })
    canvas.addEventListener('webglcontextrestored', () => {
      try {
        reflection.dispose()
        reflection = softbox(view)
        scene.environment = reflection.texture
        failed = overlay.hidden = false
        redraw()
      } catch {
        showFallback()
      }
    })

    new ResizeObserver(resize).observe(container)
    resize()
    move(null, false)
    return { focus: (target: FocusTarget | null) => move(target, true), zoom }
  } catch {
    renderer?.domElement.remove()
    renderer?.dispose()
    markers?.remove()
    container.dataset.renderState = 'failed'
    return { focus: (_target: FocusTarget | null) => {}, zoom: (_factor: number) => {} }
  }
}

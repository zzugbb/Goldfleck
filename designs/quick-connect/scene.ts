import {
  ACESFilmicToneMapping, DirectionalLight, HemisphereLight, MathUtils, OrthographicCamera,
  PMREMGenerator, Raycaster, Scene, Spherical, Vector2, Vector3, WebGLRenderer,
  type Object3D, type WebGLRenderTarget,
} from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { createDetail, createOverview, type Focus, type Pick } from './assembly'
import { circuits, coupledSocketX } from './model'

export type ViewState = Pick & { view: 'overview' | 'detail'; separated: boolean }
const overviewDirection = new Vector3(.53, .40, 1).normalize()
const detailDirection = new Vector3(-.51, .49, 1).normalize()
const separatedSocketX = .032
const arrows = { ArrowLeft: [-.15, 0], ArrowRight: [.15, 0], ArrowUp: [0, -.13], ArrowDown: [0, .13] }
const tagOffsets = [[0, 0, 0], [-1, 0, 0], [1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, -1], [0, 0, 1]]

export function mountScene(host: HTMLElement, onPick: (selection: Pick) => void, onLost: () => void) {
  const tags = [...host.querySelectorAll<HTMLButtonElement>('button[data-focus]')].map(button => {
    const line = document.createElement('span')
    line.className = 'model-leader'
    line.setAttribute('aria-hidden', 'true')
    line.hidden = true
    button.before(line)
    return { button, line, focus: button.dataset.focus as Focus }
  })
  let renderer: WebGLRenderer
  try {
    renderer = new WebGLRenderer({ alpha: true, antialias: true })
  } catch {
    host.dataset.renderState = 'failed'
    return
  }
  const canvas = renderer.domElement
  canvas.tabIndex = 0
  canvas.className = 'model-canvas'
  canvas.setAttribute('aria-label', '快接三维模型。方向键可旋转。')
  canvas.setAttribute('aria-keyshortcuts', 'ArrowLeft ArrowRight ArrowUp ArrowDown')
  host.prepend(canvas)
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.01
  const scene = new Scene()
  const overview = createOverview()
  const details = { supply: createDetail('supply'), return: createDetail('return') }
  scene.add(overview.root, details.supply.root, details.return.root)

  const key = new DirectionalLight('#f8eee0', 1.90)
  key.position.set(-.40, .65, .80)
  const rim = new DirectionalLight('#cfdef5', 1.25)
  rim.position.set(.54, .31, -.75)
  scene.add(key, rim, new HemisphereLight('#e0eeff', '#5c4f43', 1.15))
  let environment: WebGLRenderTarget | undefined
  function lightEnvironment() {
    const room = new RoomEnvironment()
    const generator = new PMREMGenerator(renderer)
    try {
      environment?.dispose()
      environment = generator.fromScene(room, .04)
      scene.environment = environment.texture
      scene.environmentIntensity = .91
    } finally {
      generator.dispose()
      room.dispose()
    }
  }

  const camera = new OrthographicCamera(-1, 1, 1, -1, .002, 10)
  const controls = new OrbitControls(camera, canvas)
  controls.enablePan = false
  controls.enableZoom = false
  controls.enableDamping = true
  controls.dampingFactor = .21
  controls.rotateSpeed = .58
  controls.minPolarAngle = .28
  controls.maxPolarAngle = 2.1
  canvas.style.touchAction = 'pan-y'
  const ray = new Raycaster(), pointer = new Vector2(), projected = new Vector3(), localPoint = new Vector3(), eye = new Vector3()
  const angles = new Spherical()
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  let state: ViewState = { circuit: 'supply', view: 'overview', separated: false }
  let width = 1, height = 1, raf = 0, spread = 0, failed = false
  let reveal: Focus | undefined
  let animation: { from: number; to: number; starts: number } | undefined
  let press: { id: number; x: number; y: number } | undefined

  function redraw() {
    if (!raf && !failed) raf = requestAnimationFrame(draw)
  }

  function frame(reset: boolean) {
    const detail = state.view === 'detail'
    const ratio = width / height
    camera.left = -ratio / 2
    camera.right = ratio / 2
    camera.top = .5
    camera.bottom = -.5
    camera.zoom = detail ? Math.min(ratio * .83 / (.103 + spread * .061), 9.2 - spread * 1.2) : Math.min(ratio * .90 / .49, 2.05)
    camera.updateProjectionMatrix()
    const targetX = detail ? MathUtils.lerp(.006, .029, spread) : -.011
    const targetY = detail ? .004 : .011
    const direction = detail ? detailDirection : overviewDirection
    if (reset) eye.copy(direction).multiplyScalar(detail ? .42 : 1.05)
    else eye.copy(camera.position).sub(controls.target)
    controls.target.set(targetX, targetY, 0)
    camera.position.copy(controls.target).add(eye)
    controls.update()
  }

  function anchor(focus: Focus) {
    const branch = overview.branches[state.circuit]
    const detail = details[state.circuit]
    switch (focus) {
      case 'node': return branch.node
      case 'manifold': return branch.manifold
      case 'plug': return localPoint.set(-.031, .006, .008)
      case 'socket': return localPoint.set(detail.socket.position.x + .016, .015, .003)
    }
  }

  function pickAt(x: number, y: number): Pick | undefined {
    ray.setFromCamera(pointer.set(x, y), camera)
    const model = state.view === 'overview' ? overview.root : details[state.circuit].root
    const first = ray.intersectObject(model, true)[0]
    for (let item: Object3D | null = first?.object ?? null; item; item = item.parent) {
      if (item.userData.pick) return item.userData.pick as Pick
    }
  }

  function visibleAnchor(focus: Focus) {
    const preferred = anchor(focus)
    const step = state.view === 'detail' ? .0025 : .004
    for (const [dx, dy, dz] of tagOffsets) {
      projected.set(preferred.x + dx * step, preferred.y + dy * step, preferred.z + dz * step).project(camera)
      if (Math.abs(projected.x) > .96 || Math.abs(projected.y) > .96 || Math.abs(projected.z) > 1) continue
      const hit = pickAt(projected.x, projected.y)
      if (hit?.circuit === state.circuit && hit.focus === focus) return projected
    }
  }

  function placeTags() {
    const occupied: { x: number; y: number; w: number; h: number }[] = []
    const orderedTags = [...tags].sort((a, b) => Number(b.focus === state.focus) - Number(a.focus === state.focus))
    for (const { button, line, focus } of orderedTags) {
      const overviewOnly = focus === 'node' || focus === 'manifold'
      if (overviewOnly !== (state.view === 'overview')) {
        button.hidden = line.hidden = true
        continue
      }
      const point = visibleAnchor(focus)
      button.hidden = line.hidden = !point
      if (!point) continue
      const x = (point.x + 1) * width / 2, y = (1 - point.y) * height / 2
      const w = button.offsetWidth, h = button.offsetHeight
      const left = focus === 'node' || focus === 'plug'
      const detail = state.view === 'detail'
      const below = detail ? left : state.circuit === 'return'
      const shift = detail ? 28 : 29
      const cx = MathUtils.clamp(x + (left ? -shift : shift) - w / 2, 9, width - w - 9)
      const gap = detail ? (below ? 64 : 43) : 31
      const cy = [below, !below]
        .map(down => MathUtils.clamp(y + (down ? gap : -h - gap), 61, height - h - 55))
        .find(next => !occupied.some(tag =>
          cx < tag.x + tag.w + 5 && tag.x < cx + w + 5 && next < tag.y + tag.h + 5 && tag.y < next + h + 5,
        ))
      if (cy === undefined) {
        button.hidden = line.hidden = true
        continue
      }
      occupied.push({ x: cx, y: cy, w, h })
      button.style.left = `${cx}px`
      button.style.top = `${cy}px`
      const ex = MathUtils.clamp(x, cx + 3, cx + w - 3)
      const ey = MathUtils.clamp(y, cy, cy + h)
      line.style.left = `${x}px`
      line.style.top = `${y}px`
      line.style.width = `${Math.hypot(ex - x, ey - y)}px`
      line.style.transform = `rotate(${Math.atan2(ey - y, ex - x)}rad)`
    }
  }

  function draw(now: number) {
    raf = 0
    if (failed) return
    if (animation) {
      const progress = Math.min(1, (now - animation.starts) / 270)
      spread = MathUtils.lerp(animation.from, animation.to, 1 - (1 - progress) ** 3)
      if (progress === 1) animation = undefined
      else redraw()
      frame(false)
    }
    const x = MathUtils.lerp(coupledSocketX, separatedSocketX, spread)
    details.supply.socket.position.x = details.return.socket.position.x = x
    if (controls.update()) redraw()
    try {
      if (reveal && !animation) {
        scene.updateMatrixWorld()
        camera.updateMatrixWorld()
        if (!visibleAnchor(reveal)) frame(true)
        reveal = undefined
      }
      renderer.render(scene, camera)
      placeTags()
      if (host.dataset.renderState !== 'ready') host.dataset.renderState = 'ready'
    } catch {
      fail()
    }
  }

  function fail() {
    const hadFocus = host.contains(document.activeElement)
    failed = true
    controls.enabled = false
    if (raf) cancelAnimationFrame(raf)
    raf = 0
    for (const { button, line } of tags) button.hidden = line.hidden = true
    host.dataset.renderState = 'failed'
    if (hadFocus) onLost()
  }

  function setState(next: ViewState, locate = false) {
    const changedView = next.view !== state.view
    const changedFit = next.separated !== state.separated
    state = next
    reveal = locate ? next.focus : undefined
    overview.root.visible = state.view === 'overview'
    for (const id of ['supply', 'return'] as const) {
      const current = state.circuit === id
      const branch = overview.branches[id]
      details[id].root.visible = state.view === 'detail' && current
      branch.hose.color.set(current ? (id === 'supply' ? '#364b5c' : '#503b3b') : '#20282e')
      branch.mark.emissive.set(current ? circuits[id].polymer : '#000000')
      branch.mark.emissiveIntensity = .25
    }
    host.style.setProperty('--circuit', circuits[state.circuit].color)
    for (const { button, focus } of tags) button.setAttribute('aria-pressed', String(focus === state.focus))
    if (changedFit || changedView) {
      animation = undefined
      const nextSpread = state.separated ? 1 : 0
      if (!changedView && state.view === 'detail' && !reduced.matches) {
        animation = { from: spread, to: nextSpread, starts: performance.now() }
      } else {
        spread = nextSpread
        frame(changedView)
      }
    }
    redraw()
  }

  function resize() {
    width = Math.max(host.clientWidth, 1)
    height = Math.max(host.clientHeight, 1)
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2, Math.sqrt(2_250_000 / (width * height))))
    renderer.setSize(width, height, false)
    frame(false)
    redraw()
  }

  canvas.addEventListener('keydown', event => {
    const movement = arrows[event.key as keyof typeof arrows]
    if (!movement || event.ctrlKey || event.metaKey || event.altKey || failed) return
    event.preventDefault()
    angles.setFromVector3(eye.copy(camera.position).sub(controls.target))
    angles.theta += movement[0]
    angles.phi += movement[1]
    camera.position.copy(eye.setFromSpherical(angles).add(controls.target))
    controls.update()
    redraw()
  })
  canvas.addEventListener('pointerdown', event => {
    if (event.isPrimary && event.button === 0) press = { id: event.pointerId, x: event.clientX, y: event.clientY }
  })
  canvas.addEventListener('pointermove', event => {
    if (press?.id === event.pointerId && Math.hypot(event.clientX - press.x, event.clientY - press.y) > 6) press = undefined
  })
  canvas.addEventListener('pointercancel', () => { press = undefined })
  canvas.addEventListener('pointerup', event => {
    if (!press || press.id !== event.pointerId) return
    const start = press
    press = undefined
    if (failed || Math.hypot(event.clientX - start.x, event.clientY - start.y) > 6) return
    const rect = canvas.getBoundingClientRect()
    const hit = pickAt((event.clientX - rect.left) / rect.width * 2 - 1, 1 - (event.clientY - rect.top) / rect.height * 2)
    if (hit) onPick(hit)
  })
  for (const { button, focus } of tags) button.addEventListener('click', () => onPick({ circuit: state.circuit, focus }))
  controls.addEventListener('change', redraw)
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault()
    scene.environment = null
    environment = undefined
    fail()
  })
  canvas.addEventListener('webglcontextrestored', () => {
    try {
      lightEnvironment()
      failed = false
      controls.enabled = true
      redraw()
    } catch {
      fail()
    }
  })
  lightEnvironment()
  new ResizeObserver(resize).observe(host)
  frame(true)
  resize()
  setState(state)
  return { setState, reset: () => { frame(true); redraw() } }
}

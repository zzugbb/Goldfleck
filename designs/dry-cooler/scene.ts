import {
  ACESFilmicToneMapping, Box3, CanvasTexture, Color, DirectionalLight, HemisphereLight, Mesh,
  MeshBasicMaterial, OrthographicCamera, PlaneGeometry, PMREMGenerator, Raycaster, Scene, Spherical, Vector2,
  Vector3, WebGLRenderer, type Intersection, type Object3D,
} from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { createModel } from './model'
import { parts, type PartId } from './data'

type Frame = { center: Vector3; size: Vector3; direction: Vector3 }
type ScreenPoint = { x: number; y: number }
type ScreenRect = { left: number; right: number; top: number; bottom: number }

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
  fade.addColorStop(0, '#34494387')
  fade.addColorStop(.57, '#34494351')
  fade.addColorStop(1, '#34494300')
  ink.fillStyle = fade
  ink.fillRect(0, 0, 96, 96)
  const map = new CanvasTexture(canvas)
  const shadows = [[0, -.0012, 0, 3.24, 1.84, .54]]
  for (const x of [-1.04, 1.04]) for (const z of [-.478, .478]) {
    shadows.push([x, -.0007, z, .234, .214, .58])
  }
  for (const [x, y, z, w, d, opacity] of shadows) {
    const shadow = new Mesh(new PlaneGeometry(w, d), new MeshBasicMaterial({
      map, transparent: true, opacity, depthWrite: false,
    }))
    shadow.rotation.x = -Math.PI / 2
    shadow.position.set(x, y, z)
    scene.add(shadow)
  }
}

const clamped = (v: number, min: number, max: number) => Math.max(min, Math.min(v, max))
const rowDirection = new Vector3(-1.08, .94, -1.75).normalize()
const compactDirection = new Vector3(-.97, .88, -1.54).normalize()
const undersideDirection = new Vector3(-.47, -.49, -1.78).normalize()
const fanDetail = new Vector3(-.77, 1.53, -1.42).normalize()
const portDetail = new Vector3(-.91, .53, -1.85).normalize()
const minimumZoom = .72
const maximumZoom = 2.8
const centeredFanZoom = 1.45
const markerOffsets = {
  'fan-1': [35, -38], 'fan-2': [-25, -34],
  inlet: [48, -30], outlet: [40, 32],
} satisfies Record<PartId, [number, number]>
const keyboardRotation = {
  ArrowLeft: [-.16, 0], ArrowRight: [.16, 0], ArrowUp: [0, -.12], ArrowDown: [0, .12],
}

function markerRect(x: number, y: number, half: number, rise: number): ScreenRect {
  return { left: x - half, right: x + half, top: y - rise, bottom: y + rise }
}

function overlaps(a: ScreenRect, b: ScreenRect, gap: number) {
  return a.left < b.right + gap && a.right + gap > b.left && a.top < b.bottom + gap && a.bottom + gap > b.top
}

function boxCorners({ min, max }: Box3) {
  const corners: Vector3[] = []
  for (const x of [min.x, max.x]) {
    for (const y of [min.y, max.y]) {
      for (const z of [min.z, max.z]) corners.push(new Vector3(x, y, z))
    }
  }
  return corners
}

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

function fitOverview(root: Object3D, frame: Frame) {
  // Project the real assembly so unused corners of its bounding box leave no extra margins.
  const { right, up } = viewAxes(frame.direction)
  const vertex = new Vector3()
  let left = Infinity, rightmost = -Infinity, bottom = Infinity, top = -Infinity
  root.traverseVisible(node => {
    if (!(node instanceof Mesh)) return
    const positions = node.geometry.attributes.position
    for (let i = 0; i < positions.count; i++) {
      vertex.fromBufferAttribute(positions, i).applyMatrix4(node.matrixWorld).sub(frame.center)
      const x = vertex.dot(right), y = vertex.dot(up)
      left = Math.min(left, x)
      rightmost = Math.max(rightmost, x)
      bottom = Math.min(bottom, y)
      top = Math.max(top, y)
    }
  })
  const center = frame.center.clone().addScaledVector(right, (left + rightmost) / 2).addScaledVector(up, (bottom + top) / 2)
  return { frame: { ...frame, center }, width: rightmost - left, height: top - bottom }
}

export function mountScene(container: HTMLElement, onPick: (target: PartId) => void, onViewUnavailable: () => void) {
  container.dataset.focus = 'overview'
  container.dataset.renderState = 'loading'
  let renderer: WebGLRenderer | undefined
  let markers: HTMLDivElement | undefined
  try {
    const viewport = container.closest('.viewport') ?? container.parentElement ?? container
    const title = viewport.querySelector<HTMLElement>('#view-title')
    const controlsOverlay = [...viewport.querySelectorAll('#view-title, .camera-actions')]
    renderer = new WebGLRenderer({ alpha: true, antialias: true })
    const view = renderer
    view.toneMapping = ACESFilmicToneMapping
    view.toneMappingExposure = .98
    const canvas = view.domElement
    canvas.tabIndex = 0
    canvas.setAttribute('role', 'img')
    canvas.setAttribute('aria-label', '顶出风干冷器。顶部是两台风机，靠近接管端的是一号风机。同端铜管上进下出。')
    canvas.setAttribute('aria-keyshortcuts', 'ArrowLeft ArrowRight ArrowUp ArrowDown')
    canvas.setAttribute('data-model-canvas', '')
    canvas.style.cssText = 'position:absolute;inset:0;display:block;width:100%;height:100%;'
    container.append(canvas)
    const scene = new Scene()
    scene.environment = softbox(view).texture
    scene.environmentIntensity = 1.02
    const daylight = new DirectionalLight('#fff9ee', 1.82)
    daylight.position.set(-3.2, 5.5, 4.8)
    const edge = new DirectionalLight('#e0f2ff', 1.51)
    edge.position.set(3.8, 3.1, -2.3)
    scene.add(daylight, edge, new HemisphereLight('#f4fbfc', '#82948c', 1.26))
    groundShadow(scene)

    const { root, components } = createModel()
    scene.add(root)
    const bounds = new Box3().setFromObject(root, true)
    const frameBounds = { center: bounds.getCenter(new Vector3()), size: bounds.getSize(new Vector3()) }
    root.updateMatrixWorld(true)
    const overview = fitOverview(root, { ...frameBounds, direction: rowDirection })
    const compactOverview = fitOverview(root, { ...frameBounds, direction: compactDirection })
    const underside = fitOverview(root, { ...frameBounds, direction: undersideDirection })
    const camera = new OrthographicCamera(-.5, .5, .5, -.5, .015, 40)
    const controls = new OrbitControls(camera, canvas)
    controls.enablePan = false
    controls.enableZoom = false
    controls.enableDamping = true
    controls.dampingFactor = .17
    controls.rotateSpeed = .55
    controls.minPolarAngle = .23
    controls.maxPolarAngle = 1.86
    canvas.style.touchAction = 'pan-y'

    markers = document.createElement('div')
    markers.className = 'part-markers'
    markers.style.cssText = 'position:absolute;inset:0;pointer-events:none;overflow:hidden;'
    container.append(markers)
    const overlay = markers
    const labels = (Object.keys(components) as PartId[]).map(target => {
      const leader = document.createElement('span')
      leader.className = 'part-leader'
      leader.style.cssText = 'position:absolute;height:1px;background:var(--model-leader,#716d5b);transform-origin:left center;'
      leader.setAttribute('aria-hidden', 'true')
      const button = document.createElement('button')
      button.type = 'button'
      button.className = 'part-marker'
      button.dataset.modelTarget = target
      button.style.cssText = 'position:absolute;pointer-events:auto;white-space:nowrap;transform:translate(-50%,-50%);'
      button.dataset.kind = parts[target].kind
      button.textContent = parts[target].code
      button.setAttribute('aria-label', `定位 ${parts[target].code} ${parts[target].label}`)
      button.addEventListener('click', event => {
        if (event.detail === 0) title?.focus({ preventScroll: true })
        onPick(target)
      })
      overlay.append(leader, button)
      const part = components[target]
      return { target, leader, button, anchors: part.anchors, corners: boxCorners(part.inspectionBounds) }
    })

    const motion = matchMedia('(prefers-reduced-motion: reduce)')
    const point = new Vector3(), destination = new Vector3()
    const keyboardOrbit = new Spherical()
    const ray = new Raycaster(), pointer = new Vector2()
    const hits: Intersection[] = []
    const visibleMarkers = new Set<PartId>()
    const inspectionFrames = new Map(labels.map(({ target, corners }) => {
      const { inspectionBounds, part } = components[target]
      return [target, {
        corners: boxCorners(new Box3().setFromObject(part, true)),
        detailCorners: corners,
        detailCenter: inspectionBounds.getCenter(new Vector3()),
      }]
    }))
    let selected: PartId | null = null
    let showUnderside = false
    let width = 1, height = 1, pending = 0, failed = false, zoomRatio = 1
    let transition: { time: number; eye: Vector3; center: Vector3; zoom: number } | undefined
    let interrupted = false
    let down: { x: number; y: number; id: number } | undefined

    function overviewFrame() {
      return showUnderside ? underside : width < 620 ? compactOverview : overview
    }

    function frame(): Frame {
      if (!selected) return overviewFrame().frame
      const part = components[selected]
      return { center: part.center, size: part.size, direction: parts[selected].kind === 'fan' ? fanDetail : portDetail }
    }

    function fitLimit(corners: Vector3[], center: Vector3, direction: Vector3) {
      const { right, up } = viewAxes(direction)
      let halfWidth = 0, halfHeight = 0
      for (const corner of corners) {
        point.copy(corner).sub(center)
        halfWidth = Math.max(halfWidth, Math.abs(point.dot(right)))
        halfHeight = Math.max(halfHeight, Math.abs(point.dot(up)))
      }
      const horizontalMargin = Math.min(width * .12, 34)
      const verticalMargin = Math.min(height * .13, 42)
      return Math.min((width / 2 - horizontalMargin) / (height * halfWidth),
        (height / 2 - verticalMargin) / (height * halfHeight))
    }

    function zoomRange(target: Frame) {
      const aspect = width / height
      if (selected) {
        const fit = 1 / (frameHeight(target, aspect) * 1.26)
        const { corners, detailCorners, detailCenter } = inspectionFrames.get(selected)!
        const fan = parts[selected].kind === 'fan'
        const maximum = fitLimit(detailCorners, fan ? detailCenter : target.center, target.direction)
        // The first frame keeps the neighboring fan in view. Manual zoom fits the visible guard.
        const base = fan ? Math.min(fit, fitLimit(corners, target.center, target.direction), maximum / centeredFanZoom)
          : Math.min(fit, maximum)
        return { base, maxRatio: Math.min(maximumZoom, maximum / base) }
      }
      const compact = width < 620
      const bounds = overviewFrame()
      const availableHeight = Math.max(height - 90, height * .74) / height
      const base = Math.min((compact ? .905 : .892) * aspect / bounds.width, availableHeight / bounds.height)
      return { base, maxRatio: maximumZoom }
    }

    function zoomFor(target: Frame) {
      const { base, maxRatio } = zoomRange(target)
      return base * Math.min(zoomRatio, maxRatio)
    }

    function updateZoomActions(maxRatio: number) {
      container.dataset.canZoomIn = String(zoomRatio < maxRatio - .001)
      container.dataset.canZoomOut = String(zoomRatio > minimumZoom + .001)
    }

    function setZoomRatio(ratio: number, target: Frame) {
      if (selected && parts[selected].kind === 'fan') {
        const amount = (value: number) => clamped((value - 1) / (centeredFanZoom - 1), 0, 1)
        const shift = destination.subVectors(inspectionFrames.get(selected)!.detailCenter, target.center)
          .multiplyScalar(amount(ratio) - amount(zoomRatio))
        camera.position.add(shift)
        controls.target.add(shift)
      }
      zoomRatio = ratio
    }

    // A label and a click share the same hit test, including pipes in front of the part.
    function targetAt(x: number, y: number) {
      ray.setFromCamera(pointer.set(x, y), camera)
      hits.length = 0
      ray.intersectObject(root, true, hits)
      for (let node: Object3D | null = hits[0]?.object ?? null; node; node = node.parent) {
        if (node.userData.focusTarget) return node.userData.focusTarget as PartId
      }
    }

    function visiblePoint(target: PartId, anchors: Vector3[], chrome: ScreenRect[]): ScreenPoint | undefined {
      for (const anchor of anchors) {
        point.copy(anchor).project(camera)
        const x = (point.x + 1) * width / 2, y = (1 - point.y) * height / 2
        const onScreen = point.z >= -1 && point.z <= 1
          && x > 6 && x < width - 6 && y > 6 && y < height - 6
        if (onScreen && !chrome.some(box => overlaps(box, markerRect(x, y, 2, 2), 2))
          && targetAt(point.x, point.y) === target) return { x, y }
      }
    }

    function projectedPart(corners: Vector3[]): ScreenRect {
      const box = { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity }
      for (const corner of corners) {
        point.copy(corner).project(camera)
        const x = (point.x + 1) * width / 2, y = (1 - point.y) * height / 2
        box.left = Math.min(box.left, x)
        box.right = Math.max(box.right, x)
        box.top = Math.min(box.top, y)
        box.bottom = Math.max(box.bottom, y)
      }
      return box
    }

    function setMarkerPositions() {
      const viewport = container.getBoundingClientRect()
      const occupied = controlsOverlay.map(control => {
        const rect = control.getBoundingClientRect()
        return {
          left: rect.left - viewport.left, right: rect.right - viewport.left,
          top: rect.top - viewport.top, bottom: rect.bottom - viewport.top,
        }
      })
      visibleMarkers.clear()
      const visible = labels.filter(label => !selected || parts[label.target].kind === parts[selected].kind).map(label => {
        const anchor = visiblePoint(label.target, label.anchors, occupied)
        return { ...label, anchor, bounds: projectedPart(label.corners) }
      })
      for (const label of labels) {
        if (selected && parts[label.target].kind !== parts[selected].kind) label.button.hidden = label.leader.hidden = true
      }
      visible.sort((a, b) => Number(b.target === selected) - Number(a.target === selected))
      const anchors = visible.flatMap(({ anchor }) => anchor ? [markerRect(anchor.x, anchor.y, 2, 2)] : [])

      for (const { target, leader, button, anchor, bounds } of visible) {
        button.hidden = leader.hidden = !anchor
        if (!anchor) continue
        const { x, y } = anchor
        const half = button.offsetWidth / 2
        const rise = button.offsetHeight / 2
        const dx = half + 12, dy = rise + 14
        const preferred = markerOffsets[target]
        const offsets = [preferred, [0, -dy], [0, dy], [dx, 0], [-dx, 0],
          [dx, -dy], [-dx, -dy], [dx, dy], [-dx, dy],
          [preferred[0], bounds.top - y - dy], [preferred[0], bounds.bottom - y + dy],
          [bounds.left - x - dx, preferred[1]], [bounds.right - x + dx, preferred[1]],
          [half + 6 - x, -dy - 12], [half + 6 - x, dy + 12],
          [width - half - 6 - x, -dy], [width - half - 6 - x, dy],
        ]
        const positions = offsets.map(([offsetX, offsetY]) => {
          const tx = clamped(x + offsetX, half + 5, width - half - 5)
          const ty = clamped(y + offsetY, rise + 5, height - rise - 5)
          return { tx, ty, rect: markerRect(tx, ty, half, rise) }
        }).filter(({ rect }) => !occupied.some(box => overlaps(box, rect, 6)) && !anchors.some(box => overlaps(box, rect, 3)))
        const position = positions.find(({ rect }) => !visible.some(label => label.anchor && overlaps(label.bounds, rect, 4)))
          ?? positions.find(({ rect }) => !overlaps(bounds, rect, 4)) ?? positions[0]
        if (!position || width < button.offsetWidth + 10) {
          button.hidden = leader.hidden = true
          continue
        }
        visibleMarkers.add(target)
        occupied.push(position.rect)
        const { tx, ty, rect } = position
        const ex = clamped(x, rect.left + 2, rect.right - 2)
        const ey = clamped(y, rect.top + 2, rect.bottom - 2)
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

    function move(target: PartId | null, animate: boolean, fromBelow = false) {
      selected = target
      showUnderside = fromBelow
      interrupted = false
      zoomRatio = 1
      container.dataset.focus = target ?? (showUnderside ? 'underside' : 'overview')
      for (const { button, target: key } of labels) button.setAttribute('aria-pressed', String(key === target))
      const f = frame()
      updateZoomActions(zoomRange(f).maxRatio)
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
      const target = frame()
      const { base, maxRatio } = zoomRange(target)
      const ratio = clamped(zoomRatio * factor, minimumZoom, maxRatio)
      if (ratio === zoomRatio) return
      if (transition) move(selected, false, showUnderside)
      setZoomRatio(ratio, target)
      camera.zoom = base * zoomRatio
      camera.updateProjectionMatrix()
      updateZoomActions(maxRatio)
      redraw()
    }

    function resize() {
      width = Math.max(1, container.clientWidth)
      height = Math.max(1, container.clientHeight)
      const aspect = width / height
      camera.left = -aspect / 2
      camera.right = aspect / 2
      const target = frame()
      const { base, maxRatio } = zoomRange(target)
      setZoomRatio(Math.min(zoomRatio, maxRatio), target)
      camera.zoom = base * zoomRatio
      camera.updateProjectionMatrix()
      view.setPixelRatio(Math.min(devicePixelRatio || 1, 1.8, Math.sqrt(2_500_000 / (width * height))))
      view.setSize(width, height, false)
      updateZoomActions(maxRatio)
      redraw()
    }

    controls.addEventListener('change', redraw)
    canvas.addEventListener('keydown', event => {
      const angles = keyboardRotation[event.key as keyof typeof keyboardRotation]
      if (!angles || failed || event.altKey || event.ctrlKey || event.metaKey) return
      event.preventDefault()
      if (transition) {
        transition = undefined
        interrupted = true
      }
      keyboardOrbit.setFromVector3(destination.copy(camera.position).sub(controls.target))
      keyboardOrbit.theta += angles[0]
      keyboardOrbit.phi = clamped(keyboardOrbit.phi + angles[1], controls.minPolarAngle, controls.maxPolarAngle)
      camera.position.copy(destination.setFromSpherical(keyboardOrbit).add(controls.target))
      controls.update()
      redraw()
    })
    canvas.addEventListener('pointerdown', event => {
      if (!failed && event.isPrimary && event.button === 0) down = { x: event.clientX, y: event.clientY, id: event.pointerId }
    })
    canvas.addEventListener('pointermove', event => {
      if (!down || down.id !== event.pointerId) return
      const dx = event.clientX - down.x, dy = event.clientY - down.y
      if (Math.hypot(dx, dy) <= 6) return
      // A tap or a vertical page swipe should not interrupt a pending focus.
      if (transition && (event.pointerType !== 'touch' || Math.abs(dx) > Math.abs(dy))) {
        transition = undefined
        interrupted = true
      }
      down = undefined
    })
    canvas.addEventListener('pointercancel', event => {
      if (down?.id === event.pointerId) down = undefined
    })
    canvas.addEventListener('pointerup', event => {
      const press = down
      if (!press || press.id !== event.pointerId) return
      down = undefined
      if (Math.hypot(press.x - event.clientX, press.y - event.clientY) > 6) return
      const rect = canvas.getBoundingClientRect()
      const target = targetAt((event.clientX - rect.left) / rect.width * 2 - 1,
        1 - (event.clientY - rect.top) / rect.height * 2)
      if (target && !failed) onPick(target)
    })
    function showFallback() {
      const viewHadFocus = viewport.contains(document.activeElement)
      failed = overlay.hidden = true
      controls.enabled = false
      down = undefined
      if (pending) cancelAnimationFrame(pending)
      pending = 0
      container.dataset.renderState = 'failed'
      if (viewHadFocus) onViewUnavailable()
    }
    canvas.addEventListener('webglcontextlost', event => {
      event.preventDefault()
      scene.environment = null
      showFallback()
    })
    canvas.addEventListener('webglcontextrestored', () => {
      try {
        scene.environment = softbox(view).texture
        failed = overlay.hidden = false
        controls.enabled = true
        redraw()
      } catch {
        showFallback()
      }
    })

    new ResizeObserver(resize).observe(container)
    resize()
    move(null, false)
    return {
      focus(target: PartId | null, fromBelow = false) {
        const hiddenInstrument = target && !failed && !transition && !visibleMarkers.has(target)
        if (target === null || target !== selected || interrupted || hiddenInstrument) move(target, true, fromBelow)
      },
      zoom,
    }
  } catch {
    renderer?.domElement.remove()
    renderer?.dispose()
    markers?.remove()
    container.dataset.renderState = 'failed'
    return { focus: (_target: PartId | null, _fromBelow?: boolean) => {}, zoom: (_factor: number) => {} }
  }
}

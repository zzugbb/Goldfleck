import {
  ACESFilmicToneMapping, Box3, DirectionalLight, HemisphereLight, OrthographicCamera, PCFSoftShadowMap,
  PMREMGenerator, Raycaster, Scene, Spherical, Vector2, Vector3, WebGLRenderer,
  type Intersection, type Object3D, type WebGLRenderTarget,
} from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { createSite } from './site'
import { routes, type RouteId, type Selection, type SystemId, type View } from './data'

type DeviceTag = { system: SystemId; endpoint: boolean; route?: RouteId; button: HTMLButtonElement; leader: HTMLSpanElement }
type Rect = { x: number; y: number; width: number; height: number }

const overviewDirection = new Vector3(2.1, 6.3, 8.9).normalize()
const compactDirection = new Vector3(2.75, 7.75, 8.72).normalize()
const connectionDirections = {
  condenser: new Vector3(6.5, 5.5, 4.6).normalize(),
  'dry-cooler': new Vector3(-7.6, 9, -1.9).normalize(),
}
const wiringDirections = {
  condenser: new Vector3(9, 2.98, 3.2).normalize(),
  'dry-cooler': new Vector3(-9, 2.98, 3.2).normalize(),
}
const directions = { ArrowLeft: [-.13, 0], ArrowRight: [.13, 0], ArrowUp: [0, -.12], ArrowDown: [0, .12] }

function intersects(a: Rect, b: Rect) {
  return a.x < b.x + b.width + 5 && a.x + a.width + 5 > b.x
    && a.y < b.y + b.height + 5 && a.y + a.height + 5 > b.y
}

function inventory(root: Object3D) {
  const groups = Array.from(root.children).filter(node => node.name !== 'Concrete service island' && node.name !== '')
  const box = new Box3()
  for (const child of groups) box.expandByObject(child)
  return box
}

export function mountScene(host: HTMLElement, onPick: (selection: Selection) => void, onUnavailable: () => void) {
  const stage = host.parentElement!
  const tags = [...host.querySelectorAll<HTMLButtonElement>('button[data-model-system]')].map(button => {
    const leader = document.createElement('span')
    leader.className = 'tag-leader'
    leader.setAttribute('aria-hidden', 'true')
    leader.hidden = true
    button.before(leader)
    const route = button.dataset.modelRoute as RouteId | undefined
    if (route) button.style.setProperty('--route-color', routes[route].color)
    return { button, leader, route, system: button.dataset.modelSystem as SystemId, endpoint: button.dataset.endpoint !== undefined } satisfies DeviceTag
  })
  const serviceTags = [...host.querySelectorAll<HTMLElement>('[data-service]')].map(label => {
    const leader = document.createElement('span')
    leader.className = 'tag-leader'
    leader.setAttribute('aria-hidden', 'true')
    leader.hidden = true
    label.before(leader)
    return { label, leader, service: label.dataset.service === 'power' ? 'power' as const : 'control' as const }
  })
  let renderer: WebGLRenderer
  try {
    renderer = new WebGLRenderer({ alpha: true, antialias: true })
  } catch {
    host.dataset.renderState = 'failed'
    return undefined
  }

  const canvas = renderer.domElement
  canvas.className = 'model-canvas'
  canvas.tabIndex = 0
  canvas.setAttribute('aria-label', '三维室外排热区。方向键可旋转场景。')
  canvas.setAttribute('aria-keyshortcuts', 'ArrowLeft ArrowRight ArrowUp ArrowDown')
  host.prepend(canvas)
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.toneMappingExposure = .91
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFSoftShadowMap
  renderer.shadowMap.autoUpdate = false

  const scene = new Scene()
  const site = createSite()
  const routeSamples = Object.entries(site.lines).flatMap(([id, line]) => line.path.getSpacedPoints(72)
    .map(point => ({ id: id as RouteId, point })))
  scene.add(site.root)
  const key = new DirectionalLight('#fff4dc', 2.25)
  key.position.set(-3.9, 7.1, 4.2)
  key.castShadow = true
  key.shadow.mapSize.set(1536, 1536)
  key.shadow.camera.left = key.shadow.camera.bottom = -5.4
  key.shadow.camera.right = key.shadow.camera.top = 5.4
  key.shadow.camera.far = 20
  key.shadow.normalBias = .015
  scene.add(key, new HemisphereLight('#e5edf1', '#7e8779', 1.03))

  let environmentTarget: WebGLRenderTarget | undefined
  function environment() {
    const room = new RoomEnvironment()
    const generator = new PMREMGenerator(renderer)
    try {
      environmentTarget?.dispose()
      environmentTarget = generator.fromScene(room, .04)
      scene.environment = environmentTarget.texture
      scene.environmentIntensity = 1.03
    } finally {
      generator.dispose()
      room.dispose()
    }
    renderer.shadowMap.needsUpdate = true
  }

  const camera = new OrthographicCamera(-1, 1, 1, -1, .01, 50)
  const controls = new OrbitControls(camera, canvas)
  controls.enableZoom = controls.enablePan = false
  controls.enableDamping = true
  controls.dampingFactor = .2
  controls.rotateSpeed = .56
  controls.minPolarAngle = .39
  controls.maxPolarAngle = 1.30
  canvas.style.touchAction = 'pan-y'

  const overview = inventory(site.root)
  const scopes = {
    condenser: new Box3(new Vector3(-1.28, .08, .15), new Vector3(.08, .995, 1.335)),
    'dry-cooler': new Box3(new Vector3(.53, .28, -.87), new Vector3(1.85, 1.095, .52)),
  }
  const wiringScopes = {
    condenser: new Box3(new Vector3(-1.04, .055, .07), new Vector3(-.22, .582, .98)),
    'dry-cooler': new Box3(new Vector3(.30, .055, .139), new Vector3(1.16, .564, 1.04)),
  }
  const title = stage.querySelector<HTMLElement>('#view-title')!
  const chrome = [...stage.querySelectorAll<HTMLElement>('#view-title, .view-controls')]
  const dot = new Vector3(), radial = new Spherical(), raycaster = new Raycaster(), pointer = new Vector2()
  const hits: Intersection[] = []
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  let selection: Selection = { system: 'condenser' }
  let view: View = 'overview'
  let width = 1, height = 1, zoom = 1, raf = 0, failed = false
  let start: { id: number; x: number; y: number } | undefined
  let move: { from: Vector3; to: Vector3; fromEye: Vector3; toEye: Vector3; time: number; fromZoom: number; toZoom: number } | undefined

  function applyZoom(target: number) {
    camera.zoom = target
    camera.updateProjectionMatrix()
  }

  function frame(next: View, animate: boolean) {
    view = next
    host.dataset.view = next
    const direction = next === 'overview' ? (width < 480 ? compactDirection : overviewDirection)
      : next === 'wiring' ? wiringDirections[selection.system] : connectionDirections[selection.system]
    const bounds = next === 'overview' ? overview : next === 'wiring' ? wiringScopes[selection.system] : scopes[selection.system]
    const center = bounds.getCenter(new Vector3())
    const right = new Vector3(direction.z, 0, -direction.x).normalize()
    const up = new Vector3().crossVectors(direction, right)
    const extent = bounds.getSize(new Vector3())
    const horizontal = Math.abs(right.x) * extent.x + Math.abs(right.z) * extent.z
    const vertical = Math.abs(up.x) * extent.x + Math.abs(up.y) * extent.y + Math.abs(up.z) * extent.z
    const margin = width < 480 ? .93 : .90
    zoom = Math.min(margin * (width / height) / horizontal, .82 / vertical)
    const eye = center.clone().addScaledVector(direction, 12)
    if (animate && !motion.matches) {
      move = { from: controls.target.clone(), to: center, fromEye: camera.position.clone(), toEye: eye,
        time: performance.now(), fromZoom: camera.zoom, toZoom: zoom }
    } else {
      move = undefined
      camera.position.copy(eye)
      controls.target.copy(center)
      applyZoom(zoom)
      controls.update()
    }
    refreshTraces()
    redraw()
  }

  function placeTags() {
    const outer = host.getBoundingClientRect()
    const occupied = chrome.map(element => {
      const r = element.getBoundingClientRect()
      return { x: r.left - outer.left, y: r.top - outer.top, width: r.width, height: r.height }
    })
    const activeTags = [...tags].sort((a, b) => Number(b.endpoint) - Number(a.endpoint))
    const wallSide = camera.position.z < controls.target.z ? 'wallBack' : 'wallFront'
    for (const tag of activeTags) {
      const show = view === 'overview' ? !tag.route : view === 'connection' && tag.system === selection.system && Boolean(tag.route)
      if (!show) {
        tag.button.hidden = tag.leader.hidden = true
        continue
      }
      const marker = tag.route ? visibleJoint(tag.route) : site.markers[tag.system][tag.endpoint ? wallSide : 'body']
      if (!marker) {
        tag.button.hidden = tag.leader.hidden = true
        continue
      }
      dot.copy(marker).project(camera)
      const x = (dot.x + 1) * width / 2, y = (1 - dot.y) * height / 2
      raycaster.setFromCamera(pointer.set(dot.x, dot.y), camera)
      const wallFace = raycaster.intersectObject(site.wall, false)[0]
      const occluded = wallFace && wallFace.distance < raycaster.ray.origin.distanceTo(marker) - .025
      tag.button.hidden = tag.leader.hidden = Boolean(occluded || dot.z < -1 || dot.z > 1 || x < 7 || x > width - 7 || y < 7 || y > height - 7)
      if (tag.button.hidden) continue
      const w = tag.button.offsetWidth, h = tag.button.offsetHeight
      const nearEdge = tag.system === 'condenser' ? -w - 10 : 10
      const offsets = tag.route ? (tag.route === 'hot-gas' || tag.route === 'return'
        ? [[-w - 21, -h - 7], [21, -h - 9], [-w - 17, 12], [20, 12]]
        : [[20, 11], [-w - 20, 12], [21, -h - 10], [-w - 20, -h - 10]])
        : tag.endpoint ? [[nearEdge, -h - 16], [-w / 2, -h - 22], [15, -2 * h - 13], [-w - 15, -2 * h - 13],
        [12, -h - 12], [-w - 12, -h - 12], [nearEdge, 12]]
        : width < 480 ? [[nearEdge, 19], [-w / 2, 28], [nearEdge, -6], [-w / 2, -h - 12]]
          : [[-w / 2, -h - 12], [-w - 12, -15], [12, -15], [-w / 2, 12]]
      const position = offsets.map(([dx, dy]) => ({ x: Math.max(5, Math.min(width - w - 5, x + dx)),
        y: Math.max(5, Math.min(height - h - 5, y + dy)), width: w, height: h }))
        .find(candidate => !occupied.some(rect => intersects(candidate, rect)))
      if (!position) {
        tag.button.hidden = tag.leader.hidden = true
        continue
      }
      tag.button.style.left = `${position.x}px`
      tag.button.style.top = `${position.y}px`
      const endX = Math.max(position.x + 1, Math.min(position.x + w - 1, x))
      const endY = Math.max(position.y + 1, Math.min(position.y + h - 1, y))
      tag.leader.style.left = `${x}px`
      tag.leader.style.top = `${y}px`
      tag.leader.style.width = `${Math.hypot(endX - x, endY - y)}px`
      tag.leader.style.transform = `rotate(${Math.atan2(endY - y, endX - x)}rad)`
      occupied.push(position)
    }
  }

  function placeServiceTags() {
    const entries = site.serviceEntries[selection.system]
    for (const { label, leader, service } of serviceTags) {
      label.hidden = leader.hidden = view !== 'wiring' || Boolean(move)
      if (label.hidden) continue
      const entry = entries[service]
      dot.copy(entry).add(new Vector3(0, -.049, 0)).project(camera)
      const x = (dot.x + 1) * width / 2, y = (1 - dot.y) * height / 2
      if (dot.z < -1 || dot.z > 1 || x < 8 || x > width - 8 || y < 8 || y > height - 8) {
        label.hidden = leader.hidden = true
        continue
      }
      const offset = x < width / 2 ? -label.offsetWidth - 12 : 12
      const labelX = Math.max(7, Math.min(width - label.offsetWidth - 7, x + offset))
      const labelY = Math.min(height - label.offsetHeight - 61, y + (service === 'power' ? 23 : 47))
      label.style.left = `${labelX}px`
      label.style.top = `${labelY}px`
      const dx = Math.max(labelX, Math.min(labelX + label.offsetWidth, x)) - x, dy = labelY - y
      leader.style.left = `${x}px`
      leader.style.top = `${y}px`
      leader.style.width = `${Math.hypot(dx, dy)}px`
      leader.style.transform = `rotate(${Math.atan2(dy, dx)}rad)`
    }
  }

  function redraw() {
    if (!raf && !failed) raf = requestAnimationFrame(draw)
  }

  function fail() {
    const hadFocus = stage.contains(document.activeElement)
    failed = true
    controls.enabled = false
    if (raf) cancelAnimationFrame(raf)
    raf = 0
    for (const { button, leader } of tags) button.hidden = leader.hidden = true
    for (const { label, leader } of serviceTags) label.hidden = leader.hidden = true
    host.dataset.renderState = 'failed'
    if (hadFocus) onUnavailable()
  }

  function draw(now: number) {
    raf = 0
    if (failed) return
    if (move) {
      const t = Math.min(1, (now - move.time) / 390)
      const eased = 1 - (1 - t) ** 3
      controls.target.lerpVectors(move.from, move.to, eased)
      camera.position.lerpVectors(move.fromEye, move.toEye, eased)
      applyZoom(move.fromZoom + (move.toZoom - move.fromZoom) * eased)
      if (t === 1) move = undefined
      else redraw()
    }
    if (controls.update()) redraw()
    try {
      renderer.render(scene, camera)
      placeTags()
      placeServiceTags()
      if (host.dataset.renderState !== 'ready') host.dataset.renderState = 'ready'
    } catch {
      fail()
    }
  }

  function resize() {
    width = Math.max(1, host.clientWidth)
    height = Math.max(1, host.clientHeight)
    const ratio = width / height
    camera.left = -ratio / 2
    camera.right = ratio / 2
    camera.top = .5
    camera.bottom = -.5
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.8, Math.sqrt(1_900_000 / (width * height))))
    renderer.setSize(width, height, false)
    frame(view, false)
  }

  function refreshTraces() {
    for (const id of Object.keys(site.equipment) as SystemId[]) {
      const visible = view !== 'wiring' || id === selection.system
      site.equipment[id].visible = site.serviceGroups[id].visible = visible
    }
    for (const [id, line] of Object.entries(site.lines)) {
      const route = routes[id as RouteId]
      line.root.visible = view !== 'wiring' || route.system === selection.system
      const active = view !== 'wiring' && (selection.route ? selection.route === id : selection.system === route.system)
      for (const arrow of line.arrows) arrow.visible = active
      line.band.emissive.set(active ? route.color : '#000000')
      line.band.emissiveIntensity = active ? .22 : 0
      line.material.emissive.set(active && selection.route === id ? route.color : '#000000')
      line.material.emissiveIntensity = active && selection.route === id ? .63 : 0
    }
    renderer.shadowMap.needsUpdate = true
  }

  function select(next: Selection) {
    const changedSystem = selection.system !== next.system
    selection = next
    refreshTraces()
    for (const { button, system, route } of tags) button.setAttribute('aria-pressed', String(route ? next.route === route : next.system === system))
    if (view !== 'overview' && changedSystem) frame(view, true)
    redraw()
  }

  function pickAt(x: number, y: number): Selection | undefined {
    raycaster.setFromCamera(pointer.set(x, y), camera)
    hits.length = 0
    raycaster.intersectObject(site.root, true, hits)
    const nearest = hits.find(({ object }) => {
      for (let item: Object3D | null = object; item; item = item.parent) if (!item.visible) return false
      return true
    })
    for (let item: Object3D | null = nearest?.object ?? null; item; item = item.parent) {
      if (item.userData.selection) return item.userData.selection as Selection
    }
  }

  function visibleJoint(route: RouteId) {
    const path = site.lines[route].path
    for (const t of [.019, .036, .053, .073]) {
      const point = path.getPointAt(t)
      dot.copy(point).project(camera)
      if (Math.abs(dot.x) < .96 && Math.abs(dot.y) < .96 && pickAt(dot.x, dot.y)?.route === route) return point
    }
  }

  function nearbyRoute(x: number, y: number) {
    // A few CSS pixels of tolerance for thin copper when using touch.
    const candidates = routeSamples.flatMap(({ id, point }) => {
      dot.copy(point).project(camera)
      const distance = Math.hypot((dot.x - x) * width / 2, (dot.y - y) * height / 2)
      return distance <= 8 && dot.z >= -1 && dot.z <= 1 ? [{ id, distance, x: dot.x, y: dot.y }] : []
    }).sort((a, b) => a.distance - b.distance)
    for (const candidate of candidates.slice(0, 6)) {
      const hit = pickAt(candidate.x, candidate.y)
      if (hit?.route === candidate.id) return hit
    }
  }

  for (const tag of tags) tag.button.addEventListener('click', event => {
    if (event.detail === 0) title.focus({ preventScroll: true })
    onPick({ system: tag.system, route: tag.route })
  })
  controls.addEventListener('change', redraw)
  canvas.addEventListener('keydown', event => {
    const angles = directions[event.key as keyof typeof directions]
    if (!angles || event.altKey || event.ctrlKey || event.metaKey || failed) return
    event.preventDefault()
    move = undefined
    radial.setFromVector3(dot.copy(camera.position).sub(controls.target))
    radial.theta += angles[0]
    radial.phi += angles[1]
    camera.position.copy(dot.setFromSpherical(radial).add(controls.target))
    controls.update()
    redraw()
  })
  canvas.addEventListener('pointerdown', event => {
    if (event.isPrimary && event.button === 0) start = { id: event.pointerId, x: event.clientX, y: event.clientY }
  })
  canvas.addEventListener('pointermove', event => {
    if (!start || event.pointerId !== start.id) return
    const dx = event.clientX - start.x, dy = event.clientY - start.y
    if (Math.hypot(dx, dy) <= 6) return
    if (event.pointerType !== 'touch' || Math.abs(dx) > Math.abs(dy)) move = undefined
    start = undefined
  })
  canvas.addEventListener('pointercancel', () => { start = undefined })
  canvas.addEventListener('pointerup', event => {
    if (!start || event.pointerId !== start.id) return
    const press = start
    start = undefined
    if (failed || Math.hypot(event.clientX - press.x, event.clientY - press.y) > 6) return
    const rect = canvas.getBoundingClientRect()
    const x = (event.clientX - rect.left) / rect.width * 2 - 1
    const y = 1 - (event.clientY - rect.top) / rect.height * 2
    const selection = pickAt(x, y) ?? (event.pointerType === 'touch' ? nearbyRoute(x, y) : undefined)
    if (selection) onPick(selection)
  })
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault()
    // The old render target belongs to the context that has just been lost.
    scene.environment = null
    environmentTarget = undefined
    fail()
  })
  canvas.addEventListener('webglcontextrestored', () => {
    try {
      environment()
      failed = false
      controls.enabled = true
      redraw()
    } catch {
      fail()
    }
  })

  environment()
  new ResizeObserver(resize).observe(host)
  resize()
  select(selection)
  return { select, frame: (next: View) => frame(next, true) }
}

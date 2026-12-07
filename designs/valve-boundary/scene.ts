import {
  ACESFilmicToneMapping, Box3, BufferGeometry, CanvasTexture, Color, DirectionalLight,
  Group, HemisphereLight, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial,
  OrthographicCamera, PlaneGeometry, PMREMGenerator, Raycaster, RectAreaLight, Scene, Vector2, Vector3, Vector4,
  WebGLRenderer, type Object3D,
} from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { buildDistribution, type Flow, type Position, type Rack } from './geometry'

export interface ValveSceneState {
  rack: Rack
  view: 'row' | Flow
  positions: Record<Rack, Record<Flow, Position>>
}

const names = { supply: '供液阀', return: '回液阀' }
const positionNames = { open: '开', closed: '关', unknown: '待核' }
const code = (rack: Rack, flow: Flow) => rack.toUpperCase() + (flow === 'supply' ? '-S' : '-R')
const rowDirection = new Vector3(.49, .66, 1).normalize()
const valveDirection = new Vector3(.33, .77, 1).normalize()
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n))

function floor(positions: Vector3[]) {
  const group = new Group()
  const grid: Vector3[] = []
  for (let x = -3.3; x <= 3.3; x += .6) grid.push(new Vector3(x, -.027, -1.65), new Vector3(x, -.027, 1.95))
  for (let z = -1.65; z <= 1.96; z += .6) grid.push(new Vector3(-3.3, -.027, z), new Vector3(3.3, -.027, z))
  group.add(new LineSegments(new BufferGeometry().setFromPoints(grid),
    new LineBasicMaterial({ color: '#52625a', transparent: true, opacity: .17, depthWrite: false })))
  const pad = document.createElement('canvas')
  pad.width = pad.height = 96
  const ink = pad.getContext('2d')!
  const shadow = ink.createRadialGradient(48, 48, 6, 48, 48, 48)
  shadow.addColorStop(0, '#25392fd0')
  shadow.addColorStop(.62, '#25392f66')
  shadow.addColorStop(1, '#25392f00')
  ink.fillStyle = shadow
  ink.fillRect(0, 0, 96, 96)
  const material = new MeshBasicMaterial({ map: new CanvasTexture(pad), transparent: true, depthWrite: false })
  for (const [index, position] of positions.entries()) {
    const mesh = new Mesh(new PlaneGeometry(index ? 1.54 : 2.35, 2.15), material)
    mesh.rotation.x = -Math.PI / 2
    mesh.position.copy(position)
    mesh.position.y = -.01
    group.add(mesh)
  }
  return group
}

function fitHeight(size: Vector3, direction: Vector3, aspect: number) {
  const right = new Vector3(direction.z, 0, -direction.x).normalize()
  const up = new Vector3().crossVectors(direction, right).normalize()
  const span = (vec: Vector3) => Math.abs(vec.x) * size.x + Math.abs(vec.y) * size.y + Math.abs(vec.z) * size.z
  return Math.max(span(right) / aspect, span(up))
}

function reflectionStudio(renderer: WebGLRenderer) {
  const room = new Scene()
  room.background = new Color(.13, .15, .15)
  for (const [x, y, z, width, height, brightness] of [
    [-3.3, 2.2, 4.2, 2.5, 5, 2.65], [3.8, 1.6, -3.1, 2, 4, 2.15],
    [.6, 4.7, .1, 3.5, 2.6, 2.10], [1.8, -.9, 4.6, 1.1, 3.3, .83],
  ]) {
    const panel = new Mesh(new PlaneGeometry(width, height), new MeshBasicMaterial({
      color: new Color(brightness * .97, brightness, brightness * 1.02), toneMapped: false,
    }))
    panel.position.set(x, y, z)
    panel.lookAt(0, 0, 0)
    room.add(panel)
  }
  const generator = new PMREMGenerator(renderer)
  const environment = generator.fromScene(room, .022)
  generator.dispose()
  for (const panel of room.children) {
    if (!(panel instanceof Mesh)) continue
    panel.geometry.dispose()
    panel.material.dispose()
  }
  return environment
}

export async function createValveScene(host: HTMLElement, urls: { cduUrl: string; rackUrl: string },
  onPick: (rack: Rack, flow: Flow) => void, locator: { canvas: HTMLCanvasElement; marker: HTMLElement },
  onContextState?: (status: 'lost' | 'ready') => void) {
  const renderer = new WebGLRenderer({ alpha: true, antialias: true })
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const [cduAsset, rackAsset] = await Promise.all([
    loader.loadAsync(urls.cduUrl), loader.loadAsync(urls.rackUrl),
  ]).catch((error: unknown) => { renderer.dispose(); throw error })
  const cdu = cduAsset.scene
  const racks = { a: rackAsset.scene, b: rackAsset.scene.clone() }
  cdu.position.set(-1.48, 0, 0)
  racks.a.position.set(.35, 0, .06)
  racks.b.position.set(1.70, 0, .06)
  const equipment = new Group()
  equipment.add(cdu, racks.a, racks.b)
  equipment.updateMatrixWorld(true)
  const network = buildDistribution(cdu, racks)
  const rowBounds = new Box3().setFromObject(equipment).expandByObject(network.group)
  const rowCenter = rowBounds.getCenter(new Vector3())
  const rowSize = rowBounds.getSize(new Vector3())
  const ground = floor([cdu.position, racks.a.position, racks.b.position])
  const scene = new Scene()
  let environment = reflectionStudio(renderer)
  scene.environment = environment.texture
  scene.environmentIntensity = .85
  const key = new DirectionalLight('#fff7e8', 2.15)
  key.position.set(-2, 4, 3)
  const rim = new DirectionalLight('#e9f5ff', 1.65)
  rim.position.set(4, 2, -3)
  RectAreaLightUniformsLib.init()
  const doorLight = new RectAreaLight('#f2f7f8', 4.0, 3.4, 3.5)
  doorLight.position.set(.14, 2.1, 3.7)
  doorLight.lookAt(-.1, 1.32, 0)
  scene.add(equipment, ground, network.group, key, rim, doorLight,
    new HemisphereLight(new Color('#f1f5ee'), new Color('#7b8079'), 1.15))
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.toneMappingExposure = .93
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  const canvas = renderer.domElement
  canvas.style.cssText = 'display:block;width:100%;height:100%'
  canvas.setAttribute('role', 'img')
  canvas.tabIndex = -1
  host.prepend(canvas)
  const camera = new OrthographicCamera(-1, 1, 1, -1, .01, 40)
  const controls = new OrbitControls(camera, canvas)
  canvas.style.touchAction = 'pan-y'
  controls.enablePan = false
  controls.maxPolarAngle = Math.PI * .49
  controls.minPolarAngle = .15
  controls.rotateSpeed = .66
  const overlay = document.createElement('div')
  overlay.className = 'valve-annotations'
  overlay.style.cssText = 'position:absolute;inset:0;overflow:hidden;pointer-events:none'
  host.append(overlay)
  const labels = network.units.map(unit => {
    const id = code(unit.rack, unit.flow)
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'valve-pin'
    button.dataset.rack = unit.rack
    button.dataset.flow = unit.flow
    button.textContent = id
    button.addEventListener('click', () => onPick(unit.rack, unit.flow))
    const line = document.createElement('i')
    line.className = 'valve-leader'
    line.setAttribute('aria-hidden', 'true')
    overlay.append(line, button)
    return { ...unit, id, button, line }
  })
  const tags = [cdu, racks.a, racks.b].map((model, index) => {
    const tag = document.createElement('span')
    tag.className = 'valve-cabinet-tag'
    tag.textContent = ['CDU', 'A 柜', 'B 柜'][index]
    tag.dataset.equipment = ['cdu', 'a', 'b'][index]
    tag.setAttribute('aria-hidden', 'true')
    overlay.append(tag)
    const position = model.position.clone().add(new Vector3(0, .06, index ? .67 : .73))
    return { tag, position }
  })
  let state: ValveSceneState = { rack: 'a', view: 'row',
    positions: { a: { supply: 'open', return: 'open' }, b: { supply: 'open', return: 'open' } } }
  let width = 1, height = 1, baseZoom = 1, pending = 0, dead = false
  let contextState: 'ready' | 'lost' | 'restoring' = 'ready'
  const projected = new Vector3()
  const selected = () => labels.find(unit => unit.rack === state.rack && unit.flow === state.view)
  const miniCamera = new OrthographicCamera(-1, 1, .5, -.5, .01, 40)
  miniCamera.position.copy(rowCenter).addScaledVector(rowDirection, 8.2)
  miniCamera.lookAt(rowCenter)
  miniCamera.updateMatrixWorld()
  const miniInk = locator.canvas.getContext('2d')
  let lastThumbnail = ''

  function showAssembly(row: boolean) {
    ground.visible = equipment.visible = doorLight.visible = network.headers.visible = row
    for (const unit of labels) {
      unit.branch.visible = row || (unit.rack === state.rack && unit.flow === state.view)
      unit.detail(!row)
    }
  }

  function updateLocator(center: Vector3) {
    const { canvas: thumbnail, marker } = locator
    if (!miniInk || !thumbnail.width || !thumbnail.height) return
    const scale = Math.min(1, canvas.width / thumbnail.width, canvas.height / thumbnail.height)
    const w = Math.max(1, Math.round(thumbnail.width * scale))
    const h = Math.max(1, Math.round(thumbnail.height * scale))
    const angles = labels.map(({ rack, flow }) => Number(state.positions[rack][flow] === 'closed')).join('')
    const key = [thumbnail.width, thumbnail.height, w, h, angles].join('/')
    if (key !== lastThumbnail) {
      const aspect = thumbnail.width / thumbnail.height
      miniCamera.left = -aspect / 2
      miniCamera.right = aspect / 2
      miniCamera.zoom = 1 / (fitHeight(rowSize, rowDirection, aspect) * 1.08)
      miniCamera.updateProjectionMatrix()
      const viewport = renderer.getViewport(new Vector4())
      const scissor = renderer.getScissor(new Vector4())
      const scissored = renderer.getScissorTest()
      const dpr = renderer.getPixelRatio()
      try {
        showAssembly(true)
        // The GL viewport starts in the lower left; drawImage crops from the upper left.
        renderer.setViewport(0, 0, w / dpr, h / dpr)
        renderer.setScissor(0, 0, w / dpr, h / dpr)
        renderer.setScissorTest(true)
        renderer.render(scene, miniCamera)
        if (renderer.getContext().isContextLost()) return
        miniInk.clearRect(0, 0, thumbnail.width, thumbnail.height)
        miniInk.drawImage(canvas, 0, canvas.height - h, w, h, 0, 0, thumbnail.width, thumbnail.height)
        lastThumbnail = key
      } finally {
        renderer.setViewport(viewport)
        renderer.setScissor(scissor)
        renderer.setScissorTest(scissored)
        showAssembly(false)
      }
    }
    projected.copy(center).project(miniCamera)
    marker.style.left = (1 + projected.x) * 50 + '%'
    marker.style.top = (1 - projected.y) * 50 + '%'
    marker.hidden = false
  }

  function project(point: Vector3) {
    projected.copy(point).project(camera)
    return { x: (projected.x + 1) * width * .5, y: (1 - projected.y) * height * .5,
      visible: Math.abs(projected.x) < .98 && Math.abs(projected.y) < .98 && Math.abs(projected.z) < 1 }
  }
  function render() {
    pending = 0
    if (dead || contextState === 'lost' || renderer.getContext().isContextLost()) return
    const unit = selected()
    if (unit) updateLocator(unit.center)
    camera.updateMatrixWorld()
    renderer.render(scene, camera)
    const row = state.view === 'row'
    for (const { rack, flow, center, button, line } of labels) {
      const anchor = project(center)
      const show = anchor.visible && rack === state.rack && (row || state.view === flow)
      button.hidden = line.hidden = !show
      if (!show) continue
      const bw = button.offsetWidth, bh = button.offsetHeight
      const left = !row || flow === 'supply'
      const reach = row ? (width < 390 ? 20 : 28) : (width < 390 ? 30 : 66)
      const x = clamp(anchor.x + (left ? -bw - reach : reach), 6, width - bw - 6)
      const rise = row ? 7 : Math.max(45, height * .12)
      const y = clamp(anchor.y + (row && flow === 'supply' ? 7 : -bh - rise), 6, height - bh - 6)
      button.style.left = x + 'px'
      button.style.top = y + 'px'
      const dx = (left ? x + bw : x) - anchor.x, dy = y + bh / 2 - anchor.y
      line.style.left = anchor.x + 'px'
      line.style.top = anchor.y + 'px'
      line.style.width = Math.hypot(dx, dy) + 'px'
      line.style.transform = 'rotate(' + Math.atan2(dy, dx) + 'rad)'
    }
    for (const { tag, position } of tags) {
      const foot = project(position)
      tag.hidden = !row || !foot.visible
      if (!tag.hidden) {
        tag.style.left = clamp(foot.x, 25, width - 25) + 'px'
        tag.style.top = clamp(foot.y + 5, 4, height - 24) + 'px'
      }
    }
    if (contextState === 'restoring' && !renderer.getContext().isContextLost()) {
      contextState = 'ready'
      controls.enabled = true
      onContextState?.('ready')
    }
  }
  function requestRender() {
    if (!pending && !dead && contextState !== 'lost') pending = requestAnimationFrame(render)
  }
  controls.addEventListener('change', requestRender)
  function frame() {
    const unit = selected()
    return unit ? {
      center: unit.center.clone().add(new Vector3(.02, .029, .015)),
      size: new Vector3(.34, .13, .15), direction: valveDirection, distance: .62, pad: 1.10,
    } : {
      center: rowCenter, size: rowSize, direction: rowDirection, distance: 8.2, pad: 1.15,
    }
  }
  function setProjection(ratio: number) {
    const f = frame(), aspect = width / height
    camera.left = -aspect / 2
    camera.right = aspect / 2
    camera.bottom = -.5
    camera.top = .5
    baseZoom = 1 / (fitHeight(f.size, f.direction, aspect) * f.pad)
    controls.minZoom = baseZoom * .64
    controls.maxZoom = baseZoom * 3.7
    camera.zoom = clamp(baseZoom * ratio, controls.minZoom, controls.maxZoom)
    camera.updateProjectionMatrix()
  }
  function reset() {
    const f = frame()
    controls.target.copy(f.center)
    camera.position.copy(f.center).addScaledVector(f.direction, f.distance)
    camera.far = state.view === 'row' ? 40 : 1.75
    setProjection(1)
    controls.update()
    requestRender()
  }
  function resize() {
    if (dead || contextState === 'lost') return
    const ratio = camera.zoom / baseZoom
    width = Math.max(1, host.clientWidth)
    height = Math.max(1, host.clientHeight)
    renderer.setSize(width, height, false)
    setProjection(ratio)
    requestRender()
  }
  const resizeObserver = new ResizeObserver(resize)
  resizeObserver.observe(host)
  function contextLost(event: Event) {
    event.preventDefault()
    contextState = 'lost'
    controls.enabled = false
    cancelAnimationFrame(pending)
    pending = 0
    lastThumbnail = ''
    // Release this target on its original context. Its framebuffer and texture
    // handles are invalid for deletion once Three has initialized a new one.
    scene.environment = null
    environment.dispose()
    onContextState?.('lost')
  }
  function contextRestored() {
    // Three has already rebuilt its renderer. The studio reflection map was
    // drawn on the GPU, so its pixels must be generated again on this context.
    contextState = 'restoring'
    environment = reflectionStudio(renderer)
    scene.environment = environment.texture
    resize()
  }
  canvas.addEventListener('webglcontextlost', contextLost)
  canvas.addEventListener('webglcontextrestored', contextRestored)
  function update(next: ValveSceneState) {
    const changed = next.rack !== state.rack || next.view !== state.view
    state = { ...next }
    const row = state.view === 'row'
    if (!row && overlay.contains(document.activeElement)) canvas.focus({ preventScroll: true })
    showAssembly(row)
    for (const unit of labels) {
      const position = state.positions[unit.rack][unit.flow]
      unit.valve.setPosition(position === 'unknown' ? 'open' : position)
      unit.button.textContent = row ? unit.id : unit.id + ' · ' + (position === 'unknown' ? '待核对' : names[unit.flow])
      unit.button.dataset.position = position
      unit.button.dataset.mode = row ? 'row' : 'detail'
      unit.button.tabIndex = row ? 0 : -1
      unit.button.setAttribute('aria-hidden', String(!row))
      unit.button.style.pointerEvents = row ? 'auto' : 'none'
      unit.button.setAttribute('aria-label', unit.id + ' ' + names[unit.flow] + '，' + positionNames[position] + '，查看近景')
    }
    for (const { tag } of tags) tag.dataset.active = String(tag.dataset.equipment === state.rack)
    canvas.setAttribute('aria-label', state.view === 'row'
      ? '一台 CDU 和 A、B 两柜的供回液支路，当前核对 ' + state.rack.toUpperCase() + ' 柜'
      : code(state.rack, state.view) + ' ' + names[state.view] + '和两侧接管近景，阀位' + positionNames[state.positions[state.rack][state.view]])
    if (changed) reset()
    else requestRender()
  }

  const ray = new Raycaster()
  let start: { x: number; y: number; id: number } | undefined
  canvas.addEventListener('pointerdown', event => {
    start = event.isPrimary && event.button === 0 ? { x: event.clientX, y: event.clientY, id: event.pointerId } : undefined
  })
  canvas.addEventListener('pointermove', event => {
    if (start && Math.hypot(start.x - event.clientX, start.y - event.clientY) > 6) start = undefined
  })
  canvas.addEventListener('pointercancel', () => { start = undefined })
  canvas.addEventListener('pointerup', event => {
    const press = start
    start = undefined
    if (!press || event.pointerId !== press.id || state.view !== 'row' || contextState !== 'ready') return
    const rectangle = canvas.getBoundingClientRect()
    ray.setFromCamera(new Vector2((event.clientX - rectangle.left) / rectangle.width * 2 - 1,
      1 - (event.clientY - rectangle.top) / rectangle.height * 2), camera)
    const candidate = ray.intersectObjects(labels.map(unit => unit.valve.group), true)[0]
    if (!candidate) return
    // Test occlusion only once an actual valve surface was hit. An adjacent
    // cabinet or header in front must keep the same ownership as its pixels.
    const first = ray.intersectObjects([equipment, network.group], true)[0]
    if (!first || first.distance < candidate.distance - .0006) return
    let node: Object3D | null = candidate.object
    while (node && !node.userData.valveKey) node = node.parent
    if (node) onPick(node.userData.valveKey.rack, node.userData.valveKey.flow)
  })
  resize()
  update(state)
  reset()
  return {
    update, reset,
    zoom(direction: 'in' | 'out') {
      camera.zoom = clamp(camera.zoom * (direction === 'in' ? 1.28 : 1 / 1.28), controls.minZoom, controls.maxZoom)
      camera.updateProjectionMatrix()
      requestRender()
    },
    dispose() {
      dead = true
      cancelAnimationFrame(pending)
      canvas.removeEventListener('webglcontextlost', contextLost)
      canvas.removeEventListener('webglcontextrestored', contextRestored)
      resizeObserver.disconnect()
      controls.dispose()
      const geometries = new Set<Mesh['geometry']>()
      const materials = new Set<MeshBasicMaterial>()
      scene.traverse(node => {
        if (!(node instanceof Mesh || node instanceof LineSegments)) return
        geometries.add(node.geometry)
        for (const material of [node.material].flat()) materials.add(material)
      })
      for (const geometry of geometries) geometry.dispose()
      for (const material of materials) { material.map?.dispose(); material.dispose() }
      if (contextState !== 'lost') environment.dispose()
      renderer.dispose()
      overlay.remove()
      canvas.remove()
    },
  }
}

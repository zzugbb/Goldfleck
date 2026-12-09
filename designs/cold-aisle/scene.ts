import {
  ACESFilmicToneMapping, CatmullRomCurve3, ConeGeometry, DirectionalLight, Group, HemisphereLight, Mesh,
  MeshBasicMaterial, OrthographicCamera, PCFShadowMap, PMREMGenerator, Scene, TubeGeometry, Vector3, WebGLRenderer,
  type BufferGeometry, type Material, type Object3D,
} from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { aisleEdge, bays, issueIds, issues, missingBay, type Condition, type Focus, type Issue, type Point } from './data.ts'
import { buildContainment, buildFloor, buildGuides } from './model.ts'

const rackURL = new URL('../cdu-loop/rack-overview.glb', import.meta.url).href
const up = new Vector3(0, 1, 0)
const overview = { target: [0, 1.11, 0], eye: [-7, 5.0, 4.6], span: 7.05, height: 4.66 } as const

function rackGeometry(source: Object3D) {
  source.updateMatrixWorld(true)
  const merge = new Map<Material, BufferGeometry[]>()
  source.traverse(node => {
    if (!(node instanceof Mesh) || Array.isArray(node.material)) return
    const geometry = node.geometry.clone().applyMatrix4(node.matrixWorld)
    const geometries = merge.get(node.material) ?? []
    geometries.push(geometry)
    merge.set(node.material, geometries)
  })
  const rack = new Group()
  for (const [material, geometries] of merge) {
    const combined = mergeGeometries(geometries)
    for (const geometry of geometries) geometry.dispose()
    if (!combined) throw new Error('机柜网格格式不一致')
    const part = new Mesh(combined, material)
    part.castShadow = part.receiveShadow = true
    rack.add(part)
  }
  return rack
}

function flowLine(root: Group, points: Point[], material: MeshBasicMaterial, size = .013) {
  const curve = new CatmullRomCurve3(points.map(point => new Vector3(...point)), false, 'centripetal')
  const mesh = new Mesh(new TubeGeometry(curve, 36, size, 8, false), material)
  root.add(mesh)
  for (const t of [.53, .91]) {
    const arrow = new Mesh(new ConeGeometry(size * 2.75, size * 6.5, 12), material)
    arrow.position.copy(curve.getPointAt(t))
    arrow.quaternion.setFromUnitVectors(up, curve.getTangentAt(t))
    root.add(arrow)
  }
}

function airflow() {
  const regular = new Group()
  const cold = new MeshBasicMaterial({ color: '#68d9cf' })
  const warm = new MeshBasicMaterial({ color: '#dda38e' })
  const leak = new MeshBasicMaterial({ color: '#ffc17d' })
  for (const [x, side, dx] of [[-.68, -1, -.34], [0, 1, -.34], [.68, -1, .34], [.68, 1, .34]]) {
    flowLine(regular, [[x,.041,0], [x,.37,side * .065], [x + dx * .64,.58,side * .41],
      [x + dx,.59,side * .86]], cold)
  }
  for (const [x, side] of [[-1.02, 1], [.34, 1], [1.02, -1]]) {
    flowLine(regular, [[x,.72,side * 2.53], [x,.77,side * 2.70], [x,.97,side * 2.78],
      [x,1.38,side * 2.84]], warm, .011)
  }
  const door = new Group(), bay = new Group(), roof = new Group()
  flowLine(door, [[-.79,.72,.065], [-1.27,.72,.055], [-1.58,.76,.07], [-1.94,.84,.12]], leak)
  flowLine(bay, [[missingBay,1.05,-.38], [missingBay,1.05,-.89], [missingBay,1.13,-1.51],
    [missingBay,1.23,-2.50]], leak)
  flowLine(roof, [[bays[1],2.38,.49], [bays[1],2.402,.87], [bays[1],2.421,1.13],
    [bays[1],2.59,1.38], [bays[1],2.69,1.57]], leak, .009)
  return { regular, leaks: { door, bay, roof } }
}

function lighting(scene: Scene, renderer: WebGLRenderer) {
  const room = new RoomEnvironment()
  const pmrem = new PMREMGenerator(renderer)
  scene.environment = pmrem.fromScene(room, .03).texture
  room.dispose()
  pmrem.dispose()
  scene.environmentIntensity = .64
  scene.add(new HemisphereLight('#e4f7ff', '#887d6d', 1.48))
  const key = new DirectionalLight('#fff1d5', 2.9)
  key.position.set(-4, 8, 3)
  key.castShadow = true
  Object.assign(key.shadow.camera, { left: -4.5, right: 4.5, top: 4.5, bottom: -4.5 })
  key.shadow.mapSize.set(1536, 1536)
  key.shadow.bias = -.00021
  key.shadow.normalBias = .021
  const edge = new DirectionalLight('#bfdff6', 1.85)
  edge.position.set(3, 5, -5)
  scene.add(key, edge)
}

export async function createScene(
  host: HTMLElement, markers: ReadonlyMap<Issue, HTMLButtonElement>, onUnavailable: () => void,
) {
  const renderer = new WebGLRenderer({ alpha: true, antialias: true })
  renderer.setClearColor(0x000000, 0)
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.09
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFShadowMap
  renderer.shadowMap.autoUpdate = false
  const canvas = renderer.domElement
  canvas.tabIndex = 0
  canvas.setAttribute('aria-label', '三维冷通道。方向键旋转模型。')
  const scene = new Scene()
  lighting(scene, renderer)
  const camera = new OrthographicCamera(-1, 1, 1, -1, .05, 70)
  const orbit = new OrbitControls(camera, canvas)
  orbit.enablePan = false
  orbit.minZoom = .75
  orbit.maxZoom = 2.8
  orbit.minPolarAngle = .06
  orbit.maxPolarAngle = Math.PI / 2 - .045
  canvas.style.touchAction = 'pan-y'

  const { scene: asset } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(rackURL)
  const rack = rackGeometry(asset)
  const farRackRow = new Group(), nearRackRow = new Group()
  scene.add(farRackRow, nearRackRow)
  for (const facing of [-1, 1]) for (const x of bays) {
    if (facing === -1 && x === missingBay) continue
    const unit = rack.clone()
    unit.position.set(x, 0, facing * (aisleEdge + .81121))
    unit.rotation.y = facing === 1 ? Math.PI : 0
    const row = facing === 1 ? nearRackRow : farRackRow
    row.add(unit)
  }
  const containment = buildContainment()
  const guides = buildGuides()
  const flow = airflow()
  scene.add(buildFloor(), containment.root, ...Object.values(guides.groups), flow.regular, ...Object.values(flow.leaks))
  host.replaceChildren(canvas)

  let focus: Focus = 'overview'
  let condition: Condition = 'survey'
  let showFlow = true
  let width = 1, height = 1, pending = 0
  let failed = false
  let move: { start: number; eye: Vector3; target: Vector3; span: number; zoom: number } | undefined
  let span = framedSpan(overview)
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const projection = new Vector3()
  const offset = new Vector3()
  const sizes = new ResizeObserver(resize)
  sizes.observe(host)

  function requestDraw() {
    if (!failed && !pending) pending = requestAnimationFrame(draw)
  }

  function framedSpan(frame: { span: number; height: number }) {
    return Math.max(frame.span, frame.height * width / height)
  }

  function frustum() {
    const aspect = width / height
    const w = span / 2
    const h = w / aspect
    Object.assign(camera, { left: -w, right: w, top: h, bottom: -h })
    camera.updateProjectionMatrix()
  }

  function draw(now: number) {
    pending = 0
    if (move) {
      const frame = focus === 'overview' ? overview : issues[focus]
      const t = Math.min(1, (now - move.start) / 380)
      const easing = 1 - (1 - t) ** 3
      camera.position.copy(move.eye).lerp(offset.fromArray(frame.eye), easing)
      orbit.target.copy(move.target).lerp(offset.fromArray(frame.target), easing)
      span = move.span + (framedSpan(frame) - move.span) * easing
      camera.zoom = move.zoom + (1 - move.zoom) * easing
      frustum()
      orbit.update()
      if (t === 1) {
        move = undefined
        host.dataset.camera = 'settled'
      } else requestDraw()
    }
    renderer.render(scene, camera)
    for (const id of issueIds) {
      const marker = markers.get(id)!
      const point = issues[id].target
      // Hide a detail badge while the actual opening is framed at inspection scale.
      projection.fromArray(point).project(camera)
      const x = (1 + projection.x) * width / 2
      const y = (1 - projection.y) * height / 2
      marker.hidden = focus !== 'overview' || Boolean(move) || x < 23 || x > width - 23 || y < 50 || y > height - 55
      if (!marker.hidden) {
        marker.style.left = x + 'px'
        marker.style.top = y + 'px'
      }
    }
  }

  function resize() {
    width = Math.max(1, host.clientWidth)
    height = Math.max(1, host.clientHeight)
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75, Math.sqrt(1_800_000 / (width * height))))
    renderer.setSize(width, height, false)
    span = framedSpan(focus === 'overview' ? overview : issues[focus])
    frustum()
    requestDraw()
  }

  function setFocus(next: Focus, animate = true) {
    focus = next
    // Use a viewing cutaway for the far-row gap, with the selected bay and its neighbours intact.
    const showNearRow = focus !== 'bay'
    if (nearRackRow.visible !== showNearRow) {
      nearRackRow.visible = showNearRow
      containment.setCutaway(!showNearRow)
      renderer.shadowMap.needsUpdate = true
    }
    const frame = focus === 'overview' ? overview : issues[focus]
    if (animate && !reduced.matches) {
      host.dataset.camera = 'moving'
      move = { start: performance.now(), eye: camera.position.clone(), target: orbit.target.clone(), span, zoom: camera.zoom }
    } else {
      move = undefined
      host.dataset.camera = 'settled'
      camera.position.fromArray(frame.eye)
      orbit.target.fromArray(frame.target)
      span = framedSpan(frame)
      camera.zoom = 1
      frustum()
      orbit.update()
    }
    refresh()
  }

  function refresh() {
    flow.regular.visible = showFlow && focus === 'overview'
    for (const id of issueIds) {
      guides.groups[id].visible = focus === id
      flow.leaks[id].visible = showFlow && condition === 'survey' && (focus === id || focus === 'overview')
    }
    requestDraw()
  }

  function setCondition(next: Condition) {
    condition = next
    containment.setCondition(next)
    guides.setCondition(next)
    renderer.shadowMap.needsUpdate = true
    refresh()
  }

  function zoom(factor: number) {
    cancelMove()
    camera.zoom = Math.min(orbit.maxZoom, Math.max(orbit.minZoom, camera.zoom * factor))
    camera.updateProjectionMatrix()
    requestDraw()
  }

  function cancelMove() {
    move = undefined
    host.dataset.camera = 'settled'
  }

  orbit.addEventListener('start', cancelMove)
  orbit.addEventListener('change', requestDraw)
  canvas.addEventListener('keydown', event => {
    const delta = { ArrowLeft: -.13, ArrowRight: .13, ArrowUp: -.05, ArrowDown: .05 }[event.key]
    if (delta === undefined) return
    event.preventDefault()
    cancelMove()
    offset.copy(camera.position).sub(orbit.target)
    if (Math.abs(delta) < .1) {
      const angle = Math.atan2(Math.hypot(offset.x, offset.z), offset.y)
      const pitch = Math.max(orbit.minPolarAngle, Math.min(orbit.maxPolarAngle, angle + delta))
      const yaw = Math.atan2(offset.x, offset.z)
      offset.setFromSphericalCoords(offset.length(), pitch, yaw)
    } else offset.applyAxisAngle(up, delta)
    camera.position.copy(orbit.target).add(offset)
    orbit.update()
    requestDraw()
  })
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault()
    failed = true
    cancelAnimationFrame(pending)
    pending = 0
    for (const marker of markers.values()) marker.hidden = true
    onUnavailable()
  })
  canvas.addEventListener('webglcontextrestored', () => {
    failed = false
    renderer.shadowMap.needsUpdate = true
    requestDraw()
    host.dispatchEvent(new Event('graphics-restored'))
  })
  resize()
  setFocus('overview', false)
  setCondition('survey')
  return {
    setFocus, setCondition, zoom,
    showAirflow(value: boolean) { showFlow = value; refresh() },
  }
}

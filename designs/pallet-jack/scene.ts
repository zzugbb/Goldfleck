import {
  ACESFilmicToneMapping, BufferGeometry, Color, DataTexture, DirectionalLight, DoubleSide, Group,
  HemisphereLight, Line, LineBasicMaterial, LineDashedMaterial, LineSegments, LinearFilter,
  LinearMipmapLinearFilter, Mesh, MeshBasicMaterial, MeshStandardMaterial, MOUSE, OrthographicCamera,
  PCFShadowMap, PlaneGeometry, PMREMGenerator, RepeatWrapping, Scene, Shape, ShapeGeometry,
  SRGBColorSpace, TOUCH, Vector3, WebGLRenderer,
} from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { projectModel } from './footprint.ts'
import { atRadius, clearance, convexHull, formatGap, makeSweep, rotate, steeringAngle, turnStart } from './turn.ts'
import type { Point } from './turn.ts'
import d from './dimensions.json'

type Point3 = readonly [number, number, number]
type Frame = { eye: Point3; target: Point3; width: number; height: number }
const frames = {
  overview: { eye: [-1.10, 1.46, 2.37], target: [.340, .586, 0], width: 1.49, height: 1.41 },
  fork: { eye: [1.70, .69, .83], target: [.741, .079, .011], width: .98, height: .78 },
  roller: { eye: [1.18, -.20, .54], target: [.773, .037, .183], width: .55, height: .39 },
  hydraulics: { eye: [-.58, .53, .80], target: [.019, .220, .008], width: .59, height: .49 },
  plan: { eye: [.34, 8, .01501], target: [.34, 0, .015], width: 2.66, height: 3.37 },
} satisfies Record<string, Frame>
export type View = keyof typeof frames
export type Load = 'pallet' | 'truck'
export type Width = 'base' | 'wide'
export const outerWall: Record<Width, number> = { base: d.outerLimit, wide: d.wideLimit }

function material(color: string, roughness = .83, metalness = 0) {
  return new MeshStandardMaterial({ color, roughness, metalness })
}

function concrete() {
  const size = 128
  const bytes = new Uint8Array(size * size * 4)
  let seed = 4702
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      const spots = seed / 4294967296 - .5
      const variation = .058 * spots + .010 * Math.sin(x * Math.PI / 32) * Math.sin(y * Math.PI / 32)
      bytes.set([91 + 180 * variation, 92 + 180 * variation, 86 + 180 * variation, 255], 4 * (y * size + x))
    }
  }
  const texture = new DataTexture(bytes, size, size)
  texture.colorSpace = SRGBColorSpace
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.repeat.set(22, 22)
  texture.generateMipmaps = true
  texture.minFilter = LinearMipmapLinearFilter
  texture.magFilter = LinearFilter
  texture.needsUpdate = true
  return new MeshStandardMaterial({ map: texture, roughness: .95 })
}

function board(group: Group, center: Point3, size: Point3, surface: MeshStandardMaterial, bevel = .003) {
  const board = new Mesh(new RoundedBoxGeometry(...size, 2, bevel), surface)
  board.position.set(...center)
  board.castShadow = board.receiveShadow = true
  group.add(board)
}
function pallet() {
  const fixture = new Group()
  const wood = ['#ad9066', '#b49771', '#bc9f77', '#9b815f'].map(color => material(color))
  const { palletLength: length, palletWidth: width, forkHeight: deckUnderside } = d
  const middle = d.palletStart + length / 2
  for (const z of [-width / 2 + .044, 0, width / 2 - .044]) {
    board(fixture, [middle, .013, z], [length, .020, .088], wood[3])
    for (const x of [-length / 2 + .052, 0, length / 2 - .052]) {
      board(fixture, [middle + x, .052, z], [.104, .063, .088], wood[1])
    }
  }
  for (let i = 0; i < 7; i++) {
    const pitch = length / 7
    const x = d.palletStart + pitch * (i + .5)
    const slot = i === 0 || i === 6 ? .004 : .008
    const shift = i === 0 ? -.002 : i === 6 ? .002 : 0
    board(fixture, [x + shift, deckUnderside + .012, 0], [pitch - slot, .024, width], wood[i % wood.length])
    for (const z of [-width / 2 + .037, 0, width / 2 - .037]) {
      for (const nail of [-.018, .018]) {
        board(fixture, [x + nail, deckUnderside + .0242, z], [.0035, .0008, .0033], wood[3], .00022)
      }
    }
  }
  return fixture
}

function makeLine(color: string, dash?: number) {
  const style = dash
    ? new LineDashedMaterial({ color, dashSize: dash, gapSize: dash * .82, toneMapped: false })
    : new LineBasicMaterial({ color, toneMapped: false })
  return new Line(new BufferGeometry(), style)
}
function refreshLine(line: Line, points: readonly Point[], height: number) {
  line.geometry.dispose()
  line.geometry = new BufferGeometry().setFromPoints(points.map(([x, z]) => new Vector3(x, height, z)))
  line.computeLineDistances()
}
function shapeGeometry(points: readonly Point[]) {
  const shape = new Shape()
  points.forEach(([x, z], index) => index === 0 ? shape.moveTo(x, -z) : shape.lineTo(x, -z))
  shape.closePath()
  return new ShapeGeometry(shape).rotateX(-Math.PI / 2)
}
function band(start: number, end: number, radius: number) {
  return Array.from({ length: 161 }, (_, index) => rotate([radius, 0], start + (end - start) * index / 160))
}
function overlay(color: string, edgeColor: string, order: number) {
  const fill = new Mesh(new BufferGeometry(), new MeshBasicMaterial({
    color, opacity: .22, transparent: true, depthWrite: false, side: DoubleSide, toneMapped: false,
  }))
  const border = makeLine(edgeColor)
  fill.position.y = .002 + order * .002
  border.renderOrder = order
  fill.renderOrder = order
  return { fill, border }
}
function updateOverlay(item: ReturnType<typeof overlay>, points: Point[]) {
  item.fill.geometry.dispose()
  item.fill.geometry = shapeGeometry(points)
  refreshLine(item.border, [...points, points[0]], item.fill.position.y + .0007)
}

export async function createScene(host: HTMLElement, asset: string) {
  const gltf = await new GLTFLoader().loadAsync(asset)
  function modelNode(name: string) {
    const node = gltf.scene.getObjectByName(name)
    if (!node) throw new Error(`托盘车模型缺少节点 ${name}`)
    return node
  }
  const jack = modelNode('AM22_SHORT_NH')
  const steer = modelNode('STEERING_AXIS')
  const tiller = modelNode('TILLER_PIVOT')

  const steering = steeringAngle(d.turnRadius, d.wheelbase)
  const handleTilt = d.tillerTilt * Math.PI / 180
  steer.rotation.y = steering
  tiller.rotation.z = handleTilt
  const truckPoints = projectModel(jack)
  const palletArea: Point[] = [
    [d.palletStart, -d.palletWidth / 2], [d.palletStart + d.palletLength, -d.palletWidth / 2],
    [d.palletStart + d.palletLength, d.palletWidth / 2], [d.palletStart, d.palletWidth / 2],
  ]
  const hulls = {
    pallet: turnStart(palletArea, d.turnRadius, d.wheelbase),
    truck: turnStart(convexHull([...truckPoints, ...palletArea]), d.turnRadius, d.wheelbase),
  }
  const sweeps = { pallet: makeSweep(hulls.pallet), truck: makeSweep(hulls.truck) }

  const routeLabels = [...host.parentElement!.querySelectorAll<HTMLElement>('.plan-labels .route-label')]
  const markerLabels = [...host.parentElement!.querySelectorAll<HTMLElement>('.plan-labels .gap-marker')]
  const cameraButtons = host.parentElement!.querySelector<HTMLElement>('.camera')!

  const renderer = new WebGLRenderer({ antialias: true })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.toneMappingExposure = .96
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFShadowMap
  const canvas = renderer.domElement
  canvas.tabIndex = 0
  canvas.setAttribute('aria-label', '短叉搬运车三维视图，可用方向键旋转')
  host.append(canvas)
  const scene = new Scene()
  const camera = new OrthographicCamera(-1, 1, 1, -1, .025, 20)
  const orbit = new OrbitControls(camera, canvas)
  orbit.enableDamping = true
  orbit.enableZoom = false
  orbit.enablePan = false
  orbit.maxPolarAngle = Math.PI * .492
  orbit.minPolarAngle = .06

  const room = new RoomEnvironment()
  const generator = new PMREMGenerator(renderer)
  scene.environment = generator.fromScene(room, .03).texture
  scene.environmentIntensity = .68
  generator.dispose()
  room.dispose()
  scene.add(new HemisphereLight('#ebeff7', '#8e8575', 1.04))
  const key = new DirectionalLight('#fff5e8', 2.08)
  key.position.set(-2.4, 4.6, 3.5)
  key.castShadow = true
  key.shadow.mapSize.set(1536, 1536)
  key.shadow.camera.left = key.shadow.camera.bottom = -3.6
  key.shadow.camera.right = key.shadow.camera.top = 3.6
  key.shadow.camera.far = 12
  key.shadow.normalBias = .014
  key.shadow.bias = -.00016
  scene.add(key)
  const edge = new DirectionalLight('#e2ecfb', 1.22)
  edge.position.set(2.0, 2.7, -3.1)
  scene.add(edge)
  const underside = new DirectionalLight('#f5ece0', 1.05)
  underside.position.set(.9,-1.6,1.5)
  underside.visible = false
  scene.add(underside)
  const undersideBackground = new Color('#4a4d48')

  const slab = new Mesh(new PlaneGeometry(18, 18), concrete())
  slab.rotation.x = -Math.PI / 2
  slab.position.y = -.002
  slab.receiveShadow = true
  scene.add(slab)
  const seams = new Group()
  const seamStyle = material('#55534c', .94)
  board(seams, [-1.64, -.0013, 0], [.004, .001, 9], seamStyle, .00025)
  board(seams, [0, -.0013, -1.28], [9, .001, .004], seamStyle, .00025)
  board(seams, [1.95, -.0013, 0], [.004, .001, 9], seamStyle, .00025)
  scene.add(seams)

  const planGround = new Mesh(new PlaneGeometry(12, 12), new MeshBasicMaterial({ color: '#282c2a', toneMapped: false }))
  planGround.rotation.x = -Math.PI / 2
  planGround.position.y = -.0018
  const lane = new Mesh(new BufferGeometry(), new MeshBasicMaterial({ color: '#343c38', toneMapped: false }))
  lane.position.y = .0005
  const innerLine = makeLine('#c9ccbc')
  const outerLine = makeLine('#c9ccbc')
  const route = makeLine('#8a9d94', .027)
  const origin = makeLine('#9aad9f')
  const arrival = makeLine('#9aad9f')
  const poseOutline = makeLine('#f3ead5')
  const beyond = new LineSegments(new BufferGeometry(), new LineBasicMaterial({ color: '#ff9577', toneMapped: false }))
  const marks = markerLabels.map(label => {
    const mark = new LineSegments(new BufferGeometry(), new LineBasicMaterial({ depthTest: false, toneMapped: false }))
    mark.renderOrder = 5
    mark.frustumCulled = false
    return { mark, label, anchor: [0, 0] as Point }
  })
  const arcStart = Math.min(sweeps.truck.start - .07, -.73)
  const arcEnd = Math.PI / 2 + Math.max(sweeps.truck.end + .07, .39)
  const inner = band(arcStart, arcEnd, d.innerLimit)
  refreshLine(innerLine, inner, .020)
  refreshLine(route, band(0, Math.PI / 2, d.turnRadius), .020)
  refreshLine(origin, [[d.turnRadius - .039, 0], [d.turnRadius + .039, 0]], .022)
  refreshLine(arrival, [[0, d.turnRadius - .039], [0, d.turnRadius + .039]], .022)
  const amber = overlay('#d58b35', '#ffc67c', 1)
  const teal = overlay('#4ba9a2', '#b6ece5', 2)
  const diagram = new Group()
  diagram.add(planGround, lane, innerLine, outerLine, route, origin, arrival, amber.fill, amber.border, teal.fill, teal.border, poseOutline, beyond, ...marks.map(item => item.mark))
  scene.add(diagram)

  const fixture = pallet()
  scene.add(fixture, jack)
  jack.traverse(object => {
    if (object instanceof Mesh) object.castShadow = object.receiveShadow = true
  })
  let view: View = 'overview'
  let zoomFactor = 1
  let currentWidth: Width | undefined
  let currentTurn = -1
  let truckEdge: Point[] = []
  let selected: Load = 'truck'
  let pendingFrame = false

  function configureControls() {
    const plan = view === 'plan'
    const canPan = plan && zoomFactor > 1
    orbit.enabled = !plan || canPan
    orbit.enableRotate = !plan
    orbit.enablePan = canPan
    orbit.enableDamping = !plan
    orbit.minPolarAngle = plan ? 0 : .06
    orbit.maxPolarAngle = plan ? .00001 : Math.PI * (view === 'roller' ? .79 : .492)
    orbit.mouseButtons.LEFT = plan ? MOUSE.PAN : MOUSE.ROTATE
    orbit.touches.ONE = plan ? TOUCH.PAN : TOUCH.ROTATE
    canvas.tabIndex = orbit.enabled ? 0 : -1
    canvas.style.touchAction = plan && !canPan ? 'pan-y' : 'none'
    canvas.dataset.pan = String(canPan)
    canvas.setAttribute('aria-label', plan ? '转角俯视图，放大后可用方向键平移' : '短叉搬运车三维视图，可用方向键旋转')
  }

  function translatePlan(x: number, z: number) {
    orbit.target.x += x
    orbit.target.z += z
    camera.position.x += x
    camera.position.z += z
  }

  function limitPlanPan() {
    const home = frames.plan
    const limitX = Math.max(0, home.width / 2 - camera.right / camera.zoom)
    const limitZ = Math.max(0, home.height / 2 - camera.top / camera.zoom)
    const shiftX = Math.max(-limitX, Math.min(limitX, orbit.target.x - home.target[0]))
    const shiftZ = Math.max(-limitZ, Math.min(limitZ, orbit.target.z - home.target[2]))
    translatePlan(home.target[0] + shiftX - orbit.target.x, home.target[2] + shiftZ - orbit.target.z)
  }

  function updatePlanLabels() {
    const { clientWidth: width, clientHeight: height } = host
    const visible = (point: Vector3) => Math.abs(point.x) <= 1 && Math.abs(point.y) <= 1
    const labelPositions: Point[] = [[d.turnRadius + .075, -.037], [-.287, d.turnRadius + .059]]
    routeLabels.forEach((label, index) => {
      const [x, z] = labelPositions[index]
      const point = new Vector3(x, 0, z).project(camera)
      label.style.visibility = visible(point) ? 'visible' : 'hidden'
      label.style.left = `${(point.x + 1) * 50}%`
      label.style.top = `${(1 - point.y) * 50}%`
    })
    for (const { label, anchor, mark } of marks) {
      const vertices = mark.geometry.getAttribute('position')
      const wall = new Vector3().fromBufferAttribute(vertices, 0).project(camera)
      const contact = new Vector3().fromBufferAttribute(vertices, 1).project(camera)
      const show = visible(wall) || visible(contact)
      label.style.visibility = show ? 'visible' : 'hidden'
      if (!show) continue

      // The measurement stays fixed in world space. Move only the leader
      // endpoint when the label needs clearance from the edge or controls.
      const point = new Vector3(anchor[0], .032, anchor[1]).project(camera)
      const halfWidth = label.offsetWidth / 2
      const halfHeight = label.offsetHeight / 2
      const left = Math.max(halfWidth + 7, Math.min(width - halfWidth - 7, (point.x + 1) * width / 2))
      let top = Math.max(halfHeight + 7, Math.min(height - halfHeight - 7, (1 - point.y) * height / 2))
      if (left + halfWidth >= cameraButtons.offsetLeft - 5 && top + halfHeight >= cameraButtons.offsetTop - 5) {
        top = cameraButtons.offsetTop - halfHeight - 5
      }
      label.style.left = `${left}px`
      label.style.top = `${top}px`
      point.set(left * 2 / width - 1, 1 - top * 2 / height, point.z).unproject(camera)
      vertices.setXYZ(vertices.count - 1, point.x, .032, point.z)
      vertices.needsUpdate = true
    }
  }

  function frame() {
    if (pendingFrame) return
    pendingFrame = true
    requestAnimationFrame(() => {
      pendingFrame = false
      if (view === 'plan') {
        limitPlanPan()
        camera.updateMatrixWorld()
        updatePlanLabels()
      } else if (orbit.update()) frame()
      renderer.render(scene, camera)
    })
  }

  function resize() {
    const { clientWidth: width, clientHeight: height } = host
    if (!width || !height) return
    renderer.setSize(width, height, false)
    const bounds = frames[view]
    const aspect = width / height
    const size = Math.max(bounds.height, bounds.width / aspect)
    camera.top = size / 2
    camera.bottom = -camera.top
    camera.right = camera.top * aspect
    camera.left = -camera.right
    camera.zoom = zoomFactor
    camera.updateProjectionMatrix()
    frame()
  }

  function updateWitnesses(turn: number, load: Load, width: Width) {
    const sweep = sweeps[load]
    const outer = outerWall[width]
    const gaps = clearance(sweep, d.innerLimit, outer)
    const sides = [[sweep.innerPoint, d.innerLimit, gaps.inner, '内侧'],
                   [sweep.outerPoint, outer, gaps.outer, '外侧']] as const
    sides.forEach(([source, radius, gap, side], index) => {
      const item = marks[index]
      const contact = rotate(source, turn)
      const wall = atRadius(contact, radius)
      const tangent = atRadius([-wall[1], wall[0]], .024)
      const tick = (point: Point) => [
        new Vector3(point[0] - tangent[0], .032, point[1] - tangent[1]),
        new Vector3(point[0] + tangent[0], .032, point[1] + tangent[1]),
      ]
      const [hx, hz] = atRadius(wall, radius + (index === 0 ? -.15 : .15))
      item.anchor = [hx, hz]
      const to = new Vector3(hx, .032, hz)
      const from = new Vector3(wall[0], .032, wall[1])
      item.mark.geometry.dispose()
      item.mark.geometry = new BufferGeometry().setFromPoints([
        from, new Vector3(contact[0], .032, contact[1]),
        ...tick(wall), ...tick(contact),
        from, to,
      ])
      item.mark.material.color.set(gap < 0 ? '#ffa187' : '#d2f1d9')
      item.label.dataset.state = gap < 0 ? 'over' : 'clear'
      item.label.textContent = `${side} ${formatGap(gap)}`
    })
  }

  function updatePosition(turn: number, load: Load, width: Width) {
    const axle = rotate([d.turnRadius, -d.wheelbase], turn)
    const yaw = -Math.PI / 2 - turn
    jack.position.set(axle[0], 0, axle[1])
    jack.rotation.y = yaw
    steer.rotation.y = steering
    tiller.rotation.z = handleTilt
    fixture.position.copy(jack.position)
    fixture.rotation.y = yaw
    const pose = hulls[load].map(point => rotate(point, turn))
    refreshLine(poseOutline, [...pose, pose[0]], .009)
    updateWitnesses(turn, load, width)
  }
  function setCheck(degrees: number, width: Width, load: Load) {
    const turn = degrees * Math.PI / 180
    if (currentTurn !== turn) {
      for (const [shape, sweep] of [[amber, sweeps.truck], [teal, sweeps.pallet]] as const) {
        const bounds = sweep.boundary(turn)
        updateOverlay(shape, [...bounds.outer, ...bounds.inner.reverse()])
        if (sweep === sweeps.truck) truckEdge = bounds.outer
      }
    }
    if (currentWidth !== width) {
      const outer = band(arcStart, arcEnd, outerWall[width])
      refreshLine(outerLine, outer, .020)
      lane.geometry.dispose()
      lane.geometry = shapeGeometry([...outer, ...[...inner].reverse()])
    }
    if (currentTurn !== turn || currentWidth !== width) {
      const limit = outerWall[width]
      const outside: Vector3[] = []
      for (let i = 1; i < truckEdge.length; i++) {
        const a = new Vector3(truckEdge[i-1][0], 0, truckEdge[i-1][1])
        const b = new Vector3(truckEdge[i][0], 0, truckEdge[i][1])
        const startRadius = a.length()
        const endRadius = b.length()
        if (Math.max(startRadius, endRadius) <= limit) continue
        if (startRadius < limit) a.lerp(b, (limit - startRadius) / (endRadius - startRadius))
        if (endRadius < limit) b.lerp(a, (limit - endRadius) / (startRadius - endRadius))
        a.y = b.y = .024
        outside.push(a, b)
      }
      beyond.geometry.dispose()
      beyond.geometry = new BufferGeometry().setFromPoints(outside)
    }
    currentTurn = turn
    currentWidth = width
    selected = load
    amber.fill.material.opacity = load === 'truck' ? .32 : .14
    teal.fill.material.opacity = load === 'pallet' ? .44 : .24
    if (view === 'plan') {
      jack.visible = load === 'truck'
      updatePosition(turn, load, width)
      frame()
    }
  }

  function setView(next: View) {
    view = next
    zoomFactor = 1
    const plan = next === 'plan'
    const fromBelow = next === 'roller'
    const bounds = frames[next]
    configureControls()
    camera.position.set(...bounds.eye)
    camera.lookAt(...bounds.target)
    orbit.target.set(...bounds.target)
    orbit.update()
    // OrbitControls clamps its polar angle. A true top-down view keeps
    // vertical hardware out of the planar angle and clearance calculation.
    if (plan) {
      camera.position.set(...bounds.eye)
      camera.lookAt(...bounds.target)
      updatePosition(Math.max(0, currentTurn), selected, currentWidth ?? 'base')
    } else {
      jack.position.set(0, 0, 0)
      jack.rotation.y = 0
      steer.rotation.y = next === 'hydraulics' ? -.18 : 0
      tiller.rotation.z = 0
    }
    diagram.visible = fixture.visible = plan
    slab.visible = seams.visible = !plan && !fromBelow
    underside.visible = fromBelow
    scene.background = fromBelow ? undersideBackground : null
    jack.visible = !plan || selected === 'truck'
    resize()
  }

  orbit.addEventListener('change', frame)
  canvas.addEventListener('keydown', event => {
    if (!orbit.enabled || !['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) return
    event.preventDefault()
    if (view === 'plan') {
      const step = camera.top / camera.zoom * .24
      const x = event.key === 'ArrowRight' ? step : event.key === 'ArrowLeft' ? -step : 0
      const z = event.key === 'ArrowDown' ? step : event.key === 'ArrowUp' ? -step : 0
      translatePlan(x, z)
      frame()
      return
    }
    const offset = camera.position.clone().sub(orbit.target)
    const spherical = orbit.getPolarAngle() + (event.key === 'ArrowUp' ? -.115 : event.key === 'ArrowDown' ? .115 : 0)
    const azimuth = orbit.getAzimuthalAngle() + (event.key === 'ArrowLeft' ? -.16 : event.key === 'ArrowRight' ? .16 : 0)
    offset.setFromSphericalCoords(offset.length(), spherical, azimuth)
    camera.position.copy(orbit.target).add(offset)
    orbit.update()
    frame()
  })
  new ResizeObserver(resize).observe(host)
  setCheck(90, 'base', 'truck')
  setView('overview')

  return {
    setView, setCheck, sweeps,
    zoom(multiplier: number) {
      zoomFactor = Math.min(2.75, Math.max(.72, zoomFactor * multiplier))
      configureControls()
      resize()
    },
  }
}

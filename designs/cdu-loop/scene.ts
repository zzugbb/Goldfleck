import {
  ACESFilmicToneMapping, Box3, Box3Helper, CanvasTexture, Color, DirectionalLight, Group, HemisphereLight,
  InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, OrthographicCamera, PlaneGeometry, PMREMGenerator,
  Raycaster, RectAreaLight, Scene, Vector2, Vector3, WebGLRenderer, type BufferGeometry, type Material,
  type Object3D,
} from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { buildPipes, type Ports } from './pipes'
import { buildCduWiring } from './cdu-wiring'
import { cduWires, type RouteId, type View, type WiringId } from './data'

const slots = [
  { id: 'rack-a', label: 'A 柜', position: new Vector3(.42, 0, .10) },
  { id: 'rack-b', label: 'B 柜', position: new Vector3(1.61, 0, .10) },
] as const
type RackId = typeof slots[number]['id']
const cduPosition = new Vector3(-1.36, 0, 0)
const wiringIds = Object.keys(cduWires) as WiringId[]

function anchor(root: Object3D, name: string) {
  const node = root.getObjectByName(name)
  if (!node) throw new Error('未找到模型连接点 ' + name)
  return node.getWorldPosition(new Vector3())
}

function studio(renderer: WebGLRenderer) {
  const room = new Scene()
  room.background = new Color(.15, .18, .22)
  const panels = [
    [-3.8, 2.6, 3.8, 3.0, 5.4, 1.66],
    [3.2, 2.1, -3.4, 2.6, 5.1, 1.70],
    [.25, 4.3, .65, 4.6, 2.5, 1.92],
  ]
  for (const [x, y, z, width, height, intensity] of panels) {
    const mesh = new Mesh(new PlaneGeometry(width, height), new MeshBasicMaterial({
      color: new Color(intensity * .92, intensity, intensity * 1.06), toneMapped: false,
    }))
    mesh.position.set(x, y, z)
    mesh.lookAt(0, 0, 0)
    room.add(mesh)
  }
  const generator = new PMREMGenerator(renderer)
  const map = generator.fromScene(room, .024)
  generator.dispose()
  for (const node of room.children) {
    if (!(node instanceof Mesh)) continue
    node.geometry.dispose()
    node.material.dispose()
  }
  return map
}

function contactShadows() {
  const pad = document.createElement('canvas')
  pad.width = pad.height = 96
  const pen = pad.getContext('2d')!
  const gradient = pen.createRadialGradient(48, 48, 14, 48, 48, 48)
  gradient.addColorStop(0, '#080e1ada')
  gradient.addColorStop(.6, '#080e1a6b')
  gradient.addColorStop(1, '#080e1a00')
  pen.fillStyle = gradient
  pen.fillRect(0, 0, 96, 96)
  const material = new MeshBasicMaterial({ map: new CanvasTexture(pad), transparent: true, depthWrite: false })
  return [cduPosition, ...slots.map(slot => slot.position)].map((position, index) => {
    const mesh = new Mesh(new PlaneGeometry(index ? 1.43 : 1.94, 2.16), material)
    mesh.rotation.x = -Math.PI / 2
    mesh.position.copy(position)
    mesh.position.y = -.003
    return mesh
  })
}

function studioFloor() {
  const pad = document.createElement('canvas')
  pad.width = pad.height = 128
  const ink = pad.getContext('2d')!
  const falloff = ink.createRadialGradient(64, 64, 12, 64, 64, 64)
  falloff.addColorStop(0, '#6c87985d')
  falloff.addColorStop(.48, '#58728335')
  falloff.addColorStop(1, '#394c6500')
  ink.fillStyle = falloff
  ink.fillRect(0, 0, 128, 128)
  const floor = new Mesh(new PlaneGeometry(7.5, 5.4), new MeshBasicMaterial({
    map: new CanvasTexture(pad), transparent: true, depthWrite: false,
  }))
  floor.rotation.x = -Math.PI / 2
  floor.position.set(-.08, -.012, .15)
  return floor
}

// Share the original geometry and instance each repeated CAD part at its
// original transform in both cabinets. The source download stays one GLB.
function rackInstances(model: Object3D) {
  const group = new Group()
  const batches = new Map<BufferGeometry, Map<Material, Matrix4[]>>()
  const instances: { mesh: InstancedMesh; matrices: Matrix4[] }[] = []
  const separate: { mesh: Mesh; index: number }[] = []
  model.updateMatrixWorld(true)
  const placements = slots.map(({ position }) => new Matrix4().makeTranslation(position.x, position.y, position.z))
  model.traverseVisible(node => {
    if (!(node instanceof Mesh)) return
    const mirrored = node.matrixWorld.determinant() < 0
    if (mirrored || Array.isArray(node.material)) {
      for (const [index, placement] of placements.entries()) {
        const mesh = new Mesh(node.geometry, node.material)
        mesh.matrix.multiplyMatrices(placement, node.matrixWorld)
        mesh.matrixAutoUpdate = false
        group.add(mesh)
        separate.push({ mesh, index })
      }
      return
    }
    const materials = batches.get(node.geometry) ?? new Map<Material, Matrix4[]>()
    const matrices = materials.get(node.material) ?? []
    for (const placement of placements) matrices.push(new Matrix4().multiplyMatrices(placement, node.matrixWorld))
    materials.set(node.material, matrices)
    batches.set(node.geometry, materials)
  })
  for (const [geometry, materials] of batches) {
    for (const [material, placements] of materials) {
      const mesh = new InstancedMesh(geometry, material, placements.length)
      placements.forEach((matrix, index) => mesh.setMatrixAt(index, matrix))
      mesh.computeBoundingSphere()
      group.add(mesh)
      instances.push({ mesh, matrices: placements })
    }
  }
  let shown: RackId | undefined
  return {
    group,
    show(rack?: RackId) {
      if (rack === shown) return
      shown = rack
      const pick = slots.findIndex(slot => slot.id === rack)
      for (const { mesh, index } of separate) mesh.visible = pick < 0 || index === pick
      for (const { mesh, matrices } of instances) {
        const visible = pick < 0 ? matrices : matrices.filter((_, index) => index % slots.length === pick)
        visible.forEach((matrix, index) => mesh.setMatrixAt(index, matrix))
        mesh.count = visible.length
        mesh.instanceMatrix.needsUpdate = true
      }
    },
  }
}

function label(host: HTMLElement, text: string, target: string) {
  const node = document.createElement('span')
  node.className = 'scene-pin'
  node.textContent = text
  node.dataset.sceneTarget = target
  node.setAttribute('aria-hidden', 'true')
  node.hidden = true
  host.append(node)
  return node
}

function connectionPin(host: HTMLElement, text: string, target: string) {
  const node = label(host, text, target)
  const leader = document.createElement('span')
  leader.className = 'connection-leader'
  leader.hidden = true
  leader.setAttribute('aria-hidden', 'true')
  host.append(leader)
  return { node, leader, projected: new Vector3() }
}

const projected = new Vector3()

function segmentDistance(x: number, y: number, p: Vector3, q: Vector3) {
  const dx = q.x - p.x
  const dy = q.y - p.y
  const t = Math.max(0, Math.min(1, ((x - p.x) * dx + (y - p.y) * dy) / (dx * dx + dy * dy || 1)))
  return (x - p.x - t * dx) ** 2 + (y - p.y - t * dy) ** 2
}

function frameFor(bounds: Box3) {
  const center = bounds.getCenter(new Vector3())
  const corners: Vector3[] = []
  for (const x of [bounds.min.x, bounds.max.x]) {
    for (const y of [bounds.min.y, bounds.max.y]) {
      for (const z of [bounds.min.z, bounds.max.z]) corners.push(new Vector3(x, y, z).sub(center))
    }
  }
  return { center, corners }
}

export async function createLoopScene(host: HTMLElement, cduUrl: string, rackUrl: string,
  onSelect: (route: RouteId) => void, onWire: (id: WiringId) => void) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const [{ scene: cdu }, { scene: rack }] = await Promise.all([loader.loadAsync(cduUrl), loader.loadAsync(rackUrl)])
  cdu.position.add(cduPosition)
  cdu.updateMatrixWorld(true)
  const fws = { supply: anchor(cdu, 'fws_supply'), return: anchor(cdu, 'fws_return') }
  const tcs = { supply: anchor(cdu, 'tcs_supply'), return: anchor(cdu, 'tcs_return') }
  const rackPorts = {
    supply: anchor(rack, 'spt_liq_supply'),
    return: anchor(rack, 'spt_liq_return'),
  }
  const translated = (position: Vector3): Ports => ({
    supply: rackPorts.supply.clone().add(position),
    return: rackPorts.return.clone().add(position),
  })
  const rackA = translated(slots[0].position)
  const rackB = translated(slots[1].position)
  const network = buildPipes(fws, tcs, rackA, rackB)
  const wiring = buildCduWiring(cdu)
  const cabinets = rackInstances(rack)
  const cduBounds = new Box3().setFromObject(cdu)
  const rackBounds = new Box3().setFromObject(rack)
  const cabinetBounds = slots.map(slot => ({ id: slot.id, box: rackBounds.clone().translate(slot.position) }))
  const fullBounds = new Box3().setFromObject(network.group).union(cduBounds)
  for (const { box } of cabinetBounds) fullBounds.union(box)
  const portBounds = new Box3().setFromPoints([fws.supply, fws.return, tcs.supply, tcs.return])
  portBounds.expandByVector(new Vector3(.32, .29, .26))
  const wireBounds = new Box3().setFromPoints(wiringIds.flatMap(id => wiring.samples[id]))
  wireBounds.expandByVector(new Vector3(.13, .17, .10))
  const wireFrame = frameFor(wireBounds)
  const frames = { system: frameFor(fullBounds), unit: frameFor(cduBounds), ports: frameFor(portBounds), 'cdu-wiring': wireFrame }
  const rackFrame = ({ supply, return: returning }: Ports) => {
    const bounds = new Box3().setFromPoints([supply, returning])
    bounds.min.add(new Vector3(-.19, -.12, -.18))
    bounds.max.add(new Vector3(.19, .29, .28))
    return frameFor(bounds)
  }
  const rackFrames = { 'rack-a': rackFrame(rackA), 'rack-b': rackFrame(rackB) }

  const renderer = new WebGLRenderer({ alpha: true, antialias: true })
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.toneMappingExposure = .89
  const canvas = renderer.domElement
  canvas.setAttribute('role', 'img')
  canvas.setAttribute('aria-label', '一台 XDU2300 和两台 GB300 机柜的三维供回液回路')
  host.append(canvas)
  const scene = new Scene()
  let environment = studio(renderer)
  scene.environment = environment.texture
  scene.environmentIntensity = .89
  const key = new DirectionalLight('#f0f7ff', 2.55)
  key.position.set(-3.4, 4.4, 4.6)
  const edge = new DirectionalLight('#dbe9fc', 2.15)
  edge.position.set(4.3, 2.6, -3.0)
  RectAreaLightUniformsLib.init()
  const softbox = new RectAreaLight('#e8f2ff', 4.2, 2.2, 3.1)
  softbox.position.set(-.4, 2.6, 4.9)
  softbox.lookAt(-.2, 1.4, 0)
  const inspection = new RectAreaLight('#f3f7ff', 2.5, 2.1, 1.55)
  inspection.position.set(-.37, 4.43, .92)
  inspection.lookAt(cduPosition.x, 2.85, 0)
  const fittingLight = new RectAreaLight('#fff5e9', 4.6, .42, .88)
  fittingLight.visible = false
  const shadows = contactShadows()
  const floor = studioFloor()
  scene.add(cdu, cabinets.group, network.group, wiring.group, key, edge, softbox, inspection, fittingLight, floor,
    new HemisphereLight('#dceeff', '#6d747b', 1.37), ...shadows)

  const outlines = cabinetBounds.map(({ id, box }) => {
    const outline = new Box3Helper(box, '#7ebef3')
    outline.visible = false
    scene.add(outline)
    return { id, outline }
  })

  const pins = [
    { node: label(host, 'FWS 设施接管', 'facility'), point: network.facility, place: 'system' },
    { node: label(host, 'Vertiv XDU2300', 'cdu'), point: cduPosition.clone().add(new Vector3(0, .035, .65)), place: 'equipment' },
    ...slots.map(slot => ({
      node: label(host, slot.label, slot.id), point: slot.position.clone().add(new Vector3(0, .035, .66)), place: 'system',
    })),
    { node: label(host, 'FWS · 供水入', 'fws-supply'), point: fws.supply, place: 'ports' },
    { node: label(host, 'FWS · 回水出', 'fws-return'), point: fws.return, place: 'ports' },
    { node: label(host, 'TCS · 供液出', 'tcs-supply'), point: tcs.supply, place: 'ports' },
    { node: label(host, 'TCS · 回液入', 'tcs-return'), point: tcs.return, place: 'ports' },
  ] as const
  const rackPins = [
    { flow: 'supply', ...connectionPin(host, '供液入口', 'rack-supply') },
    { flow: 'return', ...connectionPin(host, '回液出口', 'rack-return') },
  ] as const
  const wirePins = [
    { end: 'entry', ...connectionPin(host, '', 'wire-entry') },
    { end: 'endpoint', ...connectionPin(host, '', 'wire-endpoint') },
  ] as const
  const camera = new OrthographicCamera(-1, 1, 1, -1, .05, 22)
  const orbit = new OrbitControls(camera, canvas)
  canvas.style.touchAction = 'pan-y'
  orbit.enablePan = false
  orbit.minPolarAngle = .31
  orbit.maxPolarAngle = Math.PI * .52
  orbit.minZoom = .77
  orbit.maxZoom = 2.65
  orbit.rotateSpeed = .55
  const ray = new Raycaster()
  const mouse = new Vector2()
  const right = new Vector3()
  const up = new Vector3()
  const first = new Vector3()
  const next = new Vector3()
  const focus = new Vector3()
  let view: View = 'system'
  let route: RouteId = 'rack-a'
  let wire: WiringId = 'power-a'
  let width = 1
  let height = 1
  let pending = 0

  const selectedRack = () => route === 'rack-b' ? 'rack-b' : 'rack-a'
  const frame = () => view === 'rack-ports' ? rackFrames[selectedRack()] : frames[view]

  function project(point: Vector3, target: Vector3) {
    target.copy(point).project(camera)
    target.x = (target.x + 1) * width / 2
    target.y = (1 - target.y) * height / 2
  }

  function draw() {
    pending = 0
    const aspect = width / height
    if (view === 'cdu-wiring') {
      const entry = wiring.connections[wire].entry
      const zoomFocus = 1 - 1 / Math.max(1, camera.zoom)
      focus.copy(wireFrame.center).lerp(entry, zoomFocus)
      camera.position.add(focus).sub(orbit.target)
      orbit.target.copy(focus)
    }
    camera.updateMatrixWorld()
    right.setFromMatrixColumn(camera.matrixWorld, 0)
    up.setFromMatrixColumn(camera.matrixWorld, 1)
    let halfHeight = 0
    for (const corner of frame().corners) {
      halfHeight = Math.max(halfHeight, Math.abs(corner.dot(right)) / aspect, Math.abs(corner.dot(up)))
    }
    halfHeight *= view === 'system' ? 1.105 : 1.16
    camera.left = -halfHeight * aspect
    camera.right = halfHeight * aspect
    camera.top = halfHeight
    camera.bottom = -halfHeight
    camera.updateProjectionMatrix()
    renderer.render(scene, camera)

    for (const { node, point, place } of pins) {
      project(point, projected)
      const visible = place === 'equipment' ? view === 'system' || view === 'unit' : place === view
      const onScreen = projected.x > 6 && projected.x < width - 6 && projected.y > 8 && projected.y < height + 5
      node.hidden = !visible || !onScreen
      if (node.hidden) continue
      node.dataset.active = String(node.dataset.sceneTarget === route)
      const margin = node.offsetWidth / 2 + 6
      const offset = place === 'ports' ? -8 : place === 'equipment' || point.y < .1 ? 9 : -5
      node.style.left = Math.max(margin, Math.min(width - margin, projected.x)) + 'px'
      node.style.top = Math.min(height - 3, Math.max(node.offsetHeight + 5, projected.y + offset)) + 'px'
    }

    drawRackLabels(height * camera.zoom / (halfHeight * 2))
    drawWireLabels()
  }

  function drawRackLabels(pixelsPerMeter: number) {
    if (view !== 'rack-ports') {
      for (const { node, leader } of rackPins) node.hidden = leader.hidden = true
      return
    }
    const connections = network.rackConnections[selectedRack()]
    for (const pin of rackPins) project(connections[pin.flow], pin.projected)
    const middle = (rackPins[0].projected.x + rackPins[1].projected.x) / 2
    for (const { node, leader, projected: point } of rackPins) {
      const onScreen = point.x > 6 && point.x < width - 6 && point.y > 7 && point.y < height - 6
      node.hidden = leader.hidden = !onScreen
      if (!onScreen) continue
      const side = point.x < middle ? -1 : 1
      const halfWidth = node.offsetWidth / 2
      const clearance = Math.max(40, pixelsPerMeter * .037 + 9)
      const x = Math.max(halfWidth + 9, Math.min(width - halfWidth - 9, point.x + side * (halfWidth + clearance)))
      const roomBeside = Math.abs(x - point.x) - halfWidth >= clearance - 2
      const rise = roomBeside ? 35 : Math.max(35, pixelsPerMeter * .052 + 12)
      const y = Math.max(node.offsetHeight + 10, point.y - rise)
      positionLabel(node, leader, point, x, y, x - side * (halfWidth - 2), y - 2)
    }
  }

  function drawWireLabels() {
    const connection = wiring.connections[wire]
    for (const pin of wirePins) project(connection[pin.end], pin.projected)
    const [entry, outer] = wirePins
    for (const { end, node, leader, projected: point } of wirePins) {
      const onScreen = point.x >= 4 && point.x < width - 4 && point.y >= 4 && point.y < height - 4
      node.hidden = leader.hidden = view !== 'cdu-wiring' || !onScreen
      if (node.hidden) continue
      const remote = end === 'endpoint'
      const side = (remote === (outer.projected.x >= entry.projected.x)) ? 1 : -1
      const half = node.offsetWidth / 2
      const x = Math.max(half + 7, Math.min(width - half - 7, point.x + side * (half + 27)))
      // The cabinet badge sits below its hole, the remote badge above the cut.
      const y = remote ? Math.max(node.offsetHeight + 7, point.y - 25) : Math.min(height - 7, point.y + 53)
      const linkY = remote ? y - 1 : y - node.offsetHeight + 1
      const linkX = Math.max(x - half + 2, Math.min(x + half - 2, point.x))
      positionLabel(node, leader, point, x, y, linkX, linkY)
    }
  }

  function positionLabel(node: HTMLElement, leader: HTMLElement, point: Vector3, x: number, y: number,
    linkX: number, linkY: number) {
    const dx = linkX - point.x
    const dy = linkY - point.y
    node.style.left = `${x}px`
    node.style.top = `${y}px`
    leader.style.left = `${point.x}px`
    leader.style.top = `${point.y}px`
    leader.style.width = `${Math.hypot(dx, dy)}px`
    leader.style.transform = `rotate(${Math.atan2(dy, dx)}rad)`
  }

  function requestDraw() {
    if (!pending) pending = requestAnimationFrame(draw)
  }

  function aimWiringCamera() {
    // The right-rear angle exposes the mains lead. From straight behind,
    // both signal leads clear the two facility-water risers.
    const power = wire === 'power-a'
    const azimuth = power ? 2.55 : 3.08
    orbit.minAzimuthAngle = azimuth - .11
    orbit.maxAzimuthAngle = azimuth + .11
    camera.position.setFromSphericalCoords(7, power ? .70 : .74, azimuth).add(orbit.target)
  }

  function reset(nextView: View) {
    view = nextView
    const system = view === 'system'
    const rackDetail = view === 'rack-ports'
    const wiringDetail = view === 'cdu-wiring'
    cdu.visible = !rackDetail
    cabinets.group.visible = network.group.visible = system || rackDetail
    cabinets.show(rackDetail ? selectedRack() : undefined)
    network.directions.visible = system
    wiring.setVisible(wiringDetail)
    floor.visible = system || view === 'unit'
    softbox.intensity = view === 'unit' ? 9.2 : 4.2
    inspection.intensity = view === 'ports' ? 13 : view === 'unit' ? 6.2 : 2.5
    fittingLight.visible = rackDetail || wiringDetail
    fittingLight.intensity = wiringDetail ? 7 : 4.6
    const center = frame().center
    fittingLight.position.copy(center).add(wiringDetail ? new Vector3(.70, .68, -.80) : new Vector3(-.70, .52, -.82))
    fittingLight.lookAt(center)
    for (const { id, outline } of outlines) outline.visible = system && id === route
    shadows.forEach((shadow, index) => { shadow.visible = view === 'unit' ? index === 0 : system })
    orbit.minAzimuthAngle = system ? -.52 : rackDetail ? Math.PI - .49 : -Infinity
    orbit.maxAzimuthAngle = system ? .52 : rackDetail ? Math.PI + .49 : Infinity
    orbit.minPolarAngle = rackDetail ? .62 : wiringDetail ? .59 : .31
    orbit.maxPolarAngle = rackDetail ? 1.46 : wiringDetail ? .83 : Math.PI * .52
    orbit.maxZoom = rackDetail || wiringDetail ? 2.25 : 2.65
    orbit.target.copy(center)
    const polar = view === 'ports' ? .36 : view === 'unit' ? 1.38 : rackDetail ? 1.12 : 1.24
    const azimuth = view === 'unit' ? .34 : view === 'ports' ? .10 : rackDetail ? Math.PI - .24 : -.07
    if (wiringDetail) aimWiringCamera()
    else camera.position.setFromSphericalCoords(7, polar, azimuth).add(orbit.target)
    camera.zoom = 1
    canvas.setAttribute('aria-label', rackDetail
      ? `${selectedRack() === 'rack-b' ? 'B' : 'A'} 柜顶部的供液入口、回液出口与连接软管`
      : wiringDetail ? 'XDU2300 后顶板的电源和通信穿线路径'
        : '一台 XDU2300 和两台 GB300 机柜的三维供回液回路')
    orbit.update()
    requestDraw()
  }

  let press: Vector2 | null = null
  canvas.addEventListener('pointerdown', event => {
    if (event.isPrimary && event.button === 0) press = new Vector2(event.clientX, event.clientY)
  })
  canvas.addEventListener('pointercancel', () => { press = null })
  canvas.addEventListener('pointerup', event => {
    if (!event.isPrimary || !press) return
    const moved = press.distanceTo(mouse.set(event.clientX, event.clientY))
    press = null
    if (moved > 6 || (view !== 'system' && view !== 'cdu-wiring')) return
    const rect = canvas.getBoundingClientRect()
    const x = event.clientX - rect.left
    const y = event.clientY - rect.top
    let closest = event.pointerType === 'touch' ? 12 ** 2 : 8 ** 2
    if (view === 'cdu-wiring') {
      let matched: WiringId | undefined
      for (const id of wiringIds) {
        const distance = pathDistance(wiring.samples[id], x, y)
        if (distance < closest) {
          closest = distance
          matched = id
        }
      }
      if (matched) onWire(matched)
      return
    }
    let matched: RouteId | undefined
    for (const pipe of network.piping) {
      const distance = pathDistance(pipe.samples, x, y)
      if (distance < closest) {
        closest = distance
        matched = pipe.routes.includes(route) ? route : pipe.routes[0]
      }
    }
    if (matched) {
      onSelect(matched)
      return
    }
    ray.setFromCamera(mouse.set(x * 2 / width - 1, 1 - y * 2 / height), camera)
    const cabinet = cabinetBounds.find(({ box }) => ray.ray.intersectsBox(box))
    if (cabinet) onSelect(cabinet.id)
    else if (ray.ray.intersectsBox(cduBounds)) onSelect('facility')
  })

  function pathDistance(samples: Vector3[], x: number, y: number) {
    let distance = Infinity
    project(samples[0], first)
    for (let i = 1; i < samples.length; i++) {
      project(samples[i], next)
      distance = Math.min(distance, segmentDistance(x, y, first, next))
      first.copy(next)
    }
    return distance
  }

  canvas.addEventListener('webglcontextrestored', () => {
    environment.dispose()
    environment = studio(renderer)
    scene.environment = environment.texture
    requestDraw()
  })
  function resize() {
    width = Math.max(1, host.clientWidth)
    height = Math.max(1, host.clientHeight)
    const ratio = Math.min(Math.max(devicePixelRatio || 1, 1.6), 2, Math.sqrt(3_200_000 / (width * height)))
    renderer.setPixelRatio(ratio)
    renderer.setSize(width, height, false)
    requestDraw()
  }
  new ResizeObserver(resize).observe(host)
  orbit.addEventListener('change', requestDraw)
  resize()
  network.select(route)
  selectWire(wire)
  reset('system')

  function selectWire(id: WiringId) {
    const angleChanged = (wire === 'power-a') !== (id === 'power-a')
    wire = id
    wiring.select(wire)
    const details = cduWires[wire]
    wirePins[0].node.textContent = details.entryLabel
    wirePins[1].node.textContent = details.endpointLabel
    for (const { node } of wirePins) {
      node.style.borderLeftColor = details.color
      node.style.borderLeftWidth = '3px'
    }
    if (view === 'cdu-wiring' && angleChanged) {
      aimWiringCamera()
      orbit.update()
    }
    requestDraw()
  }

  return {
    view: reset,
    selectWire,
    zoom(direction: 'in' | 'out') {
      const scale = direction === 'in' ? 1.3 : 1 / 1.3
      camera.zoom = Math.max(orbit.minZoom, Math.min(orbit.maxZoom, camera.zoom * scale))
      requestDraw()
    },
    select(nextRoute: RouteId) {
      const rackChanged = nextRoute !== route
      route = nextRoute
      network.select(route)
      if (view === 'rack-ports' && rackChanged) {
        reset(view)
        return
      }
      for (const { id, outline } of outlines) outline.visible = view === 'system' && id === route
      requestDraw()
    },
  }
}

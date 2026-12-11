import {
  ACESFilmicToneMapping, CanvasTexture, DirectionalLight, HemisphereLight, Mesh, MeshBasicMaterial, Object3D,
  PerspectiveCamera, PCFSoftShadowMap, PlaneGeometry, PMREMGenerator, Raycaster, Scene,
  Spherical, Vector2, Vector3, WebGLRenderer,
} from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { rearSleeveAnchor, site, stations, vaultOuterZ, type StationId, type View } from './data'

type Pose = { target: Vector3; position: Vector3; size: number }
export type Marker = { id: StationId; left: number; top: number; visible: boolean }

const sectionHidden = new Set([
  'Terrain_Foreground', 'Terrain_Service_Strip', 'Pull_Box_Cover', 'Pull_Box_Front_Wall',
  'Pull_Box_Front_Frame',
])
const stationName = new Map(stations.map(station => [station.node as string, station.id]))
const isVisible = (node: Object3D): boolean => node.visible && (!node.parent || isVisible(node.parent))
const modelUrl = new URL('./cable-entry.glb', import.meta.url)

function poseFor(view: View, station: StationId | null, rear: boolean): Pose {
  if (rear && station === 'wall') {
    const target = new Vector3(...rearSleeveAnchor)
    target.y -= .12
    return { target, position: target.clone().add(new Vector3(-.07, .23, -2.39)), size: 1.60 }
  }
  if (rear && station === 'generator') {
    const target = new Vector3(-3.10, .84, -.98)
    return { target, position: target.clone().add(new Vector3(-.52, .49, -3.75)), size: 3.02 }
  }
  const detail = stations.find(entry => entry.id === station)
  if (detail) {
    const target = new Vector3(...detail.target)
    return { target, position: target.clone().add(new Vector3(...detail.offset)), size: detail.size }
  }
  const target = new Vector3((site.left + site.right) / 2, .25, -.16)
  const offset = view === 'surface' ? new Vector3(2.88, 3.47, 14.0) : new Vector3(1.44, 2.27, 14.0)
  if (rear) offset.set(-.50, 2.98, -14.0)
  return { target, position: target.clone().add(offset), size: 8.96 }
}

export async function mountScene(host: HTMLElement, onMarkers: (markers: Marker[]) => void, selectStation: (id: StationId) => void) {
  const model = (await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(modelUrl.href)).scene
  const renderer = new WebGLRenderer({ antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(2, devicePixelRatio))
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.04
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFSoftShadowMap
  renderer.setClearAlpha(0)

  const canvas = renderer.domElement
  canvas.tabIndex = 0
  canvas.setAttribute('aria-label', '备用电源接入模型。方向键旋转，加号或减号缩放。')
  host.append(canvas)

  const scene = new Scene()
  const generator = new PMREMGenerator(renderer)
  const studio = new RoomEnvironment()
  const environment = generator.fromScene(studio, .018)
  scene.environment = environment.texture
  scene.environmentIntensity = .77
  studio.dispose()
  generator.dispose()
  scene.add(new HemisphereLight('#f9f9f4', '#a59684', .90))
  const fill = new DirectionalLight('#deebff', .89)
  fill.position.set(4.3, 3.2, -5.1)
  scene.add(fill)
  const sun = new DirectionalLight('#fff2df', 2.24)
  sun.position.set(-4.2, 7.8, 4.8)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.camera.left = sun.shadow.camera.bottom = -5
  sun.shadow.camera.right = sun.shadow.camera.top = 5
  sun.shadow.camera.far = 24
  sun.shadow.normalBias = .0045
  sun.shadow.bias = -.00022
  scene.add(sun)
  scene.add(model)
  model.traverse(node => {
    if (node instanceof Mesh) node.castShadow = node.receiveShadow = true
  })
  // The display pedestal casts a soft contact shadow. Directional shadows remain on the physical parts.
  const contactArt = document.createElement('canvas')
  contactArt.width = 384
  contactArt.height = 128
  const context = contactArt.getContext('2d')!
  const pixels = context.createImageData(contactArt.width, contactArt.height)
  for (let y = 0; y < contactArt.height; y++) for (let x = 0; x < contactArt.width; x++) {
    const dx = Math.max(0, Math.abs(x - 192) - 139)
    const dy = Math.max(0, Math.abs(y - 64) - 30)
    const strength = Math.max(0, 1 - Math.hypot(dx / 44, dy / 31)) ** 2
    const index = (y * contactArt.width + x) * 4
    pixels.data.set([48, 36, 23, Math.round(strength * 118)], index)
  }
  context.putImageData(pixels, 0, 0)
  const contact = new Mesh(new PlaneGeometry(10.34, 4.46), new MeshBasicMaterial({
    map: new CanvasTexture(contactArt), transparent: true, depthWrite: false, toneMapped: false,
  }))
  contact.rotation.x = -Math.PI / 2
  scene.add(contact)

  const camera = new PerspectiveCamera(28, 1, .02, 60)
  const controls = new OrbitControls(camera, canvas)
  controls.enablePan = false
  controls.minPolarAngle = .22
  controls.maxPolarAngle = 1.60
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)')
  let view: View = 'surface', current: StationId | null = null, rear = false
  let width = 1, height = 1, frame = 0
  let animation: number | undefined
  let size = 8.96, distance = 14
  const projected = new Vector3(), anchorPosition = new Vector3(), fitPoint = new Vector3()
  const extents = [site.left - .04, site.right + .04].flatMap(x =>
    [site.bottom, 2.16].flatMap(y => [[x, y, -site.depth], [x, y, site.depth]] as const),
  )
  const markerRay = new Raycaster()
  const markerCursor = new Vector2()
  const anchors = stations.map(station => ({
    id: station.id,
    surface: model.getObjectByName(`${station.node}_Surface_Anchor`),
    section: model.getObjectByName(`${station.node}_Section_Anchor`),
    rear: model.getObjectByName(`${station.node}_Rear_Anchor`),
  }))

  function render() {
    // Size is the field width on mobile; desktop gets enough height for the section and the toolbar.
    const aspect = width / height
    let tangent = Math.max(size * .56, size / aspect) / (2 * distance)
    if (!current && animation === undefined) {
      // Keep the whole specimen visible at its default zoom when orbiting toward a corner or roof.
      // Intentional zoom still lets the user crop the subject to inspect a detail.
      const magnification = Math.min(1, camera.position.distanceTo(controls.target) / distance)
      camera.updateMatrixWorld()
      for (const [x, y, z] of extents) {
        const front = view === 'surface' ? z : Math.min(z, vaultOuterZ + .022)
        fitPoint.set(x, y, front).applyMatrix4(camera.matrixWorldInverse)
        const reach = Math.max(Math.abs(fitPoint.y) / .88, Math.abs(fitPoint.x) / (.91 * aspect))
        tangent = Math.max(tangent, reach * magnification / -fitPoint.z)
      }
    }
    camera.fov = 2 * Math.atan(tangent) * 180 / Math.PI
    camera.aspect = aspect
    camera.updateProjectionMatrix()
    renderer.render(scene, camera)
    onMarkers(anchors.map(anchor => {
      const anchorView = view === 'section' && (anchor.id === 'vault' || current === anchor.id) ? 'section' : 'surface'
      const point = rear && anchor.rear ? anchor.rear : anchor[anchorView]
      const visible = !!point && (!current || anchor.id === current)
      if (visible) point.getWorldPosition(anchorPosition)
      projected.copy(anchorPosition).project(camera)
      const left = (projected.x + 1) * width / 2
      const top = (1 - projected.y) * height / 2
      const inFrame = visible && left >= 22 && left <= width - 22 && top >= 73 && top <= height && Math.abs(projected.z) < 1
      if (!inFrame) return { id: anchor.id, left, top, visible: false }
      markerRay.setFromCamera(markerCursor.set(projected.x, projected.y), camera)
      markerRay.far = Math.max(.02, camera.position.distanceTo(anchorPosition) - .045)
      const occluded = markerRay.intersectObject(model, true).some(hit => isVisible(hit.object))
      return { id: anchor.id, left, top, visible: !occluded }
    }))
  }

  function queueRender() {
    if (frame) return
    frame = requestAnimationFrame(() => { frame = 0; render() })
  }

  function resize() {
    width = Math.max(host.clientWidth, 1)
    height = Math.max(host.clientHeight, 1)
    renderer.setSize(width, height, false)
    queueRender()
  }
  const observer = new ResizeObserver(resize)
  observer.observe(host)
  controls.addEventListener('change', queueRender)
  controls.addEventListener('start', stopMotion)

  function limitZoom(reference: number) {
    controls.minDistance = reference * .39
    controls.maxDistance = reference * 1.5
  }

  function stopMotion() {
    if (animation === undefined) return
    cancelAnimationFrame(animation)
    animation = undefined
    limitZoom(distance)
  }

  function move(pose: Pose, animate: boolean) {
    stopMotion()
    const nextDistance = pose.position.distanceTo(pose.target)
    if (!animate || reduceMotion.matches) {
      camera.position.copy(pose.position)
      controls.target.copy(pose.target)
      size = pose.size
      distance = nextDistance
      limitZoom(nextDistance)
      controls.update()
      queueRender()
      return
    }
    const target = controls.target.clone()
    const origin = new Spherical().setFromVector3(camera.position.clone().sub(target))
    const destination = new Spherical().setFromVector3(pose.position.clone().sub(pose.target))
    const angle = destination.theta - origin.theta
    const turn = Math.atan2(Math.sin(angle), Math.cos(angle))
    const orbit = new Spherical()
    const startSize = size, startDistance = distance
    controls.minDistance = 0
    controls.maxDistance = Infinity
    const started = performance.now()
    const tick = (now: number) => {
      const time = Math.min(1, (now - started) / 360)
      const eased = 1 - (1 - time) ** 3
      controls.target.lerpVectors(target, pose.target, eased)
      orbit.set(origin.radius + (destination.radius - origin.radius) * eased,
        origin.phi + (destination.phi - origin.phi) * eased, origin.theta + turn * eased)
      camera.position.setFromSpherical(orbit).add(controls.target)
      size = startSize + (pose.size - startSize) * eased
      distance = startDistance + (nextDistance - startDistance) * eased
      if (time === 1) limitZoom(nextDistance)
      controls.update()
      queueRender()
      animation = time < 1 ? requestAnimationFrame(tick) : undefined
    }
    animation = requestAnimationFrame(tick)
  }

  const pointerStart = new Vector2(), cursor = new Vector2(), ray = new Raycaster()
  let drag = false
  canvas.addEventListener('pointerdown', event => { pointerStart.set(event.clientX, event.clientY); drag = !event.isPrimary })
  canvas.addEventListener('pointermove', event => {
    if (event.buttons && pointerStart.distanceTo(cursor.set(event.clientX, event.clientY)) > 5) drag = true
  })
  canvas.addEventListener('pointerup', event => {
    if (!event.isPrimary || event.button !== 0 || drag || pointerStart.distanceTo(cursor.set(event.clientX, event.clientY)) > 5) return
    const rect = canvas.getBoundingClientRect()
    cursor.set((event.clientX - rect.left) / rect.width * 2 - 1, 1 - (event.clientY - rect.top) / rect.height * 2)
    ray.setFromCamera(cursor, camera)
    const hit = ray.intersectObject(model, true).find(item => isVisible(item.object))
    for (let part = hit?.object; part; part = part.parent ?? undefined) {
      const id = stationName.get(part.name)
      if (id) { selectStation(id); break }
    }
  })
  canvas.addEventListener('keydown', event => {
    const keys = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', '+', '=', '-']
    if (!keys.includes(event.key)) return
    event.preventDefault()
    stopMotion()
    const orb = new Spherical().setFromVector3(camera.position.clone().sub(controls.target))
    if (event.key === 'ArrowLeft') orb.theta -= .10
    if (event.key === 'ArrowRight') orb.theta += .10
    if (event.key === 'ArrowUp') orb.phi -= .08
    if (event.key === 'ArrowDown') orb.phi += .08
    if (event.key === '+' || event.key === '=') orb.radius = Math.max(controls.minDistance, orb.radius / 1.15)
    if (event.key === '-') orb.radius = Math.min(controls.maxDistance, orb.radius * 1.15)
    camera.position.setFromSpherical(orb).add(controls.target)
    controls.update()
    queueRender()
  })

  function show(nextView: View, station: StationId | null, fromRear: boolean, animate = true) {
    view = nextView
    current = station
    rear = fromRear
    contact.position.set((site.left + site.right) / 2, site.bottom - .009, view === 'surface' ? 0 : -.51)
    contact.scale.y = view === 'surface' ? 1 : .71
    model.traverse(node => {
      if (sectionHidden.has(node.name)) node.visible = view === 'surface'
    })
    const cutRisers = !rear && (station === 'generator' || station === 'wall')
    const inlet = model.getObjectByName('Duct_inlet_Front')
    const outlet = model.getObjectByName('Duct_outlet_Front')
    if (inlet) inlet.visible = !cutRisers || station !== 'generator'
    if (outlet) outlet.visible = !cutRisers || station !== 'wall'
    const generatorCover = model.getObjectByName('Generator_Cabinet_Cover')
    const buildingCover = model.getObjectByName('Building_Cabinet_Cover')
    if (generatorCover) generatorCover.visible = station !== 'generator' || rear
    if (buildingCover) buildingCover.visible = station !== 'wall' || rear
    move(poseFor(view, station, rear), animate)
  }
  resize()
  show(view, current, false, false)
  return show
}

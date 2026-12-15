import {
  ACESFilmicToneMapping, Box3, CanvasTexture, Color, DirectionalLight,
  HemisphereLight, Mesh, MeshBasicMaterial, OrthographicCamera, PlaneGeometry,
  PMREMGenerator, RectAreaLight, Scene, Spherical, Vector3, WebGLRenderer,
} from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { createComponentMap, type RackComponent } from './component-map'
import { createRearMap } from './rear-map'

export type { RackComponent } from './component-map'

const angles = {
  front: [Math.PI * .075, Math.PI * .488],
  rear: [Math.PI * .957, Math.PI * .485],
  cooling: [Math.PI * .98, Math.PI * .394],
} as const
const coolantPoints = [
  ['spt_liq_supply', '供液'],
  ['spt_liq_return', '回液'],
] as const

export type RackView = keyof typeof angles

function studioLight(renderer: WebGLRenderer) {
  const studio = new Scene()
  studio.background = new Color(.142, .156, .169)
  const panels = [
    { position: [-3.2, 1.6, 2.8], size: [2.8, 5.2], light: [1.43, 1.85, 1.93] },
    { position: [.25, .45, 4.2], size: [2, 3.2], light: [.32, .43, .46] },
    { position: [2.1, .7, -4.2], size: [2.6, 4.5], light: [.92, 1.07, 1.21] },
    { position: [-1.4, 2.25, -3.7], size: [3.6, 2.8], light: [1.75, 1.93, 2.15] },
    { position: [0, 3.8, -.3], size: [3.2, 2.5], light: [1.21, 1.34, 1.42] },
  ] as const
  const softboxes = panels.map(({ position, size, light }) => {
    const panel = new Mesh(new PlaneGeometry(...size),
      new MeshBasicMaterial({ color: new Color(...light), toneMapped: false }))
    panel.position.set(position[0], position[1], position[2])
    panel.lookAt(0, 0, 0)
    studio.add(panel)
    return panel
  })
  const generator = new PMREMGenerator(renderer)
  const reflection = generator.fromScene(studio, .035)
  generator.dispose()
  for (const box of softboxes) {
    box.geometry.dispose()
    box.material.dispose()
  }
  return reflection
}

function inspectionLight(scene: Scene) {
  RectAreaLightUniformsLib.init()
  const front = new RectAreaLight('#edf5f3', 4.3, .54, 2.5)
  front.position.set(-.89, 1.79, 1.4)
  front.lookAt(0, 1.35, 0)
  const rearKey = new RectAreaLight('#fcfdff', 0, .66, 2.6)
  rearKey.position.set(-.83, 1.65, -1.32)
  rearKey.lookAt(0, 1.58, 0)
  const rearFill = new RectAreaLight('#eef5ff', 0, .67, 2.13)
  rearFill.position.set(1.11, 1.10, -1.25)
  rearFill.lookAt(0, 1.29, 0)
  scene.add(front, rearKey, rearFill)

  return (facing: number) => {
    // Open up the dark rear surfaces as they turn toward the viewer.
    const rear = Math.max(0, Math.min(1, (-facing - .35) / .55))
    rearKey.intensity = 2.5 + 11.5 * rear
    rearFill.intensity = 2 + 6 * rear
  }
}

function contactShadow(width: number, depth: number) {
  const sheet = document.createElement('canvas')
  sheet.width = sheet.height = 128
  const context = sheet.getContext('2d')!
  const falloff = context.createRadialGradient(64, 64, 15, 64, 64, 64)
  falloff.addColorStop(0, '#0f1319')
  falloff.addColorStop(.46, '#141922a0')
  falloff.addColorStop(1, '#10161b00')
  context.fillStyle = falloff
  context.fillRect(0, 0, 128, 128)
  const plane = new Mesh(new PlaneGeometry(width * 2.65, depth * 1.5),
    new MeshBasicMaterial({ map: new CanvasTexture(sheet), transparent: true, depthWrite: false, opacity: .85 }))
  plane.rotation.x = -Math.PI / 2
  return plane
}

export async function createRackViewer(host: HTMLElement, url: string, progress: (event: ProgressEvent) => void) {
  const { scene: rack } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url, progress)
  const bounds = new Box3().setFromObject(rack)
  if (bounds.isEmpty()) throw new Error('机柜没有可用几何')
  const center = bounds.getCenter(new Vector3())
  const size = bounds.getSize(new Vector3())
  const corners: Vector3[] = []
  for (const x of [bounds.min.x, bounds.max.x]) {
    for (const y of [bounds.min.y, bounds.max.y]) {
      for (const z of [bounds.min.z, bounds.max.z]) corners.push(new Vector3(x, y, z))
    }
  }

  const renderer = new WebGLRenderer({ alpha: true, antialias: true })
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.toneMappingExposure = .90
  const canvas = renderer.domElement
  canvas.setAttribute('role', 'img')
  canvas.setAttribute('aria-label', '可旋转的 NVIDIA DGX GB300 NVL72 机柜')
  host.append(canvas)
  const scene = new Scene()
  scene.add(rack)
  let reflection = studioLight(renderer)
  scene.environment = reflection.texture
  scene.environmentIntensity = .86
  scene.add(new HemisphereLight('#f2f5ff', '#b1b7bf', 1.22))
  const key = new DirectionalLight('#edf7f4', 1.85)
  key.position.set(-2.4, 3.4, 4.5)
  const edge = new DirectionalLight('#e1edff', 1.75)
  edge.position.set(4.5, .9, .7)
  const rearFill = new DirectionalLight('#f2f7ff', 2.65)
  rearFill.position.set(-1.9, 2.3, -4.5)
  scene.add(key, edge, rearFill)
  const lightRear = inspectionLight(scene)
  const shadow = contactShadow(size.x, size.z)
  shadow.position.set(center.x, bounds.min.y - .001, center.z)
  scene.add(shadow)
  const rearBezel = rack.getObjectByName('REAR_BEZEL')
  const componentMap = createComponentMap(host, rack)
  const rearMap = createRearMap(host, rack)

  const projected = new Vector3()
  const markers = coolantPoints.flatMap(([name, label]) => {
    const node = rack.getObjectByName(name)
    if (!node) return []
    const chip = document.createElement('span')
    chip.className = 'coolant-marker'
    chip.textContent = label
    chip.hidden = true
    chip.setAttribute('aria-hidden', 'true')
    host.append(chip)
    return [{ position: node.getWorldPosition(new Vector3()), chip }]
  })
  const coolingCenter = new Vector3(center.x, bounds.max.y - .17, bounds.min.z + size.z * .1)
  if (markers.length === coolantPoints.length) {
    coolingCenter.copy(markers[0].position).lerp(markers[1].position, .5)
  }
  coolingCenter.y -= .07

  const camera = new OrthographicCamera(-1, 1, 1, -1, .05, 25)
  camera.position.set(0, center.y, 6)
  const orbit = new OrbitControls(camera, canvas)
  canvas.style.touchAction = 'pan-y pinch-zoom'
  orbit.enablePan = false
  orbit.rotateSpeed = .65
  orbit.minPolarAngle = .18
  orbit.maxPolarAngle = Math.PI * .51
  orbit.minZoom = .65
  orbit.maxZoom = 4
  let view: RackView = 'front'
  let selected: RackComponent | null = null
  let detail: Box3 | null = null
  let frame = 0
  let width = 1
  let height = 1
  const axisX = new Vector3()
  const axisY = new Vector3()
  const point = new Vector3()

  function draw() {
    frame = 0
    const aspect = width / height
    let halfHeight = Math.max(.25, .335 / aspect)
    if (detail) {
      // Leave space for the locator next to the front panel in a narrow viewport.
      halfHeight = Math.max(.20, (detail.max.y - detail.min.y) * .71, .356 / aspect)
    } else if (view !== 'cooling') {
      camera.updateMatrixWorld()
      axisX.setFromMatrixColumn(camera.matrixWorld, 0)
      axisY.setFromMatrixColumn(camera.matrixWorld, 1)
      halfHeight = 0
      for (const corner of corners) {
        point.copy(corner).sub(center)
        halfHeight = Math.max(halfHeight, Math.abs(point.dot(axisX)) / aspect, Math.abs(point.dot(axisY)))
      }
      halfHeight *= 1.077
    }
    camera.left = -halfHeight * aspect
    camera.right = halfHeight * aspect
    camera.top = halfHeight
    camera.bottom = -halfHeight
    camera.updateProjectionMatrix()
    const facing = Math.cos(orbit.getAzimuthalAngle())
    lightRear(facing)
    renderer.render(scene, camera)
    componentMap.draw(camera, width, height, view === 'front' && facing > .70, selected, detail)
    rearMap.draw(camera, width, height, view === 'rear' && facing < -.70, rearBezel?.visible ?? false)
    for (const { position, chip } of markers) {
      projected.copy(position).project(camera)
      chip.hidden = view !== 'cooling' || facing >= -.58 || Math.abs(projected.x) > .86 || Math.abs(projected.y) > .88
      if (!chip.hidden) {
        chip.style.left = (projected.x * .5 + .5) * width + 'px'
        chip.style.top = (-projected.y * .5 + .5) * height + 'px'
      }
    }
  }

  function requestDraw() {
    if (!frame) frame = requestAnimationFrame(draw)
  }

  function reset() {
    const [azimuth, polar] = detail ? [Math.PI * .012, Math.PI * .498] : angles[view]
    if (detail) {
      detail.getCenter(orbit.target)
      orbit.target.z = detail.max.z
    } else {
      orbit.target.copy(view === 'cooling' ? coolingCenter : center)
    }
    camera.position.setFromSphericalCoords(6, polar, azimuth).add(orbit.target)
    camera.zoom = 1
    orbit.update()
    requestDraw()
  }

  function select(next: RackView) {
    view = next
    selected = null
    detail = null
    reset()
  }

  function resize() {
    width = Math.max(1, host.clientWidth)
    height = Math.max(1, host.clientHeight)
    // Oversample the dense CAD grille even at 1×. Cap the backing buffer on large stages.
    renderer.setPixelRatio(Math.min(Math.max(devicePixelRatio || 1, 2), 2.5, Math.sqrt(4_000_000 / (width * height))))
    renderer.setSize(width, height, false)
    requestDraw()
  }
  orbit.addEventListener('change', requestDraw)
  canvas.addEventListener('webglcontextrestored', () => {
    reflection.dispose()
    reflection = studioLight(renderer)
    scene.environment = reflection.texture
    requestDraw()
  })
  new ResizeObserver(resize).observe(host)
  resize()
  select('front')
  cancelAnimationFrame(frame)
  draw()

  return {
    select,
    setComponent(component: RackComponent | null, closeUp = false) {
      selected = component
      const nextDetail = closeUp && component ? componentMap.detail(component) : null
      if (detail !== nextDetail || (component && (view !== 'front' || Math.cos(orbit.getAzimuthalAngle()) <= .70))) {
        view = 'front'
        detail = nextDetail
        reset()
      } else {
        requestDraw()
      }
    },
    hasRearBezel: Boolean(rearBezel),
    showRearBezel(visible: boolean) {
      if (rearBezel) rearBezel.visible = visible
      requestDraw()
    },
    rotate(direction: -1 | 1) {
      const pose = new Spherical().setFromVector3(point.copy(camera.position).sub(orbit.target))
      pose.theta += direction * Math.PI / 6
      camera.position.setFromSpherical(pose).add(orbit.target)
      orbit.update()
    },
    zoom(direction: -1 | 1) {
      camera.zoom = Math.min(orbit.maxZoom, Math.max(orbit.minZoom, camera.zoom * 1.23 ** direction))
      orbit.update()
      requestDraw()
    },
    reset,
  }
}

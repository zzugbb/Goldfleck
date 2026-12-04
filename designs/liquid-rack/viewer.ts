import {
  ACESFilmicToneMapping, Box3, CanvasTexture, DirectionalLight, EquirectangularReflectionMapping,
  HemisphereLight, Mesh, MeshBasicMaterial, OrthographicCamera, PlaneGeometry,
  PMREMGenerator, Scene, Spherical, SRGBColorSpace, Vector3, WebGLRenderer,
} from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'

const angles = {
  front: [Math.PI * .08, Math.PI * .465],
  rear: [Math.PI * .935, Math.PI * .46],
  cooling: [Math.PI * .98, Math.PI * .425],
} as const
const coolantPoints = [
  ['spt_liq_supply', '供液'],
  ['spt_liq_return', '回液'],
] as const

export type RackView = keyof typeof angles

function studioLight(renderer: WebGLRenderer) {
  const panorama = document.createElement('canvas')
  panorama.width = 256
  panorama.height = 128
  const context = panorama.getContext('2d')!
  const wash = context.createLinearGradient(0, 0, 0, 128)
  wash.addColorStop(0, '#727d88')
  wash.addColorStop(.46, '#a4adb5')
  wash.addColorStop(.70, '#626871')
  wash.addColorStop(1, '#373c44')
  context.fillStyle = wash
  context.fillRect(0, 0, 256, 128)
  for (const x of [46, 173]) {
    const bounce = context.createRadialGradient(x, 63, 8, x, 63, 36)
    bounce.addColorStop(0, '#e5ebf0a6')
    bounce.addColorStop(1, '#e5ebf000')
    context.fillStyle = bounce
    context.fillRect(x - 36, 27, 72, 72)
  }
  const texture = new CanvasTexture(panorama)
  texture.mapping = EquirectangularReflectionMapping
  texture.colorSpace = SRGBColorSpace
  const generator = new PMREMGenerator(renderer)
  const reflection = generator.fromEquirectangular(texture)
  generator.dispose()
  texture.dispose()
  return reflection
}

function contactShadow(width: number, depth: number) {
  const sheet = document.createElement('canvas')
  sheet.width = sheet.height = 128
  const context = sheet.getContext('2d')!
  const falloff = context.createRadialGradient(64, 64, 15, 64, 64, 64)
  falloff.addColorStop(0, '#10161bdd')
  falloff.addColorStop(.53, '#10161b70')
  falloff.addColorStop(1, '#10161b00')
  context.fillStyle = falloff
  context.fillRect(0, 0, 128, 128)
  const plane = new Mesh(new PlaneGeometry(width * 2.25, depth * 1.65),
    new MeshBasicMaterial({ map: new CanvasTexture(sheet), transparent: true, depthWrite: false, opacity: .65 }))
  plane.rotation.x = -Math.PI / 2
  return plane
}

export async function createRackViewer(host: HTMLElement, url: string) {
  const { scene: rack } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url)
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
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.7))
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.toneMappingExposure = .92
  const canvas = renderer.domElement
  canvas.setAttribute('role', 'img')
  canvas.setAttribute('aria-label', '可旋转的 NVIDIA DGX GB300 NVL72 机柜')
  host.append(canvas)
  const scene = new Scene()
  scene.add(rack)
  let reflection = studioLight(renderer)
  scene.environment = reflection.texture
  scene.environmentIntensity = 1.02
  scene.add(new HemisphereLight('#f0f3f5', '#b0afb0', .90))
  const key = new DirectionalLight('#f6f7f4', 1.42)
  key.position.set(2.8, 2.5, 3.7)
  const rearFill = new DirectionalLight('#e9f3ff', .98)
  rearFill.position.set(-2.6, 1.5, -3.8)
  scene.add(key, rearFill)
  const shadow = contactShadow(size.x, size.z)
  shadow.position.set(center.x, bounds.min.y - .001, center.z)
  scene.add(shadow)
  const rearBezel = rack.getObjectByName('REAR_BEZEL')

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
  coolingCenter.y -= .04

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
  let frame = 0
  let width = 1
  let height = 1
  const axisX = new Vector3()
  const axisY = new Vector3()
  const point = new Vector3()

  function draw() {
    frame = 0
    const aspect = width / height
    let halfHeight = Math.max(.23, .33 / aspect)
    if (view !== 'cooling') {
      camera.updateMatrixWorld()
      axisX.setFromMatrixColumn(camera.matrixWorld, 0)
      axisY.setFromMatrixColumn(camera.matrixWorld, 1)
      halfHeight = 0
      for (const corner of corners) {
        point.copy(corner).sub(center)
        halfHeight = Math.max(halfHeight, Math.abs(point.dot(axisX)) / aspect, Math.abs(point.dot(axisY)))
      }
      halfHeight *= 1.095
    }
    camera.left = -halfHeight * aspect
    camera.right = halfHeight * aspect
    camera.top = halfHeight
    camera.bottom = -halfHeight
    camera.updateProjectionMatrix()
    renderer.render(scene, camera)
    const behind = Math.cos(orbit.getAzimuthalAngle()) < -.58
    for (const { position, chip } of markers) {
      projected.copy(position).project(camera)
      chip.hidden = view !== 'cooling' || !behind || Math.abs(projected.x) > .86 || Math.abs(projected.y) > .88
      if (!chip.hidden) {
        chip.style.left = (projected.x * .5 + .5) * width + 'px'
        chip.style.top = (-projected.y * .5 + .5) * height + 'px'
      }
    }
  }

  function requestDraw() {
    if (!frame) frame = requestAnimationFrame(draw)
  }

  function select(next: RackView) {
    view = next
    const [azimuth, polar] = angles[view]
    orbit.target.copy(view === 'cooling' ? coolingCenter : center)
    camera.position.setFromSphericalCoords(6, polar, azimuth).add(orbit.target)
    camera.zoom = 1
    orbit.update()
    requestDraw()
  }

  function resize() {
    width = Math.max(1, host.clientWidth)
    height = Math.max(1, host.clientHeight)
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
    reset: () => select(view),
  }
}

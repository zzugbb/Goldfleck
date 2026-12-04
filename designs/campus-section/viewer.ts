import {
  Box3, CanvasTexture, DirectionalLight, EquirectangularReflectionMapping,
  HemisphereLight, Mesh, NeutralToneMapping, OrthographicCamera, PCFShadowMap,
  PlaneGeometry, PMREMGenerator, Scene, ShadowMaterial, Spherical, SRGBColorSpace,
  Vector3, WebGLRenderer, type Object3D,
} from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

const levels = ['01', '02', '03', '04', '05'] as const
export type Level = typeof levels[number]

const initialView = new Spherical(115, Math.PI * .33, Math.PI * .15)
const floorPolar = Math.PI * .22

function requiredNode(model: Object3D, name: string) {
  const node = model.getObjectByName(name)
  if (!node) throw new Error(`GLB 缺少节点 ${name}`)
  return node
}

function framingPoints(node: Object3D) {
  const points: Vector3[] = []
  node.traverse(object => {
    if (!(object instanceof Mesh)) return
    const geometry = object.geometry
    if (!geometry.boundingBox) geometry.computeBoundingBox()
    const box = geometry.boundingBox
    if (!box || box.isEmpty()) return
    for (const x of [box.min.x, box.max.x]) {
      for (const y of [box.min.y, box.max.y]) {
        for (const z of [box.min.z, box.max.z]) {
          points.push(new Vector3(x, y, z).applyMatrix4(object.matrixWorld))
        }
      }
    }
    const materials = Array.isArray(object.material) ? object.material : [object.material]
    object.castShadow = materials.some(material => !material.transparent)
    object.receiveShadow = true
  })
  return points
}

function daylightReflection(renderer: WebGLRenderer) {
  const sky = document.createElement('canvas')
  sky.width = 256
  sky.height = 128
  const paint = sky.getContext('2d')!
  const horizon = paint.createLinearGradient(0, 0, 0, sky.height)
  horizon.addColorStop(0, '#809cc2')
  horizon.addColorStop(.29, '#bacbd9')
  horizon.addColorStop(.48, '#f0e8dc')
  horizon.addColorStop(.52, '#bbb2a2')
  horizon.addColorStop(1, '#69675e')
  paint.fillStyle = horizon
  paint.fillRect(0, 0, sky.width, sky.height)
  for (const x of [55, 196]) {
    const cloud = paint.createRadialGradient(x, 46, 2, x, 46, 39)
    cloud.addColorStop(0, '#fff6e8e0')
    cloud.addColorStop(1, '#fff6e800')
    paint.fillStyle = cloud
    paint.fillRect(x - 39, 7, 78, 78)
  }

  // Pre-filter the procedural sky once for rough metal and glazing.
  const texture = new CanvasTexture(sky)
  texture.colorSpace = SRGBColorSpace
  texture.mapping = EquirectangularReflectionMapping
  const filter = new PMREMGenerator(renderer)
  const reflection = filter.fromEquirectangular(texture)
  filter.dispose()
  texture.dispose()
  return reflection
}

export async function createViewer(host: HTMLElement, url: string) {
  const { scene: model } = await new GLTFLoader().loadAsync(url)
  model.updateMatrixWorld(true)
  const parts = [
    { node: requiredNode(model, 'SITE'), level: null },
    ...levels.map(level => ({ node: requiredNode(model, 'LEVEL_' + level), level })),
    { node: requiredNode(model, 'ROOF'), level: null },
  ].map(part => ({ ...part, points: framingPoints(part.node) }))

  const renderer = new WebGLRenderer({ alpha: true, antialias: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75))
  renderer.toneMapping = NeutralToneMapping
  renderer.toneMappingExposure = 1
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFShadowMap
  renderer.shadowMap.autoUpdate = false
  renderer.domElement.setAttribute('role', 'img')
  renderer.domElement.setAttribute('aria-label', '可旋转的园区建筑模型')
  host.append(renderer.domElement)

  const scene = new Scene()
  let daylight = daylightReflection(renderer)
  scene.environment = daylight.texture
  scene.environmentIntensity = .72
  scene.add(model)
  scene.add(new HemisphereLight('#eff5fa', '#a9a093', .95))
  const sun = new DirectionalLight('#fff4e3', 2.4)
  sun.position.set(-37, 64, 38)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, { left: -39, right: 39, top: 36, bottom: -36, near: 5, far: 150 })
  sun.shadow.normalBias = .075
  sun.shadow.bias = -.0002
  sun.shadow.radius = 3.4
  sun.shadow.intensity = .87
  scene.add(sun)

  const ground = new Mesh(new PlaneGeometry(190, 190), new ShadowMaterial({ opacity: .16 }))
  ground.rotation.x = -Math.PI / 2
  ground.receiveShadow = true
  scene.add(ground)

  const camera = new OrthographicCamera(-1, 1, 1, -1, .1, 260)
  camera.position.setFromSpherical(initialView)
  const controls = new OrbitControls(camera, renderer.domElement)
  // Horizontal swipes turn the model. A vertical swipe can scroll the page.
  renderer.domElement.style.touchAction = 'pan-y pinch-zoom'
  controls.enablePan = false
  controls.minPolarAngle = .24
  controls.maxPolarAngle = Math.PI * .47
  controls.minZoom = .7
  controls.maxZoom = 3.4
  controls.rotateSpeed = .72

  let points: Vector3[] = []
  let width = 0
  let height = 0
  let frame = 0
  let fullBuilding = true
  const right = new Vector3()
  const up = new Vector3()
  const relative = new Vector3()

  function draw() {
    frame = 0
    if (!width || !height || !points.length) return
    camera.updateMatrixWorld()
    right.setFromMatrixColumn(camera.matrixWorld, 0)
    up.setFromMatrixColumn(camera.matrixWorld, 1)
    let leftEdge = Infinity, rightEdge = -Infinity, bottomEdge = Infinity, topEdge = -Infinity
    for (const point of points) {
      relative.subVectors(point, controls.target)
      const x = relative.dot(right)
      const y = relative.dot(up)
      leftEdge = Math.min(leftEdge, x)
      rightEdge = Math.max(rightEdge, x)
      bottomEdge = Math.min(bottomEdge, y)
      topEdge = Math.max(topEdge, y)
    }
    const aspect = width / height
    const halfHeight = Math.max((topEdge - bottomEdge) / 2, (rightEdge - leftEdge) / (2 * aspect)) * 1.13
    const centerX = (leftEdge + rightEdge) / 2
    const centerY = (bottomEdge + topEdge) / 2
    camera.left = centerX - halfHeight * aspect
    camera.right = centerX + halfHeight * aspect
    camera.bottom = centerY - halfHeight
    camera.top = centerY + halfHeight
    camera.updateProjectionMatrix()
    renderer.render(scene, camera)
  }

  function requestDraw() {
    if (!frame) frame = requestAnimationFrame(draw)
  }

  function select(level: Level | 'all', keepContext: boolean) {
    const orbit = new Spherical().setFromVector3(relative.subVectors(camera.position, controls.target))
    const nextFullBuilding = level === 'all'
    if (fullBuilding !== nextFullBuilding) orbit.phi = nextFullBuilding ? initialView.phi : floorPolar
    fullBuilding = nextFullBuilding
    points = []
    for (const [index, part] of parts.entries()) {
      const isSite = index === 0
      part.node.visible = level === 'all' ||
        part.level === level ||
        (keepContext && (isSite || (part.level !== null && part.level < level)))
      if (part.node.visible) points.push(...part.points)
    }
    const bounds = new Box3().setFromPoints(points)
    bounds.getCenter(controls.target)
    ground.position.y = bounds.min.y - .028
    camera.position.setFromSpherical(orbit).add(controls.target)
    camera.zoom = 1
    renderer.shadowMap.needsUpdate = true
    controls.update()
    requestDraw()
  }

  function resize() {
    if (width === host.clientWidth && height === host.clientHeight) return
    width = host.clientWidth
    height = host.clientHeight
    renderer.setSize(width, height, false)
    requestDraw()
  }

  controls.addEventListener('change', requestDraw)
  renderer.domElement.addEventListener('webglcontextrestored', () => {
    daylight.dispose()
    daylight = daylightReflection(renderer)
    scene.environment = daylight.texture
    renderer.shadowMap.needsUpdate = true
    requestDraw()
  })
  new ResizeObserver(resize).observe(host)
  resize()
  select('all', true)
  cancelAnimationFrame(frame)
  draw()

  return {
    select,
    rotate(direction: -1 | 1) {
      const orbit = new Spherical().setFromVector3(relative.subVectors(camera.position, controls.target))
      orbit.theta += direction * Math.PI / 6
      camera.position.setFromSpherical(orbit).add(controls.target)
      controls.update()
    },
    reset() {
      camera.position.setFromSphericalCoords(initialView.radius,
        fullBuilding ? initialView.phi : floorPolar, initialView.theta).add(controls.target)
      camera.zoom = 1
      controls.update()
      requestDraw()
    },
  }
}

import {
  ACESFilmicToneMapping, Box3, CanvasTexture, DirectionalLight, HemisphereLight, MathUtils, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  OrthographicCamera, PCFShadowMap, PlaneGeometry, PMREMGenerator, Scene, ShadowMaterial, Spherical,
  Vector3, WebGLRenderer,
} from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'

export type Stack = 'double' | 'single' | 'bare'
export type View = 'whole' | 'underside' | 'fork' | 'side-fork' | 'hinge' | 'upper-hinge'

const caseUrl = new URL('./case.glb', import.meta.url)

// Ambient contact under the raised deck and its three actual runners. This soft layer
// stays on the display floor while the downloadable model remains self-contained.
function contactShadow(bounds: Box3, runners: Box3[]) {
  const canvas = document.createElement('canvas')
  canvas.width = 384
  canvas.height = 288
  const ctx = canvas.getContext('2d')!
  const mask = ctx.createImageData(canvas.width, canvas.height)
  const width = bounds.max.x - bounds.min.x + .66
  const depth = bounds.max.z - bounds.min.z + .66
  function distance(x: number, z: number, box: Box3) {
    return Math.hypot(Math.max(0, box.min.x - x, x - box.max.x), Math.max(0, box.min.z - z, z - box.max.z))
  }
  for (let row = 0; row < canvas.height; row++) {
    for (let col = 0; col < canvas.width; col++) {
      const x = width * ((col + .5) / canvas.width - .5)
      const z = depth * ((row + .5) / canvas.height - .5)
      const deck = distance(x - .022, z + .019, bounds)
      let foot = Infinity
      for (const runner of runners) foot = Math.min(foot, distance(x, z, runner))
      const alpha = .20 * Math.exp(-((deck / .108) ** 2)) + .29 * Math.exp(-((foot / .022) ** 2))
      const i = (row * canvas.width + col) * 4
      mask.data[i] = 41
      mask.data[i + 1] = 37
      mask.data[i + 2] = 29
      mask.data[i + 3] = 255 * alpha
    }
  }
  ctx.putImageData(mask, 0, 0)
  const contact = new Mesh(new PlaneGeometry(width, depth), new MeshBasicMaterial({
    map: new CanvasTexture(canvas), transparent: true, depthWrite: false, toneMapped: false,
  }))
  contact.rotation.x = -Math.PI / 2
  contact.position.y = bounds.min.y - .001
  return contact
}

export async function mount(host: HTMLElement) {
  const { scene: model } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(caseUrl.href)
  function find(name: string) {
    const node = model.getObjectByName(name)
    if (!node) throw new Error('模型缺少节点 ' + name)
    return node
  }
  const pallet = find('PALLET')
  const lower = find('COLLAR_LOWER')
  const upper = find('COLLAR_UPPER')
  model.updateMatrixWorld(true)
  const palletBox = new Box3().setFromObject(pallet)
  // Use the same ground position and scale for every stack during side-by-side comparison.
  const stackBox = new Box3().setFromObject(model)
  // Retain a little material around the openings and the hinge to show how they attach.
  const forkBox = palletBox.clone()
  forkBox.min.x = forkBox.max.x - .14
  const sideFork = palletBox.clone()
  sideFork.min.z = sideFork.max.z - .12
  const corner = (name: string) => new Box3().setFromObject(find(name), true).expandByScalar(.028)
  const hingeAngle = new Vector3(1.03, .48, 1.35)
  const viewpoints = {
    whole: { bounds: stackBox, direction: new Vector3(.94, .79, 1.22) },
    underside: { bounds: palletBox, direction: new Vector3(.03, -1, .23) },
    fork: { bounds: forkBox, direction: new Vector3(1.60, .17, .24) },
    'side-fork': { bounds: sideFork, direction: new Vector3(.14, .20, 1.6) },
    hinge: { bounds: corner('HINGE_LOWER_FRONT_RIGHT'), direction: hingeAngle },
    'upper-hinge': { bounds: corner('HINGE_UPPER_FRONT_RIGHT'), direction: hingeAngle },
  }

  const renderer = new WebGLRenderer({ antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.toneMappingExposure = .82
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFShadowMap
  const scene = new Scene()
  const environment = new RoomEnvironment()
  const pmrem = new PMREMGenerator(renderer)
  scene.environment = pmrem.fromScene(environment, .04).texture
  scene.environmentIntensity = .76
  scene.environmentRotation.y = .38
  pmrem.dispose()
  environment.dispose()

  const key = new DirectionalLight('#fff2df', 1.86)
  key.position.set(-1.20, 4.15, 1.20)
  key.castShadow = true
  key.shadow.mapSize.set(2048, 2048)
  Object.assign(key.shadow.camera, { left: -1.20, right: 1.20, top: 1.20, bottom: -1.20, near: .15, far: 7 })
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.radius = 5
  key.shadow.normalBias = .0006
  key.shadow.bias = -.00012
  const fill = new DirectionalLight('#e3ecff', .29)
  fill.position.set(2.0, 1.8, -1.6)
  // Under the runners the studio key is hidden. Rake a soft inspection
  // light across the recessed nail heads as the viewer looks underneath.
  const undersideFill = new DirectionalLight('#fff4e6', 0)
  undersideFill.position.set(-1.2, -2.1, .85)
  const shadow = new Mesh(new PlaneGeometry(18, 18), new ShadowMaterial({ opacity: .065, color: '#3d4030', depthWrite: false }))
  shadow.rotation.x = -Math.PI / 2
  shadow.position.y = palletBox.min.y - .0015
  shadow.renderOrder = -1
  shadow.receiveShadow = true
  const runners = pallet.children.filter(node => node.name.startsWith('Lower_runner'))
  const contact = contactShadow(palletBox, runners.map(node => new Box3().setFromObject(node)))
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())
  model.traverse(node => {
    if (!(node instanceof Mesh)) return
    node.castShadow = node.receiveShadow = true
    for (const material of Array.isArray(node.material) ? node.material : [node.material]) {
      if (material instanceof MeshStandardMaterial && material.map) material.map.anisotropy = anisotropy
    }
  })
  scene.add(model, shadow, contact, key, fill, undersideFill, new HemisphereLight('#fbf7eb', '#c1b5a4', .26))

  const canvas = renderer.domElement
  canvas.tabIndex = 0
  canvas.setAttribute('aria-label', '围板箱三维模型。方向键旋转，Shift 加方向键平移，加减号缩放，Home 回到当前观察角度。')
  canvas.title = '拖动旋转，Shift 拖动平移，滚轮或双指缩放。'
  host.append(canvas)
  const camera = new OrthographicCamera(-1, 1, 1, -1, .005, 20)
  const controls = new OrbitControls(camera, canvas)
  controls.minPolarAngle = .012
  controls.maxPolarAngle = Math.PI - .025
  controls.rotateSpeed = .70
  controls.zoomToCursor = true
  controls.minZoom = .48
  controls.maxZoom = 6
  let inspection: View = 'whole'
  let stack: Stack = 'double'
  let frame = 0
  function schedule() {
    if (frame) return
    frame = requestAnimationFrame(() => {
      frame = 0
      undersideFill.intensity = 1.1 * MathUtils.smoothstep(-Math.cos(controls.getPolarAngle()), 0, .82)
      renderer.render(scene, camera)
    })
  }

  // Project all eight corners onto the preset camera's axes, independent of viewport shape.
  const projection = new Box3()
  const boundCorner = new Vector3()
  let initialWidth = 1, initialHeight = 1
  function resize() {
    const width = Math.max(1, host.clientWidth), height = Math.max(1, host.clientHeight)
    renderer.setSize(width, height, false)
    const aspect = width / height
    const padding = inspection === 'whole' ? 1.16 : 1.13
    const half = Math.max(initialHeight, initialWidth / aspect) * padding / 2
    camera.left = -half * aspect
    camera.right = half * aspect
    camera.top = half
    camera.bottom = -half
    camera.updateProjectionMatrix()
    schedule()
  }
  function setStack(next: Stack) {
    stack = next
    lower.visible = stack !== 'bare'
    upper.visible = stack === 'double'
    schedule()
  }
  function show(nextStack: Stack, view: View) {
    setStack(nextStack)
    inspection = view
    const { bounds: region, direction } = viewpoints[view]
    region.getCenter(controls.target)
    camera.position.copy(direction).normalize().multiplyScalar(3).add(controls.target)
    camera.zoom = 1
    controls.update()
    camera.updateMatrixWorld(true)
    projection.makeEmpty()
    for (const x of [region.min.x, region.max.x]) {
      for (const y of [region.min.y, region.max.y]) {
        for (const z of [region.min.z, region.max.z]) {
          projection.expandByPoint(boundCorner.set(x, y, z).applyMatrix4(camera.matrixWorldInverse))
        }
      }
    }
    projection.getSize(boundCorner)
    initialWidth = boundCorner.x
    initialHeight = boundCorner.y
    resize()
  }
  function zoom(factor: number) {
    camera.zoom = MathUtils.clamp(camera.zoom * factor, controls.minZoom, controls.maxZoom)
    camera.updateProjectionMatrix()
    schedule()
  }
  const pan = new Vector3()
  const angles = new Spherical()
  canvas.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey) return
    if (event.key === 'Home') {
      event.preventDefault()
      show(stack, inspection)
      return
    }
    if (event.key === '+' || event.key === '=' || event.key === '-') {
      event.preventDefault()
      zoom(event.key === '-' ? 1 / 1.25 : 1.25)
      return
    }
    const x = Number(event.key === 'ArrowRight') - Number(event.key === 'ArrowLeft')
    const y = Number(event.key === 'ArrowUp') - Number(event.key === 'ArrowDown')
    if (!x && !y) return
    event.preventDefault()
    if (event.shiftKey) {
      const step = (camera.top - camera.bottom) * .075 / camera.zoom
      pan.set(x, y, 0).applyQuaternion(camera.quaternion).multiplyScalar(step)
      controls.target.add(pan)
      camera.position.add(pan)
    } else {
      angles.setFromVector3(pan.copy(camera.position).sub(controls.target))
      angles.theta += x * .12
      angles.phi = MathUtils.clamp(angles.phi - y * .10, controls.minPolarAngle, controls.maxPolarAngle)
      camera.position.setFromSpherical(angles).add(controls.target)
    }
    controls.update()
    schedule()
  })
  controls.addEventListener('change', schedule)
  new ResizeObserver(resize).observe(host)
  return { show, setStack, zoom }
}

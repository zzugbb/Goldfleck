import {
  ACESFilmicToneMapping, AnimationMixer, Box3, BufferGeometry, Color, DataTexture, DirectionalLight, HemisphereLight,
  Line, LineBasicMaterial, LineDashedMaterial, LinearFilter, LinearMipmapLinearFilter, LoopOnce, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, OrthographicCamera, PCFShadowMap, PlaneGeometry, PMREMGenerator,
  RepeatWrapping, Scene, SRGBColorSpace, Vector3, WebGLRenderer,
} from 'three'
import type { Object3D } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import d from './dimensions.json'

type Point3 = readonly [number, number, number]
type Frame = { eye: Point3; target: Point3; width: number; height: number }
export type Pose = keyof typeof d.positions
export type View = 'overview' | 'front' | 'platform' | 'hydraulics' | 'bridge' | 'plan'
export type Limit = 'site' | 'short'
export const limits: Record<Limit, number> = { site: d.rearWorkLength, short: d.restrictedWorkLength }

const frames: Record<View, Frame> = {
  overview: { eye: [5.52, 2.47, 5.92], target: [-1.68, .91, .010], width: 6.38, height: 3.38 },
  front: { eye: [-8.90, 2.76, 4.18], target: [-2.63, 1.0, .022], width: 5.92, height: 3.17 },
  platform: { eye: [2.94, 1.62, 2.38], target: [.56, .32, .07], width: 2.48, height: 1.82 },
  hydraulics: { eye: [1.40, -.59, 1.59], target: [.26, .33, .06], width: 2.76, height: 1.69 },
  bridge: { eye: [1.72, 1.62, 1.48], target: [.097, .70, .009], width: 1.94, height: 1.42 },
  plan: { eye: [.18, 8, .00001], target: [.18, 0, 0], width: 4.86, height: 3.24 },
}

export type Metrics = { reach: number; reserve: number; minimumReserve: number; toe: number; joint: number }

function concrete() {
  const size = 128
  const bytes = new Uint8Array(size * size * 4)
  let seed = 4653
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      const stone = seed / 4294967296 - .5
      const veining = Math.sin(x * Math.PI / 32) * Math.sin(y * Math.PI / 64)
      const variation = 9 * stone + 2.2 * veining
      bytes.set([88 + variation, 94 + variation, 96 + variation, 255], 4 * (y * size + x))
    }
  }
  const texture = new DataTexture(bytes, size, size)
  texture.colorSpace = SRGBColorSpace
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.repeat.set(96, 96)
  texture.generateMipmaps = true
  texture.minFilter = LinearMipmapLinearFilter
  texture.magFilter = LinearFilter
  texture.needsUpdate = true
  return new MeshStandardMaterial({ map: texture, roughness: .94 })
}

function tireShadow() {
  const size = 32
  const bytes = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const radius = Math.hypot((x + .5) / size * 2 - 1, (y + .5) / size * 2 - 1)
      const alpha = Math.max(0, 1 - radius ** 2) ** 2
      bytes.set([0, 0, 0, Math.round(110 * alpha)], 4 * (y * size + x))
    }
  }
  const map = new DataTexture(bytes, size, size)
  map.magFilter = map.minFilter = LinearFilter
  map.needsUpdate = true
  return new MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false })
}

function line(color: string, dash?: number) {
  const style = dash
    ? new LineDashedMaterial({ color, toneMapped: false, dashSize: dash, gapSize: dash * .62 })
    : new LineBasicMaterial({ color, toneMapped: false })
  return new Line(new BufferGeometry(), style)
}

function replaceLine(line: Line, points: Point3[]) {
  line.geometry.dispose()
  line.geometry = new BufferGeometry().setFromPoints(points.map(point => new Vector3(...point)))
  line.computeLineDistances()
}

function floorPatch(color: string) {
  const geom = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
  return new Mesh(geom, new MeshBasicMaterial({ color, toneMapped: false, transparent: true, opacity: .25, depthWrite: false }))
}

export async function createScene(host: HTMLElement, label: HTMLElement, url: string, onMetrics: (value: Metrics, settled: boolean) => void) {
  const gltf = await new GLTFLoader().loadAsync(url)
  const rig = gltf.scene

  function node(name: string): Object3D {
    const object = rig.getObjectByName(name)
    if (!object) throw Error(`模型中缺少 ${name}`)
    return object
  }
  const body = node('VAN_BODY')
  const vehicle = [body, node('REAR_DOOR_L'), node('REAR_DOOR_R')]
  const lift = node('TAIL_LIFT_DH_LSP_TYPE_04')
  const sill = node('CARGO_THRESHOLD')
  const bridgeMount = node('SILL_BRIDGE_INSTALLATION')
  const nearEdge = node('DECK_EDGE_TOP')
  const toe = node('DECK_TIP_BOTTOM')
  if (gltf.animations.length !== 1) throw Error('模型缺少完整的尾板动作')
  const mixer = new AnimationMixer(rig)
  const action = mixer.clipAction(gltf.animations[0])
  action.setLoop(LoopOnce, 0)
  action.clampWhenFinished = true
  action.play()

  const renderer = new WebGLRenderer({ antialias: true })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.toneMappingExposure = .97
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFShadowMap
  const canvas = renderer.domElement
  canvas.tabIndex = 0
  canvas.setAttribute('aria-label', '厢式车与液压尾板三维模型，可用方向键旋转')
  host.append(canvas)

  const scene = new Scene()
  scene.background = new Color('#8f9695')
  const camera = new OrthographicCamera(-1, 1, 1, -1, .025, 180)
  const orbit = new OrbitControls(camera, canvas)
  orbit.enableDamping = true
  orbit.enableZoom = false
  orbit.enablePan = false
  orbit.minPolarAngle = .05
  orbit.maxPolarAngle = Math.PI * .489

  const room = new RoomEnvironment()
  const softbox = new Mesh(new PlaneGeometry(10.5, 1.85), new MeshBasicMaterial({ color: new Color(3.6, 3.52, 3.34) }))
  softbox.position.set(-2, 4.15, 3.0)
  softbox.lookAt(-1.5,.82,0)
  room.add(softbox)
  const generator = new PMREMGenerator(renderer)
  scene.environment = generator.fromScene(room, .024).texture
  scene.environmentIntensity = .72
  generator.dispose()
  room.remove(softbox)
  softbox.geometry.dispose()
  softbox.material.dispose()
  room.dispose()
  scene.add(new HemisphereLight('#e6f1f4', '#968575', 1.03))
  const key = new DirectionalLight('#fff4e8', 2.45)
  key.position.set(-3.2, 5.8, 4.3)
  key.target.position.set(-1.4, 0, -.3)
  key.castShadow = true
  key.shadow.mapSize.set(2048, 2048)
  key.shadow.camera.left = -4.8
  key.shadow.camera.right = 4.8
  key.shadow.camera.bottom = -3.6
  key.shadow.camera.top = 4.3
  key.shadow.camera.far = 14
  key.shadow.normalBias = .012
  key.shadow.bias = -.00012
  scene.add(key, key.target)
  const reflection = new DirectionalLight('#d7e4f2', 1.42)
  reflection.position.set(-3.3, 3.3, -4.0)
  const rearFill = new DirectionalLight('#ecefe6', .75)
  rearFill.position.set(4, 1.25, -.7)
  const underlight = new DirectionalLight('#f5ede1', 1.12)
  underlight.position.set(.9,-1.7,2.2)
  underlight.visible = false
  scene.add(reflection, rearFill, underlight)
  rig.traverse(item => {
    if (item instanceof Mesh) {
      item.castShadow = !Array.isArray(item.material) && !item.material.transparent
      item.receiveShadow = true
    }
  })
  scene.add(rig)

  const slab = new Mesh(new PlaneGeometry(120, 120).rotateX(-Math.PI / 2), concrete())
  slab.position.y = -.004
  slab.receiveShadow = true
  scene.add(slab)
  const contactMaterial = tireShadow()
  const contactGeometry = new PlaneGeometry(.36, .33).rotateX(-Math.PI / 2)
  const contactShadows = body.children.filter(child => child.name.startsWith('Commercial_road_wheel')).map(wheel => {
    const contact = new Mesh(contactGeometry, contactMaterial)
    const { x, z } = wheel.getWorldPosition(new Vector3())
    contact.position.set(x, -.003, z)
    scene.add(contact)
    return contact
  })
  const planGround = new Mesh(new PlaneGeometry(20, 20).rotateX(-Math.PI / 2),
    new MeshBasicMaterial({ color: '#333d38', toneMapped: false }))
  planGround.position.y = -.002
  scene.add(planGround)
  const seam = line('#717972')
  replaceLine(seam, [[-9, -.002, -2.42], [8, -.002, -2.42]])
  const seamCross = line('#747a70')
  replaceLine(seamCross, [[-5.37, -.002, -6.0], [-5.37, -.002, 6.0]])
  scene.add(seam, seamCross)

  const rearEdge = line('#d7d8bf', .042)
  const vanStart = line('#bfcec3', .040)
  replaceLine(vanStart, [[0, .012, -1.33], [0, .012, 1.33]])
  const approach = line('#b8cabd', .065)
  const gauge = line('#b9d6bd')
  const gaugeTicks = line('#b9d6bd')
  const footprint = floorPatch('#a5beac')
  const reservePatch = floorPatch('#8dbe99')
  scene.add(rearEdge, vanStart, approach, gauge, gaugeTicks, footprint, reservePatch)
  const head = new Vector3()
  const threshold = new Vector3()
  const lip = new Vector3()
  const bound = new Box3()
  let view: View = 'overview'
  let activeLimit = limits.site
  let zoom = 1
  let currentTime = d.positions.ground
  let activeMetrics: Metrics
  let animation: { from: number; to: number; start: number; duration: number } | undefined
  let pending = false

  function updateDiagram() {
    const { reserve, reach } = activeMetrics
    const blocked = reserve < -1e-5
    const paint = blocked ? '#f09d7e' : '#bfdfb7'
    const y = .023
    const measureZ = 1.205
    const far = activeLimit
    const borderWidth = 1.375
    const start = Math.min(reach,far)
    const stop = Math.max(reach,far)
    const middle = (start + stop) / 2
    rearEdge.material.color.set(blocked ? '#ed997f' : '#dadcc6')
    replaceLine(rearEdge, [[far, y,-borderWidth], [far,y,borderWidth]])
    replaceLine(approach, [[0,.008,-borderWidth], [far,.008,-borderWidth],
      [far,.008,borderWidth], [0,.008,borderWidth]])
    replaceLine(gauge, [[start,y,measureZ], [stop,y,measureZ]])
    replaceLine(gaugeTicks, [[start,y,measureZ-.070], [start,y,measureZ+.070], [start,y,measureZ],
      [stop,y,measureZ], [stop,y,measureZ-.070], [stop,y,measureZ+.070]])
    gauge.material.color.set(paint)
    gaugeTicks.material.color.set(paint)
    footprint.scale.set(Math.max(reach,.0001),1,d.platformWidth)
    footprint.position.set(reach/2,.003,0)
    reservePatch.material.color.set(blocked ? '#d27d5c' : '#8dbe99')
    reservePatch.scale.set(Math.max(stop-start,.0001),1,.55)
    reservePatch.position.set(middle,.005,1.01)
  }

  function poseAt(time: number) {
    action.paused = false
    action.enabled = true
    mixer.setTime(time)
    rig.updateMatrixWorld(true)
  }

  function reachAtPose() {
    sill.getWorldPosition(threshold)
    return Math.max(0, bound.setFromObject(lift, true).max.x - threshold.x)
  }

  // Sample at twice the frame rate of the exported motion. The aisle check
  // also covers the intermediate position while the pivot swings outward.
  let peak = 0
  const endTime = d.positions.ground
  for (let frame = 0; frame <= Math.round(endTime * 60); frame++) {
    poseAt(frame / 60)
    peak = Math.max(peak, reachAtPose())
  }

  function sample(time: number, settled: boolean) {
    currentTime = time
    poseAt(time)
    const reach = reachAtPose()
    nearEdge.getWorldPosition(head)
    toe.getWorldPosition(lip)
    activeMetrics = {
      reach,
      toe: lip.y,
      joint: head.y - threshold.y,
      reserve: activeLimit - reach,
      minimumReserve: activeLimit - peak,
    }
    updateDiagram()
    onMetrics(activeMetrics, settled)
  }

  function frame() {
    if (pending) return
    pending = true
    requestAnimationFrame(now => {
      pending = false
      if (animation) {
        const p = Math.min(1, (now - animation.start) / animation.duration)
        sample(animation.from + p * (animation.to - animation.from), p === 1)
        if (p === 1) animation = undefined
        else frame()
      }
      if (view !== 'plan' && orbit.update()) frame()
      renderer.render(scene, camera)
      if (view === 'plan') {
        const x = threshold.x + (activeMetrics.reach + activeLimit) / 2
        const point = new Vector3(x, .05, 1.30).project(camera)
        label.style.left = `${(point.x + 1) * 50}%`
        label.style.top = `${(1 - point.y) * 50}%`
      }
    })
  }

  function resize() {
    const { clientWidth: width, clientHeight: height } = host
    if (!width || !height) return
    const bounds = frames[view]
    const aspect = width / height
    // Portrait keeps the tail as the focal point while allowing the complete profile to fit.
    const preferredWidth = view === 'overview' && aspect < 1 ? 6.42 : bounds.width
    const size = Math.max(bounds.height, preferredWidth / aspect)
    camera.left = -size * aspect / 2
    camera.right = -camera.left
    camera.top = size / 2
    camera.bottom = -camera.top
    camera.zoom = zoom
    camera.updateProjectionMatrix()
    renderer.setSize(width, height, false)
    frame()
  }

  function setView(next: View) {
    view = next
    zoom = 1
    const plan = view === 'plan'
    const bounds = frames[view]
    orbit.enabled = !plan
    canvas.tabIndex = plan ? -1 : 0
    canvas.style.touchAction = plan ? 'pan-y' : 'none'
    orbit.target.set(...bounds.target)
    camera.position.set(...bounds.eye)
    if (!plan) camera.position.sub(orbit.target).multiplyScalar(2.45).add(orbit.target)
    camera.lookAt(orbit.target)
    orbit.maxPolarAngle = (next === 'hydraulics' ? .81 : .489) * Math.PI
    orbit.update()
    if (plan) {
      camera.position.set(...bounds.eye)
      camera.lookAt(...bounds.target)
    }
    planGround.visible = vanStart.visible = approach.visible =
      gauge.visible = gaugeTicks.visible = footprint.visible = reservePatch.visible = plan
    rearEdge.visible = plan || next === 'overview'
    for (const part of vehicle) part.visible = next !== 'hydraulics'
    bridgeMount.visible = next !== 'hydraulics'
    underlight.visible = next === 'hydraulics'
    scene.background = new Color(underlight.visible ? '#48534e' : '#8f9695')
    slab.visible = seam.visible = seamCross.visible = !plan && !underlight.visible
    for (const contact of contactShadows) contact.visible = slab.visible
    resize()
  }

  function setPose(pose: Pose, animate: boolean) {
    const next = d.positions[pose]
    if (!animate || Math.abs(next-currentTime) < .001) {
      animation = undefined
      sample(next, true)
    } else {
      animation = { from: currentTime, to: next, start: performance.now(), duration: Math.max(240, Math.abs(next-currentTime)*380) }
    }
    frame()
  }

  canvas.addEventListener('keydown', event => {
    if (!orbit.enabled || !['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(event.key)) return
    event.preventDefault()
    const phi = orbit.getPolarAngle() + (event.key === 'ArrowUp' ? -.1 : event.key === 'ArrowDown' ? .1 : 0)
    const theta = orbit.getAzimuthalAngle() + (event.key === 'ArrowLeft' ? -.14 : event.key === 'ArrowRight' ? .14 : 0)
    const offset = camera.position.clone().sub(orbit.target)
    offset.setFromSphericalCoords(offset.length(), phi, theta)
    camera.position.copy(orbit.target).add(offset)
    orbit.update()
    frame()
  })
  orbit.addEventListener('change', frame)
  new ResizeObserver(resize).observe(host)
  setPose('ground', false)
  setView('overview')
  return {
    setView,
    setPose,
    setLimit(limit: Limit) {
      activeLimit = limits[limit]
      sample(currentTime, !animation)
      frame()
    },
    zoom(factor: number) {
      if (view === 'plan') return
      zoom = Math.min(2.58, Math.max(.73, zoom * factor))
      resize()
    },
  }
}

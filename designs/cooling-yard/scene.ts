import {
  ACESFilmicToneMapping,
  AnimationMixer,
  Box3,
  CanvasTexture,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  OrthographicCamera,
  PlaneGeometry,
  PMREMGenerator,
  Scene,
  ShadowMaterial,
  Spherical,
  Vector3,
  WebGLRenderer,
  PCFSoftShadowMap,
} from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import dimensions from '../tail-lift/dimensions.json'
import {
  bay,
  gate,
  pad,
  road,
  stations,
  vanPose,
  level,
  route,
  reverseDistance,
  type Station,
} from './layout.ts'

export const captions = {
  home: '场坪总览',
  plan: '场坪俯视',
  entry: '道口接坡',
  one: '01 号冷凝器',
  two: '02 号干冷器',
  anchor: '地脚固定',
  ports: '机组接口',
  bay: '检修车位',
}
export type View = keyof typeof captions
export type State = { moving: boolean; which: Station; occupied: boolean; d: number }
const v = (x: number, y: number, z: number) => new Vector3(x, y, z)
const byId = (id: string) => document.getElementById(id)!
const path = (id: string, d: string) => byId(id).setAttribute('d', d)
function contactMap() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const ctx = c.getContext('2d')!
  const grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  grad.addColorStop(0, '#15170ed9')
  grad.addColorStop(0.45, '#17191078')
  grad.addColorStop(1, '#22241100')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 128, 128)
  return new CanvasTexture(c)
}

export async function createScene(reset: () => void) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const [{ scene: yard }, { scene: truck, animations }] = await Promise.all([
    loader.loadAsync(new URL('./cooling-yard.glb', import.meta.url).href),
    loader.loadAsync(new URL('../tail-lift/van-with-tail-lift.glb', import.meta.url).href),
  ])
  const mixer = new AnimationMixer(truck)
  mixer.clipAction(animations[0]).play()
  mixer.setTime(0)
  const vehicleBox = new Box3().setFromObject(truck, true)
  const centre = vehicleBox.getCenter(new Vector3())
  const { x: length, z: width } = vehicleBox.getSize(new Vector3())
  const vehicle = { length, width }
  const wheels = truck
    .getObjectByName('VAN_BODY')!
    .children.filter((n) => n.name.startsWith('Commercial_road_wheel'))
  const front = dimensions.wheelbase + dimensions.rearOverhang + centre.x

  const yaw = new Group(),
    chassis = new Group()
  yaw.rotation.y = Math.PI / 2
  yaw.add(chassis)
  chassis.add(truck)
  truck.position.set(-centre.x, -dimensions.tireRadius, 0)
  const stage = byId('stage'),
    renderer = new WebGLRenderer({ alpha: true, antialias: true })
  renderer.setPixelRatio(Math.min(2, Math.max(1.5, devicePixelRatio)))
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFSoftShadowMap
  renderer.shadowMap.autoUpdate = false
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.toneMappingExposure = 0.94
  const canvas = renderer.domElement
  canvas.tabIndex = 0
  canvas.setAttribute('aria-label', '散热场坪。方向键旋转，加减键缩放，Home 归位。')
  byId('scene').append(canvas)
  const scene = new Scene(),
    camera = new OrthographicCamera(-1, 1, 1, -1, 0.02, 120)
  const controls = new OrbitControls(camera, canvas)
  controls.minZoom = 0.55
  controls.maxZoom = 23
  controls.zoomToCursor = true
  const env = new RoomEnvironment(),
    pmrem = new PMREMGenerator(renderer)
  scene.environment = pmrem.fromScene(env, 0.04).texture
  scene.environmentIntensity = 0.79
  scene.environmentRotation.y = 0.62
  env.dispose()
  pmrem.dispose()
  const sun = new DirectionalLight(0xfff1d9, 2.35)
  sun.position.set(-8, 16, -5)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, { top: 17, bottom: -17, left: -17, right: 17, near: 0.1, far: 46 })
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.normalBias = 0.004
  sun.shadow.bias = -0.00018
  const fill = new DirectionalLight(0xddeaff, 0.56)
  fill.position.set(4, 4, 6)
  for (const root of [yard, truck])
    root.traverse((n) => {
      if (n instanceof Mesh) {
        n.castShadow = !n.material.transparent
        n.receiveShadow = true
      }
    })
  const ground = new Mesh(new PlaneGeometry(90, 90), new ShadowMaterial({ opacity: 0.32 }))
  ground.rotation.x = -Math.PI / 2
  ground.position.y = -0.341
  ground.receiveShadow = true
  const sky = new HemisphereLight(0xfffefa, 0xd7cfbb, 0.54)
  for (const light of [sun, fill, sky]) light.layers.enableAll()
  scene.add(ground, yard, yaw, sun, fill, sky)
  const shade = new MeshBasicMaterial({
    map: contactMap(),
    transparent: true,
    depthWrite: false,
    opacity: 0.62,
  })
  function shadow(
    parent: Group | Scene,
    w: number,
    h: number,
    x: number,
    y: number,
    z: number,
    segments = 1,
  ) {
    const patch = new Mesh(new PlaneGeometry(w, h, segments), shade)
    patch.rotation.x = -Math.PI / 2
    patch.position.set(x, y, z)
    parent.add(patch)
    return patch
  }
  // Conform the contact shadow to the apron instead of tilting a flat
  // transparent patch through the ground as each axle passes the crest.
  const tracks = [
    shadow(yaw, length * 1.15, width * 1.35, 0, 0, 0, 64),
    ...wheels.map((n) => shadow(yaw, 0.48, 0.4, n.position.x - centre.x, 0, n.position.z, 8)),
  ]
  function contactShadows(z: number) {
    for (const patch of tracks) {
      const p = patch.geometry.attributes.position
      for (let i = 0; i < p.count; i++) p.setZ(i, level(z - patch.position.x - p.getX(i)) + 0.002)
      p.needsUpdate = true
    }
  }
  const units = ['01', '02'].map((id) => yard.getObjectByName('UNIT_' + id)!)
  const nuts = ['01', '02'].map((id) => yard.getObjectByName('FASTENERS_' + id)!)
  const shadePads = stations.map((z, i) => {
    const patches = new Group()
    scene.add(patches)
    shadow(patches, 3.65, 2.59, pad.x, pad.height + 0.001, z)
    const anchors = yard.getObjectByName('ANCHORS_0' + (i + 1))!
    for (const n of anchors.children) {
      if (!n.name.startsWith('Stud')) continue
      shadow(patches, 0.19, 0.16, pad.x + n.position.x, pad.height + 0.0003, z + n.position.z)
      shadow(
        patches,
        0.044,
        0.044,
        pad.x + n.position.x,
        pad.height + (i ? 0.0051 : 0.0041),
        z + n.position.z,
      )
    }
    return patches
  })
  // Preserve layer 0 for the whole yard. In the low orthographic views,
  // isolate complete objects so neither the pavement nor a clipped strip of
  // paint can pass in front of a port. Feet retain the base and its shadows.
  const unitLayer = (i: number) => 1 + i
  const baseLayer = (i: number) => 3 + i
  units.forEach((unit, i) => {
    unit.traverse((n) => n.layers.enable(unitLayer(i)))
    const foundation = yard.getObjectByName('FOUNDATION_0' + (i + 1))!
    for (const root of [foundation, shadePads[i]]) root.traverse((n) => n.layers.enable(baseLayer(i)))
  })
  const movingBase = new Mesh(
    new PlaneGeometry(pad.width, pad.depth),
    new MeshBasicMaterial({ color: 0x278779, transparent: true, opacity: 0.43, depthWrite: false }),
  )
  movingBase.rotation.x = -Math.PI / 2
  scene.add(movingBase)
  let state: State,
    view: View = 'home',
    manual = false,
    frame = 0,
    W = 0,
    H = 0
  const pins = [...document.querySelectorAll<HTMLButtonElement>('#pins button')]
  const dim = byId('dimension'),
    dot = byId('dot')
  function project(p: Vector3) {
    const q = p.project(camera)
    return [((1 + q.x) * W) / 2, ((1 - q.y) * H) / 2]
  }
  function outline(x: number, z: number, w: number, d: number, h: number) {
    return (
      'M' +
      [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ]
        .map(([a, b]) => project(v(x + (a * w) / 2, h, z + (b * d) / 2)).join(','))
        .join('L') +
      'Z'
    )
  }
  function measure(a: Vector3, b: Vector3, label: string) {
    const [x, y] = project(a),
      [u, t] = project(b),
      l = Math.hypot(u - x, t - y)
    const dx = ((y - t) * 6) / l,
      dy = ((u - x) * 6) / l
    const tick = (x: number, y: number) => 'M' + (x - dx) + ',' + (y - dy) + 'l' + dx * 2 + ',' + dy * 2
    path('gauge', 'M' + x + ',' + y + 'L' + u + ',' + t + tick(x, y) + tick(u, t))
    dim.hidden = false
    dim.textContent = label
    dim.style.left = Math.max(56, Math.min(W - 56, (x + u) / 2)) + 'px'
    dim.style.top = Math.min(H - 18, Math.max(25, (y + t) / 2 + (l < 95 ? 19 : 0))) + 'px'
  }
  function annotate() {
    pins.forEach((b) => (b.hidden = true))
    dim.hidden = true
    dot.hidden = true
    for (const id of ['track', 'frame', 'leaders', 'gauge', 'van']) path(id, '')
    if (manual) return
    if (view === 'entry' || view === 'home' || view === 'plan') {
      if (state.moving && view !== 'entry') {
        const { which, occupied, d } = state
        const { point, limit, touch } = route(which, vehicle, occupied)
        const { x, z } = point(d)
        const h = 0.22
        path(
          'track',
          'M' +
            [v(pad.x, h, stations[which]), v(bay.x, h, stations[which]), v(bay.x, h, road.z)]
              .map((p) => project(p).join(','))
              .join('L'),
        )
        path('frame', outline(x, z, pad.width, pad.depth, h))
        if (occupied) {
          path('van', outline(bay.x, bay.z, width, length, h))
          if (touch && d >= limit) {
            const [u, t] = project(v(touch.x, h, touch.z))
            dot.style.left = u + 'px'
            dot.style.top = t + 'px'
            dot.hidden = false
          }
        }
      }
      if (view !== 'entry' && state.moving) return
      const z = (gate.start + gate.end) / 2
      measure(
        v(gate.x - gate.width / 2, level(z), z),
        v(gate.x + gate.width / 2, level(z), z),
        '道口 ' + gate.width.toFixed(2) + ' m',
      )
      if (view === 'entry') return
      let leaders = ''
      const marks = [
        v(pad.x + 0.53, 1.18, stations[0]),
        v(pad.x + 0.508, 1.27, stations[1]),
        v(bay.x - bay.width / 2, 0.01, bay.z),
      ]
      marks.forEach((mark, i) => {
        const [x, y] = project(mark)
        const top = view === 'plan' && W <= H
        const u = Math.min(
          W - 20,
          Math.max(
            20,
            x + (top ? (i === 2 ? -1 : 1) * Math.min(105, W * 0.21) : i === 2 ? -W * 0.07 : W * 0.044),
          ),
        )
        const t = Math.min(H - 21, Math.max(y + (top ? 0 : (i === 2 ? 0.09 : -0.1) * H), u < 200 ? 77 : 28))
        const b = pins[i]
        b.style.left = u + 'px'
        b.style.top = t + 'px'
        b.hidden = false
        leaders +=
          'M' +
          x +
          ',' +
          y +
          'L' +
          u +
          ',' +
          t +
          'M' +
          (x - 2.5) +
          ',' +
          y +
          'a2.5,2.5 0 1,0 5,0a2.5,2.5 0 1,0 -5,0'
      })
      path('leaders', leaders)
    }
  }
  function draw() {
    if (frame) return
    frame = requestAnimationFrame(() => {
      frame = 0
      renderer.render(scene, camera)
      annotate()
    })
  }
  function fit(next: View) {
    view = next
    const detail = view === 'anchor' || view === 'ports'
    camera.layers.set(detail ? unitLayer(state.which) : 0)
    if (view === 'anchor') camera.layers.enable(baseLayer(state.which))
    controls.maxPolarAngle = Math.PI / 2 + (view === 'ports' && state.which === 0 ? 0.2 : -0.03)
    const aspect = W / H,
      plan = view === 'plan'
    const target = v(0, 0.4, 3.5),
      dir = v(-1.95, 1.85, 1)
    let span = 0
    if (plan) dir.set(W > H ? -0.0001 : 0, 1, W > H ? 0 : 0.0001)
    if (view === 'one' || view === 'two') {
      const i = view === 'one' ? 0 : 1
      target.set(pad.x, 0.62, stations[i])
      dir.set(i === 0 ? 0.72 : -0.78, 0.72, 1)
      span = Math.max(3.65, 5.2 / aspect)
    } else if (view === 'ports') {
      const dry = state.which === 1
      target.set(
        pad.x + (dry ? -1.063 : 1.253),
        pad.height + (dry ? 0.637 : 0.616),
        stations[state.which] + (dry ? -0.584 : 0.414),
      )
      if (dry) dir.set(-0.88, 0.28, -1)
      else dir.set(1, -0.217, 0.62)
      span = dry ? Math.max(0.366, 0.49 / aspect) : Math.max(0.48, 0.51 / aspect)
    } else if (view === 'anchor') {
      const i = state.which
      const bolt = yard
        .getObjectByName('ANCHORS_0' + (i + 1))!
        .children.filter((n) => n.name.startsWith('Stud'))
        .at(-1)!
      target.copy(bolt.getWorldPosition(new Vector3()))
      dir.set(-0.53, 0.29, -1)
      target.y += 0.031
      span = Math.max(0.149, 0.185 / aspect)
    } else if (view === 'entry') {
      target.set(gate.x, 0.08, 7.75)
      dir.set(-0.17, 0.88, 1)
      span = Math.max(6.1, 8.2 / aspect)
    } else if (view === 'bay') {
      target.set(bay.x, 0.5, bay.z)
      dir.set(-1, 1, 0.55)
      span = Math.max(6.8, 7.4 / aspect)
    }
    // Allocate shadow texels to the actual subject, especially at the feet.
    const extent = detail ? Math.max(0.35, span * 1.25) : span ? span * 1.3 : 17
    const focus = span ? target : v(0, 0, 0)
    sun.target.position.copy(focus)
    sun.target.updateMatrixWorld()
    sun.position.copy(focus).add(v(-8, 16, -5))
    Object.assign(sun.shadow.camera, { left: -extent, right: extent, top: extent, bottom: -extent })
    sun.shadow.camera.updateProjectionMatrix()
    sun.shadow.normalBias = detail ? 0.00012 : span ? 0.0012 : 0.004
    sun.shadow.bias = detail ? -0.000004 : span ? -0.00005 : -0.00018
    renderer.shadowMap.needsUpdate = true
    camera.position.copy(target).addScaledVector(dir.normalize(), 45)
    controls.target.copy(target)
    camera.zoom = 1
    controls.update()
    camera.updateMatrixWorld()
    if (!span) {
      // Project the cut edges and the vehicle roof, leaving the toolbar clear.
      const box = new Box3()
      for (const x of [-5.9, 5.9])
        for (const z of [-7.21, 14.25])
          for (const y of [-0.34, 1.96]) box.expandByPoint(v(x, y, z).applyMatrix4(camera.matrixWorldInverse))
      const size = box.getSize(new Vector3())
      span = Math.max((size.x / aspect) * 1.05, size.y / (1 - Math.min(0.27, (plan && W <= H ? 88 : 64) / H)))
      const lift = plan && W > H ? 0 : span * (plan ? 0.057 : W < 600 ? 0.047 : 0.015)
      camera.translateY(lift)
      controls.target.add(v(0, lift, 0).applyQuaternion(camera.quaternion))
    }
    Object.assign(camera, {
      top: span / 2,
      bottom: -span / 2,
      left: (-span * aspect) / 2,
      right: (span * aspect) / 2,
    })
    camera.updateProjectionMatrix()
    manual = false
    draw()
  }
  function update(s: State) {
    state = { ...s }
    yaw.visible = !s.moving || s.occupied
    const travel = s.moving ? reverseDistance : s.d
    const pose = vanPose(travel, front, dimensions.wheelbase, dimensions.tireRadius)
    yaw.position.set(bay.x, 0, pose.z)
    chassis.position.y = pose.y
    chassis.rotation.z = pose.pitch
    for (const wheel of wheels) wheel.rotation.z = pose.roll
    if (yaw.visible) contactShadows(pose.z)
    const r = route(s.which, vehicle, s.occupied)
    const p = r.point(s.d)
    movingBase.visible = s.moving && s.d > 0
    movingBase.position.set(p.x, 0.22, p.z)
    const hit = s.moving && s.occupied && s.d >= r.limit
    stage.classList.toggle('hit', hit)
    movingBase.material.color.setHex(hit ? 0xb54820 : 0x278779)
    units.forEach((u, i) => {
      const moving = movingBase.visible && s.which === i
      u.position.set(moving ? p.x - pad.x : 0, moving ? 0.22 : pad.height, moving ? p.z - stations[i] : 0)
      nuts[i].visible = !moving
      shadePads[i].visible = !moving
    })
    renderer.shadowMap.needsUpdate = true
    draw()
  }
  function zoom(k: number) {
    manual = true
    camera.zoom = Math.min(controls.maxZoom, Math.max(controls.minZoom, camera.zoom * k))
    camera.updateProjectionMatrix()
    draw()
  }
  canvas.onkeydown = (e) => {
    if (e.key === 'Home') reset()
    else if (e.key === '+' || e.key === '=') zoom(1.35)
    else if (e.key === '-') zoom(1 / 1.35)
    else if (e.key.startsWith('Arrow')) {
      const orbit = new Spherical().setFromVector3(camera.position.clone().sub(controls.target))
      const d = e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? 0.13 : -0.13
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') orbit.theta += d
      else orbit.phi += d
      camera.position.setFromSpherical(orbit.makeSafe()).add(controls.target)
      controls.update()
    } else return
    e.preventDefault()
  }
  controls.addEventListener('change', () => {
    manual = true
    draw()
  })
  function resize() {
    W = stage.clientWidth
    H = stage.clientHeight
    renderer.setSize(W, H, false)
    fit(view)
  }
  resize()
  new ResizeObserver(resize).observe(stage)
  return { fit, update, zoom, vehicle }
}

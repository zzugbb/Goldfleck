import {
  ACESFilmicToneMapping,
  DirectionalLight,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  OrthographicCamera,
  PlaneGeometry,
  PMREMGenerator,
  Raycaster,
  Scene,
  ShadowMaterial,
  Vector2,
  Vector3,
  WebGLRenderer,
  PCFSoftShadowMap,
  type Object3D,
} from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { v, pose, readings, socket, dock, gland, cableRadius, bay } from './layout'
import { parking } from './parking'
import { cableGeometry } from './cable'

const url = new URL('./ev-charger.glb', import.meta.url)
export const titles = {
  home: '收枪待机',
  rear: '桩体背面',
  display: '状态面板',
  plug: '充电枪与挂座',
  face: 'Type 2 七孔端面',
  holder: '空枪座',
  coil: '枪线与挂架',
  gland: '出线接头',
  bracket: '背部支座',
  base: '锚固底座',
  service: '立柱检修盖',
  bay: '接车充电',
  edge: '枪线最外侧',
  plan: '车位俯视',
  port: '车尾充电口',
}
export type View = keyof typeof titles
export const charging = (view: View) => ['bay', 'edge', 'plan', 'port'].includes(view)
export async function mount(pick: (key: View) => void) {
  const host = document.getElementById('scene')!,
    marks = document.getElementById('marks')!
  const { scene: model } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url.href)
  model.scale.setScalar(1000)
  const part = (name: string) => model.getObjectByName(name)!
  const root = part('EV_CHARGER'),
    plug = part('PLUG')
  const { lot, car, inlet } = parking()
  const scene = new Scene()
  const renderer = new WebGLRenderer({ alpha: true, antialias: true })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.02
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFSoftShadowMap
  renderer.shadowMap.autoUpdate = false
  const room = new RoomEnvironment(),
    pmrem = new PMREMGenerator(renderer)
  scene.environment = pmrem.fromScene(room, 0.04).texture
  scene.environmentIntensity = 0.85
  scene.environmentRotation.y = -0.67
  room.dispose()
  pmrem.dispose()
  const key = new DirectionalLight('#fff3dc', 2.25)
  key.position.set(-3300, 6200, 4100)
  key.castShadow = true
  key.shadow.mapSize.set(2048, 2048)
  key.shadow.normalBias = 0.45
  key.shadow.bias = -0.00008
  const rim = new DirectionalLight('#daeaff', 1.55)
  rim.position.set(3800, 2500, -2100)
  const ground = new Mesh(
    new PlaneGeometry(30000, 30000),
    new ShadowMaterial({ opacity: 0.22, color: 0x263730 }),
  )
  ground.rotation.x = -Math.PI / 2
  ground.position.y = -0.2
  ground.receiveShadow = true
  let reading = readings(0)
  const cable = new Mesh(
    cableGeometry(reading.points, 'connected'),
    new MeshStandardMaterial({ color: '#1d262a', metalness: 0.02, roughness: 0.48 }),
  )
  scene.add(model, lot, cable, key, key.target, rim, new HemisphereLight('#fffdf5', '#bfcaca', 0.92))
  let lamp: MeshStandardMaterial
  scene.traverse((o) => {
    if (!(o instanceof Mesh)) return
    o.castShadow = o.receiveShadow = true
    if (o.material.name === 'Pilot light') lamp = o.material
  })
  scene.add(ground)
  const camera = new OrthographicCamera(-1, 1, 1, -1, 1, 30000)
  const canvas = renderer.domElement
  canvas.tabIndex = 0
  canvas.setAttribute('aria-label', '充电桩模型，方向键旋转，加减号缩放，Home 归位')
  host.append(canvas)
  const orbit = new OrbitControls(camera, canvas)
  orbit.rotateSpeed = 0.6
  orbit.zoomToCursor = true
  orbit.minZoom = 0.55
  orbit.maxZoom = 10
  let view: View = 'home',
    w = 0,
    h = 0,
    frame = 0,
    manual = false
  function labels() {
    marks.replaceChildren()
    if (manual) return
    function pin(pos: Vector3, sign: number, id: View | null, label: string) {
      const pt = pos.clone().project(camera)
      const x = ((pt.x + 1) * w) / 2,
        y = ((1 - pt.y) * h) / 2
      // On short landscape screens keep the top callout clear of the view switch.
      const dist = Math.min(w < 550 || (h < 380 && w < 700) ? 89 : 130, sign > 0 ? w - x - 42 : x - 42)
      if (y < 50 || y > h - (id ? 18 : 44) || x < 10 || x > w - 10 || (id && dist < 36)) return
      const dot = document.createElement('div')
      dot.className =
        'pin ' +
        (sign < 0 ? 'left' : 'right') +
        (!id ? ' read' : '') +
        (!id && reading.margin < 0 ? ' alert' : '')
      dot.style.left = x + 'px'
      dot.style.top = y + 'px'
      const tag = document.createElement(id ? 'button' : 'span')
      tag.textContent = label
      if (id) {
        tag.onclick = () => pick(id)
        tag.dataset.pin = id
      }
      dot.append(tag)
      marks.append(dot)
      const dx = id ? dist * sign : Math.max(55 - x, Math.min(w - x - 55, 0))
      dot.style.setProperty('--dx', dx + 'px')
      dot.style.setProperty('--line', Math.max(0, dist - tag.offsetWidth / 2 - 6) + 'px')
    }
    if (view === 'home') {
      pin(v(-92, 1487, 252), -1, 'display', '01 面板')
      pin(v(102, 1232, 403), 1, 'plug', '02 枪头')
      pin(v(-140, 762, 225), -1, 'coil', '03 盘线')
      pin(v(115, 30, 91), 1, 'base', '05 底座')
    }
    if (view === 'rear') pin(v(0, 510, -63), 1, 'service', '04 检修盖')
    if (view === 'edge') {
      // Compare the jacket and the pavement in the same orthographic projection.
      const origin = reading.edge
        .clone()
        .setX(reading.edge.x - cableRadius)
        .project(camera)
      const end = reading.edge.clone().setX(bay.left).project(camera)
      const left = ((1 + origin.x) * w) / 2,
        right = ((1 + end.x) * w) / 2
      const y = ((1 - origin.y) * h) / 2
      const color = reading.margin < 0 ? '#96481d' : '#1b5958'
      const label = Math.round(Math.abs(reading.margin)) + ' mm'
      marks.innerHTML = `<svg width="100%" height="100%" aria-hidden="true">
 <path d="M${left} ${y - 10}v20 M${right} ${y - 10}v20 M${left} ${y}H${right}" fill="none" stroke="white" stroke-width="5"/>
 <path d="M${left} ${y - 10}v20 M${right} ${y - 10}v20 M${left} ${y}H${right}" fill="none" stroke="${color}" stroke-width="2"/>
 <rect x="${(left + right) / 2 - 53}" y="${y + 17}" width="106" height="29" fill="${color}" rx="2"/>
 <text x="${(left + right) / 2}" y="${y + 36}" text-anchor="middle" fill="white" font-size="13">${reading.margin < 0 ? '越线' : '余'} ${label}</text></svg>`
    }
    if (view === 'plan' || view === 'bay') {
      pin(
        reading.edge,
        1,
        null,
        (reading.margin < 0 ? '越线 ' : '余 ') + Math.round(Math.abs(reading.margin)) + ' mm',
      )
    }
  }
  function draw() {
    if (frame) return
    frame = requestAnimationFrame(() => {
      frame = 0
      renderer.render(scene, camera)
      labels()
    })
  }
  function fit() {
    w = host.clientWidth
    h = host.clientHeight
    renderer.setSize(w, h, false)
    const portrait = w / h < 1.16,
      topView = portrait ? v(0, 1, 0.00001) : v(-0.00001, 1, 0)
    const cameras: Record<View, [Vector3, Vector3, number, number]> = {
      home: [v(0, 812, 105), v(0.71, 0.38, 1), 920, 1940],
      rear: [v(0, 815, 68), v(-0.62, 0.32, -1), 890, 1960],
      display: [v(0, 1486, 228), v(0.25, 0.09, 1), 398, 377],
      plug: [v(87, 1242, 337), v(1, 0.26, 0.56), 382, 348],
      face: [v(0, -36, 104), v(0.6, 0.15, -1), 266, 184],
      holder: [dock, v(0.46, 0.21, 1), 211, 161],
      coil: [v(0, 743, 198), v(-0.54, 0.34, 1), 660, 1005],
      gland: [gland.clone().setY(1076), v(-1, -0.45, 0.66), 268, 223],
      bracket: [v(0, 1380, 60), v(-0.72, 0.24, -1), 660, 744],
      service: [v(0, 440, -48), v(0.56, 0.18, -1), 440, 699],
      base: [v(0, 70, 0), v(0.69, 0.83, 1), 530, 415],
      bay: [v(600, 540, 2580), v(-1, 0.92, 0.47), 7850, 5660],
      plan: [v(600, 0, 2580), topView, portrait ? 4530 : 6790, portrait ? 6870 : 4400],
      port: [socket(offset), v(-0.91, 0.32, -0.78), 650, 498],
      edge: [reading.edge.clone().setY(180), v(0, 1, 0.00001), 720, 890],
    }
    const [target, dir, width, height] = cameras[view]
    const top = (Math.max(height, (width * h) / w) / 2) * (w < 540 ? 1.09 : 1)
    const bias = w < 540 ? top * 0.11 : 0
    Object.assign(camera, {
      left: (-top * w) / h,
      right: (top * w) / h,
      top: top + bias,
      bottom: -top + bias,
      zoom: 1,
    })
    camera.updateProjectionMatrix()
    orbit.target.copy(target)
    camera.position.copy(dir).normalize().multiplyScalar(11500).add(target)
    orbit.update()
    manual = false
    draw()
  }
  let offset = 0
  function show(next: View, delta: number) {
    const follow = manual && next === view && delta !== offset
    const oldOffset = offset
    const oldEdge = reading.edge
    view = next
    const active = charging(view)
    const isolated = view === 'face'
    // The parking slab obscures the entire scene below ground level.
    orbit.maxPolarAngle = active ? Math.PI / 2 : Math.PI
    if (delta !== offset) {
      offset = delta
      reading = readings(delta)
      cable.geometry.dispose()
      cable.geometry = cableGeometry(reading.points, 'connected')
    }
    const state = pose(active ? offset : null)
    for (const child of root.children) child.visible = !isolated
    part('CABLE').visible = !active && !isolated && view !== 'holder'
    plug.visible = view !== 'holder'
    plug.position.copy(isolated ? v(0, 0, 0) : state.root).multiplyScalar(0.001)
    plug.rotation.y = state.yaw
    lamp.color.set(active ? '#43baff' : '#68edc5')
    lamp.emissive.copy(lamp.color)
    car.position.x = 1000 + offset
    cable.visible = lot.visible = active
    ground.visible = !isolated
    ground.position.y = active ? -146 : -0.2
    const span = active ? 4700 : 1400
    key.target.position.set(0, active ? 400 : 820, active ? 2450 : 80)
    Object.assign(key.shadow.camera, {
      left: -span,
      right: span,
      bottom: -span,
      top: span,
      near: 10,
      far: 15000,
    })
    key.shadow.camera.updateProjectionMatrix()
    renderer.shadowMap.needsUpdate = true
    if (follow) {
      const shift =
        view === 'port'
          ? v(offset - oldOffset, 0, 0)
          : view === 'edge'
            ? reading.edge.clone().sub(oldEdge).setY(0)
            : v(0, 0, 0)
      camera.position.add(shift)
      orbit.target.add(shift)
      orbit.update()
      draw()
    } else fit()
    return reading
  }
  function zoom(step: number) {
    manual = true
    camera.zoom = Math.min(10, Math.max(0.55, camera.zoom * step))
    camera.updateProjectionMatrix()
    draw()
  }
  orbit.addEventListener('change', () => {
    manual = true
    draw()
  })
  canvas.onkeydown = (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return
    if (e.key === 'Home') fit()
    else if (['=', '+', '-'].includes(e.key)) zoom(e.key === '-' ? 0.8 : 1.25)
    else if (e.key.startsWith('Arrow')) {
      const az =
        orbit.getAzimuthalAngle() + 0.13 * (Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft'))
      const polar =
        orbit.getPolarAngle() + 0.13 * (Number(e.key === 'ArrowDown') - Number(e.key === 'ArrowUp'))
      camera.position
        .setFromSphericalCoords(11500, Math.min(Math.PI - 0.001, Math.max(0.001, polar)), az)
        .add(orbit.target)
      orbit.update()
    } else return
    e.preventDefault()
  }
  let tap: Vector2 | undefined
  canvas.addEventListener('pointerdown', (e) => {
    tap = e.isPrimary ? new Vector2(e.clientX, e.clientY) : undefined
  })
  canvas.addEventListener('pointermove', (e) => {
    if (tap && Math.hypot(tap.x - e.clientX, tap.y - e.clientY) > 6) tap = undefined
  })
  canvas.addEventListener('pointercancel', () => {
    tap = undefined
  })
  canvas.addEventListener('pointerup', (e) => {
    if (!tap || e.button !== 0 || Math.hypot(tap.x - e.clientX, tap.y - e.clientY) > 6) return
    tap = undefined
    const r = canvas.getBoundingClientRect(),
      ray = new Raycaster()
    ray.setFromCamera(
      new Vector2(((e.clientX - r.left) * 2) / w - 1, 1 - ((e.clientY - r.top) * 2) / h),
      camera,
    )
    const hit = ray.intersectObjects(
      [...root.children.filter((o) => o.visible), ...(lot.visible ? [lot, cable] : [])],
      true,
    )[0]
    if (!hit) return
    let node: Object3D = hit.object
    if (charging(view)) {
      if (node === cable && view !== 'edge') pick('edge')
      else if (view !== 'port' && (plug.getObjectById(node.id) || inlet.getObjectById(node.id))) pick('port')
      return
    }
    if (view === 'face') return
    while (node.parent && node.parent !== root) node = node.parent
    const views: Record<string, View> = {
      PLUG: 'plug',
      HOLSTER: 'holder',
      POST: hit.point.y > 1070 ? 'bracket' : 'rear',
      BASE: 'base',
      SERVICE: 'service',
      DISPLAY: 'display',
      SADDLE: 'coil',
      GLAND: 'gland',
      CABLE: 'coil',
      BODY: camera.position.z < orbit.target.z ? 'bracket' : 'home',
    }
    const next = views[node.name]
    if (next && next !== view) pick(next)
  })
  new ResizeObserver(fit).observe(host)
  return { show, reset: fit, zoom }
}

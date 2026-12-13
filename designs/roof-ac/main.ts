import {
  ACESFilmicToneMapping,
  Plane,
  DirectionalLight,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  OrthographicCamera,
  PCFSoftShadowMap,
  PlaneGeometry,
  PMREMGenerator,
  Raycaster,
  Scene,
  ShadowMaterial,
  Spherical,
  Vector2,
  Vector3,
  WebGLRenderer,
  type Object3D,
} from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { measurementY, limits, spacing, reach, mount, portZ } from './layout.ts'
import { roof, contact } from './roof.ts'

const el = (id: string) => document.getElementById(id)!
const slider = el('spacing') as HTMLInputElement
slider.min = String(limits.min)
slider.max = String(limits.max)
slider.value = String(limits.initial)
const host = el('scene'),
  detail = el('detail'),
  copper = el('copper'),
  small = matchMedia('(max-width:860px)')
const buttons = (selector: string) => document.querySelectorAll<HTMLButtonElement>(selector)
const views = {
  home: ['屋面全景', [180, 393, 0], [0.46, 0.37, 1], 4.45, 2.26],
  plan: ['俯视间距', [180, 0, 0], [0, 1, 0.001], 4.28, 2.31],
  gap: ['管线避让', [100, 310, 30], [0, 0.12, 1], 1.65, 0.96],
  fan: ['前出风面', [-60, 560, 0], [0.19, 0.09, 1], 1.27, 0.91],
  rotor: ['轴流扇叶', [-97, 565, 62], [0.35, 0.22, 1], 0.83, 0.64],
  coil: ['背部翅片', [0, 560, -75], [-0.57, 0.24, -1], 1.32, 1.06],
  inlet: ['侧面进风', [-384, 574, 0], [-1, 0.16, 0.38], 0.79, 0.88],
  valve: ['冷媒接管', [492, 346, 29], [0.75, 0.39, 1], 0.774, 0.456],
  copper: ['铜管走向', [593, 198, 28], [0.21, 0.22, 1], 0.59, 0.51],
  joint: ['截止阀', [441, 334, 28], [0.53, 0.22, 1], 0.247, 0.212],
  boot: ['穿屋面', [672, 132, 30], [0.56, 0.47, 1], 0.814, 0.52],
  power: ['接线盒', [418, 624, 48], [1, 0.12, 0.37], 0.56, 0.49],
  foot: ['减振支架', [0, 109, 0], [0.62, 0.31, 1], 1.12, 0.72],
  pad: ['底脚拆分', [250, 233, 158], [0.54, 0.59, 1], 0.215, 0.181],
  pan: ['机身底面', [30, 211, 0], [0, -1, 0.065], 1.04, 0.56],
  drain: ['底盘排水孔', [0, 210, -98.5], [0.35, -1, -0.45], 0.243, 0.184],
} as const
type View = keyof typeof views
const pairs: Partial<Record<View, View>> = {
  fan: 'rotor',
  coil: 'inlet',
  valve: 'joint',
  boot: 'power',
  foot: 'pad',
  pan: 'drain',
}
function parent(key: View) {
  if (key === 'copper') return 'valve'
  return (Object.keys(pairs) as View[]).find((k) => pairs[k] === key)
}
const mm = (d: number) => d + ' mm'
const at = (x: number, y: number, z: number) => new Vector3(x, y, z).multiplyScalar(0.001)
const pressed = (b: HTMLElement, on: boolean) => b.setAttribute('aria-pressed', String(on))

async function start() {
  const scene = new Scene()
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const pair = (await loader.loadAsync(new URL('./roof-ac.glb', import.meta.url).href)).scene
  const groups = ['AC_01', 'AC_02'].map((name) => pair.getObjectByName(name)!)
  const lot = roof()
  scene.add(pair, lot)
  scene.traverse((n) => {
    if (!(n instanceof Mesh)) return
    n.castShadow = n.receiveShadow = true
    if (n.material.map) n.material.map.anisotropy = 8
  })
  const renderer = new WebGLRenderer({ alpha: true, antialias: true })
  renderer.setPixelRatio(Math.min(2, devicePixelRatio))
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.01
  renderer.shadowMap.enabled = true
  renderer.shadowMap.autoUpdate = false
  renderer.shadowMap.type = PCFSoftShadowMap
  const pmrem = new PMREMGenerator(renderer),
    room = new RoomEnvironment()
  scene.environment = pmrem.fromScene(room, 0.04).texture
  scene.environmentIntensity = 0.68
  scene.environmentRotation.y = -0.68
  room.dispose()
  pmrem.dispose()
  const sun = new DirectionalLight(0xffefd9, 2.55)
  sun.position.set(-3, 5, 3.7)
  sun.castShadow = true
  Object.assign(sun.shadow.camera, { left: -2.4, right: 2.4, top: 2.4, bottom: -2.4, near: 0.05, far: 12 })
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.bias = -0.00008
  sun.shadow.normalBias = 0.001
  scene.add(sun, new HemisphereLight(0xe8f6ff, 0xffe9d1, 0.81))
  const ground = new Mesh(new PlaneGeometry(10, 10), new ShadowMaterial({ opacity: 0.18 }))
  ground.rotation.x = -Math.PI / 2
  ground.position.y = -0.122
  ground.receiveShadow = true
  scene.add(ground)
  // Show the actual second unit as a ghost. Clip a coloured copy of the
  // insulation to the neighbouring case, not a bounding box around the bend.
  const ghost = groups[1].clone()
  ghost.traverse((n) => {
    if (!(n instanceof Mesh)) return
    n.material = new MeshBasicMaterial({
      color: 0x3d5868,
      transparent: true,
      opacity: n.material.name === 'Enamel wire' ? 0.19 : 0.092,
      depthWrite: false,
    })
    n.castShadow = n.receiveShadow = false
  })
  const boundary = new Plane(new Vector3(1, 0, 0))
  const floor = new Plane(new Vector3(0, 1, 0), -(mount.height + 10) / 1000)
  const highlight = new MeshBasicMaterial({
    color: 0xf24e19,
    clippingPlanes: [boundary, floor],
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
  })
  const tube = groups[0]
    .getObjectByName('LIQUID')!
    .children.find((n) => n instanceof Mesh && n.material.name === 'Lagging') as Mesh
  const hit = new Mesh(tube.geometry, highlight)
  scene.add(ghost, hit)
  const shadows = groups.map(() => contact())
  lot.add(...shadows)
  renderer.localClippingEnabled = true
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.005, 24)
  const canvas = renderer.domElement
  canvas.tabIndex = 0
  canvas.setAttribute('aria-label', '屋面空调，方向键旋转，加减键缩放，Home 归位')
  host.append(canvas)
  const orbit = new OrbitControls(camera, canvas)
  orbit.minZoom = 0.45
  orbit.maxZoom = 10
  orbit.screenSpacePanning = true
  let view: View = 'home',
    unit = 0,
    w = 1,
    h = 1,
    frame = 0
  function draw() {
    if (frame) return
    frame = requestAnimationFrame(() => {
      frame = 0
      renderer.render(scene, camera)
      gauge()
    })
  }
  function project(p: Vector3) {
    const q = p.project(camera)
    return new Vector2(((1 + q.x) * w) / 2, ((1 - q.y) * h) / 2)
  }
  function gauge() {
    const gap = slider.valueAsNumber
    const { free } = spacing(gap)
    const a = project(at(reach - gap / 2, measurementY, portZ)),
      b = project(at(gap / 2, measurementY, portZ))
    const plan = view === 'plan'
    const d = camera.position.clone().sub(orbit.target).normalize()
    const show =
      (plan ? d.y > 0.9 : view === 'gap' && d.z > 0.75) &&
      // Looking straight down makes d.x nearly zero at every azimuth.
      // Keep the horizontal ruler only while world X still points right.
      camera.matrixWorld.elements[0] > 0.94 &&
      [a, b].every((p) => p.x > 8 && p.x < w - 8 && p.y > 60 && p.y < h - 8)
    const overlay = el('overlay'),
      value = el('value')
    overlay.toggleAttribute('hidden', !show)
    value.hidden = !show
    if (!show) return
    // Switch sides before the dimension text would cover an endpoint.
    const top = Math.min(a.y, b.y)
    const bottom = Math.max(a.y, b.y)
    const below = plan ? h - bottom >= 55 : top < 110
    const offset = plan ? Math.max(66, w * 0.132) : h * 0.185
    const y = below ? Math.min(h - 38, bottom + offset) : Math.max(100, top - offset)
    const path =
      [a, b].map((p) => 'M' + p.x + ' ' + p.y + 'V' + y + 'v-5v10').join('') + 'M' + a.x + ' ' + y + 'H' + b.x
    for (const name of ['ink', 'rule']) el(name).setAttribute('d', path)
    for (const [id, point] of [['pipe-edge', a], ['rib', b]] as const) {
      el(id).setAttribute('cx', String(point.x))
      el(id).setAttribute('cy', String(point.y))
    }
    value.textContent = free < 0 ? '重叠 ' + mm(-free) : free === 0 ? '相切' : '余 ' + mm(free)
    value.style.left = Math.max(68, Math.min(w - 68, (a.x + b.x) / 2)) + 'px'
    value.style.top = y + (below ? 19 : -19) + 'px'
  }
  function fit() {
    w = host.clientWidth
    h = host.clientHeight
    if (!w || !h) return
    const [, , , width, height] = views[view]
    const scale = Math.max(width / w, height / (h - 88))
    const lift = w < 480 ? 0 : 14 * scale
    Object.assign(camera, {
      left: (-w * scale) / 2,
      right: (w * scale) / 2,
      top: (h * scale) / 2 + lift,
      bottom: (-h * scale) / 2 + lift,
    })
    camera.updateProjectionMatrix()
    renderer.setSize(w, h)
    draw()
  }
  function layout() {
    const gap = slider.valueAsNumber
    const { left, right, free, baseFree, margin } = spacing(gap)
    groups[0].position.x = left / 1000
    groups[1].position.x = right / 1000
    ghost.position.copy(groups[1].position)
    shadows.forEach((shadow, i) => {
      shadow.position.x = groups[i].position.x
      shadow.visible = groups[i].visible
    })
    hit.visible = view === 'gap' && free < 0
    boundary.constant = -gap / 2000
    hit.position.copy(groups[0].position)
    el('profile').dataset.state = free < 0 ? 'hit' : margin < 0 ? 'tight' : 'clear'
    document.querySelector('output')!.textContent = mm(gap)
    slider.setAttribute('aria-valuetext', mm(gap))
    el('label').textContent = free < 0 ? '液管保温层重叠' : '液管保温层外余量'
    el('base-free').textContent = mm(baseFree)
    el('free').textContent = mm(Math.abs(free))
    el('verdict').textContent =
      free < 0
        ? '再拉开 ' + mm(-free) + ' 至相切，距目标差 ' + mm(-margin)
        : free === 0
          ? '保温层与进风肋相切，距目标差 ' + mm(-margin)
          : margin < 0
            ? '已避开邻机，距检修目标还差 ' + mm(-margin)
            : margin === 0
              ? '刚好达到 ' + mm(limits.service) + ' 样板目标'
              : '达到 ' + mm(limits.service) + ' 样板目标，多出 ' + mm(margin)
    // The plan has a scale of 0.12 SVG units/mm.
    const x = 136 - gap * 0.06
    el('left').setAttribute('x', String(x - 96))
    el('right').setAttribute('x', String(x + gap * 0.12))
    for (const id of ['left', 'right']) el(id).setAttribute('y', '24')
    const start = x + reach * 0.12,
      end = x + gap * 0.12
    el('tick').setAttribute('d', 'M' + start + ' 44.5V6v5H' + end + 'V6v16')
    for (const b of buttons('[data-gap]')) pressed(b, Number(b.dataset.gap) === gap)
    renderer.shadowMap.needsUpdate = true
    draw()
  }
  function show(next: View) {
    view = next
    const [name, center, dir] = views[view]
    const main = parent(view),
      alternate = main ?? pairs[view],
      focus = !!alternate
    const target = at(center[0], center[1], center[2])
    if (focus) target.x += groups[unit].position.x
    const underside = next === 'pan' || next === 'drain'
    const bare = next === 'copper'
    const plumbing = next === 'valve' || main === 'valve'
    for (const [index, g] of groups.entries()) {
      g.visible = focus ? index === unit : next !== 'gap' || index === 0
      // Explode the washer and nut above the foot along the same bolt axis.
      const split = next === 'pad'
      for (const part of g.children) {
        if (part.name.startsWith('OUTDOOR')) {
          part.position.y = mount.height / 1000 + (split ? 0.048 : 0)
          for (const panel of part.children) panel.visible = !split || panel.name.startsWith('FEET')
        } else if (part.name.startsWith('STAND')) {
          part.visible = !underside
          for (const child of part.children)
            if (child.name.startsWith('RETAINERS')) child.position.y = split ? 0.08 : 0
        } else part.visible = !split && !underside
      }
      g.traverse((n) => {
        if (/^(HOOD|CONDUIT|FLASHING_POWER)/.test(n.name)) n.visible = !plumbing
        if (/^(LIQUID|GAS)/.test(n.name)) {
          for (const segment of n.children)
            if (segment instanceof Mesh) segment.visible = !bare || /^(Copper|Brass)$/.test(segment.material.name)
        }
        if (n.name.startsWith('GUARD')) n.visible = next !== 'rotor'
      })
    }
    ghost.visible = next === 'gap'
    for (const part of lot.children) if (part.name === 'Parapet') part.visible = !focus
    ground.visible = lot.visible = !focus || ['boot', 'copper', 'foot', 'coil', 'inlet', 'fan', 'power'].includes(next)
    el('choose').hidden = !focus
    detail.hidden = !alternate || bare
    copper.hidden = !plumbing
    copper.textContent = bare ? '恢复保温' : '看铜管'
    if (alternate) detail.textContent = (main ? '返回' : '查看') + views[alternate][0]
    el('caption').textContent = focus ? '0' + (unit + 1) + ' · ' + name : name
    for (const b of buttons('[data-view]')) pressed(b, b.dataset.view === (main ?? next))
    for (const b of buttons('[data-unit]')) pressed(b, Number(b.dataset.unit) === unit)
    orbit.maxPolarAngle = lot.visible ? Math.PI / 2 : Math.PI - 0.01
    camera.position
      .copy(new Vector3(...dir))
      .normalize()
      .multiplyScalar(8)
      .add(target)
    orbit.target.copy(target)
    camera.zoom = 1
    orbit.update()
    layout()
    fit()
  }
  function zoom(k: number) {
    camera.zoom = Math.min(orbit.maxZoom, Math.max(orbit.minZoom, camera.zoom * k))
    camera.updateProjectionMatrix()
    draw()
  }
  let last: HTMLElement = slider
  function locate(b: HTMLElement) {
    if (!small.matches) return
    last = b
    el('back').hidden = false
    el('caption').focus({ preventScroll: true })
    host.scrollIntoView({ block: 'center' })
  }
  for (const b of buttons('[data-view]'))
    b.onclick = () => {
      show(b.dataset.view as View)
      if (b.closest('aside')) locate(b)
    }
  for (const b of buttons('[data-unit]'))
    b.onclick = () => {
      unit = Number(b.dataset.unit)
      show(view)
    }
  for (const b of buttons('[data-gap]'))
    b.onclick = () => {
      slider.value = b.dataset.gap!
      show('gap')
      locate(b)
    }
  slider.oninput = () => {
    if (view === 'plan' || view === 'gap') layout()
    else show('gap')
  }
  slider.onchange = () => locate(slider)
  copper.onclick = () => show(view === 'copper' ? 'valve' : 'copper')
  detail.onclick = () => show(parent(view) ?? pairs[view]!)
  el('back').onclick = () => {
    last.focus({ preventScroll: true })
    last.scrollIntoView({ block: 'center' })
    el('back').hidden = true
  }
  small.addEventListener('change', () => (el('back').hidden = true))
  el('reset').onclick = () => show(view)
  el('minus').onclick = () => zoom(0.8)
  el('plus').onclick = () => zoom(1.25)
  canvas.onkeydown = (e) => {
    if (e.key === 'Home') show(view)
    else if (['+', '='].includes(e.key)) zoom(1.25)
    else if (e.key === '-') zoom(0.8)
    else if (e.key.startsWith('Arrow')) {
      const angle = new Spherical().setFromVector3(camera.position.clone().sub(orbit.target))
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') angle.theta += e.key === 'ArrowLeft' ? 0.12 : -0.12
      else angle.phi += e.key === 'ArrowUp' ? -0.12 : 0.12
      camera.position.setFromSpherical(angle.makeSafe()).add(orbit.target)
      orbit.update()
    } else return
    e.preventDefault()
  }
  const ray = new Raycaster(),
    down = new Vector2()
  canvas.addEventListener('pointerdown', (e) => down.set(e.clientX, e.clientY))
  canvas.onclick = (e) => {
    if (down.distanceTo(new Vector2(e.clientX, e.clientY)) > 5) return
    const rect = canvas.getBoundingClientRect()
    camera.updateMatrixWorld()
    scene.updateMatrixWorld(true)
    ray.setFromCamera(
      new Vector2(((e.clientX - rect.left) * 2) / w - 1, 1 - ((e.clientY - rect.top) * 2) / h),
      camera,
    )
    const visible: Object3D[] = []
    scene.traverseVisible((n) => {
      if (n instanceof Mesh && n !== hit && !n.material.transparent) visible.push(n)
    })
    // Prefer the real pipe in an overlap, but let exposed parts of the
    // translucent neighbour respond to a tap just like the assembled unit.
    const solid = ray.intersectObjects(visible, false)[0]
    const pickGhost = ghost.visible && (!solid || !groups[0].getObjectById(solid.object.id))
    const first = (pickGhost && ray.intersectObject(ghost, true)[0]) || solid
    if (!first) return
    let n: Object3D | null = first.object,
      part: View | undefined
    while (n) {
      if (!part) {
        if (/^INTAKE/.test(n.name))
          part = n.worldToLocal(first.point.clone()).x < -0.388 ? 'inlet' : 'coil'
        if (/^CASE/.test(n.name) && ray.ray.direction.y > 0.6) part = 'pan'
        if (!part && /^(OUTDOOR|CASE|FAN)/.test(n.name)) part = 'fan'
        if (/^(HOOD|VALVES|GAS|LIQUID)/.test(n.name)) part = 'valve'
        if (/^(POWER|CONDUIT)/.test(n.name)) part = 'power'
        if (/^FLASHING/.test(n.name)) part = 'boot'
        if (/^(FEET|STAND)/.test(n.name)) part = 'foot'
      }
      const index = n === ghost ? 1 : groups.indexOf(n)
      if (index >= 0) {
        unit = index
        show(part ?? 'fan')
        return
      }
      n = n.parent
    }
  }
  orbit.addEventListener('change', draw)
  show('home')
  new ResizeObserver(fit).observe(host)
  el('status').hidden = true
}
start().catch((err) => {
  console.error(err)
  el('status').textContent = '外机未能加载，请刷新重试。下方仍可下载模型。'
})

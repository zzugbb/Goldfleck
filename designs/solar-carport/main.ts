import {
  ACESFilmicToneMapping,
  DirectionalLight,
  HemisphereLight,
  Mesh,
  OrthographicCamera,
  PCFSoftShadowMap,
  Spherical,
  PlaneGeometry,
  PMREMGenerator,
  Raycaster,
  Scene,
  ShadowMaterial,
  Vector2,
  Vector3,
  WebGLRenderer,
  type Object3D,
} from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { headroom, onRoof, posts, rows, inset, start, end, slope } from './layout.ts'
import { site } from './site.ts'
import { cableDirection, inspection, moduleHit } from './inspection.ts'

const el = (id: string) => document.getElementById(id)!
const station = el('station') as HTMLInputElement
station.min = String(start * 100)
station.max = String(Math.round(end * 100))
const roof = el('roof')
const detailButton = el('detail')
const status = el('status')
const host = el('scene')
const small = matchMedia('(max-width:860px)')
const controls = document.querySelectorAll<HTMLButtonElement>('[data-view]')
const moduleCenter = onRoof(0, 0, rows[2])
const views = {
  home: ['停车区全景', [0, 1.49, 2.57], [4, 4.9, 9], 12.7, 8.7],
  open: ['棚顶已隐藏', [0, 1.22, 2.65], [0.45, 10, 2.4], 11.2, 9.45],
  under: ['棚下近景', [0, 2.68, 2.1], [0.095, -0.2, 1], 5.52, 3.11],
  measure: ['梁下净高', [-3.9, 1.62, 2.95], [-1, 0.062, 0.04], 8.8, 5.55],
  array: ['光伏组件', moduleCenter, [0.45, 1, 0.72], 2.8, 2.35],
  beam: ['梁柱连接', [1.4, 2.63, 0.07], [1, -0.46, 0.65], 1.04, 0.8],
  cable: ['背面走线', onRoof(0.47, -0.04, rows[1] + 0.09), cableDirection, 0.83, 0.55],
  base: ['柱脚基础', [1.4, 0.285, 0], [-0.64, 0.65, 1], 1.25, 1.02],
  drain: ['低檐排水', [3.9, 2.765, -0.46], [0.49, 2.55, -1], 0.79, 0.63],
  underside: ['组件背面', moduleCenter, [0.02, -1, 0.13], 2.76, 2.27],
  flange: ['柱顶螺栓', [1.46, headroom(0.158) + 0.03, 0.158], [1, 0.3, 0.44], 0.39, 0.297],
  riser: ['线槽下引', [-3.74, 2.79, 0], [1, -0.27, 1], 0.69, 0.59],
  anchor: ['锚栓特写', [1.557, 0.276, 0.194], [0.61, 0.65, 1], 0.199, 0.16],
  pipe: ['落水管脚', [3.9, 0.26, -0.414], [-0.59, 0.98, -1], 1.08, 0.94],
} as const
type View = keyof typeof views
const pairs: Partial<Record<View, View>> = {
  array: 'underside',
  beam: 'flange',
  cable: 'riser',
  base: 'anchor',
  drain: 'pipe',
}
const parentView = (key: View) => (Object.keys(pairs) as View[]).find((k) => pairs[k] === key)

async function mount() {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const [model, stop, charger] = await Promise.all(
    [
      new URL('./solar-carport.glb', import.meta.url),
      new URL('../wheel-stop/wheel-stop.glb', import.meta.url),
      new URL('../ev-charger/ev-charger.glb', import.meta.url),
    ].map(async (url) => (await loader.loadAsync(url.href)).scene),
  )
  const scene = new Scene()
  const lot = site(stop, charger)
  scene.add(model, lot)
  const { panels, display } = inspection(model)
  scene.traverse((n) => {
    if (!(n instanceof Mesh)) return
    n.castShadow = !n.material.transparent
    n.receiveShadow = true
    if (n.material.map) n.material.map.anisotropy = 4
  })
  const renderer = new WebGLRenderer({ antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.02
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFSoftShadowMap
  renderer.shadowMap.autoUpdate = false
  const pmrem = new PMREMGenerator(renderer)
  const room = new RoomEnvironment()
  scene.environment = pmrem.fromScene(room, 0.035).texture
  scene.environmentIntensity = 0.77
  scene.environmentRotation.y = -0.58
  room.dispose()
  pmrem.dispose()
  const sun = new DirectionalLight(0xffedd1, 2.6)
  sun.target.position.set(0, 0, 2)
  sun.position.set(-6, 11, 5)
  sun.castShadow = true
  Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 0.5, far: 28 })
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.bias = -0.00012
  sun.shadow.normalBias = 0.004
  scene.add(sun, sun.target, new HemisphereLight(0xe7f3ff, 0xffead8, 0.86))
  const ground = new Mesh(new PlaneGeometry(50, 50), new ShadowMaterial({ opacity: 0.16 }))
  ground.rotation.x = -Math.PI / 2
  ground.position.y = -0.207
  ground.receiveShadow = true
  scene.add(ground)
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.01, 70)
  const canvas = renderer.domElement
  canvas.tabIndex = 0
  canvas.setAttribute('aria-label', '光伏车棚三维视图，方向键旋转，加减键缩放，Home 归位')
  host.append(canvas)
  const orbit = new OrbitControls(camera, canvas)
  orbit.minZoom = 0.42
  orbit.maxZoom = 12
  orbit.screenSpacePanning = true
  let active: View = 'home'
  let width = 1,
    height = 1,
    frame = 0
  function draw() {
    if (frame) return
    frame = requestAnimationFrame(() => {
      frame = 0
      renderer.render(scene, camera)
      gauge()
    })
  }
  function project(y: number, z: number) {
    const p = new Vector3(posts[0], y, z).project(camera)
    return new Vector2(((p.x + 1) * width) / 2, ((1 - p.y) * height) / 2)
  }
  function gauge() {
    const value = el('value'),
      svg = el('overlay')
    const z = inset + station.valueAsNumber / 100
    const h = headroom(z)
    const a = project(0, z),
      b = project(h, z)
    const visible =
      active === 'measure' &&
      camera.position.x < orbit.target.x &&
      a.distanceTo(b) > 65 &&
      [a, b].every((p) => p.x > 12 && p.x < width - 12 && p.y > 58 && p.y < height - 8)
    value.hidden = !visible
    svg.toggleAttribute('hidden', !visible)
    if (!visible) return
    const path =
      [a, b].map((p) => 'M' + (p.x - 8) + ' ' + p.y + 'h16').join('') +
      'M' +
      a.x +
      ' ' +
      a.y +
      'L' +
      b.x +
      ' ' +
      b.y
    for (const id of ['rule', 'ink']) el(id).setAttribute('d', path)
    value.style.left = Math.max(54, Math.min(width - 54, (a.x + b.x) / 2)) + 'px'
    value.style.top = (a.y + b.y) / 2 + 'px'
    value.textContent = h.toFixed(3) + ' m'
  }
  function fit() {
    width = host.clientWidth
    height = host.clientHeight
    if (!width || !height) return
    const [, , , w, h] = views[active]
    const scale = Math.max(w / width, h / (height - 62))
    const halfW = (width * scale) / 2,
      halfH = (height * scale) / 2
    const lift = (width < 480 ? 0 : 21) * scale
    Object.assign(camera, { left: -halfW, right: halfW, top: halfH + lift, bottom: -halfH + lift })
    renderer.setSize(width, height)
    camera.updateProjectionMatrix()
    draw()
  }
  let selected: Vector3 | undefined
  let parentTarget: Vector3 | undefined
  detailButton.onclick = () => {
    const parent = parentView(active)
    if (parent) return show(parent, parentTarget)
    const sub = pairs[active]
    if (!sub) return
    parentTarget = selected
    const point = new Vector3(...views[sub][1])
    if (selected && (active === 'beam' || active === 'base')) point.x += selected.x - views[active][1][0]
    if (selected && active === 'array') point.copy(selected)
    show(sub, point)
  }
  function show(next: View, focus?: Vector3) {
    active = next
    selected = focus
    const covered = next !== 'open'
    const parent = parentView(next)
    const alternate = parent ?? pairs[next]
    detailButton.hidden = !alternate
    if (alternate) detailButton.textContent = (parent ? '返回' : '查看') + views[alternate][0]
    const [title, center, dir] = views[active]
    const target = focus ?? new Vector3(...center)
    // Keep the complete selected frame visible instead of slicing through
    // panels and purlins as the camera moves above the cap plate.
    const isolated = next === 'beam' || next === 'flange'
    // Look up through the parking area without clipping the edges of the array.
    const below = next === 'cable' || next === 'underside'
    display(isolated ? { frameX: target.x } : below ? 'array' : covered ? 'full' : 'open')
    lot.visible = ground.visible = !isolated && !below
    const detail = !!alternate
    const cut = next === 'anchor' ? 0.23 : 0.88
    camera.near = detail && !isolated && !below && next !== 'array' ? 18 - cut : 0.01
    ray.near = camera.near
    // Keep the back of the array in view beyond the front lip of the purlin.
    orbit.minPolarAngle = below ? Math.PI / 2 + 0.56 : 0
    const low = ['base', 'anchor', 'pipe'].includes(next)
    orbit.maxPolarAngle = detail && !low ? Math.PI - 0.08 : Math.PI / 2 + (next === 'under' ? 0.3 : 0)
    if (next === 'array') orbit.maxPolarAngle = Math.PI / 2 - slope
    // The rear curb is 146 mm high and starts 273 mm behind the downpipe.
    if (next === 'pipe') orbit.maxPolarAngle = Math.PI / 2 - Math.atan2(0.146, 0.273 - 0.07)
    camera.position
      .copy(new Vector3(...dir))
      .normalize()
      .multiplyScalar(18)
      .add(target)
    orbit.target.copy(target)
    camera.zoom = 1
    for (const b of controls)
      b.setAttribute('aria-pressed', String(b.dataset.view === (covered ? (parent ?? next) : 'home')))
    el('caption').textContent = title
    roof.setAttribute('aria-pressed', String(!covered))
    roof.querySelector('span')!.textContent = covered ? '隐藏棚顶' : '显示棚顶'
    renderer.shadowMap.needsUpdate = true
    orbit.update()
    fit()
  }
  function zoom(factor: number) {
    camera.zoom = Math.max(orbit.minZoom, Math.min(orbit.maxZoom, camera.zoom * factor))
    camera.updateProjectionMatrix()
    draw()
  }
  function measure(activate = true) {
    const z = station.valueAsNumber / 100
    el('offset').textContent = z.toFixed(2) + ' m'
    document.querySelector('output')!.textContent = headroom(z + inset).toFixed(3) + ' m'
    const x = 46 + (inset + z) * 46
    el('tick').setAttribute('d', 'M' + x + ' ' + (115 - 32 * headroom(z + inset)) + 'h-5h10h-5V115h-5h10')
    if (activate && (active !== 'measure' || el('value').hidden)) show('measure')
    draw()
  }
  let last: HTMLElement = station
  function locate(b: HTMLElement) {
    last = b
    el('back').hidden = !small.matches
    if (small.matches) {
      el('caption').focus({ preventScroll: true })
      host.scrollIntoView({ block: 'center' })
    }
  }
  for (const b of controls)
    b.onclick = () => {
      show(b.dataset.view as View)
      if (b.closest('aside')) locate(b)
    }
  el('back').onclick = () => {
    last.focus({ preventScroll: true })
    last.scrollIntoView({ block: 'center' })
    el('back').hidden = true
  }
  station.oninput = () => measure()
  station.onchange = () => locate(station)
  small.addEventListener('change', () => {
    el('back').hidden = true
  })
  for (const b of document.querySelectorAll<HTMLButtonElement>('[data-z]'))
    b.onclick = () => {
      station.value = b.dataset.z!
      show('measure')
      measure()
      locate(b)
    }
  roof.onclick = () => show(active === 'open' ? 'home' : 'open')
  el('reset').onclick = () => show(active, selected)
  el('plus').onclick = () => zoom(1.25)
  el('minus').onclick = () => zoom(0.8)
  canvas.onkeydown = (e) => {
    if (e.key === 'Home') show(active, selected)
    else if (['+', '='].includes(e.key)) zoom(1.25)
    else if (e.key === '-') zoom(0.8)
    else if (e.key.startsWith('Arrow')) {
      const step = 0.12,
        angle = new Spherical().setFromVector3(camera.position.clone().sub(orbit.target))
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') angle.theta += e.key === 'ArrowLeft' ? step : -step
      else angle.phi += e.key === 'ArrowUp' ? -step : step
      camera.position.setFromSpherical(angle.makeSafe()).add(orbit.target)
      orbit.update()
    } else return
    e.preventDefault()
  }
  const ray = new Raycaster()
  const down = new Vector2()
  canvas.addEventListener('pointerdown', (e) => {
    down.set(e.clientX, e.clientY)
  })
  canvas.addEventListener('click', (e) => {
    if (down.distanceTo(new Vector2(e.clientX, e.clientY)) > 5) return
    // A second tap can arrive before the first frame after restoring the roof.
    camera.updateMatrixWorld()
    model.updateMatrixWorld()
    const rect = canvas.getBoundingClientRect()
    ray.setFromCamera(
      new Vector2(((e.clientX - rect.left) * 2) / width - 1, 1 - ((e.clientY - rect.top) * 2) / height),
      camera,
    )
    const visible: Object3D[] = []
    scene.traverseVisible((n) => {
      if (n instanceof Mesh && !n.material.transparent) visible.push(n)
    })
    const hit = ray.intersectObjects(visible, false)[0]
    if (!hit) return
    let n: Object3D | null = hit.object
    while (n) {
      if (n.parent === panels) {
        const { view, target } = moduleHit(n, hit.point, ray.ray.direction)
        if (view === 'underside') parentTarget = target
        return show(view, target)
      }
      if (n.name === 'DRAIN') {
        parentTarget = undefined
        return show(hit.point.y < 2.5 ? 'pipe' : 'drain', hit.point.clone())
      }
      if (n.name === 'WIRING') return show('cable', hit.point.clone())
      if (n.name === 'RISER') {
        parentTarget = undefined
        return show('riser', hit.point.clone())
      }
      if (n.name.startsWith('FRAME')) {
        const key = hit.point.y < 1.5 ? 'base' : 'beam'
        const center = new Vector3(...views[key][1])
        center.x = n.position.x
        return show(key, center)
      }
      if (n.name === 'RAILS') {
        const x = posts.reduce((best, p) =>
          Math.abs(p - hit.point.x) < Math.abs(best - hit.point.x) ? p : best,
        )
        return show('beam', new Vector3(x, views.beam[1][1], views.beam[1][2]))
      }
      n = n.parent
    }
  })
  orbit.addEventListener('change', draw)
  measure(false)
  show('home')
  new ResizeObserver(fit).observe(host)
  status.hidden = true
}
mount().catch((error) => {
  console.error(error)
  status.textContent = '车棚未能加载，请刷新重试。下方仍可下载模型。'
})

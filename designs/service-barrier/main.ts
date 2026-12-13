import {
  ACESFilmicToneMapping,
  CanvasTexture,
  MeshBasicMaterial,
  DirectionalLight,
  HemisphereLight,
  Mesh,
  OrthographicCamera,
  PlaneGeometry,
  PMREMGenerator,
  Scene,
  ShadowMaterial,
  Spherical,
  Vector3,
  WebGLRenderer,
  VSMShadowMap,
} from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { curb, lower, rig, setback, surround, travel } from './layout'
import { yard } from './yard'

const el = <T extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<T>(selector)!
const buttons = (selector: string) => [...document.querySelectorAll<HTMLButtonElement>(selector)]
const stage = el('#stage'),
  range = el<HTMLInputElement>('#width'),
  status = el('#status')
const measure = el('#measure'),
  back = el('#back')
const format = (n: number) => Math.round(n).toLocaleString('en-US')
const paths = document.querySelectorAll('#stage svg path')
const presets = buttons('.ends button')
const titles = {
  home: '正面斜视',
  reverse: '背面',
  under: '支脚底面',
  plan: '围井俯视',
  corner: '转角连接',
  slide: '立柱滑套',
  pivot: '交叉铆轴',
  brake: '脚轮刹车',
}
type View = keyof typeof titles
const parts = {
  slide: '下轴固定在立柱上。拉开围挡，上轴随滑套下移。两片夹耳之间有一根扁钢，另一侧用轴套补齐。',
  pivot: '每根扁钢的两端轴距为 820 mm。交叉处隔着垫片转动，绕到背面可以查看锁紧螺母。',
  brake: '两只前轮带刹车。绕到侧面，可以看到踏片两侧的短销，以及压块与胎面之间的间隙。',
}
function enable(ready: boolean) {
  for (const control of document.querySelectorAll<HTMLInputElement | HTMLButtonElement>(
    '.bench button,.bench input',
  ))
    control.disabled = !ready
}
enable(false)
async function start() {
  const model = await new GLTFLoader()
    .setMeshoptDecoder(MeshoptDecoder)
    .loadAsync(new URL('./service-barrier.glb', import.meta.url).href)
  const single = model.scene.getObjectByName('SERVICE_BARRIER')!
  const stretch = rig(single)
  const renderer = new WebGLRenderer({ alpha: true, antialias: true })
  renderer.setPixelRatio(Math.min(Math.max(devicePixelRatio, 1.5), 2))
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = VSMShadowMap
  renderer.shadowMap.autoUpdate = false
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.toneMappingExposure = 0.91
  const canvas = renderer.domElement
  canvas.tabIndex = 0
  canvas.setAttribute('aria-label', '检修围挡三维视图。方向键旋转，加减缩放，Home 归位。')
  el('#scene').append(canvas)
  const scene = new Scene()
  const environment = new RoomEnvironment(),
    pmrem = new PMREMGenerator(renderer)
  scene.environment = pmrem.fromScene(environment, 0.03).texture
  scene.environmentIntensity = 0.86
  scene.environmentRotation.y = -0.55
  environment.dispose()
  pmrem.dispose()
  const key = new DirectionalLight(0xfff5e5, 2.45)
  key.position.set(-2.5, 7, 2.5)
  key.castShadow = true
  key.shadow.mapSize.set(2048, 2048)
  key.shadow.radius = 8
  key.shadow.blurSamples = 10
  key.shadow.normalBias = 0.0017
  key.shadow.bias = -0.00012
  const bounce = new HemisphereLight(0xfffefa, 0xffefdb, 0.62)
  const shadow = new Mesh(new PlaneGeometry(15, 15), new ShadowMaterial({ opacity: 0.23 }))
  shadow.rotation.x = -Math.PI / 2
  shadow.receiveShadow = true
  single.traverse((obj) => {
    if (obj instanceof Mesh) obj.castShadow = obj.receiveShadow = true
  })
  const fill = new DirectionalLight(0xe4efff, 1.03)
  fill.position.set(2, 2, -4)
  scene.add(key, bounce, fill, single, shadow)
  // Tight contact underneath the tyre stays visible at industrial close-up scale.
  const disk = document.createElement('canvas')
  disk.width = disk.height = 96
  const ctx = disk.getContext('2d')!
  const falloff = ctx.createRadialGradient(48, 48, 2, 48, 48, 48)
  falloff.addColorStop(0, 'rgba(0,0,0,.55)')
  falloff.addColorStop(0.38, 'rgba(0,0,0,.24)')
  falloff.addColorStop(1, 'transparent')
  ctx.fillStyle = falloff
  ctx.fillRect(0, 0, 96, 96)
  const contact = new Mesh(
    new PlaneGeometry(0.128, 0.092),
    new MeshBasicMaterial({
      map: new CanvasTexture(disk),
      transparent: true,
      depthWrite: false,
    }),
  )
  contact.rotation.x = -Math.PI / 2
  for (const base of ['BASE_L', 'BASE_R'])
    for (const z of [-0.18, 0.18]) {
      const patch = contact.clone()
      patch.position.set(0.006, 0.0003, z)
      single.getObjectByName(base)!.add(patch)
    }
  const camera = new OrthographicCamera(-2, 2, 1, -1, 0.01, 40)
  const controls = new OrbitControls(camera, canvas)
  controls.minZoom = 0.45
  controls.maxZoom = 18
  controls.zoomToCursor = true
  let view: View = 'home',
    well = false,
    outer = 2600,
    width = 2250
  let W = stage.clientWidth,
    H = stage.clientHeight,
    span = 1,
    frame = 0,
    custom = false
  let lot: ReturnType<typeof yard> | undefined
  const v = (x: number, y: number, z: number) => new Vector3(x, y, z)
  function project(point: Vector3) {
    point.project(camera)
    return [((1 + point.x) * W) / 2, ((1 - point.y) * H) / 2]
  }
  const pins = buttons('[data-pin]')
  function annotate() {
    const { post, rise } = travel(width)
    let leaders = '',
      dimension = ''
    pins.forEach((pin, i) => {
      pin.hidden = true
      if (well || view !== 'home' || custom || width < 1050) return
      const anchor = [
        v(-post / 1000 + 0.041, (lower + rise) / 1000, 0.016),
        v(0, (lower + rise / 2) / 1000, 0.011),
        v(post / 1000 + 0.03, 0.0678, 0.18),
      ][i]
      const [x, y] = project(anchor)
      const dx = [0.05, 0.024, 0.069][i] * W,
        dy = [-0.115, -0.26, -0.16][i] * H
      const tx = Math.min(W - 18, x + dx),
        ty = Math.max(i === 0 ? 79 : 70, y + dy)
      if (tx < 16 || ty > H - 16) return
      leaders +=
        'M' + x + ',' + y + 'L' + tx + ',' + ty + 'M' + (x - 3) + ',' + y + 'a3,3 0 1,0 6,0a3,3 0 1,0 -6,0'
      pin.style.left = tx + 'px'
      pin.style.top = ty + 'px'
      pin.hidden = false
    })
    measure.hidden = true
    if (!custom && view !== 'corner' && (well || view === 'home' || view === 'reverse')) {
      const x = well ? (setback - surround(outer).radius) / 1000 : width / 2000
      const front = view === 'reverse' ? -0.48 : 0.48
      const [a, b] = project(well ? v(x, 0.01, outer / 2000) : v(-x, 0, front))
      const [c, d] = project(well ? v(x, 0.01, curb / 1000) : v(x, 0, front))
      const dx = c - a,
        dy = d - b,
        len = Math.hypot(dx, dy)
      const tick = (u: number, w: number) =>
        'M' +
        (u - (6 * dy) / len) +
        ',' +
        (w + (6 * dx) / len) +
        'l' +
        (12 * dy) / len +
        ',' +
        (-12 * dx) / len
      dimension = 'M' + a + ',' + b + 'L' + c + ',' + d + tick(a, b) + tick(c, d)
      if (well && view !== 'plan') {
        const [fx, fy] = project(v(x, 0.106, outer / 2000))
        const [gx, gy] = project(v(x, 0.14, curb / 1000))
        leaders += 'M' + fx + ',' + fy + 'L' + a + ',' + b + 'M' + gx + ',' + gy + 'L' + c + ',' + d
      }
      if (!well) {
        const [e, f] = project(v(-x, 0.084, front * 0.375))
        const [g, h] = project(v(x, 0.084, front * 0.375))
        leaders += 'M' + a + ',' + b + 'L' + e + ',' + f + 'M' + c + ',' + d + 'L' + g + ',' + h
      }
      measure.textContent = (well ? '净宽 ' + format(surround(outer).clear) : format(width)) + ' mm'
      measure.hidden = false
      measure.style.left = Math.max(64, Math.min(W - 64, (a + c) / 2 + (well ? 64 : 0))) + 'px'
      measure.style.top = Math.min(H - 18, (b + d) / 2 + (!well && len < 120 ? 20 : 0)) + 'px'
    }
    paths[0].setAttribute('d', leaders)
    paths[1].setAttribute('d', dimension)
  }
  function draw() {
    if (frame) return
    frame = requestAnimationFrame(() => {
      frame = 0
      shadow.visible = !well && camera.position.y > 0
      renderer.render(scene, camera)
      annotate()
    })
  }
  const previousFocus = new Vector3()
  function fit(follow = false) {
    const { post, rise } = travel(width)
    const top = (lower + rise) / 1000,
      mid = (lower + rise / 2) / 1000
    const target = v(0, 0.47, 0),
      dir = v(0.38, 0.32, 1)
    const aspect = W / H
    span = Math.max(1.76, ((width / 1000 + 0.28) * 1.09) / aspect)
    if (well) {
      target.set(0, 0.34, 0.3)
      dir.set(0.44, 0.98, 1)
      span = Math.max(5.15, 5.8 / aspect)
      if (view === 'corner') {
        const r = surround(outer).radius / 1000
        target.set(r, 0.385, r - setback / 2000)
        dir.set(1, 0.39, 0.5)
        span = Math.max(1.12, 1.1 / aspect)
      } else if (view === 'plan') {
        dir.set(0, 1, 0.00001)
        span = Math.max(6.1, 4.6 / aspect)
      }
    } else if (view === 'reverse') dir.set(-0.28, 0.21, -1)
    else if (view === 'under') {
      dir.set(0.02, -1, 0.32)
      target.y = 0.38
    } else if (view === 'slide') {
      target.set(-post / 1000 + 0.025, top, 0)
      dir.set(0.55, 0.44, 1)
      span = 0.181
    } else if (view === 'pivot') {
      target.set(0, mid, 0)
      dir.set(0.26, 0.28, 1)
      span = 0.16
    } else if (view === 'brake') {
      target.set(post / 1000, 0.068, 0.18)
      dir.set(0.88, 0.22, 1)
      span = 0.17
    }
    // When the user has turned a detail over, keep that inspection angle,
    // magnification and pan while its anchor travels with the linkage.
    if (follow && custom) {
      const shift = target.clone().sub(previousFocus)
      previousFocus.copy(target)
      camera.position.add(shift)
      controls.target.add(shift)
      controls.update()
      draw()
      return
    }
    previousFocus.copy(target)
    camera.left = (-aspect * span) / 2
    camera.right = -camera.left
    camera.top = span / 2
    camera.bottom = -span / 2
    camera.zoom = 1
    camera.position.copy(target).addScaledVector(dir.normalize(), 10)
    camera.updateProjectionMatrix()
    controls.target.copy(target)
    controls.maxPolarAngle = well ? Math.PI / 2 - 0.035 : Math.PI
    controls.update()
    custom = false
    draw()
  }
  function press(button: HTMLButtonElement, selected: boolean) {
    button.setAttribute('aria-pressed', String(selected))
  }
  function show(next: View) {
    view = next
    for (const b of buttons('[data-view]')) {
      b.hidden =
        b.dataset.view !== 'home' && (b.dataset.view === 'plan' || b.dataset.view === 'corner') !== well
      press(b, b.dataset.view === view)
    }
    for (const b of buttons('[data-part]')) press(b, b.dataset.part === view)
    el('#caption').textContent = well && view === 'home' ? '围井斜视' : titles[view]
    el('#note').textContent =
      parts[view as keyof typeof parts] ??
      '拖动滑块观察五组剪叉杆同步开合。点图中编号或构件名称，近看铰点和支脚。'
    fit()
  }
  function update() {
    const value = Number(range.value)
    if (well) outer = value
    else width = value
    el('output').textContent = format(value)
    range.setAttribute('aria-valuetext', format(value) + ' 毫米')
    presets.forEach((b, i) => press(b, value === stops()[i]))
    if (well) {
      const layout = surround(outer)
      lot!.update(outer)
      el('#clear').textContent = format(layout.clear)
      el('#length').textContent = (layout.width / 1000).toFixed(2) + ' m'
      el('#area').textContent = (outer ** 2 / 1e6).toFixed(2) + ' m²'
    } else {
      stretch(width)
      el('#height').textContent = format(lower + travel(width).rise)
    }
    renderer.shadowMap.needsUpdate = true
    fit(true)
  }
  function stops() {
    return well ? [2000, 2600, 3400] : [300, 1650, 3000]
  }
  function switchMode(mode: boolean) {
    well = mode
    if (well && !lot) {
      lot = yard(single)
      scene.add(lot.group)
    }
    if (lot) lot.group.visible = well
    single.visible = !well
    el('#single').hidden = well
    el('#well').hidden = !well
    el('label').textContent = well ? '围合外宽' : '单件总长'
    for (const b of buttons('[data-mode]')) press(b, (b.dataset.mode === 'well') === well)
    presets.forEach(
      (b, i) => (b.textContent = (well ? ['紧凑', '适中', '宽展'] : ['收拢', '半展', '全展'])[i]),
    )
    range.min = String(stops()[0])
    range.max = String(stops()[2])
    range.value = String(well ? outer : width)
    const extent = well ? 4.4 : 2.15
    Object.assign(key.shadow.camera, { left: -extent, right: extent, bottom: -extent, top: extent })
    key.shadow.camera.updateProjectionMatrix()
    back.hidden = true
    show('home')
    update()
  }
  let last: HTMLButtonElement
  function locate(b: HTMLButtonElement) {
    show((b.dataset.part ?? b.dataset.pin) as View)
    if (matchMedia('(max-width:800px)').matches) {
      last = b.dataset.pin ? el('[data-part="' + b.dataset.pin + '"]') : b
      back.hidden = false
      el('figure').scrollIntoView({ block: 'nearest' })
      el('#caption').focus({ preventScroll: true })
    }
  }
  back.onclick = () => {
    last.focus()
    last.scrollIntoView({ block: 'center' })
  }
  for (const b of buttons('[data-mode]')) b.onclick = () => switchMode(b.dataset.mode === 'well')
  for (const b of buttons('[data-view]'))
    b.onclick = () => {
      show(b.dataset.view as View)
      back.hidden = true
    }
  for (const b of buttons('[data-part],[data-pin]')) b.onclick = () => locate(b)
  presets.forEach(
    (b, i) =>
      (b.onclick = () => {
        range.value = String(stops()[i])
        update()
      }),
  )
  range.oninput = update
  function zoom(scale: number) {
    custom = true
    camera.zoom = Math.min(controls.maxZoom, Math.max(controls.minZoom, camera.zoom * scale))
    camera.updateProjectionMatrix()
    draw()
  }
  el('#plus').onclick = () => zoom(1.35)
  el('#minus').onclick = () => zoom(1 / 1.35)
  el('#reset').onclick = () => {
    show('home')
    back.hidden = true
  }
  canvas.onkeydown = (e) => {
    if (e.key === 'Home') el('#reset').click()
    else if (['+', '='].includes(e.key)) zoom(1.35)
    else if (e.key === '-') zoom(1 / 1.35)
    else if (e.key.startsWith('Arrow')) {
      custom = true
      const step = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 0.14 : -0.14
      const orbit = new Spherical().setFromVector3(camera.position.clone().sub(controls.target))
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') orbit.theta -= step
      else orbit.phi -= step
      camera.position.setFromSpherical(orbit.makeSafe()).add(controls.target)
      controls.update()
    } else return
    e.preventDefault()
  }
  controls.addEventListener('change', () => {
    custom = true
    draw()
  })
  new ResizeObserver(() => {
    W = stage.clientWidth
    H = stage.clientHeight
    renderer.setSize(W, H, false)
    fit()
  }).observe(stage)
  switchMode(false)
  stage.dataset.state = 'ready'
  status.hidden = true
  enable(true)
}
start().catch((error) => {
  console.error(error)
  stage.dataset.state = 'failed'
  status.textContent = '三维视图暂不可用，仍可下载模型。'
})

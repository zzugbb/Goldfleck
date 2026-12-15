import {
  ACESFilmicToneMapping,
  AnimationMixer,
  Group,
  Box3,
  BoxGeometry,
  MeshBasicMaterial,
  CylinderGeometry,
  ConeGeometry,
  WebGLRenderer,
  Scene,
  OrthographicCamera,
  Mesh,
  Ray,
  ShadowMaterial,
  PlaneGeometry,
  DirectionalLight,
  HemisphereLight,
  PCFSoftShadowMap,
  Vector3,
  Vector2,
  Raycaster,
  PMREMGenerator,
  type Object3D,
} from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { parts as specs, pose, angle, end, depth, sweep, travel } from './layout'

// Treat a drag that returns to its starting point as a drag throughout.
function onTap(canvas: HTMLCanvasElement, select: (event: PointerEvent) => void) {
  let x = 0,
    y = 0
  let candidate: number | undefined
  const moved = (e: PointerEvent) => Math.hypot(e.clientX - x, e.clientY - y) > 5
  canvas.addEventListener('pointerdown', (e) => {
    candidate = e.isPrimary && e.button === 0 ? e.pointerId : undefined
    x = e.clientX
    y = e.clientY
  })
  canvas.addEventListener('pointermove', (e) => {
    if (candidate === e.pointerId && moved(e)) candidate = undefined
  })
  canvas.addEventListener('pointercancel', () => {
    candidate = undefined
  })
  canvas.addEventListener('pointerup', (e) => {
    if (candidate !== e.pointerId) return
    candidate = undefined
    if (!moved(e)) select(e)
  })
}

const el = (id: string) => document.getElementById(id)!
const stage = el('scene'),
  status = el('status'),
  caption = el('caption')
const range = el('motion') as HTMLInputElement,
  stops = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-stop]'))
const buttons = (key: string) =>
  Array.from(document.querySelectorAll<HTMLButtonElement>('[data-' + key + ']'))
const parts = buttons('part'),
  views = buttons('view')
const pressed = (node: HTMLElement, on: boolean) => node.setAttribute('aria-pressed', String(on))
const source = document.querySelector<HTMLAnchorElement>('a[download="precision-ac.glb"]')!.href
function enable(value: boolean) {
  document
    .querySelectorAll<HTMLInputElement>('main button:not(#retry),input,select')
    .forEach((b) => (b.disabled = !value))
}
function message(text: string, retry = false) {
  status.hidden = false
  status.querySelector('span')!.textContent = text
  el('retry').hidden = !retry
  enable(false)
  document.querySelector('aside')?.setAttribute('aria-busy', 'true')
  document.querySelector('.wait')!.firstChild!.textContent = '预览暂不可用。'
}
el('retry').onclick = () => location.reload()
enable(false)
const canvas = document.createElement('canvas')
const context = canvas.getContext('webgl2', { antialias: true, alpha: true })
if (!context) message('无法显示三维预览，仍可下载模型')
else init(context).catch(() => message('模型加载失败，仍可下载文件', true))

async function init(context: WebGL2RenderingContext) {
  const renderer = new WebGLRenderer({ canvas, context, alpha: true, antialias: true })
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.08
  canvas.tabIndex = 0
  canvas.setAttribute('aria-label', '方向键旋转，加减键缩放，Home 键归位')
  stage.append(canvas)
  const response = await fetch(source)
  if (!response.ok) throw Error('GLB')
  const gltf = await new GLTFLoader()
    .setMeshoptDecoder(MeshoptDecoder)
    .parseAsync(await response.arrayBuffer(), '')
  const root = gltf.scene.children[0]
  const find = (name: string) => root.getObjectByName(name)!
  const scene = new Scene(),
    camera = new OrthographicCamera(-1, 1, 1, -1, 0.01, 40)
  const controls = new OrbitControls(camera, canvas)
  controls.minZoom = 0.5
  controls.maxZoom = 12
  renderer.shadowMap.enabled = true
  // Only the directional light casts a shadow. Orbit and zoom leave its depth map unchanged.
  renderer.shadowMap.autoUpdate = false
  renderer.shadowMap.type = PCFSoftShadowMap
  root.traverse((o) => {
    if (o instanceof Mesh) {
      o.castShadow = true
      o.receiveShadow = true
      if (o.material.map) o.material.map.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy())
    }
  })
  const env = new RoomEnvironment(),
    pmrem = new PMREMGenerator(renderer)
  scene.environment = pmrem.fromScene(env, 0.03).texture
  scene.environmentIntensity = 0.76
  env.dispose()
  pmrem.dispose()
  const key = new DirectionalLight(0xfff5e9, 2.34)
  key.position.set(3, 6, 3)
  key.target.position.y = 1
  key.castShadow = true
  key.shadow.mapSize.set(2048, 2048)
  Object.assign(key.shadow.camera, { left: -2.1, right: 2.1, top: 2.1, bottom: -2.1, near: 0.1, far: 12 })
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.normalBias = 0.00085
  key.shadow.bias = -0.00016
  key.shadow.radius = 3
  const floor = new Mesh(new PlaneGeometry(30, 30), new ShadowMaterial({ opacity: 0.095 }))
  floor.rotation.x = -Math.PI / 2
  floor.position.y = -0.0005
  floor.receiveShadow = true
  scene.add(root, key, key.target, new HemisphereLight(0xe6f4ff, 0xf7ead9, 1.05), floor)
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const door = find('Door'),
    filter = find('Filter'),
    rest = filter.position.z
  const mixer = new AnimationMixer(root)
  const rotor = mixer.clipAction(gltf.animations.find((a) => a.name === 'ImpellerStudy')!)
  const spin = el('spin')
  let spinning = false
  function setSpin(run: boolean) {
    spinning = run
    pressed(spin, run)
    spin.textContent = run ? '暂停叶轮' : '慢转叶轮'
    rotor.paused = !run
    if (run) rotor.play()
    last = performance.now()
    draw()
  }
  spin.onclick = () => setSpin(!spinning)
  const inspect = el('inspect')
  const lid = find('FilterLid'),
    fins = find('FinPack')
  let exposed = false
  inspect.onclick = () => {
    exposed = !exposed
    reverse = false
    refresh()
  }
  const bodies = specs.map(([id]) => find(id))
  const aisle = el('aisle') as HTMLInputElement
  const sidebar = document.querySelector('aside')!
  const stream = new Group(),
    clearance = new Group()
  const gapInk = new MeshBasicMaterial({ color: 0x00867b, toneMapped: false })
  const wallInk = new MeshBasicMaterial({ color: 0x596779, toneMapped: false })
  const block = new BoxGeometry(1, 1, 1)
  function line(m: MeshBasicMaterial, x: number, z: number, dx: number, dz: number) {
    const o = new Mesh(block, m)
    o.position.set(x / 1000, 0.01, z / 1000)
    o.scale.set(dx / 1000, 0.012, dz / 1000)
    clearance.add(o)
    return o
  }
  const wall = line(wallInk, 0, 0, 1400, 18),
    tick = line(gapInk, 0, 0, 1400, 8)
  const dim = line(gapInk, 645, 0, 10, 1)
  tick.position.y = 0.024
  dim.position.y = 0.037
  const endMarks = [-645, 645].map((x) => line(gapInk, x, 0, 16, 72))
  for (const marker of endMarks) marker.position.y = 0.05
  line(wallInk, 0, depth / 2, 1400, 7)
  function arrow(a: number[], b: number[], warm = false) {
    const ink = new MeshBasicMaterial({ color: warm ? 0xe17c31 : 0x00a7be, toneMapped: false })
    const start = new Vector3(...a).multiplyScalar(0.001)
    const dir = new Vector3(...b).multiplyScalar(0.001).sub(start)
    const len = dir.length() - 0.085
    dir.normalize()
    const shaft = new Mesh(new CylinderGeometry(0.012, 0.012, len, 12), ink)
    const tip = new Mesh(new ConeGeometry(0.044, 0.085, 16), ink)
    shaft.position.copy(start).addScaledVector(dir, len / 2)
    tip.position.copy(start).addScaledVector(dir, len + 0.0425)
    for (const o of [shaft, tip]) {
      o.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), dir)
      stream.add(o)
    }
  }
  for (const x of [-220, 75]) {
    arrow([x, 760, 735], [x, 760, 435], true)
    arrow([x, 1920, 0], [x, 2250, 0])
  }
  arrow([0, 745, -173], [0, 745, -325])
  arrow([0, 745, -325], [0, 1090, -325])
  arrow([0, 1090, -325], [-60, 1270, -65])
  arrow([-75, 1480, 192], [-75, 1480, 344])
  arrow([-75, 1480, 344], [-75, 1790, 133])
  scene.add(stream, clearance)
  let view = 0,
    part = -1,
    cut = false,
    reverse = false,
    frame = 0,
    w = 0,
    h = 0,
    last = 0,
    value = end,
    goal = end
  let shown = -1,
    shownWidth = ''
  const home = new Vector3()
  function draw() {
    if (!frame && !document.hidden && !context.isContextLost()) frame = requestAnimationFrame(render)
  }
  function render(now: number) {
    frame = 0
    const speed = value > 90 || (value === 90 && goal > 90) ? 310 : 125
    const step = Math.max(1, Math.round((Math.min(45, now - last) * speed) / 1000))
    if (spinning) {
      mixer.update(Math.max(0, Math.min(0.075, (now - last) / 1000)))
      renderer.shadowMap.needsUpdate = true
    }
    last = now
    if (value !== goal) {
      value = reduced.matches
        ? goal
        : value + Math.sign(goal - value) * Math.min(step, Math.abs(goal - value))
      renderer.shadowMap.needsUpdate = true
    }
    if (value !== shown || aisle.value !== shownWidth) {
      shown = value
      shownWidth = aisle.value
      const { turn, slide, projection } = pose(value)
      door.rotation.y = angle(turn)
      filter.position.z = rest + slide / 1000
      range.value = String(value)
      range.setAttribute('aria-valuetext', '门开 ' + turn + ' 度，抽出 ' + slide + ' 毫米')
      el('state').textContent = slide
        ? slide === travel
          ? '检修位'
          : '部分抽出'
        : turn === 90
          ? '门已开'
          : turn
            ? '门已转动'
            : '闭合'
      el('turn').textContent = '门角 ' + turn + '°'
      el('reading').textContent = String(slide)
      stops.forEach((b) => pressed(b, Number(b.dataset.stop) === value))
      const width = Number(aisle.value),
        free = width - projection
      const front = depth / 2
      wall.position.z = (front + width) / 1000
      tick.position.z = (front + projection) / 1000
      for (const marker of endMarks) marker.position.z = tick.position.z
      dim.position.z = (front + (width + projection) / 2) / 1000
      dim.scale.z = Math.max(1, Math.abs(free)) / 1000
      gapInk.color.setHex(free < 0 ? 0xd35826 : 0x00867b)
      el('gap').textContent = width + ' mm'
      el('reach').textContent = '占用 ' + projection + ' mm'
      el('free').textContent = (free < 0 ? '超出 ' : '剩余 ') + Math.abs(free) + ' mm'
      el('free').dataset.alert = String(free < 0)
    }
    floor.visible = part < 0 && view !== 2 && camera.position.y > controls.target.y
    renderer.render(scene, camera)
    if (value !== goal || spinning) draw()
  }
  function frameView() {
    let aim = [0, 1000, 170],
      dir = [0.61, 0.32, 1],
      sx = 1850,
      sy = 2300
    if (cut) dir = [0.93, 0.34, 1]
    if (view === 1) {
      aim = [0, 1080, 90]
      dir = [1, 0.22, 0.32]
      sx = 1590
      sy = 2480
    }
    if (view === 2) {
      aim = [0, 900, 750]
      dir = [0, 1, 0.00001]
      sx = 1560
      sy = 2470
    }
    if (part >= 0) {
      const o = bodies[part]
      const b = new Box3().setFromObject(o, true)
      const center = b.getCenter(new Vector3()),
        s = b.getSize(new Vector3())
      aim = center.multiplyScalar(1000).toArray()
      dir = [
        [0.62, 0.35, 1],
        [-0.52, 0.28, 1],
        [0.64, 0.36, 1],
        [0.55, 0.78, 1],
        [0.4, 0.18, 1],
        [0.49, 0.7, 1],
      ][part]
      if (exposed && part === 0) dir = [0, 1, 0.13]
      if (exposed && part === 1) dir = [0.29, 0.14, 1]
      if (reverse) dir = dir.map((n) => -n)
      const forward = new Vector3(...dir).normalize()
      const right = new Vector3().crossVectors(new Vector3(0, 1, 0), forward).normalize()
      const projected = (axis: Vector3) =>
        1060 * (s.x * Math.abs(axis.x) + s.y * Math.abs(axis.y) + s.z * Math.abs(axis.z))
      sx = projected(right)
      sy = projected(right.cross(forward))
    }
    controls.target.set(aim[0], aim[1], aim[2]).multiplyScalar(0.001)
    home.set(dir[0], dir[1], dir[2]).normalize()
    camera.position.copy(home).multiplyScalar(7).add(controls.target)
    const detail = part >= 0
    const margin = detail ? (h < 400 ? 115 : 144) : h < 400 ? 112 : 137
    const span = 0.001 * Math.max((sy * h) / Math.max(h - margin, 98), (sx * h) / (w - 36))
    camera.zoom = 1
    camera.left = -(camera.right = (span * w) / h / 2)
    camera.bottom = -(camera.top = span / 2)
    camera.updateProjectionMatrix()
    controls.update()
    draw()
  }
  function refresh() {
    const detail = part >= 0
    for (const o of root.children) o.visible = detail ? o === bodies[part] : true
    if (!detail && (cut || view === 1)) {
      for (const name of ['RightCover', 'Fascia', 'Control']) find(name).visible = false
      if (view === 1) {
        find('Partitions').visible = false
        find('Water').visible = false
      }
    }
    stream.visible = !detail && view === 1
    clearance.visible = !detail && view === 2
    el('cut').hidden = detail || view !== 0
    pressed(el('cut'), cut)
    el('back').hidden = !detail
    spin.hidden = part !== 2
    inspect.hidden = part !== 0 && part !== 1
    pressed(inspect, exposed)
    inspect.textContent = part === 0 ? (exposed ? '装回顶盖' : '俯看滤材') : exposed ? '显示翅片' : '查看铜管'
    lid.visible = !(part === 0 && exposed)
    fins.visible = !(part === 1 && exposed)
    el('back').textContent = ['← 返回整机', '← 返回风路', '← 返回净空'][view]
    el('reverse').hidden = !detail || (part === 0 && exposed)
    el('reverse').textContent = reverse ? '看正面' : '翻面'
    caption.hidden = !detail
    const title = exposed ? (part === 0 ? '滤材俯视' : '盘管走管') : detail ? specs[part][2] : ''
    caption.textContent = title + (reverse ? ' · 反向' : '')
    document.querySelector('nav')!.hidden = detail
    document.querySelector<HTMLElement>('.hint')!.hidden = detail
    el('service').hidden = detail || view === 1
    el('space').hidden = detail || view !== 2
    el('guide').textContent = detail
      ? exposed
        ? part === 0
          ? '已移去顶盖。四道 V 形滤材的开口朝向橙色拉手，尖端朝向盘管。'
          : '已隐藏翅片。两排铜管各有十段直管，沿交错的回弯连到右侧汇管。'
        : specs[part][3]
      : view === 2
        ? '灰线为通道边界。开门全程最多占用 ' + sweep + ' mm，未计人员操作空间。'
        : view === 1
          ? '橙色为回风。空气经过滤芯和盘管，从后腔向上进入风机，沿蓝色箭头送出。'
          : cut
            ? '已移去右侧与上方盖板。点选风机或水路组件可单独查看。'
            : '点回风门开合，点滤芯查看折叠滤材。切到净空视图可调整门前通道宽度。'
    views.forEach((b, i) => pressed(b, !detail && view === i))
    parts.forEach((b, i) => pressed(b, part === i))
    el('circuit').hidden = detail || view !== 1
    renderer.shadowMap.needsUpdate = true
    sidebar.scrollTop = 0
    frameView()
  }
  function focus(i: number) {
    if (part === 2 && i !== 2) {
      setSpin(false)
      rotor.stop()
    }
    exposed = false
    part = i
    reverse = false
    if (i >= 0) {
      goal = value
      filter.position.z = rest + pose(value).slide / 1000
    }
    refresh()
    if (status.hidden && stage.getBoundingClientRect().top < -5) stage.scrollIntoView({ block: 'start' })
  }
  function reset() {
    view = 0
    cut = false
    value = goal = end
    door.rotation.y = angle(90)
    filter.position.z = rest + pose(value).slide / 1000
    aisle.value = '1000'
    focus(-1)
  }
  views.forEach(
    (b, i) =>
      (b.onclick = () => {
        view = i
        cut = false
        if (i === 1) {
          value = goal = 0
          door.rotation.y = 0
          filter.position.z = rest
        }
        focus(-1)
      }),
  )
  parts.forEach((b, i) => (b.onclick = () => focus(i)))
  el('back').onclick = () => focus(-1)
  el('reverse').onclick = () => {
    reverse = !reverse
    refresh()
  }
  el('cut').onclick = () => {
    cut = !cut
    refresh()
  }
  el('reset').onclick = reset
  function move(n: number) {
    goal = n
    last = performance.now()
    draw()
  }
  stops.forEach((b) => (b.onclick = () => move(Number(b.dataset.stop))))
  range.oninput = () => {
    value = goal = Number(range.value)
    renderer.shadowMap.needsUpdate = true
    draw()
  }
  aisle.oninput = draw
  function zoom(mult: number) {
    camera.zoom = Math.min(12, Math.max(0.5, camera.zoom * mult))
    camera.updateProjectionMatrix()
    draw()
  }
  el('minus').onclick = () => zoom(1 / 1.3)
  el('plus').onclick = () => zoom(1.3)
  canvas.onkeydown = (e) => {
    if (e.key === 'Home') reset()
    else if (['+', '=', '-'].includes(e.key)) zoom(e.key === '-' ? 1 / 1.3 : 1.3)
    else if (e.key.startsWith('Arrow')) {
      const axis = ['ArrowLeft', 'ArrowRight'].includes(e.key)
        ? new Vector3(0, 1, 0)
        : new Vector3(1, 0, 0).applyQuaternion(camera.quaternion)
      camera.position
        .sub(controls.target)
        .applyAxisAngle(axis, ['ArrowLeft', 'ArrowDown'].includes(e.key) ? -0.14 : 0.14)
        .add(controls.target)
      controls.update()
    } else return
    e.preventDefault()
  }
  const ray = new Raycaster(),
    local = new Ray(),
    crossing = new Vector3()
  onTap(canvas, (e) => {
    if (!status.hidden) return
    const rect = canvas.getBoundingClientRect()
    camera.updateMatrixWorld()
    ray.setFromCamera(
      new Vector2((2 * (e.clientX - rect.left)) / w - 1, 1 - (2 * (e.clientY - rect.top)) / h),
      camera,
    )

    if (part >= 0) return
    root.updateMatrixWorld()
    const hit = ray.intersectObjects(root.children.filter((n) => n.visible))[0]
    // A grille is one selectable leaf even where there is daylight between blades.
    {
      local.copy(ray.ray).applyMatrix4(door.matrixWorld.clone().invert())
      const t = (-0.014 - local.origin.z) / local.direction.z
      if (Number.isFinite(t) && t > 0 && (!hit || hit.distance > t)) {
        local.at(t, crossing)
        if (Math.abs(crossing.x - 0.414) < 0.342 && Math.abs(crossing.y - 0.75) < 0.279)
          return view === 1 ? undefined : move(goal ? 0 : 90)
      }
    }
    if (!hit) return
    let node: Object3D = hit.object
    while (node.parent && node.parent !== root) node = node.parent
    if (node === door && view !== 1) return move(goal ? 0 : 90)
    const i = bodies.indexOf(node)
    if (i >= 0) focus(i)
  })
  function resize() {
    w = stage.clientWidth
    h = stage.clientHeight
    renderer.setPixelRatio(Math.min(2, Math.max(1.25, devicePixelRatio)))
    renderer.setSize(w, h, false)
    frameView()
  }
  controls.addEventListener('change', () => {
    draw()
  })
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault()
    message('三维预览已中断，仍可下载模型', true)
  })
  canvas.addEventListener('webglcontextrestored', () => location.reload())
  document.addEventListener('visibilitychange', draw)
  sidebar.removeAttribute('aria-busy')
  enable(true)
  resize()
  reset()
  new ResizeObserver(resize).observe(stage)
  status.hidden = true
  // Restoring the controls expands the page above the download section on phones.
  if (location.hash === '#assets') el('assets').scrollIntoView({ block: 'start' })
}

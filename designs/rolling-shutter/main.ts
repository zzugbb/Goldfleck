import {
  WebGLRenderer,
  Scene,
  OrthographicCamera,
  Mesh,
  ShadowMaterial,
  PlaneGeometry,
  DirectionalLight,
  HemisphereLight,
  PCFSoftShadowMap,
  Vector3,
  Vector2,
  Box3,
  Raycaster,
  PMREMGenerator,
  AnimationMixer,
  LoopOnce,
  type Object3D,
} from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { initial, height, speed, margin, canPass, track, load, shaft } from './motion'
import { surroundings, shipment } from './site'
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
  input = el('height') as HTMLInputElement
const buttons = (key: string) =>
  Array.from(document.querySelectorAll<HTMLButtonElement>('button[data-' + key + ']'))
const parts = buttons('part'),
  views = buttons('view'),
  stops = buttons('stop')
const press = (list: HTMLButtonElement[], value: number) =>
  list.forEach((b, i) => b.setAttribute('aria-pressed', String(i === value)))

const back = el('back'),
  toggle = el('load'),
  hood = el('hood'),
  pass = el('pass') as HTMLButtonElement
const source = document.querySelector<HTMLAnchorElement>('a[download="door.glb"]')!.href
async function read(url: string) {
  const response = await fetch(url)
  if (!response.ok) throw Error('模型读取失败')
  return response.arrayBuffer()
}
function enabled(value: boolean) {
  input.disabled = !value
  document
    .querySelectorAll<HTMLButtonElement>('main button:not(#retry)')
    .forEach((b) => (b.disabled = !value))
}
function message(text: string, retry = false) {
  status.hidden = false
  status.querySelector('span')!.textContent = text
  el('retry').hidden = !retry
  enabled(false)
}
el('retry').onclick = () => location.reload()
enabled(false)
const canvas = document.createElement('canvas')
const context = canvas.getContext('webgl2', { antialias: true, alpha: true })
if (!context) message('无法显示三维预览，仍可下载模型')
else init(context).catch(() => message('模型加载失败，仍可下载文件', true))

async function init(context: WebGL2RenderingContext) {
  const renderer = new WebGLRenderer({ canvas, context, alpha: true, antialias: true })
  canvas.tabIndex = 0
  canvas.setAttribute('aria-label', '使用方向键旋转，加减键缩放，Home 键回到整体')
  stage.append(canvas)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFSoftShadowMap

  const scene = new Scene(),
    camera = new OrthographicCamera(-1, 1, 1, -1, 0.01, 80)
  const controls = new OrbitControls(camera, canvas)
  controls.minZoom = 0.55
  controls.maxZoom = 10
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(await read(source), '')
  const root = gltf.scene.children[0]
  const get = (name: string) => root.getObjectByName(name)!
  const motor = get('Drive'),
    box = get('Control'),
    guide = get('RightGuide'),
    shoe = get('Bottom'),
    drum = get('Drum'),
    shroud = get('Hood')
  const left = get('LeftGuide'),
    conduit = get('Conduit')
  input.parentElement!.style.setProperty('--initial', (100 * initial) / height + '%')
  let side = 1
  const mixer = new AnimationMixer(root),
    action = mixer.clipAction(gltf.animations[0])
  action.setLoop(LoopOnce, 1)
  action.clampWhenFinished = true
  const site = surroundings(),
    rack = shipment()
  const floor = site.getObjectByName('Floor')!
  site.remove(floor)
  scene.add(root, site, rack, floor)
  scene.traverse((o) => {
    if (o instanceof Mesh) {
      o.castShadow = true
      o.receiveShadow = true
      if (o.material.map) o.material.map.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy())
    }
  })
  const env = new RoomEnvironment(),
    pmrem = new PMREMGenerator(renderer)
  scene.environment = pmrem.fromScene(env, 0.035).texture
  scene.environmentIntensity = 0.54
  env.dispose()
  pmrem.dispose()
  const key = new DirectionalLight(0xfff3e0, 2.38)
  key.position.set(-4, 8, 5)
  key.castShadow = true
  key.shadow.mapSize.set(2048, 2048)
  const shade = new Mesh(new PlaneGeometry(36, 36), new ShadowMaterial({ opacity: 0.15 }))
  shade.rotation.x = -Math.PI / 2
  shade.position.y = -0.151
  shade.receiveShadow = true
  scene.add(key, key.target, new HemisphereLight(0xf0faff, 0xd2c7bc, 1.14), shade)
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const meter = el('measure')
  let part = -1,
    view = 0,
    h = initial,
    target = initial,
    covered = true,
    compare = false,
    travel = 0,
    destination = 0
  let forward = true
  let frame = 0,
    last = 0
  const button = (id: string) => el(id) as HTMLButtonElement
  function draw() {
    if (!frame && !document.hidden && !context.isContextLost()) frame = requestAnimationFrame(render)
  }
  function setHeight(value: number) {
    h = Math.min(height, Math.max(0, value))
    if (action.time !== h / speed || !action.isScheduled()) {
      action.reset().play()
      mixer.setTime(h / speed)
    }
    const cm = Math.round(h * 100)
    const display = (cm / 100).toFixed(2)
    input.value = String(cm)
    input.setAttribute('aria-valuetext', display + ' 米')
    el('reading').textContent = display
    const still = target === h
    const key = stops.findIndex((s) => Math.abs(Number(s.dataset.stop) / 100 - h) < 0.0001)
    press(stops, still ? key : -1)
    el('state').textContent = !still
      ? target > h
        ? '上升中'
        : '下降中'
      : key < 0
        ? '已停'
        : stops[key].textContent
    const gap = margin(cm / 100)
    el('gap').textContent =
      gap === 0 ? '恰好齐平' : (gap < 0 ? '差 ' : '余 ') + (Math.abs(gap) / 1000).toFixed(2) + ' m'
    el('gap').classList.toggle('ok', gap > 0)
    const transporting = destination !== travel
    button('pause').disabled = still && !transporting
    el('halt').hidden = still && !transporting
    const occupied = transporting || (travel > 0 && travel < 1)
    input.disabled = occupied
    for (const stop of stops) stop.disabled = occupied
    button('open').disabled = occupied || h === height
    button('close').disabled = occupied || h === 0
    pass.disabled = !canPass(h) || !still
    pass.textContent = !still
      ? '等待停稳'
      : !canPass(h)
        ? gap === 0
          ? '没有余量'
          : '净高不足'
        : travel !== destination
          ? '暂停搬运'
          : travel > 0 && travel < 1
            ? '继续搬运'
            : travel === 1
              ? '退回门前'
              : '演示通过'
  }
  function measure() {
    const direction = camera.position.clone().sub(controls.target).normalize()
    meter.hidden = part !== -1 || h < 0.32 || direction.z < 0.75 || Math.abs(direction.y) > 0.45
    if (meter.hidden) return
    const point = (y: number) => new Vector3(-1.17, y, track).project(camera)
    const a = point(h),
      b = point(0),
      w = stage.clientWidth,
      t = stage.clientHeight
    const x = ((a.x + 1) * w) / 2,
      top = ((1 - a.y) * t) / 2,
      length = ((a.y - b.y) * t) / 2
    meter.hidden = x < 16 || x + 91 > w || top < 51 || top + length > t - 48 || length < 38
    if (
      compare &&
      (Math.abs(direction.x) > 0.06 || (0.74 * t * camera.zoom) / (camera.top - camera.bottom) < 88)
    )
      meter.hidden = true
    meter.style.left = x + 'px'
    meter.style.top = top + 'px'
    meter.style.height = length + 'px'
    meter.querySelector('span')!.textContent = el('reading').textContent + ' m'
  }
  function render(now: number) {
    frame = 0
    const dt = last ? Math.min(0.12, (now - last) / 1000) : 0
    const moving = h !== target || travel !== destination
    if (moving) {
      const approach = (v: number, t: number, step: number) =>
        reduced.matches || Math.abs(t - v) <= step ? t : v + Math.sign(t - v) * step
      travel = approach(travel, destination, dt * 0.37)
      setHeight(approach(h, target, speed * dt))
    }
    rack.position.z = (load.depth / 2 + 0.25) * (1 - 2 * travel)
    controls.update()
    camera.updateMatrixWorld()
    // Reveal the load in profile when the jamb would obscure the opening.
    site.visible = part === -1 && (!compare || Math.abs(camera.position.z - controls.target.z) > 2.4)
    measure()
    renderer.render(scene, camera)
    last = moving ? now : 0
    if (h !== target || travel !== destination) draw()
  }
  const dirs = [
    [0.41, 0.235, 1],
    [0, 0, 1],
    [1, 0.001, 0.00001],
  ]
  function axis(i: number) {
    const special = [
      [0.79, 0.44, 1],
      [1, 0.31, 0.92],
      [-side * 0.86, 0.46, 1],
      [-side * 0.7, 0.44, 1],
      [0.41, 0.28, 1],
      [0.63, 0.09, 1],
    ]
    return new Vector3(...(i === 0 && part >= 0 ? special[part] : dirs[i])).normalize()
  }
  function fit() {
    const w = stage.clientWidth,
      t = stage.clientHeight
    const center = new Vector3(0, 1.82, 0)
    const bounds = new Box3(new Vector3(-2.45, -0.15, -1.73), new Vector3(2.45, 3.91, 1.73))
    if (part >= 0) {
      bounds.setFromObject([drum, motor, side === 1 ? guide : left, shoe, box, conduit][part], true)
      if (part === 5) {
        bounds.expandByObject(box, true)
        bounds.expandByObject(motor, true)
      }
      bounds.getCenter(center)
      if (part === 0) center.set(0, shaft.y - (view === 2 ? 0.065 : 0.15), shaft.z)
      if (part === 0 && view === 2 && w < 420) center.z -= 0.072
      if (part === 2) center.set(side * 1.455, 2.69, 0.061)
      if (part === 3) center.set(side * 1.125, h + 0.065, track)
    }
    const dir = axis(view)
    camera.position.copy(center).addScaledVector(dir, 12)
    camera.lookAt(center)
    camera.updateMatrixWorld(true)
    const projected = new Box3()
    for (const x of [bounds.min.x, bounds.max.x])
      for (const y of [bounds.min.y, bounds.max.y])
        for (const z of [bounds.min.z, bounds.max.z])
          projected.expandByPoint(new Vector3(x, y, z).applyMatrix4(camera.matrixWorldInverse))
    const size = projected.getSize(new Vector3())
    if (part === 0) {
      size.x = view === 2 ? 0.65 : 3.25
      size.y = view === 2 ? 0.64 : Math.max(size.y, 0.94)
    }
    if (part === 2) {
      size.set(0.54, 0.62, 0)
    }
    if (part === 3) {
      size.set(view === 2 ? 0.31 : 0.96, view === 2 ? 0.27 : 0.45, 0)
    }

    const inset = w > t * 1.85 ? Math.min(40, t * 0.13) : Math.min(72, t * 0.19)
    const span = Math.max(((size.x * t) / w) * 1.09, (size.y * t) / (t - 2 * inset))
    camera.zoom = 1
    camera.top = span / 2
    camera.bottom = -span / 2
    camera.left = (-span * w) / t / 2
    camera.right = -camera.left
    camera.updateProjectionMatrix()
    controls.target.copy(center)
    controls.update()
    const extent = part < 0 ? 4.8 : part === 0 || part === 3 ? 2.4 : Math.max(0.4, span)
    key.target.position.copy(center)
    key.position.set(-4, 8, 5).add(center)
    Object.assign(key.shadow.camera, {
      left: -extent,
      right: extent,
      bottom: -extent,
      top: extent,
      near: 0.1,
      far: 28,
    })
    key.shadow.camera.updateProjectionMatrix()
    key.shadow.normalBias = part < 0 ? 0.002 : 0.0003
    key.shadow.bias = part < 0 ? -0.0001 : -0.000018
    press(views, view)
    draw()
  }
  function show() {
    if (stage.getBoundingClientRect().top < -3) stage.scrollIntoView({ block: 'start' })
  }
  function visibility() {
    const all = part === -1
    floor.visible = all
    shade.visible = all
    rack.visible = compare && all
    for (const node of root.children) node.visible = all
    shroud.visible = all && covered
    if (part === 0) {
      get('Curtain').visible = true
      drum.visible = true
    }
    if (part === 1) motor.visible = true
    if (part === 2) {
      get('Guides').visible = true
    }
    if (part === 3) get('Curtain').visible = true
    if (part === 4) box.visible = true
    if (part === 5) motor.visible = box.visible = conduit.visible = true
    left.visible = all || side === -1
    guide.visible = all || side === 1
    for (const child of get('Curtain').children) child.visible = part !== 3 || child === shoe
    back.hidden = all
    hood.hidden = !all
    hood.querySelector('span')!.textContent = covered ? '移开罩壳' : '装回罩壳'
    hood.setAttribute('aria-pressed', String(!covered))
    toggle.setAttribute('aria-checked', String(compare))
    pass.hidden = !compare
    press(parts, part)
  }
  function focus(index: number, angle = index === 0 ? 2 : 0) {
    part = index
    view = angle
    if (index >= 0) {
      compare = false
      travel = destination = 0
      if (index !== 0) h = target = Math.round(h * 100) / 100
    }
    setHeight(h)
    visibility()
    fit()
  }
  function move(value: number, immediate = false) {
    if (part > 0) focus(-1)
    if (travel !== destination || (travel > 0 && travel < 1)) return
    target = value
    setHeight(immediate || reduced.matches ? value : h)
    draw()
  }
  function pause() {
    destination = travel
    target = h = Math.round(h * 100) / 100
    setHeight(h)
    draw()
  }
  function resize() {
    renderer.setPixelRatio(Math.min(2, Math.max(1.5, devicePixelRatio)))
    renderer.setSize(stage.clientWidth, stage.clientHeight, false)
    fit()
  }
  document.addEventListener('visibilitychange', () => {
    last = 0
    draw()
  })
  reduced.addEventListener('change', draw)
  controls.addEventListener('change', () => {
    const dir = camera.position.clone().sub(controls.target).normalize()
    press(
      views,
      dirs.findIndex((_, i) => dir.distanceTo(axis(i)) < 0.001),
    )
    draw()
  })
  parts.forEach(
    (b, i) =>
      (b.onclick = () => {
        side = 1
        focus(i === part ? -1 : i)
        show()
      }),
  )
  views.forEach((b, i) => (b.onclick = () => focus(part, i)))
  stops.forEach(
    (b) =>
      (b.onclick = () => {
        move(Number(b.dataset.stop) / 100, true)
        show()
      }),
  )
  back.onclick = () => focus(-1)
  hood.onclick = () => {
    covered = !covered
    visibility()
    draw()
  }
  toggle.onclick = () => {
    compare = !compare
    travel = destination = 0
    focus(-1)
    show()
  }
  pass.onclick = () => {
    if (travel === destination && Math.abs(camera.position.z - controls.target.z) > 11.95) focus(-1)
    if (travel !== destination) pause()
    else {
      if (travel === 1 || travel === 0) forward = travel === 0
      destination = forward ? 1 : 0
      setHeight(h)
      draw()
    }
    show()
  }
  input.oninput = () => move(Number(input.value) / 100, true)
  input.onchange = show
  button('open').onclick = () => {
    move(height)
    show()
  }
  button('close').onclick = () => {
    move(0)
    show()
  }
  button('pause').onclick = () => {
    pause()
    show()
  }
  button('halt').onclick = pause
  button('reset').onclick = () => focus(-1)
  function zoom(mult: number) {
    camera.zoom = Math.max(controls.minZoom, Math.min(controls.maxZoom, camera.zoom * mult))
    camera.updateProjectionMatrix()
    draw()
  }
  button('plus').onclick = () => zoom(1.32)
  button('minus').onclick = () => zoom(1 / 1.32)
  canvas.onkeydown = (e) => {
    if (e.key === 'Home') focus(-1)
    else if (['+', '=', '-'].includes(e.key)) zoom(e.key === '-' ? 1 / 1.32 : 1.32)
    else if (e.key.startsWith('Arrow')) {
      const v =
        e.key === 'ArrowLeft' || e.key === 'ArrowRight'
          ? new Vector3(0, 1, 0)
          : new Vector3(1, 0, 0).applyQuaternion(camera.quaternion)
      camera.position
        .sub(controls.target)
        .applyAxisAngle(v, ((e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 1) * Math.PI) / 24)
        .add(controls.target)
      controls.update()
    } else return
    e.preventDefault()
  }
  const ray = new Raycaster()
  onTap(canvas, (e) => {
    if (part !== -1) return
    const r = canvas.getBoundingClientRect()
    const at = (dx = 0) => {
      ray.setFromCamera(
        new Vector2((2 * (e.clientX + dx - r.left)) / r.width - 1, 1 - (2 * (e.clientY - r.top)) / r.height),
        camera,
      )
      return ray.intersectObjects([root, site, rack, floor]).find(({ object }) => {
        for (let o: Object3D | null = object; o; o = o.parent) if (!o.visible) return false
        return true
      })
    }
    const hit = at()
    if (!hit) return
    // At overview scale each conduit may be thinner than one pixel. Only
    // widen a miss on the wall, and still test the nearest visible surface.
    if (hit.object.parent === site) {
      const radius = e.pointerType === 'touch' ? 6 : 3
      for (let px = 1; px <= radius; px++) {
        if (at(px)?.object.parent === conduit || at(-px)?.object.parent === conduit) return focus(5)
      }
      return
    }
    let o: Object3D | null = hit.object
    while (o) {
      if (o === shoe || o === get('Guides')) {
        side = hit.point.x < 0 ? -1 : 1
        return focus(o === shoe ? 3 : 2)
      }
      if (o === conduit) return focus(5)
      if (o === motor) return focus(1)
      if (o === box) return focus(4)
      if (o === drum || o === get('Curtain') || o === shroud || o === get('Brackets')) return focus(0)
      o = o.parent
    }
  })
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault()
    message('三维预览已中断，仍可下载模型', true)
  })
  canvas.addEventListener('webglcontextrestored', () => location.reload())
  enabled(true)
  focus(-1)
  resize()
  new ResizeObserver(resize).observe(stage)
  status.hidden = true
}

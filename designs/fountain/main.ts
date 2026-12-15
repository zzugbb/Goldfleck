import {
  WebGLRenderer,
  Color,
  Scene,
  PerspectiveCamera,
  Mesh,
  PlaneGeometry,
  ShadowMaterial,
  DirectionalLight,
  HemisphereLight,
  PointLight,
  PCFSoftShadowMap,
  Vector3,
  CylinderGeometry,
  Box3,
  MeshStandardMaterial,
  Vector2,
  Raycaster,
  PMREMGenerator,
  type Object3D,
} from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { createWater } from './water'
import { normalHeight, maxHeight, minHeight, range, water, spacing, lift, outlet, ports } from './layout'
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
  modes = buttons('mode')
const press = (list: HTMLButtonElement[], value: number) =>
  list.forEach((b, i) => b.setAttribute('aria-pressed', String(i === value)))

const tones = buttons('tone')
const back = el('back')
input.min = String(minHeight)
input.max = String(maxHeight)
input.value = String(normalHeight)
const source = document.querySelector<HTMLAnchorElement>('a[download="fountain.glb"]')!.href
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
  renderer.shadowMap.autoUpdate = false
  const scene = new Scene(),
    camera = new PerspectiveCamera(30, 1, 0.35, 1600)
  const controls = new OrbitControls(camera, canvas)

  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(await read(source), '')
  const root = gltf.scene.children[0]
  const get = (id: string) => root.getObjectByName(id)!
  const basin = get('Basin'),
    stations = get('Stations'),
    jet = get('Jet2')
  const [head, lamp, mounts] = jet.children
  const objects = [basin, head, lamp, get('Overflow'), get('Collector'), jet]
  get('StillWater').removeFromParent()
  const waterFX = createWater(),
    u = waterFX.uniforms
  scene.add(waterFX.root)
  const lamps = new Set<MeshStandardMaterial>()
  root.traverse((o) => {
    if (o instanceof Mesh) {
      o.castShadow = !o.material.transparent
      o.receiveShadow = true
      if (o.material.name === 'Emitter') lamps.add(o.material)
      if (o.material.transparent) o.material.depthWrite = false
      if (o.material.map) o.material.map.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy())
    }
  })
  const key = new DirectionalLight(0xffefda, 3.2),
    sky = new HemisphereLight(0xfffcf7, 0xe0d2c7, 1.47)
  key.position.set(-13, 12, 9)
  key.castShadow = true
  key.shadow.mapSize.set(2048, 2048)

  const shadow = new Mesh(new PlaneGeometry(96, 96), new ShadowMaterial({ opacity: 0.28 }))
  shadow.rotation.x = -Math.PI / 2
  shadow.receiveShadow = true
  scene.add(root, key, key.target, sky, shadow)
  const env = new RoomEnvironment(),
    pmrem = new PMREMGenerator(renderer)
  scene.environment = pmrem.fromScene(env, 0.04).texture
  pmrem.dispose()
  env.dispose()

  const pools = range.map((i) => {
    const l = new PointLight(0xffffff, 1, 1.43)
    l.position.set(i * spacing, 0.36, 0)
    scene.add(l)
    return l
  })
  let part = -1,
    view = 0,
    night = true,
    pump = true,
    power = true,
    tone = 0
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  let frame = 0,
    last = 0,
    dirty = true
  function draw() {
    if (!frame && !document.hidden && !context.isContextLost()) frame = requestAnimationFrame(render)
  }
  function render(now: number) {
    frame = 0
    const running = part === -1 && !reduced.matches && (pump || u.wake.value > 0)
    const dt = last ? Math.min(0.12, (now - last) / 1000) : 0
    last = running ? now : 0
    if (running) u.tick.value += dt
    const target = pump ? 1 : 0
    const move = (value: number, target: number, rate: number) =>
      running ? value + Math.sign(target - value) * Math.min(Math.abs(value - target), dt * rate) : target
    u.flow.value = move(u.flow.value, target, 3.8)
    u.wake.value = move(u.wake.value, target, pump ? 1.8 : 0.6)
    u.level.value = move(u.level.value, Number(input.value), 2.6)
    waterFX.update(running ? dt : null)
    waterFX.spray.visible = u.flow.value > 0 || u.wake.value > 0
    if (dirty) renderer.shadowMap.needsUpdate = true
    dirty = false
    renderer.render(scene, camera)
    if (running && (pump || u.wake.value > 0)) draw()
    else last = 0
  }
  document.addEventListener('visibilitychange', () => {
    last = 0
    draw()
  })
  reduced.addEventListener('change', draw)
  function lighting() {
    const tint = new Color([0x49d9ff, 0xffbb64, 0xaf82ff][tone])
    stage.classList.toggle('night', night)
    press(modes, +night)
    press(tones, tone)
    u.night.value = +night
    u.power.value = +power
    u.tint.value.copy(tint)
    key.intensity = night ? (part >= 0 ? 1.4 : 0.79) : 2.65
    sky.intensity = night ? 0.48 : 1.1
    key.color.set(night ? 0xaccaff : 0xfff4e5)
    sky.color.set(night ? 0x7d9ed1 : 0xe8f9ff)
    scene.environmentIntensity = night ? (part >= 0 ? 0.4 : 0.25) : 0.51
    for (const l of pools) {
      l.color.copy(tint)
      l.visible = power && part === -1
      l.intensity = night ? 0.52 : 0.112
    }
    for (const m of lamps) {
      m.emissive.copy(tint)
      m.emissiveIntensity = power ? (night ? 3.5 : 1.5) : 0
      m.color.set(power ? tint : 0xeddfb9)
    }
    draw()
  }

  const dirs = [
    [-0.39, 0.49, 1],
    [0, 0.075, 1],
    [0, 1, 0.00001],
  ]
  function axis(i: number) {
    if (i === 0 && part === 5) return new Vector3(-0.55, 0.43, -1).normalize()
    return new Vector3(...(i === 0 && part > 0 ? [0.4, part === 1 ? 0.84 : 1.13, 1] : dirs[i])).normalize()
  }
  function frameView() {
    const w = stage.clientWidth,
      h = stage.clientHeight
    const box =
      part < 0
        ? new Box3(new Vector3(-4.44, 0, -1.94), new Vector3(4.44, water + maxHeight, 1.94))
        : new Box3().setFromObject(objects[part], true)
    const center = box.getCenter(new Vector3())
    const distance = box.getSize(new Vector3()).length() * (view === 0 ? 1.69 : 5)
    const dir = axis(view)
    camera.position.copy(dir).multiplyScalar(distance).add(center)
    camera.lookAt(center)
    camera.updateMatrixWorld(true)
    const fit = new Box3()
    for (const x of [box.min.x, box.max.x])
      for (const y of [box.min.y, box.max.y])
        for (const z of [box.min.z, box.max.z]) {
          const q = new Vector3(x, y, z).applyMatrix4(camera.matrixWorldInverse)
          q.multiplyScalar(-distance / q.z)
          fit.expandByPoint(q)
        }
    const size = fit.getSize(new Vector3()),
      offset = fit.getCenter(new Vector3())
    offset.z = 0
    offset.applyQuaternion(camera.quaternion)
    center.add(offset)
    camera.position.add(offset)
    camera.aspect = w / h
    const margin = Math.min(h * 0.19, 62)
    camera.fov =
      (360 / Math.PI) *
      Math.atan(
        Math.max(size.x / (camera.aspect * (part < 0 ? 0.958 : 0.85)), (size.y * h) / (h - 2 * margin)) /
          (2 * distance),
      )
    camera.near = distance * 0.012
    camera.far = distance * 8
    camera.updateProjectionMatrix()
    controls.target.copy(center)
    controls.maxDistance = distance * 3.5
    controls.minDistance = distance * 0.1
    controls.update()
    stage.classList.remove('adjusted')
    press(views, view)
    draw()
  }
  function choose(index: number, angle = 0) {
    part = index
    view = angle
    press(parts, index)
    back.hidden = index < 0
    stage.classList.toggle('inspecting', index >= 0)
    basin.visible = index <= 0 || index === 3 || index === 4
    for (const child of basin.children) child.visible = index <= 0 || child === objects[index]
    const assembled = index < 0 || index === 5
    stations.visible = assembled || index === 1 || index === 2
    for (const child of stations.children) child.visible = index < 0 || child === jet
    head.visible = assembled || index === 1
    lamp.visible = assembled || index === 2
    mounts.visible = assembled
    waterFX.root.visible = index < 0
    const bounds = new Box3().setFromObject(objects[Math.max(0, index)], true)
    shadow.position.y = index <= 0 ? -0.002 : bounds.min.y - 0.0004
    // The exposed drain pipes are cut at grade. Avoid a floating grate shadow far below its flange.
    shadow.visible = index !== 4 && index !== 3
    const extent = index <= 0 ? 5.3 : bounds.getSize(new Vector3()).length() * 0.7
    bounds.getCenter(key.target.position)
    key.position.set(-13, 12, 9).add(key.target.position)
    Object.assign(key.shadow.camera, {
      left: -extent,
      right: extent,
      top: extent,
      bottom: -extent,
      near: 0.1,
      far: 45,
    })
    key.shadow.camera.updateProjectionMatrix()
    key.shadow.normalBias = index <= 0 ? 0.001 : 0.00015
    key.shadow.bias = index <= 0 ? -0.00013 : -0.000008
    dirty = true
    lighting()
    frameView()
  }
  function resize() {
    renderer.setPixelRatio(Math.min(Math.max(1.4, devicePixelRatio), 2))
    renderer.setSize(stage.clientWidth, stage.clientHeight, false)
    u.viewport.value = canvas.height
    frameView()
  }
  const show = () => {
    if (stage.getBoundingClientRect().top < -3) stage.scrollIntoView({ block: 'start' })
  }
  controls.addEventListener('change', () => {
    stage.classList.add('adjusted')
    const d = camera.position.clone().sub(controls.target).normalize()
    press(
      views,
      dirs.findIndex((_, i) => d.distanceTo(axis(i)) < 0.001),
    )
    draw()
  })
  parts.forEach(
    (button, i) =>
      (button.onclick = () => {
        choose(i === part ? -1 : i)
        show()
      }),
  )
  views.forEach((button, i) => (button.onclick = () => choose(part, i)))
  modes.forEach(
    (button, i) =>
      (button.onclick = () => {
        night = !!i
        lighting()
      }),
  )
  back.onclick = () => choose(-1)
  el('reset').onclick = () => choose(-1)
  for (const id of ['minus', 'plus'])
    el(id).onclick = () => {
      camera.position
        .sub(controls.target)
        .multiplyScalar(id === 'plus' ? 1 / 1.34 : 1.34)
        .add(controls.target)
      controls.update()
      draw()
    }
  canvas.onkeydown = (e) => {
    if (e.key === 'Home') choose(-1)
    else if (['+', '=', '-'].includes(e.key)) el(e.key === '-' ? 'minus' : 'plus').click()
    else if (e.key.startsWith('Arrow')) {
      const axis =
        e.key === 'ArrowLeft' || e.key === 'ArrowRight'
          ? new Vector3(0, 1, 0)
          : new Vector3(1, 0, 0).applyQuaternion(camera.quaternion)
      const sign = e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? 1 : -1
      camera.position
        .sub(controls.target)
        .applyAxisAngle(axis, (sign * Math.PI) / 24)
        .add(controls.target)
      controls.update()
    } else return
    e.preventDefault()
  }

  const ray = new Raycaster()
  // Fill the grate slots and central bores for picking only. A nearer surface still wins.
  const slots = new Mesh(new PlaneGeometry(0.64, 0.206))
  slots.position.copy(objects[4].position)
  slots.position.y += 0.0185
  slots.rotation.x = -Math.PI / 2
  slots.updateMatrixWorld()
  const core = new Mesh(new CylinderGeometry(ports[0].radius, ports[0].radius, 1, 20))
  onTap(canvas, (e) => {
    if (part !== -1) return
    const r = canvas.getBoundingClientRect()
    ray.setFromCamera(
      new Vector2((2 * (e.clientX - r.left)) / r.width - 1, 1 - (2 * (e.clientY - r.top)) / r.height),
      camera,
    )
    const hit = ray.intersectObject(root)[0]
    const slot = ray.intersectObject(slots)[0]
    const onGrate = slot && (!hit || slot.distance < hit.distance)
    for (const i of range) {
      const top = outlet + (water + lift(i, u.level.value) - outlet) * u.flow.value ** 2
      core.scale.y = top - outlet + 0.02
      core.position.set(i * spacing, top - core.scale.y / 2, 0)
      core.updateMatrixWorld()
      const volume = ray.intersectObject(core)[0]
      if (volume && volume.distance < (onGrate ? slot.distance : (hit?.distance ?? Infinity)))
        return choose(1)
    }
    if (onGrate) return choose(4)
    let o: Object3D | null = hit?.object ?? null
    while (o) {
      if (o === objects[3]) return choose(3)
      if (o === objects[4]) return choose(4)
      if (o === basin) return choose(0)
      if (o.parent?.parent === stations)
        return choose(o === o.parent.children[2] ? 5 : o === o.parent.children[1] ? 2 : 1)
      o = o.parent
    }
  })
  function preview(allowLamp = false) {
    if (part >= 0 && !(allowLamp && (part === 2 || part === 5))) choose(-1)
    lighting()
    show()
  }
  function updateReading() {
    el('reading').textContent = Number(input.value).toFixed(1) + ' m'
  }
  updateReading()
  input.oninput = () => {
    updateReading()
    if (!pump) {
      pump = true
      el('pump').setAttribute('aria-checked', 'true')
    }
    if (part >= 0) choose(-1)
    draw()
  }
  input.onchange = show
  el('pump').onclick = () => {
    pump = !pump
    el('pump').setAttribute('aria-checked', String(pump))
    preview()
  }
  function setPower(on: boolean) {
    power = on
    el('power').setAttribute('aria-checked', String(power))
    preview(true)
  }
  el('power').onclick = () => setPower(!power)
  tones.forEach(
    (b, i) =>
      (b.onclick = () => {
        tone = i
        setPower(true)
      }),
  )
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault()
    message('三维预览已中断，仍可下载模型', true)
  })
  canvas.addEventListener('webglcontextrestored', () => location.reload())
  choose(-1)
  resize()
  new ResizeObserver(resize).observe(stage)
  status.hidden = true
  enabled(true)
}

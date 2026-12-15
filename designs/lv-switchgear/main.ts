import {
  WebGLRenderer,
  Scene,
  OrthographicCamera,
  Mesh,
  type MeshStandardMaterial,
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
import {
  cabinets,
  center,
  hasDrawers,
  bay,
  tiers,
  circuit,
  stroke,
  swing,
  radians,
  front,
  portZ,
  meterY,
} from './layout'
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
const range = el('travel') as HTMLInputElement,
  level = el('level') as HTMLSelectElement
const buttons = (key: string) =>
  Array.from(document.querySelectorAll<HTMLButtonElement>('[data-' + key + ']'))
const parts = buttons('part'),
  views = buttons('view'),
  list = el('list')
const pressed = (node: HTMLElement, on: boolean) => node.setAttribute('aria-pressed', String(on))
const source = document.querySelector<HTMLAnchorElement>('a[download="switchboard.glb"]')!.href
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
}
el('retry').onclick = () => location.reload()
enable(false)
const canvas = document.createElement('canvas')
const context = canvas.getContext('webgl2', { antialias: true, alpha: true })
if (!context) message('无法显示三维预览，仍可下载模型')
else init(context).catch(() => message('模型加载失败，仍可下载文件', true))

async function init(context: WebGL2RenderingContext) {
  const renderer = new WebGLRenderer({ canvas, context, alpha: true, antialias: true })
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
  scene.environmentIntensity = 0.61
  env.dispose()
  pmrem.dispose()
  const key = new DirectionalLight(0xfff5e9, 2.34)
  key.position.set(3, 5, 4)
  key.target.position.y = 1
  key.castShadow = true
  key.shadow.mapSize.set(2048, 2048)
  Object.assign(key.shadow.camera, { left: -3.1, right: 3.1, top: 3.1, bottom: -3.1, near: 0.1, far: 12 })
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.normalBias = 0.00085
  key.shadow.bias = -0.00016
  key.shadow.radius = 3
  const floor = new Mesh(new PlaneGeometry(30, 30), new ShadowMaterial({ opacity: 0.12 }))
  floor.rotation.x = -Math.PI / 2
  floor.position.y = -0.0005
  floor.receiveShadow = true
  scene.add(root, key, key.target, new HemisphereLight(0xe6f4ff, 0xf7ead9, 1.05), floor)
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const btn = (id: string) => el(id) as HTMLButtonElement
  range.max = String(stroke)
  const rows = cabinets.map((c, i) => {
    const b = document.createElement('button')
    const mark = document.createElement('b'),
      destination = document.createElement('span')
    mark.textContent = 'LV-' + c.id.slice(2)
    destination.textContent = hasDrawers(i) ? circuit(i, 1) : c.code
    b.append(mark, c.title, destination)
    b.setAttribute('aria-description', '回路去向 · ' + c.load)
    list.append(b)
    b.onclick = () => select(i)
    const group = find(c.id),
      door = find(c.id + 'Door'),
      meter = find(c.id + 'Meter')
    const drawers = hasDrawers(i) ? tiers.map((_, j) => find(c.id + 'Drawer' + j)) : []
    const tags: MeshStandardMaterial[] = []
    group.traverse((o) => {
      if (o instanceof Mesh && o.material.name === 'Petrol blue' && o.parent?.name === c.id + 'FrameShell') {
        o.material = o.material.clone()
        tags.push(o.material)
      }
    })
    return {
      group,
      b,
      door,
      meter,
      drawers,
      tags,
      angle: 0,
      slides: drawers.map<number>((_, j) => (i === 2 && j === 1 ? stroke : 0)),
    }
  })
  let selected = 2,
    tier = 1,
    view = 0,
    part = -1,
    reverse = false,
    opened = false,
    goal = stroke
  let frame = 0,
    w = 0,
    h = 0,
    last = 0
  const home = new Vector3()
  const returning = () =>
    rows.some((r, i) => r.slides.some((n, j) => (i !== selected || j !== tier) && n > 0))
  function draw() {
    if (!frame && !document.hidden && !context.isContextLost()) frame = requestAnimationFrame(render)
  }
  const step = (n: number, to: number, max: number) =>
    reduced.matches ? to : n + Math.sign(to - n) * Math.min(max, Math.abs(n - to))
  function render(now: number) {
    frame = 0
    const dt = Math.min(50, Math.max(1, now - last))
    last = now
    let moving = false
    // Other drawers return to their own stops before a new one moves out.
    const busy = !reduced.matches && returning()
    rows.forEach((r, i) => {
      const a = opened && i === selected ? swing : 0
      r.angle = step(r.angle, a, 0.16 * dt)
      r.door.rotation.y = radians(i, r.angle)
      if (r.angle !== a) moving = true
      r.slides.forEach((n, j) => {
        const end = i === selected && j === tier ? goal : 0
        const value = step(n, busy ? 0 : end, dt * 0.55)
        // Follow the isolated unit without changing the stroke on entry or exit.
        if (part === 2 && i === selected && j === tier) {
          const delta = (value - n) / 1000
          controls.target.z += delta
          camera.position.z += delta
        }
        r.slides[j] = value
        r.drawers[j].position.z = value / 1000
        if (value !== end) moving = true
      })
    })
    const n = Math.round(rows[selected].slides[tier] ?? 0)
    if (!range.matches(':active')) range.value = String(n)
    el('reading').textContent = n + ' mm'
    range.setAttribute('aria-valuetext', n + ' 毫米')
    floor.visible = part < 0 && camera.position.y > controls.target.y
    renderer.render(scene, camera)
    if (moving) draw()
  }
  const label = () => cabinets[selected].id.replace('LV', 'LV-')
  function sync() {
    rows.forEach((r, i) => {
      pressed(r.b, i === selected)

      for (const tag of r.tags) {
        const active = i === selected
        tag.color.set(active ? 0x007878 : 0x354955)
        tag.emissive.set(active ? 0x002a28 : 0)
      }
    })
    const pull = hasDrawers(selected)
    level.parentElement!.hidden = range.parentElement!.hidden = btn('slide').hidden = !pull
    if (pull) {
      level.replaceChildren(
        ...[2, 1, 0].map(
          (j) =>
            new Option(
              ['下', '中', '上'][j] + '层 · ' + circuit(selected, j) + (j === 1 ? '' : ' 备用'),
              String(j),
            ),
        ),
      )
      level.value = String(tier)
    }

    btn('door').setAttribute('aria-expanded', String(opened))
    const room = pull ? '电缆室' : '下柜门'
    btn('door').textContent = (opened ? '关闭' : '打开') + room
    btn('slide').textContent = goal === 0 ? '抽出单元' : '收回单元'
    const names = [
      '多功能仪表',
      '柜顶进出线',
      pull ? '抽屉单元' : selected === 4 ? '备用面板' : '主断路器',
      pull ? '电缆室' : '下部隔室',
    ]
    parts.forEach((b, i) => {
      b.innerHTML = '<b>0' + (i + 1) + '</b>' + names[i]
      pressed(b, i === part || (part === 4 && i === 2))
    })
    const flip = part === 0 || (part === 2 && pull)
    btn('reverse').hidden = !flip
    btn('tray').hidden = !(pull && (part === 2 || part === 4))
    btn('tray').textContent = part === 4 ? '看抽屉' : '看托架'
    btn('reverse').textContent = reverse ? '看正面' : '看背面'
    el('back').hidden = part < 0 && view !== 2
    caption.hidden = part < 0 && view !== 2
    caption.textContent =
      label() +
      ' · ' +
      ((part === 2 || part === 4) && pull ? circuit(selected, tier) + ' · ' : '') +
      (part < 0 ? cabinets[selected].title : part === 4 ? '固定托架' : names[part]) +
      (reverse ? '背面' : '')
    stage.querySelector<HTMLElement>('.hint')!.hidden = !el('back').hidden
    draw()
  }
  function frameView() {
    const r = rows[selected],
      c = cabinets[selected],
      x = center(selected),
      u = x + bay(selected),
      pull = hasDrawers(selected)
    let aim = [0, 1100, 60],
      dir = [0.47, 0.33, 1],
      sx = 4490,
      sy = 2990
    if (view === 1) {
      dir = [0, 0, 1]
      sy = 2300
      sx = 4240
    }
    if (view === 2) {
      aim = [x, 1100, 140]
      dir = [pull ? -0.34 : 0.37, 0.27, 1]
      sx = 1790
      sy = 2660
    }
    if (part === 0) {
      aim = [u - 106, meterY, front - 30]
      dir = reverse ? [0.6, 0.27, -1] : [0.28, 0.16, 1]
      sx = 218
      sy = 166
    }
    if (part === 1) {
      aim = [c.port, 2160, portZ]
      dir = [0.25, 1, 0.46]
      sx = 562
      sy = 440
    }
    if (part === 2 && pull) {
      aim = [u, tiers[tier], 160 + r.slides[tier]]
      dir = reverse ? [0.55, 0.54, -1] : [0.61, 0.78, 1]
      sx = 1060
      sy = 954
    } else if (part === 2) {
      aim = [x, 1150, 430]
      dir = [0.24, 0.2, 1]
      sx = selected === 4 ? 780 : 630
      sy = selected === 4 ? 680 : 476
    }
    if (part === 4) {
      aim = [u, tiers[tier] - 48, 76]
      dir = [0.39, 0.62, 1]
      sx = 852
      sy = 738
    }
    if (part === 3) {
      aim = pull ? [x + 300, 966, 160] : [x, 550, 165]
      dir = pull ? [-0.12, 0.08, 1] : [0.17, 0.17, 1]
      sx = pull ? 672 : 1160
      sy = pull ? 927 : 951
    }
    controls.target.set(...(aim as [number, number, number])).multiplyScalar(0.001)
    home.set(...(dir as [number, number, number])).normalize()
    camera.position.copy(home).multiplyScalar(7).add(controls.target)
    // Both limits must be expressed in vertical camera units. In portrait
    // the available width, not the height, controls how far to zoom out.
    const margin = part >= 0 || view === 2 ? (h < 370 ? 148 : 202) : h < 370 ? 116 : 154
    const span = 0.001 * Math.max((sy * h) / Math.max(h - margin, 98), (sx * h) / Math.max(160, w - 36))
    camera.zoom = 1
    camera.left = -(camera.right = (span * w) / h / 2)
    camera.bottom = -(camera.top = span / 2)
    camera.updateProjectionMatrix()
    controls.update()
    views.forEach((b, i) => pressed(b, part < 0 && i === view))
    draw()
  }
  function reveal() {
    const rect = stage.getBoundingClientRect()
    if (rect.top < 0 || rect.bottom > innerHeight) stage.scrollIntoView({ block: 'start' })
  }
  function focus(v: number, index = -1, flip = false) {
    part = index
    view = v
    reverse = flip
    if (index === 3) opened = true
    for (const [i, r] of rows.entries()) {
      r.group.visible = i === selected || (part < 0 && view !== 2)
      r.group.traverse((o) => {
        if (o !== r.group) o.visible = true
      })
    }
    const r = rows[selected]
    if (part === 0 || part === 4 || (part === 2 && hasDrawers(selected))) {
      const isolate =
        part === 0 ? r.meter : part === 4 ? find(cabinets[selected].id + 'Tray' + tier) : r.drawers[tier]
      r.group.traverse((o) => {
        if (o instanceof Mesh) o.visible = false
      })
      isolate.traverse((o) => (o.visible = true))
    }
    sync()
    frameView()
  }
  function select(i: number, j = 1) {
    const changed = i !== selected
    if (changed) {
      opened = false
      goal = 0
    }
    selected = i
    tier = j
    focus(view)
    reveal()
  }
  function action() {
    if (part >= 0) focus(2)
    else sync()
    reveal()
  }
  btn('door').onclick = () => {
    opened = !opened
    action()
  }
  btn('slide').onclick = () => {
    goal = goal === 0 ? stroke : 0
    action()
  }
  range.oninput = () => {
    goal = Number(range.value)
    if (!returning()) rows[selected].slides[tier] = goal
    if (part >= 0) focus(2)
    btn('slide').textContent = goal ? '收回单元' : '抽出单元'
    draw()
  }
  range.onchange = () => {
    if (!range.matches(':focus-visible')) reveal()
  }
  level.onchange = () => {
    tier = Number(level.value)
    goal = stroke
    if (part === 2 || part === 4) {
      focus(view, part, reverse)
      reveal()
    } else action()
  }
  parts.forEach(
    (b, i) =>
      (b.onclick = () => {
        focus(view, i)
        reveal()
      }),
  )
  views.forEach((b, i) => (b.onclick = () => focus(i)))
  btn('tray').onclick = () => focus(view, part === 4 ? 2 : 4)
  btn('reverse').onclick = () => focus(view, part, !reverse)
  btn('back').onclick = btn('reset').onclick = () => focus(0)
  function zoom(mult: number) {
    camera.zoom = Math.min(12, Math.max(0.5, camera.zoom * mult))
    camera.updateProjectionMatrix()
    draw()
  }
  btn('minus').onclick = () => zoom(1 / 1.3)
  btn('plus').onclick = () => zoom(1.3)
  canvas.onkeydown = (e) => {
    if (e.key === 'Home') focus(0)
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
  const ray = new Raycaster()
  onTap(canvas, (e) => {
    if (part >= 0) return
    const rect = canvas.getBoundingClientRect()
    camera.updateMatrixWorld()
    root.updateMatrixWorld()
    ray.setFromCamera(
      new Vector2(((e.clientX - rect.left) * 2) / w - 1, 1 - ((e.clientY - rect.top) * 2) / h),
      camera,
    )
    const hit = ray.intersectObjects(rows.filter((r) => r.group.visible).map((r) => r.group))[0]
    if (!hit) return
    const parents = new Set<Object3D>()
    for (let n: Object3D | null = hit.object; n; n = n.parent) parents.add(n)
    const i = rows.findIndex((r) => parents.has(r.group))
    if (i < 0) return
    const r = rows[i],
      j = r.drawers.findIndex((d) => parents.has(d)),
      shelf = hasDrawers(i) ? tiers.findIndex((_, k) => parents.has(find(cabinets[i].id + 'Tray' + k))) : -1
    if (selected !== i) {
      select(i, j < 0 ? 1 : j)
      return
    }
    if (parents.has(r.door)) btn('door').click()
    else if (parents.has(r.meter)) focus(view, 0)
    else if (j >= 0) {
      if (j === tier && r.slides[j] === stroke && goal === stroke) focus(view, 2)
      else {
        tier = j
        goal = stroke
        action()
      }
    } else if (shelf >= 0) {
      if (tier !== shelf) goal = 0
      tier = shelf
      focus(view, 4)
    } else if (hit.point.y > 2.17) focus(view, 1)
    else focus(2)
  })
  function resize() {
    w = stage.clientWidth
    h = stage.clientHeight
    renderer.setPixelRatio(Math.min(2, Math.max(1.25, devicePixelRatio)))
    renderer.setSize(w, h, false)
    frameView()
  }
  controls.addEventListener('change', () => {
    const d = camera.position.clone().sub(controls.target).normalize()
    views.forEach((b, i) => pressed(b, part < 0 && i === view && d.dot(home) > 0.99999))
    draw()
  })
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault()
    message('三维预览已中断，仍可下载模型', true)
  })
  canvas.addEventListener('webglcontextrestored', () => location.reload())
  document.addEventListener('visibilitychange', draw)
  document.querySelector('aside')!.removeAttribute('aria-busy')
  enable(true)
  resize()
  focus(0)
  new ResizeObserver(resize).observe(stage)
  status.hidden = true
}

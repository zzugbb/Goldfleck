import {
  ACESFilmicToneMapping,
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
import { fans, pitch, levels, num, angle, advance, pose, max, base, ports } from './layout'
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
  views = buttons('view'),
  list = el('levels')
const pressed = (node: HTMLElement, on: boolean) => node.setAttribute('aria-pressed', String(on))
const source = document.querySelector<HTMLAnchorElement>('a[download="ups-cabinet.glb"]')!.href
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
  key.position.set(3, 5, 4)
  key.target.position.y = 1
  key.castShadow = true
  key.shadow.mapSize.set(2048, 2048)
  Object.assign(key.shadow.camera, { left: -3.1, right: 3.1, top: 3.1, bottom: -3.1, near: 0.1, far: 12 })
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.normalBias = 0.00085
  key.shadow.bias = -0.00016
  key.shadow.radius = 3
  const floor = new Mesh(new PlaneGeometry(30, 30), new ShadowMaterial({ opacity: 0.14 }))
  floor.rotation.x = -Math.PI / 2
  floor.position.y = -0.0005
  floor.receiveShadow = true
  scene.add(root, key, key.target, new HemisphereLight(0xe6f4ff, 0xf7ead9, 1.05), floor)
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const motion = { current: 4, wanted: 4, value: max, goal: max }
  const cells = Array.from({ length: levels }, (_, i) => find('Power' + num(i)))
  const trays = cells.map((_, i) => find('Guide' + num(i)))
  const door = find('Door'),
    landing = find('Landing'),
    circuit = find('Circuit')
  const sidebar = document.querySelector('aside')!
  let part = -1,
    view = 0,
    cut = false,
    reverse = false,
    fan = 1,
    port = -1,
    top = false
  let bank: Object3D | undefined
  let frame = 0,
    w = 0,
    h = 0,
    last = 0
  const home = new Vector3()
  function draw() {
    if (!frame && !document.hidden && !context.isContextLost()) frame = requestAnimationFrame(render)
  }
  const tierButtons = cells.map((_, i) => {
    const b = document.createElement('button')
    b.textContent = num(i)
    b.setAttribute('aria-label', '第 ' + num(i) + ' 层')
    b.onclick = () => choose(i)
    list.append(b)
    return b
  })
  const routes = ports.map(({ label, load }, i) => {
    const b = document.createElement('button')
    const n = document.createElement('b'),
      id = document.createElement('span')
    n.textContent = num(Math.min(4, i))
    id.textContent = label
    b.append(n, load, id)
    b.onclick = () => selectPort(i)
    el('ports').append(b)
    return b
  })
  function render(now: number) {
    frame = 0
    advance(motion, now - last, reduced.matches)
    last = now
    const { turn, slide } = pose(motion.value)
    if (door.rotation.y !== angle(turn)) renderer.shadowMap.needsUpdate = true
    door.rotation.y = angle(turn)
    cells.forEach((o, i) => {
      const z = i === motion.current ? slide / 1000 : 0
      if ((part === 0 || part === 1) && i === motion.wanted) {
        const delta = z - o.position.z
        controls.target.z += delta
        camera.position.z += delta
      }
      if (o.position.z !== z) renderer.shadowMap.needsUpdate = true
      o.position.z = z
    })
    const switching = motion.current !== motion.wanted
    const label = switching
      ? '收回第 ' + num(motion.current) + ' 层'
      : turn < 90
        ? '柜门 ' + turn + '°'
        : !slide
          ? '柜门已开'
          : motion.value === motion.goal
            ? '已抽出'
            : motion.value < motion.goal
              ? '抽出中'
              : '收回中'
    if (!range.matches(':active')) range.value = String(motion.value)
    range.setAttribute('aria-valuetext', label + '，抽出 ' + slide + ' 毫米')
    el('reading').textContent = String(slide)
    el('state').textContent = label
    stops.forEach((b) => pressed(b, !switching && Number(b.dataset.stop) === motion.value))
    floor.visible = part < 0 && camera.position.y > controls.target.y && !(view === 2 && (top || port >= 0))
    renderer.render(scene, camera)
    if (switching || motion.value !== motion.goal) draw()
  }
  function frameView() {
    let aim = [0, 1050, 240],
      dir = [0.54, 0.27, 1],
      sx = 1900,
      sy = 2570
    const i = motion.wanted
    if (view === 1) {
      aim = [0, 1050, 0]
      dir = [0, 0, 1]
      sx = 1000
      sy = 2250
    }
    if (cut && view === 0) dir = [1, 0.32, 0.75]
    if (view === 2) {
      aim = [0, 1060, 20]
      dir = [0.4, 0.35, 1]
      sx = 4460
      sy = 2980
      if (top) {
        aim = [0, 2100, 0]
        dir = [0, 1, 0.0001]
        sx = 4350
        sy = 1450
      }
      if (port >= 0) {
        const { x, z } = ports[port]
        aim = [x, 2092, z]
        dir = [0.2, 1, 0.42]
        sx = 620
        sy = 460
      }
    }
    const z = cells[i].position.z * 1000
    if (part === 0) {
      aim = [0, base(i) + 64, 40 + z]
      dir = reverse ? [0.38, 0.28, -1] : [0.44, 0.38, 1]
      sx = 900
      sy = 538
    }
    if (part === 1) {
      aim = [fans[fan], base(i) + 64, 429 + z]
      dir = reverse ? [0.5, 0.25, -1] : [0.3, 0.26, 1]
      sx = 165
      sy = 153
    }
    if (part === 2) {
      aim = [0, base(i) + 55, reverse ? -387 : 0]
      dir = reverse ? [0.12, 0.15, 1] : [0.53, 0.73, 1]
      sx = reverse ? 610 : 937
      sy = reverse ? 252 : 785
    }
    if (part === 3) {
      aim = [0, 1602, 33]
      dir = reverse ? [0.25, 0.21, -1] : [0.2, 0.15, 1]
      sx = 760
      sy = 410
    }
    if (part === 4) {
      aim = [0, 1850, 510]
      dir = [0.15, 0.09, 1]
      sx = 820
      sy = 495
    }
    if (part === 5) {
      aim = [0, 2090, -160]
      dir = [0.3, 1, 0.4]
      sx = 635
      sy = 478
    }
    controls.target.set(aim[0], aim[1], aim[2]).multiplyScalar(0.001)
    home.set(dir[0], dir[1], dir[2]).normalize()
    camera.position.copy(home).multiplyScalar(7).add(controls.target)
    const detail = part >= 0 || port >= 0
    const margin = detail ? (h < 400 ? 165 : 213) : h < 400 ? 120 : 154
    const span = 0.001 * Math.max((sy * h) / Math.max(h - margin, 98), (sx * h) / (w - 36))
    camera.zoom = 1
    camera.left = -(camera.right = (span * w) / h / 2)
    camera.bottom = -(camera.top = span / 2)
    camera.updateProjectionMatrix()
    controls.update()
    indicators()
    draw()
  }
  function indicators() {
    const aligned = camera.position.clone().sub(controls.target).normalize().dot(home) > 0.99999
    views.forEach((b, i) => pressed(b, aligned && part < 0 && view === i))
    pressed(el('top'), aligned && top)
    pressed(el('all'), aligned && !top && port < 0)
  }
  function reveal() {
    const rect = stage.getBoundingClientRect()
    if (rect.top < -1 || rect.bottom > innerHeight + 1) {
      stage.scrollIntoView({ block: 'start' })
    }
  }
  function sync() {
    renderer.shadowMap.needsUpdate = true
    const inBank = view === 2
    const i = motion.wanted
    const switchingView = inBank !== !!bank?.visible
    root.visible = !inBank
    if (bank) bank.visible = inBank
    for (const node of root.children) node.visible = part < 0 && (!cut || node !== find('Covers'))
    for (const n of landing.children) n.visible = true
    for (const cell of cells) cell.children.forEach((n) => (n.visible = true))
    if (part >= 0) {
      const target = [cells[i], cells[i], trays[i], find('Control'), find('Monitor'), find('Roof')][part]
      target.visible = true
      if (part === 4 || part === 5) {
        landing.visible = true
        landing.children.forEach((n) => (n.visible = (n === circuit) === (part === 4)))
      }
      if (part === 1) for (const n of target.children) n.visible = n.name.startsWith('Fan' + num(fan))
    }
    el('heading').textContent = inBank ? '柜顶落位' : '功率模块'
    el('detail').textContent = inBank ? '5 面柜 · 4,000 mm' : '8 层 · 前维护'
    el('cut').hidden = part >= 0 || inBank
    el('unit').hidden = inBank
    el('bank').hidden = !inBank
    if (switchingView) sidebar.scrollTop = 0
    pressed(el('cut'), cut)
    tierButtons.forEach((b, j) => pressed(b, j === i))
    parts.forEach((b, j) => pressed(b, j === part))
    routes.forEach((b, j) => pressed(b, j === port))
    el('reverse').hidden = part < 0 || part > 3
    el('reverse').textContent = part === 2 ? (reverse ? '看托架' : '看插座') : reverse ? '看正面' : '看背面'
    el('back').hidden = part < 0 && !inBank
    el('back').textContent = port >= 0 ? '← 返回柜列' : '← 返回整柜'
    caption.hidden = part < 0 && port < 0
    stage.querySelector<HTMLElement>('.hint')!.hidden = !el('back').hidden
    if (part >= 0) {
      const face =
        part === 2 && reverse ? '盲插座' : parts[part].textContent!.slice(2) + (reverse ? '背面' : '')
      caption.textContent =
        (part < 3 ? '第 ' + num(i) + ' 层 · ' : '') + face + (part === 1 ? ' ' + num(fan) : '')
    } else if (port >= 0) caption.textContent = ports[port].label + ' · ' + ports[port].load
    draw()
  }
  function focus(v: number, index = -1, flip = false) {
    view = v
    part = index
    reverse = flip
    port = -1
    top = false
    if (v !== 0 || part >= 0) cut = false
    sync()
    frameView()
  }
  function selectPort(i: number, overhead = false) {
    top = overhead
    port = i
    sync()
    frameView()
    reveal()
  }
  async function showBank() {
    if (!bank) {
      message('正在载入五柜列…')
      try {
        const url = document.querySelector<HTMLAnchorElement>('a[download="ups-bank.glb"]')!.href
        const res = await fetch(url)
        if (!res.ok) throw Error()
        const model = await new GLTFLoader()
          .setMeshoptDecoder(MeshoptDecoder)
          .parseAsync(await res.arrayBuffer(), '')
        bank = model.scene.children[0]
        bank.visible = false
        bank.traverse((o) => {
          if (o instanceof Mesh) {
            o.castShadow = true
            o.receiveShadow = true
          }
        })
        scene.add(bank)
      } catch {
        message('柜列加载失败，可重试或切回单柜', true)
        for (const button of views.slice(0, 2)) {
          button.disabled = false
        }
        el('retry').onclick = () => {
          status.hidden = true
          enable(true)
          showBank()
        }
        return
      }
      status.hidden = true
      enable(true)
      el('retry').onclick = () => location.reload()
    }
    focus(2)
  }
  function choose(i: number) {
    motion.wanted = i
    motion.goal = max
    if (part >= 0 && part <= 2) focus(view, part, reverse)
    else if (part >= 0) focus(0)
    else sync()
    reveal()
  }
  function move(goal: number, direct = false) {
    motion.goal = goal
    if (direct && motion.current === motion.wanted) motion.value = goal
    if (part >= 0) focus(0)
    else draw()
  }
  range.oninput = () => move(Number(range.value), true)
  range.onchange = () => {
    if (!range.matches(':focus-visible')) reveal()
  }
  stops.forEach(
    (b) =>
      (b.onclick = () => {
        move(Number(b.dataset.stop))
        reveal()
      }),
  )
  parts.forEach(
    (b, j) =>
      (b.onclick = () => {
        fan = 1
        focus(0, j)
        reveal()
      }),
  )
  views.forEach(
    (b, j) =>
      (b.onclick = () => {
        cut = false
        if (j === 2) showBank()
        else {
          if (!status.hidden) {
            status.hidden = true
            enable(true)
            el('retry').onclick = () => location.reload()
          }
          focus(j)
        }
      }),
  )
  el('cut').onclick = () => {
    cut = !cut
    focus(0)
  }
  el('reverse').onclick = () => focus(0, part, !reverse)
  el('back').onclick = () => {
    if (port >= 0) selectPort(-1)
    else focus(0)
  }
  el('all').onclick = () => selectPort(-1)
  el('top').onclick = () => selectPort(-1, true)
  function reset() {
    cut = false
    focus(0)
  }
  el('reset').onclick = reset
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
    if (view === 2 && bank) {
      bank.updateMatrixWorld()
      const hit = ray.intersectObject(bank)[0]
      if (hit)
        selectPort(
          Math.abs(hit.point.x - ports[5].x / 1000) <= 0.103 &&
            Math.abs(hit.point.z - ports[5].z / 1000) <= 0.109 &&
            hit.point.y > 2.08
            ? 5
            : Math.min(4, Math.max(0, Math.floor((hit.point.x + 2) / 0.8))),
        )
      return
    }
    if (part !== -1 && part !== 0) return
    root.updateMatrixWorld()
    const hit = ray.intersectObjects(root.children.filter((n) => n.visible))[0]
    if (part === -1) {
      // Close the picking surface over holes without blocking objects in front of the door.
      local.copy(ray.ray).applyMatrix4(door.matrixWorld.clone().invert())
      const t = (-0.01 - local.origin.z) / local.direction.z
      if (Number.isFinite(t) && t > 0 && (!hit || hit.distance > t)) {
        local.at(t, crossing)
        if (Math.abs(crossing.x - 0.365) < 0.272 && crossing.y > 0.201 && crossing.y < 1.597) {
          move(motion.goal > 0 ? 0 : 90)
          return
        }
      }
    }
    // Pick the whole intake through the spaces between the guard wires and blades.
    // Stop at the nearest visible surface so a door, handle or rear panel still wins.
    const selected = cells[motion.wanted]
    if (part === 0 || (motion.current === motion.wanted && motion.value === max)) {
      local.copy(ray.ray).applyMatrix4(selected.matrixWorld.clone().invert())
      if (local.direction.z < 0) {
        const distance = (0.441 - local.origin.z) / local.direction.z
        if (distance > 0 && (!hit || distance < hit.distance)) {
          local.at(distance, crossing)
          const index = fans.findIndex((x) => Math.hypot(crossing.x * 1000 - x, crossing.y * 1000 - 64) <= 47)
          if (index >= 0) {
            fan = index
            return focus(0, 1)
          }
        }
      }
    }
    if (!hit) return
    let node: Object3D = hit.object,
      fanIndex = -1
    while (node.parent && node.parent !== root) {
      if (/^Fan0[1-3]/.test(node.name)) fanIndex = Number(node.name[4]) - 1
      node = node.parent
    }
    if (part === 0) {
      if (fanIndex >= 0) {
        fan = fanIndex
        focus(0, 1)
      }
      return
    }
    if (node === door) {
      move(motion.goal > 0 ? 0 : 90)
      return
    }
    if (node === find('Control')) return focus(0, 3)
    if (node === landing && hit.point.y > 2.08) return focus(0, 5)
    if (node === find('Monitor') || node === landing) return focus(0, 4)
    if (node === find('Roof')) return focus(0, 5)
    const i = cells.indexOf(node),
      j = trays.indexOf(node)
    if (i >= 0) {
      if (motion.current === i && motion.wanted === i && motion.value === max) {
        if (fanIndex >= 0) fan = fanIndex
        focus(0, fanIndex >= 0 ? 1 : 0)
      } else choose(i)
    } else if (j >= 0) {
      motion.wanted = j
      focus(0, 2)
    } else if (node === find('Frame') && hit.point.z > 0.5 && hit.point.x > 0.27 && hit.point.x < 0.34) {
      const k = Math.round((hit.point.y * 1000 - base(0) - 64) / pitch)
      if (k >= 0 && k < levels && Math.abs(hit.point.y * 1000 - base(k) - 64) < 30) choose(k)
    }
  })
  function resize() {
    w = stage.clientWidth
    h = stage.clientHeight
    renderer.setPixelRatio(Math.min(2, Math.max(1.25, devicePixelRatio)))
    renderer.setSize(w, h, false)
    frameView()
  }
  controls.addEventListener('change', () => {
    indicators()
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
  focus(0)
  new ResizeObserver(resize).observe(stage)
  status.hidden = true
}

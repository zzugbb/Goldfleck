import {
  WebGLRenderer,
  Scene,
  OrthographicCamera,
  Mesh,
  MeshBasicMaterial,
  Box3,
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
import {
  slot,
  base,
  pitch,
  pose,
  angle,
  doorProfile,
  remaining,
  depth,
  aisle,
  levels,
  travel,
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
  line = el('line'),
  caption = el('caption')
const range = el('motion') as HTMLInputElement,
  level = el('level') as HTMLSelectElement
const buttons = (key: string) =>
  Array.from(document.querySelectorAll<HTMLButtonElement>('[data-' + key + ']'))
const parts = buttons('part'),
  views = buttons('view'),
  stops = buttons('stop')
const pressed = (node: HTMLElement, on: boolean) => node.setAttribute('aria-pressed', String(on))
const source = document.querySelector<HTMLAnchorElement>('a[download="battery-cabinet.glb"]')!.href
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
  const door = find('Door'),
    panels = find('SidePanels')
  const profile = doorProfile(door)
  const cells = Array.from({ length: levels }, (_, i) => find('Module' + slot(i)))
  const trays = Array.from({ length: levels }, (_, i) => find('Carrier' + slot(i)))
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
  scene.environmentIntensity = 0.54
  env.dispose()
  pmrem.dispose()
  const key = new DirectionalLight(0xfff5e9, 2.34)
  key.position.set(3, 5, 4)
  key.target.position.y = 1
  key.castShadow = true
  key.shadow.mapSize.set(2048, 2048)
  Object.assign(key.shadow.camera, { left: -1.65, right: 1.65, top: 1.65, bottom: -1.65, near: 0.1, far: 12 })
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.normalBias = 0.0017
  key.shadow.bias = -0.00016
  const floor = new Mesh(new PlaneGeometry(30, 30), new ShadowMaterial({ opacity: 0.18 }))
  floor.rotation.x = -Math.PI / 2
  floor.position.y = -0.0005
  floor.receiveShadow = true
  scene.add(root, key, key.target, new HemisphereLight(0xe6f4ff, 0xf7ead9, 1.05), floor)
  let selection = 5,
    pending = -1,
    hinge = 1.025,
    socket = false,
    position = 90 + travel,
    target = position,
    part = -1,
    view = 0,
    cut = false
  const zone = new Mesh(
    new PlaneGeometry(1.04, aisle / 1000),
    new MeshBasicMaterial({ color: 0x64ae9e, transparent: true, opacity: 0.19 }),
  )
  zone.rotation.x = -Math.PI / 2
  zone.position.set(0, 0, (depth + aisle) / 2000)
  const edge = new Mesh(new PlaneGeometry(1.04, 0.013), new MeshBasicMaterial({ color: 0x176a63 }))
  edge.rotation.x = -Math.PI / 2
  edge.position.set(0, 0.001, (depth / 2 + aisle) / 1000)
  const extent = edge.clone()
  scene.add(zone, edge, extent)
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  let frame = 0,
    last = 0,
    w = 0,
    h = 0
  const homeDirection = new Vector3(),
    foot = new Vector3(0.269, 0, 0.323)
  for (let i = levels - 1; i >= 0; i--) level.add(new Option('第 ' + slot(i) + ' 层', String(i)))
  level.value = String(selection)
  function draw() {
    if (!frame && !document.hidden && !context.isContextLost()) frame = requestAnimationFrame(render)
  }
  function update() {
    const { degrees, slide } = pose(position)
    door.rotation.y = angle(degrees)
    cells.forEach((o, i) => (o.position.z = i === selection ? slide / 1000 : 0))
    range.value = String(position)
    const label =
      pending >= 0
        ? '收回第 ' + slot(selection) + ' 层'
        : degrees < 90
          ? '柜门 ' + degrees + '°'
          : slide === 0
            ? '柜门 90°'
            : position === target
              ? '已抽出'
              : position < target
                ? '抽出中'
                : '回收中'
    el('state').textContent = label
    el('reading').textContent = String(slide)
    range.setAttribute('aria-valuetext', label + '，抽出 ' + slide + ' 毫米')
    stops.forEach((b) => pressed(b, pending < 0 && position === Number(b.dataset.stop)))
    const gap = Math.round(remaining(profile, position))
    el('gap').textContent = gap + ' mm'
    line.querySelector('span')!.textContent = gap + ' mm'
    draw()
  }
  function render(now: number) {
    frame = 0
    if (position !== target) {
      const rotating = position < 90 || (position === 90 && target < 90)
      const step = Math.max(1, Math.round(Math.min(45, now - last) * (rotating ? 0.14 : 0.39)))
      position += Math.sign(target - position) * Math.min(step, Math.abs(target - position))
      if (position === 90 && pending >= 0) {
        selection = pending
        pending = -1
        target = 90 + travel
      }
      update()
    }
    last = now
    camera.updateMatrixWorld()
    floor.visible = part === -1 && camera.position.y > controls.target.y && view !== 2
    line.hidden = true
    zone.visible = edge.visible = extent.visible = view === 2 && part === -1
    if (zone.visible) {
      const front = aisle - remaining(profile, position)
      const point = (mm: number) => new Vector3(0.407, 0, (depth / 2 + mm) / 1000).project(camera)
      const start = point(front),
        end = point(aisle)
      extent.position.z = (depth / 2 + front) / 1000
      const x = ((1 + start.x) * w) / 2,
        y = ((1 - start.y) * h) / 2,
        len = ((start.y - end.y) * h) / 2
      if (y > 40 && y + len < h - 38 && x > 0 && x < w - 75) {
        line.hidden = false
        Object.assign(line.style, { left: x + 'px', top: y + 'px', height: len + 'px' })
      }
    }
    renderer.render(scene, camera)
  }
  function frameView() {
    let aim = [0, 1.025, 0.19],
      dir = [0.59, 0.26, 1],
      sx = 1.55,
      sy = 2.38
    if (view === 1) {
      dir = [0, 0, 1]
      aim = [0, 1.025, 0]
      sx = 1.08
      sy = 2.21
    }
    if (view === 2) {
      dir = [0, 1, 0.00001]
      aim = [0.16, 0, 0.74]
      sx = 1.68
      sy = 2.53
    }
    if (cut && view === 0) dir = [1, 0.19, 0.72]
    if (part === 0) {
      dir = [0.29, 0.23, 1]
    }
    if (part === 1) {
      dir = [0.34, 0.46, 1]
    }
    if (part === 2) {
      dir = [0.65, 0.74, 1]
    }
    if (part === 3) {
      // Look down into the gap from either side. Use just the connector bay for framing.
      dir = socket ? [0.1, 1, 1.27] : [0.1, 1, -1.27]
      aim = [0, (base(selection) + 65) / 1000, socket ? -0.327 : -0.078]
      sx = 0.56
      sy = 0.316
    }
    if (part === 4) {
      aim = [-0.284, hinge, 0.396]
      dir = [-1, 0.33, 0.87]
      sx = 0.24
      sy = 0.24
    }
    if (part === 5) {
      const x = Math.sign(foot.x),
        z = Math.sign(foot.z)
      aim = [x * 0.269, 0.058, z > 0 ? 0.323 : -0.374]
      dir = [x, -0.38, z * 1.2]
      sx = 0.245
      sy = 0.216
    }
    controls.target.set(aim[0], aim[1], aim[2])
    camera.position.set(dir[0], dir[1], dir[2]).normalize().multiplyScalar(6).add(controls.target)
    camera.zoom = 1
    if (part >= 0 && part <= 2) {
      // Fit the projected assembly, including the far rim of the tray, into the area between controls.
      camera.lookAt(controls.target)
      const bounds = new Box3()
      for (const o of root.children) if (o.visible) bounds.union(new Box3().setFromObject(o))
      const center = bounds.getCenter(new Vector3())
      camera.position.add(center).sub(controls.target)
      controls.target.copy(center)
      const half = bounds.getSize(new Vector3()).multiplyScalar(0.5)
      const screenSpan = (v: Vector3) => {
        v.applyQuaternion(camera.quaternion)
        return 2 * (Math.abs(v.x) * half.x + Math.abs(v.y) * half.y + Math.abs(v.z) * half.z)
      }
      sx = screenSpan(new Vector3(1, 0, 0)) * 1.08
      sy = screenSpan(new Vector3(0, 1, 0)) * 1.06
    }
    const margin = part >= 0 ? (h < 360 ? 146 : 194) : h < 360 ? 108 : 124
    homeDirection.copy(camera.position).sub(controls.target).normalize()
    const span = Math.max((sy * h) / Math.max(100, h - margin), (sx * h) / (w - 32))
    camera.left = (-span * w) / h / 2
    camera.right = -camera.left
    camera.top = span / 2
    camera.bottom = -span / 2
    camera.updateProjectionMatrix()
    controls.enableRotate = view !== 2 || part !== -1
    stage
      .querySelectorAll<HTMLButtonElement>('#minus,#plus')
      .forEach((b) => (b.hidden = !controls.enableRotate))
    controls.enablePan = controls.enableZoom = controls.enableRotate
    controls.update()
    draw()
  }
  function cancelSwitch() {
    pending = -1
    level.value = String(selection)
  }
  function focus(index: number, nextView = 0) {
    if (index >= 0 && pending >= 0) {
      selection = pending
      cancelSwitch()
      position = 90 + travel
    }
    if (part !== index) socket = false
    el('reverse').hidden = index !== 3
    el('reverse').textContent = socket ? '看插头' : '看插座'
    part = index
    view = nextView
    if (part === 3) position = 90 + travel
    const cell = cells[selection],
      tray = trays[selection],
      frameNode = find('Frame')
    const visible = [[find('Management')], [cell], [tray], [tray, cell], [door, frameNode], [frameNode]][part]
    for (const o of root.children) o.visible = visible ? visible.includes(o) : o !== panels || !cut
    if (part >= 0) {
      target = position
      update()
    }
    el('back').hidden = caption.hidden = part < 0
    stage.querySelector<HTMLElement>('.hint')!.hidden = part >= 0 || view === 2
    if (part >= 0)
      caption.textContent =
        (part >= 1 && part <= 3 ? '第 ' + slot(selection) + ' 层 · ' : '') +
        (part === 3 ? (socket ? '盲插座' : '盲插头') : parts[part].innerText.slice(2).trim())
    parts.forEach((b, i) => pressed(b, i === part))
    views.forEach((b, i) => pressed(b, i === view && part === -1))
    pressed(el('cut'), cut && part < 0)
    frameView()
  }
  function resize() {
    w = stage.clientWidth
    h = stage.clientHeight
    renderer.setPixelRatio(Math.min(2, Math.max(1.35, devicePixelRatio)))
    renderer.setSize(w, h, false)
    frameView()
  }
  function reveal() {
    const rect = stage.getBoundingClientRect()
    if (rect.top < 0 || rect.bottom > innerHeight) stage.scrollIntoView({ block: 'start' })
  }
  function move(to: number, immediate = false) {
    cancelSwitch()
    if (part !== -1) focus(-1)
    target = to
    if (reduced.matches || immediate) position = target
    last = performance.now()
    update()
  }
  function choose(i: number) {
    level.value = String(i)
    // Complete the return stroke before handing off to a different physical tray.
    if (part < 0 && i !== selection && position > 90 && !reduced.matches) {
      pending = i
      target = 90
      last = performance.now()
      update()
      return
    }
    pending = -1
    selection = i
    if (part >= 1 && part <= 3) focus(part)
    else {
      if (part >= 0) focus(-1)
      move(90 + travel)
    }
  }
  el('reverse').onclick = () => {
    socket = !socket
    focus(3)
  }
  level.onchange = () => {
    choose(Number(level.value))
    reveal()
  }
  parts.forEach(
    (b, i) =>
      (b.onclick = () => {
        if (i === 5) foot.set(0.269, 0, 0.323)
        if (i === 4) hinge = 1.025
        if (i === 3) socket = false
        focus(i)
        reveal()
      }),
  )
  views.forEach(
    (b, i) =>
      (b.onclick = () => {
        cut = false
        focus(-1, i)
      }),
  )
  stops.forEach(
    (b) =>
      (b.onclick = () => {
        move(Number(b.dataset.stop))
        reveal()
      }),
  )
  range.oninput = () => move(Number(range.value), true)
  range.onchange = () => {
    if (!range.matches(':focus-visible')) reveal()
  }
  el('space').onclick = () => {
    cut = false
    focus(-1, 2)
    reveal()
  }
  el('back').onclick = () => focus(-1)
  el('cut').onclick = () => {
    cut = part >= 0 || !cut
    focus(-1)
  }
  function reset() {
    cut = false
    focus(-1)
  }
  el('reset').onclick = reset
  function zoom(mult: number) {
    if (view === 2) return
    camera.zoom = Math.max(0.5, Math.min(12, camera.zoom * mult))
    camera.updateProjectionMatrix()
    draw()
  }
  el('minus').onclick = () => zoom(1 / 1.3)
  el('plus').onclick = () => zoom(1.3)
  canvas.onkeydown = (e) => {
    if (e.key === 'Home') reset()
    else if (['+', '=', '-'].includes(e.key)) zoom(e.key === '-' ? 1 / 1.3 : 1.3)
    else if (e.key.startsWith('Arrow') && view !== 2) {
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
  const localRay = new Ray()
  const crossing = new Vector3()
  onTap(canvas, (e) => {
    if (part !== -1 || view === 2) return
    const rect = canvas.getBoundingClientRect()
    ray.setFromCamera(
      new Vector2((2 * (e.clientX - rect.left)) / w - 1, 1 - (2 * (e.clientY - rect.top)) / h),
      camera,
    )
    root.updateMatrixWorld()
    const hit = ray.intersectObjects(root.children.filter((o) => o.visible))[0]
    // Test both sides in the rotating door frame. Only block hits beyond the sheet.
    localRay.copy(ray.ray).applyMatrix4(door.matrixWorld.clone().invert())
    const t = (-0.008 - localRay.origin.z) / localRay.direction.z
    if (Number.isFinite(t) && t > 0 && (!hit || hit.distance > t)) {
      localRay.at(t, crossing)
      if (Math.abs(crossing.x - 0.292) < 0.229 && crossing.y > 0.12 && crossing.y < 2.02) {
        move(position < 90 ? 90 : 0)
        return
      }
    }
    if (!hit) return
    let o: Object3D = hit.object
    while (o.parent && o.parent !== root) o = o.parent
    if (o === door || o === find('Frame')) {
      const local = door.worldToLocal(hit.point.clone())
      const axis = [0.236, 1.025, 1.814].find((y) => Math.abs(local.y - y) < 0.058)
      if (axis !== undefined && Math.abs(local.x) < 0.01 && Math.abs(local.z) < 0.01) {
        hinge = axis
        return focus(4)
      }
    }
    if (o === door) return move(position < 90 ? 90 : 0)
    if (o === find('Management')) return focus(0)
    if (o === find('Frame') && hit.point.y < 0.055) {
      foot.copy(hit.point)
      return focus(5)
    }

    if (o === find('Frame') && hit.point.z > 0.356 && hit.point.x > 0.239 && hit.point.x < 0.293) {
      const index = Math.round((hit.point.y * 1000 - base(0) - 65) / pitch)
      if (index >= 0 && index < levels && Math.abs(hit.point.y * 1000 - base(index) - 65) < 19) {
        choose(index)
        return
      }
    }
    const i = cells.indexOf(o),
      j = trays.indexOf(o)
    if (i >= 0) {
      if (pending < 0 && selection === i && position === 90 + travel) focus(1)
      else choose(i)
    }
    if (j >= 0) {
      selection = j
      cancelSwitch()
      focus(2)
    }
  })
  controls.addEventListener('change', () => {
    const direction = camera.position.clone().sub(controls.target).normalize()
    views.forEach((b, i) => pressed(b, i === view && part < 0 && direction.dot(homeDirection) > 0.99999))
    draw()
  })
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault()
    message('三维预览已中断，仍可下载模型', true)
  })
  canvas.addEventListener('webglcontextrestored', () => location.reload())
  document.addEventListener('visibilitychange', draw)
  enable(true)
  resize()
  focus(-1)
  update()
  new ResizeObserver(resize).observe(stage)
  status.hidden = true
}

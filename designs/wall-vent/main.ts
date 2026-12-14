import {
  ACESFilmicToneMapping,
  BoxGeometry,
  DirectionalLight,
  DoubleSide,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  Shape,
  ShapeGeometry,
  OrthographicCamera,
  PCFSoftShadowMap,
  Plane,
  PlaneGeometry,
  PMREMGenerator,
  Raycaster,
  Scene,
  Spherical,
  Vector2,
  Vector3,
  WebGLRenderer,
  type Object3D,
  type Material,
} from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { direction, facade, floors, placeLabels, ports, size, type Role } from './layout.ts'
import { wall, sectionCaps } from './wall.ts'

const el = (id: string) => document.getElementById(id)!
const all = (selector: string) => document.querySelectorAll<HTMLButtonElement>(selector)
const press = (button: HTMLElement, on: boolean) => button.setAttribute('aria-pressed', String(on))
const mobile = matchMedia('(max-width: 860px), (max-width: 960px) and (max-height: 560px)')
const point = (x: number, y: number, z: number) => new Vector3(x, y, z).multiplyScalar(0.001)
const sceneBox = el('scene')
const parts = [
  ['LOUVER', '防雨百叶', '斜叶 · 集水槽 · 排水口'],
  ['SCREEN', '防虫网', '金属丝网 · 压框 · 紧固件'],
  ['SLEEVE', '穿墙套管', '洞口密封 · 矩形变径'],
  ['FLANGE', '法兰连接', '角螺栓 · 密封垫 · 夹条'],
  ['HANGER', '风管吊架', '丝杆 · 槽钢 · 隔振垫'],
] as const
const details = [
  ['排水口', point(261, -101, 12), [0.32, 0.115, 1], 0.154, 0.116],
  ['压框', point(254, 91, -63), [0.25, 0.32, 1], 0.132, 0.108],
  ['内侧收口', point(277, 81, -220), [0.68, 0.45, -1], 0.34, 0.25],
  ['角螺栓', point(239, 99, -400), [0.51, 0.34, -1], 0.136, 0.113],
  ['吊杆下端', point(266, -120, -600), [0.78, -1, 0.105], 0.133, 0.111],
] as const
const views = { explode: '装配分解', front: '外立面', cut: '墙体剖面', inside: '室内接管' }
type View = keyof typeof views
const roles: Role[] = ['exhaust', 'supply']
const title = (r: Role) => (r === 'supply' ? '送风' : '排风')
for (const [i, [, name, note]] of parts.entries()) {
  const row = document.createElement('button')
  row.dataset.part = String(i)
  row.innerHTML =
    '<b>0' + (i + 1) + '</b><span><strong>' + name + '</strong><small>' + note + '</small></span>'
  document.querySelector('.parts')!.append(row)
}

async function start() {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const root = (await loader.loadAsync(new URL('./wall-vent.glb', import.meta.url).href)).scene
  const scene = new Scene()
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.01, 40)
  const renderer = new WebGLRenderer({ antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.12
  renderer.localClippingEnabled = true
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFSoftShadowMap
  renderer.shadowMap.autoUpdate = false
  const canvas = renderer.domElement
  canvas.tabIndex = 0
  canvas.setAttribute('aria-label', '风口模型，方向键旋转，加减键缩放，Home 归位')
  sceneBox.append(canvas)
  const orbit = new OrbitControls(camera, canvas)
  orbit.minZoom = 0.4
  orbit.maxZoom = 12
  const env = new RoomEnvironment(),
    pmrem = new PMREMGenerator(renderer)
  scene.environment = pmrem.fromScene(env, 0.04).texture
  scene.environmentIntensity = 0.58
  scene.environmentRotation.y = -0.7
  env.dispose()
  pmrem.dispose()
  const sun = new DirectionalLight(0xfff6e9, 2.45)
  sun.shadow.mapSize.set(2048, 2048)
  sun.castShadow = true
  sun.shadow.bias = -0.0001
  sun.shadow.normalBias = 0.00045
  scene.add(sun, new HemisphereLight(0xf0fbff, 0xfff1e9, 0.61))
  const unit = root.getObjectByName('WALL_VENT')!
  const find = (key: string) => unit.getObjectByName(key)!
  const louver = find('LOUVER'),
    screen = find('SCREEN'),
    sleeve = find('SLEEVE')
  // Pick the woven panel as a whole, including the gaps between its 0.5 mm wires.
  // The invisible material leaves depth, shadows and the exported GLBs unchanged.
  const meshPick = new Mesh(
    new PlaneGeometry(0.555, 0.185),
    new MeshBasicMaterial({ visible: false, side: DoubleSide }),
  )
  meshPick.position.z = -0.064
  screen.add(meshPick)
  const flange = find('FLANGE'),
    duct = find('DUCT')
  const hangers = unit.children.filter((n) => n.name.startsWith('HANGER'))
  const block = wall(),
    caps = sectionCaps()
  const flow = new Group()
  scene.add(root, block, caps, flow)
  const plane = new Plane(new Vector3(-1, 0, 0), 0)
  // Painted direction labels follow the straight duct even in the exploded view.
  const print = new MeshBasicMaterial({ color: 0xffffff, side: DoubleSide })
  const arrow = new Shape()
    .moveTo(-0.043, -0.005)
    .lineTo(0.015, -0.005)
    .lineTo(0.015, -0.016)
    .lineTo(0.044, 0)
    .lineTo(0.015, 0.016)
    .lineTo(0.015, 0.005)
    .lineTo(-0.043, 0.005)
    .closePath()
  const stencil = new ShapeGeometry(arrow)
  const sideStrip = new BoxGeometry(0.001, 0.05, 0.112)
  const topStrip = new BoxGeometry(0.05, 0.001, 0.112)
  function marking(role: Role) {
    const { sign, turn } = direction(role)
    const badge = new MeshBasicMaterial({ color: sign < 0 ? 0x16676a : 0xa64922 })
    const decals = new Group()
    for (const z of [-732, -1253]) {
      for (const side of [-1, 1]) {
        const strip = new Mesh(sideStrip, badge)
        strip.position.set(0.2365 * side, 0, z / 1000)
        decals.add(strip)
        const label = new Mesh(stencil, print)
        label.position.set(0.2373 * side, 0, z / 1000)
        decals.add(label)
        label.rotation.y = turn
      }
      const strip = new Mesh(topStrip, badge)
      strip.position.set(0, 0.0965, z / 1000)
      decals.add(strip)
      const label = new Mesh(stencil, print)
      label.position.set(0, 0.0973, z / 1000)
      label.rotation.x = -Math.PI / 2
      decals.add(label)
      label.rotation.z = turn
    }
    return decals
  }
  const markings = { supply: marking('supply'), exhaust: marking('exhaust') }
  const facades = floors.map((_, i) => {
    const loc = ports(i)
    const group = new Group()
    group.add(wall([loc.supply, loc.exhaust]))
    group.position.y = loc.elevation / 1000
    for (const r of roles) {
      const copy = unit.clone()
      copy.position.x = loc[r] / 1000
      copy.userData.role = r
      copy.getObjectByName('DUCT')!.add(markings[r].clone())
      group.add(copy)
    }
    return group
  })
  scene.add(...facades)
  const materials = new Set<Material>()
  scene.traverse((n) => {
    if (!(n instanceof Mesh) || n.material instanceof MeshBasicMaterial) return
    n.castShadow = n.receiveShadow = true
    if (n.material.map) n.material.map.anisotropy = 8
    materials.add(n.material)
  })
  duct.add(markings.supply, markings.exhaust)
  const arrows = Array.from({ length: 4 }, () => {
    const a = new Mesh(stencil, new MeshBasicMaterial({ side: DoubleSide }))
    a.scale.set(2.15, 1.7, 1)
    flow.add(a)
    return a
  })
  let closeup = false
  let floor = 0,
    role: Role = 'supply',
    view: View = 'explode',
    part = -1
  let width = 1,
    height = 1,
    spanX = 1,
    spanY = 1,
    raf = 0
  const pins: { button: HTMLButtonElement; anchor: Vector3; offset: number }[] = []
  function pin(anchor: Vector3, label: string, offset: number, action: () => void, port?: Role) {
    const button = document.createElement('button')
    button.className = 'pin' + (offset < 0 ? ' down' : '') + (port ? ' port' : '')
    button.textContent = label
    button.setAttribute('aria-label', port ? label : parts[Number(label) - 1][1])
    if (port) press(button, port === role)
    button.onclick = action
    el('pins').append(button)
    pins.push({ button, anchor, offset })
  }
  function draw() {
    if (raf) return
    raf = requestAnimationFrame(() => {
      raf = 0
      renderer.render(scene, camera)
      if (!pins.length) return
      // Reserve the actual legend band on short screens so lower pins stay reachable.
      const lowerLimit = mobile.matches ? el('legend').offsetTop - 18 : height - 56
      const projected = pins
        .map(({ button, anchor, offset }) => {
          const p = anchor.clone().project(camera)
          const x = ((p.x + 1) * width) / 2,
            y = ((1 - p.y) * height) / 2
          const radius = mobile.matches ? 13.5 : 16
          const space = offset > 0 ? y - 74 : lowerLimit - y
          const len = Math.min(Math.abs(offset), height * 0.15, space - radius)
          const cy = y - Math.sign(offset) * (len + radius)
          const hidden = x < 5 || x > width - 5 || y < 5 || y > height - 5 || len < 9
          if (button.hidden !== hidden) button.hidden = hidden
          return { button, x, y: cy, len, offset }
        })
        .filter((p) => !p.button.hidden)
      if (!projected.length) return
      const w = Math.max(...projected.map((p) => p.button.offsetWidth))
      const centers = placeLabels(projected, width, w, projected[0].button.offsetHeight)
      projected.forEach(({ button, x, y, len, offset }, i) => {
        const delta = x - centers[i]
        button.style.left = centers[i] + 'px'
        button.style.top = y + 'px'
        button.style.setProperty('--length', len + 'px')
        button.style.setProperty('--dx', delta + 'px')
        button.style.setProperty('--line-size', Math.hypot(delta, len) + 'px')
        button.style.setProperty('--turn', Math.atan2(-Math.sign(offset) * delta, len) + 'rad')
      })
    })
  }
  function fit() {
    width = sceneBox.clientWidth
    height = sceneBox.clientHeight
    if (!width || !height) return
    const scale = Math.max(spanX / width, spanY / Math.max(height - 108, 120))
    Object.assign(camera, {
      left: (-width * scale) / 2,
      right: (width * scale) / 2,
      top: (height / 2 + 10) * scale,
      bottom: (-height / 2 + 10) * scale,
    })
    camera.updateProjectionMatrix()
    renderer.setSize(width, height)
    draw()
  }
  function aim(target: Vector3, dir: number[], x: number, y: number) {
    spanX = x
    spanY = y
    camera.position.copy(new Vector3(...dir).normalize().multiplyScalar(12).add(target))
    camera.zoom = 1
    orbit.target.copy(target)
    orbit.update()
    fit()
  }
  function ui() {
    const loc = ports(floor)
    const name = title(role)
    const supply = role === 'supply'
    document.documentElement.style.setProperty('--accent', supply ? '#106f71' : '#aa4925')
    el('tag').textContent = '0' + (floor + 1) + 'F · ' + floors[floor].name + ' · ' + name
    el('flow').textContent = direction(role).text
    el('height').textContent = (facade.axisHeight / 1000).toFixed(2) + ' m'
    el('closeup').hidden = part < 0
    if (part >= 0) el('closeup').textContent = closeup ? '返回构件' : '查看' + details[part][0]
    el('selected').textContent = name + '口　' + (supply ? 'SA' : 'EA') + '-0' + (floor + 1)
    const dims = [
      '面框 ' + size.face.join(' × ') + ' mm',
      '网丝间距 2 mm',
      '洞口 ' + size.opening.join(' × ') + ' mm',
      '角孔距 500 × 220 mm',
      '吊杆间距 538 mm',
    ]
    const note =
      part >= 0
        ? dims[part]
        : view === 'cut'
          ? '墙厚 ' + size.wall + ' mm'
          : view === 'inside'
            ? '风管内口 ' + size.duct.join(' × ') + ' mm'
            : ''
    el('caption').textContent = closeup ? details[part][0] : part >= 0 ? parts[part][1] : views[view]
    el('dims').textContent = note
    el('dims').hidden = !note
    el('pitch').textContent = '中心距 ' + (loc.pitch / 1000).toFixed(2) + ' m'
    // The diagram uses a 320-unit viewBox, with the same datum as the model.
    const coord = (r: Role) => 160 + loc[r] * 0.032
    const x1 = coord('exhaust'),
      x2 = coord('supply')
    el('pitch').setAttribute('x', String((x1 + x2) / 2))
    el('measure').setAttribute('d', 'M' + x1 + ' 41V12v19H' + x2 + 'V12v29')
    for (const b of all('[data-role]')) {
      const r = b.dataset.role as Role
      b.style.left = (coord(r) / 320) * 100 + '%'
      press(b, r === role)
    }
    for (const b of all('[data-level]')) press(b, Number(b.dataset.level) === floor)
    for (const b of all('[data-view]')) press(b, b.dataset.view === view && part < 0)
    for (const b of all('[data-part]')) press(b, Number(b.dataset.part) === part)
  }
  function show(next: View, index = -1, detail = false, keepCamera = false) {
    closeup = detail
    view = next
    part = index
    ui()
    el('pins').replaceChildren()
    pins.length = 0
    const front = view === 'front' && part < 0
    const split = view === 'explode' && part < 0
    const cut = view === 'cut' && part < 0
    root.visible = !front
    facades.forEach((g, i) => (g.visible = front && i === floor))
    block.visible = !front && (part < 0 || part === 2)
    caps.visible = cut
    for (const m of materials) {
      m.clippingPlanes = cut ? [plane] : null
      m.clipShadows = cut
      m.side = DoubleSide
    }
    for (const [i, obj] of [louver, screen, sleeve, flange].entries()) obj.visible = part < 0 || part === i
    duct.visible = part < 0 || part === 4
    louver.position.z = split ? 0.94 : 0
    screen.position.z = split ? 0.52 : 0
    flange.position.z = split ? -0.2 : 0
    duct.position.z = split ? -0.39 : 0
    hangers.forEach((g, i) => {
      g.visible = part < 0 || part === 4
      g.position.z = size.hangers[i] / 1000 + duct.position.z
    })
    flow.visible = cut
    const { sign, turn } = direction(role)
    for (const r of roles) markings[r].visible = !cut && role === r
    arrows.forEach((a, i) => {
      a.material.color.setHex(sign < 0 ? 0x007976 : 0xc25628)
      a.rotation.y = turn
      a.position.set(0.001, 0, -0.2 - 0.32 * i)
    })
    const shadow = front ? 4.7 : 2
    const reverse = (view === 'inside' && part < 0) || part === 2 || part === 3
    const level = front ? ports(floor).elevation / 1000 : 0
    sun.target.position.set(0, level, 0)
    sun.target.updateMatrixWorld()
    sun.position.set(reverse ? -3 : 3, level + 6, reverse ? -4 : 2.5)
    Object.assign(sun.shadow.camera, {
      left: -shadow,
      right: shadow,
      bottom: -shadow,
      top: shadow,
      near: 0.1,
      far: 18,
    })
    sun.shadow.camera.updateProjectionMatrix()
    renderer.shadowMap.needsUpdate = true
    if (keepCamera) {
      draw()
      return
    }
    if (closeup) {
      const [, target, dir, w, h] = details[part]
      aim(target, [...dir], w, h)
    } else if (part >= 0) {
      const focus: [Vector3, number[], number, number][] = [
        [point(0, 0, 0), [0.42, 0.14, 1], 0.82, 0.46],
        [point(0, 0, -64), [-0.25, 0.15, 1], 0.74, 0.36],
        [point(0, 0, -200), [1, 0.42, -1], 1.11, 0.94],
        [point(0, 0, -400), [0.51, 0.32, -1], 0.68, 0.44],
        [point(0, 106, -920), [0.4, 0.22, 1], 1.07, 0.82],
      ]
      aim(...focus[part])
    } else if (split) {
      aim(point(0, 42, -390), [1.42, 0.84, 1], 3.17, 1.68)
      const targets = [
        point(-88, 117, 952),
        point(205, -64, 458),
        point(-58, -109, -103),
        point(215, -122, -590),
        point(269, 260, -1510),
      ]
      targets.forEach((p, i) => pin(p, '0' + (i + 1), [58, -50, 89, -60, 52][i], () => show('explode', i)))
    } else if (front) {
      const loc = ports(floor)
      aim(point(0, loc.elevation, 0), [0, 0.06, 1], (facade.width + 430) / 1000, 1.94)
      for (const r of roles)
        pin(point(loc[r], loc.elevation + 120, 14), title(r) + ' 0' + (floor + 1), 56, () => select(r), r)
    } else if (cut) aim(point(-60, 20, -646), [1, 0.19, 0.18], 1.97, 1.13)
    else aim(point(0, 35, -739), [-1.17, 0.67, -1], 2.02, 1.45)
  }
  let last: HTMLElement
  function locate(b: HTMLElement) {
    if (!mobile.matches) return
    last = b
    el('back').hidden = false
    el('caption').focus({ preventScroll: true })
    sceneBox.scrollIntoView({ block: 'center' })
  }
  function select(r: Role) {
    role = r
    show('cut')
  }
  for (const b of all('[data-view]')) b.onclick = () => show(b.dataset.view as View)
  for (const b of all('[data-part]'))
    b.onclick = () => {
      show('explode', Number(b.dataset.part))
      locate(b)
    }
  for (const b of all('[data-level]'))
    b.onclick = () => {
      floor = Number(b.dataset.level)
      show('front')
      locate(b)
    }
  for (const b of all('[data-role]'))
    b.onclick = () => {
      role = b.dataset.role as Role
      const target = view === 'inside' ? 'inside' : 'cut'
      show(target, -1, false, part < 0 && view === target)
      locate(b)
    }
  el('back').onclick = () => {
    last.focus({ preventScroll: true })
    last.scrollIntoView({ block: 'center' })
    el('back').hidden = true
  }
  mobile.addEventListener('change', () => (el('back').hidden = true))
  function zoom(k: number) {
    camera.zoom = Math.min(orbit.maxZoom, Math.max(orbit.minZoom, camera.zoom * k))
    camera.updateProjectionMatrix()
    draw()
  }
  el('closeup').onclick = () => show(view, part, !closeup)
  el('reset').onclick = () => show(view, part, closeup)
  el('plus').onclick = () => zoom(1.25)
  el('minus').onclick = () => zoom(0.8)
  canvas.onkeydown = (e) => {
    if (e.key === 'Home') show(view, part, closeup)
    else if (['+', '='].includes(e.key)) zoom(1.25)
    else if (e.key === '-') zoom(0.8)
    else if (e.key.startsWith('Arrow')) {
      const s = new Spherical().setFromVector3(camera.position.clone().sub(orbit.target))
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') s.theta += e.key === 'ArrowLeft' ? 0.12 : -0.12
      else s.phi += e.key === 'ArrowUp' ? -0.12 : 0.12
      camera.position.setFromSpherical(s.makeSafe()).add(orbit.target)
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
    ray.setFromCamera(
      new Vector2(((e.clientX - rect.left) * 2) / width - 1, 1 - ((e.clientY - rect.top) * 2) / height),
      camera,
    )
    const objects: Mesh[] = []
    scene.traverseVisible((n) => {
      if (n instanceof Mesh && n.parent !== flow) objects.push(n)
    })
    const first = ray.intersectObjects(objects, false).find((hit) => !caps.visible || hit.point.x <= 0)
    if (!first) return
    let n: Object3D | null = first.object
    let which = -1
    while (n) {
      if (n.userData.role) {
        select(n.userData.role)
        return
      }
      if (n === block || n === caps) which = 2
      if (which < 0) which = parts.findIndex(([key]) => n!.name.startsWith(key))
      if (which < 0 && n.name === 'DUCT') which = 4
      n = n.parent
    }
    if (which >= 0 && part !== which) show('explode', which)
  }
  orbit.addEventListener('change', draw)
  show('explode')
  new ResizeObserver(fit).observe(sceneBox)
  el('status').hidden = true
}
start().catch((err) => {
  console.error(err)
  el('status').textContent = '风口加载失败，请刷新重试。下方仍可下载模型。'
})

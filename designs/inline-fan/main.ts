import {
  ACESFilmicToneMapping,
  Box3,
  BoxGeometry,
  DirectionalLight,
  Group,
  HemisphereLight,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  OrthographicCamera,
  PCFSoftShadowMap,
  PMREMGenerator,
  Raycaster,
  Scene,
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
import { fan, end, fitRun, radians, sweep } from './layout.ts'
const el = (id: string) => document.getElementById(id)!
const input = (id: string) => el(id) as HTMLInputElement
const buttons = (key: string) => document.querySelectorAll<HTMLButtonElement>('button[data-' + key + ']')
const mobile = matchMedia('(max-width:860px),(max-width:960px) and (max-height:560px)')
const point = (...coords: number[]) => new Vector3(...coords).multiplyScalar(0.001)
const names = ['叶轮与电机', '检修铰链', '接线盒', '软连接', '减振吊架']
const keys = ['DRIVE', 'KNUCKLE', 'JUNCTION', 'FLEX', 'ISOLATOR']
const sceneBox = el('scene'),
  swing = input('swing'),
  tray = input('tray'),
  offset = input('offset')
function pressed(key: string, selected: number) {
  for (const b of buttons(key)) b.setAttribute('aria-pressed', String(Number(b.dataset[key]) === selected))
}
function distanceToLeader(point: Vector2, a: Vector2, b: Vector2) {
  const line = b.clone().sub(a)
  const t = point.clone().sub(a).dot(line) / line.lengthSq()
  return point.distanceTo(line.multiplyScalar(Math.max(0, Math.min(1, t))).add(a))
}
function crosses(a: Vector2, b: Vector2, c: Vector2, d: Vector2) {
  const side = (u: Vector2, v: Vector2, p: Vector2) => (v.x - u.x) * (p.y - u.y) - (v.y - u.y) * (p.x - u.x)
  return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0
}
function vertices(object: Object3D) {
  const list: number[][] = [],
    p = new Vector3()
  object.updateWorldMatrix(true, true)
  const inverse = object.matrixWorld.clone().invert()
  object.traverse((n) => {
    if (!(n instanceof Mesh)) return
    const matrix = inverse.clone().multiply(n.matrixWorld)
    const a = n.geometry.attributes.position
    for (let i = 0; i < a.count; i++) {
      p.fromBufferAttribute(a, i).applyMatrix4(matrix)
      list.push([p.y * 1000, p.z * 1000])
    }
  })
  return list
}
async function start() {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const root = (await loader.loadAsync(new URL('./fan-module.glb', import.meta.url).href)).scene
  const find = (name: string) => root.getObjectByName(name)!
  const pivot = find('SWING'),
    drive = find('DRIVE'),
    panel = find('PANEL')
  const motion = sweep(vertices(pivot))
  const scene = new Scene(),
    camera = new OrthographicCamera(-1, 1, 1, -1, 0.01, 40)
  const renderer = new WebGLRenderer({ antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(Math.max(devicePixelRatio, 1.5), 2))
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.13
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFSoftShadowMap
  renderer.shadowMap.autoUpdate = false
  const canvas = renderer.domElement
  canvas.tabIndex = 0
  canvas.setAttribute('aria-label', '管道风机，方向键旋转，加减键缩放，Home 归位')
  sceneBox.append(canvas)
  const orbit = new OrbitControls(camera, canvas)
  orbit.minZoom = 0.4
  orbit.maxZoom = 12
  const env = new RoomEnvironment(),
    pmrem = new PMREMGenerator(renderer)
  scene.environment = pmrem.fromScene(env, 0.035).texture
  scene.environmentIntensity = 0.49
  scene.environmentRotation.set(0.23, -0.6, -0.18)
  env.dispose()
  pmrem.dispose()
  const sun = new DirectionalLight(0xfff6e9, 2.65)
  sun.shadow.mapSize.set(2048, 2048)
  sun.castShadow = true
  sun.shadow.bias = -0.0001
  sun.shadow.normalBias = 0.0004
  Object.assign(sun.shadow.camera, { left: -0.9, right: 0.9, top: 0.9, bottom: -0.9, near: 0.05, far: 10 })
  sun.shadow.camera.updateProjectionMatrix()
  sun.position.set(2.1, 2.4, -2.6)
  const fill = new DirectionalLight(0xecf5ff, 1.65)
  fill.position.set(1.6, -2.4, -1.1)
  fill.castShadow = true
  fill.shadow.camera.copy(sun.shadow.camera)
  fill.shadow.mapSize.set(1024, 1024)
  fill.shadow.normalBias = 0.0009
  fill.shadow.bias = -0.00015
  scene.add(root, sun, fill, new HemisphereLight(0xf0fbff, 0xffefe5, 0.31))
  root.traverse((n) => {
    if (n instanceof Mesh) {
      n.castShadow = n.receiveShadow = true
      if (n.material.map) n.material.map.anisotropy = 4
    }
  })
  const bridge = new Group(),
    site = new Group()
  scene.add(bridge, site)
  function block(
    parent: Group,
    color: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
  ) {
    const mesh = new Mesh(
      new BoxGeometry(w / 1000, h / 1000, d / 1000),
      new MeshStandardMaterial({ color, roughness: 0.64 }),
    )
    mesh.position.copy(point(x, y, z))
    mesh.receiveShadow = parent === bridge
    parent.add(mesh)
    return mesh
  }
  block(bridge, 0xae6d3c, 0, -fan.trayDrop - 2, 0, 660, 4, 720)
  for (const s of [-1, 1]) {
    block(bridge, 0x8a989d, 326 * s, -fan.trayDrop - 34, 0, 8, 60, 720)
    for (let i = -5; i <= 5; i++) block(bridge, 0x4b6266, 331 * s, -fan.trayDrop - 33, i * 61, 2, 15, 38)
  }
  const wall = block(site, 0xb8b5ac, 0, 0, 0, 595, 780, 186)
  wall.material.transparent = true
  wall.material.depthWrite = false
  const face = block(site, 0x12645b, 0, 0, 0, 597, 780, 4)
  const datum = block(site, 0x47726e, 0, 0, 0, 530, 250, 6)
  const pipes = Array.from({ length: 4 }, (_, i) =>
    block(site, 0xa5b3b4, 0, 0, 0, i < 2 ? 472 : 1, i < 2 ? 1 : 190, 1),
  )
  const ray = new Raycaster(),
    down = new Vector2()
  let view = 0,
    part = -1,
    level = 0,
    flow = 0,
    angle = Number(swing.value),
    raf = 0,
    width = 1,
    height = 1,
    spanX = 1,
    spanY = 1,
    anim = 0
  let last: HTMLElement | undefined
  let spot = false,
    terminal = false
  let chosen: Object3D | undefined
  const module = find('FAN_MODULE'),
    unit = find('INLINE_FAN'),
    casing = find('CASING')
  const pins = names.map((name, i) => {
    const b = document.createElement('button')
    b.className = 'pin'
    b.setAttribute('aria-label', name)
    b.innerHTML = '0' + (i + 1) + '<i></i>'
    el('pins').append(b)
    const row = document.createElement('button')
    row.dataset.part = String(i)
    row.innerHTML = '<b>0' + (i + 1) + '</b>' + name
    row.onclick = () => {
      focusPart(i)
      locate(row)
    }
    el('parts').append(row)
    return b
  })
  const project = (p: Vector3) => {
    p.project(camera)
    return new Vector2(((p.x + 1) * width) / 2, ((1 - p.y) * height) / 2)
  }
  const local = (n: Object3D, ...v: number[]) => n.localToWorld(point(...v))
  function targets() {
    const x = camera.position.x > orbit.target.x ? 1 : -1
    const side = flow ? -x : x
    return [
      local(drive, 0, 107, 0),
      local(root, side * 184, -141, 207),
      local(panel, 133, -184, 124),
      local(root, side * 257, 0, 330),
      local(root, side * 270, 180, -182),
    ]
  }
  function layoutPins() {
    el('measure').hidden = true
    for (const b of pins) b.hidden = true
    if (part >= 0 || spot) return
    if (view === 2) {
      if (camera.position.clone().sub(orbit.target).normalize().x < 0.9999) return
      const a = project(point(0, 191, -end)),
        b = project(point(0, 191, -Number(offset.value)))
      const x = Math.min(a.x, b.x),
        w = Math.abs(a.x - b.x)
      if (x < 0 || x + w > width || a.y < 30 || a.y > height - 20) return
      const line = el('measure'),
        tag = line.querySelector('span')!
      line.hidden = false
      Object.assign(line.style, { left: x + 'px', top: a.y + 'px', width: Math.max(1, w) + 'px' })
      tag.textContent = gapLabel()
      tag.style.left =
        Math.min(width - tag.offsetWidth / 2 - 4, Math.max(tag.offsetWidth / 2 + 4, x + w / 2)) - x + 'px'
      line.classList.toggle('warn', Number(offset.value) < end)
      return
    }
    const anchors = targets()
    const points = anchors.map((p) => project(p.clone())),
      placed: { tip: Vector2; badge: Vector2 }[] = []
    const surfaces: Mesh[] = []
    scene.traverseVisible((n) => {
      if (n instanceof Mesh) surfaces.push(n)
    })
    const ndc = new Vector2()
    const radius = mobile.matches ? 14 : 17
    const offsets = [
      [1, 1],
      [-1, 1],
      [1, 1],
      [-1, -1],
      [1, -1],
    ]
    points.forEach((p, i) => {
      const dir = camera.position.clone().sub(orbit.target).normalize()
      const normal = new Vector3(0, Math.cos(radians(angle)), -Math.sin(radians(angle)) * (flow ? -1 : 1))
      if (
        (i === 0 && (view !== 0 || angle < 40 || dir.dot(normal) < 0.13)) ||
        (i === 2 && (view === 0 ? dir.dot(normal) > -0.15 : dir.y > -0.1)) ||
        (i === 1 && dir.y > 0.05) ||
        p.x < 3 ||
        p.y < 3 ||
        p.x > width - 3 ||
        p.y > height - 3
      )
        return
      // Skip a callout if another assembly is actually in front of it.
      ray.setFromCamera(ndc.set((p.x * 2) / width - 1, 1 - (p.y * 2) / height), camera)
      const hit = ray.intersectObjects(surfaces, false)[0]
      if (!hit) return
      let obj: Object3D | null = hit.object
      while (obj && !obj.name.startsWith(keys[i])) obj = obj.parent
      if (!obj && !(i === 1 && hit.point.distanceTo(anchors[i]) < 0.009)) return
      const b = pins[i]
      const side = (camera.position.x - orbit.target.x) * (flow ? -1 : 1) > 0 ? 1 : -1
      b.onclick = () => focusPart(i, obj ?? undefined, side)
      const [dx, dy] = offsets[i]
      const start = Math.atan2(dy, dx)
      for (const factor of [1, 0.65, 0.43])
        for (const turn of [0, 1, -1, 2, -2, 3, -3, 4]) {
          const a = start + (turn * Math.PI) / 4,
            len = Math.max(33, Math.min(99, height * 0.16) * factor)
          const q = new Vector2(p.x + Math.cos(a) * len, p.y + Math.sin(a) * len)
          if (q.x < radius + 2 || q.x > width - radius - 2 || q.y < radius + 2 || q.y > height - radius - 2)
            continue
          if (!el('contact').hidden && q.y > height - 65 && q.x > width - 165) continue
          if (
            placed.some(
              ({ tip, badge }) =>
                (Math.abs(q.x - badge.x) < 2 * radius + 2 && Math.abs(q.y - badge.y) < 2 * radius + 2) ||
                distanceToLeader(q, tip, badge) < radius + 3 ||
                distanceToLeader(badge, p, q) < radius + 3 ||
                distanceToLeader(p, tip, badge) < 6 ||
                distanceToLeader(tip, p, q) < 6 ||
                crosses(p, q, tip, badge),
            ) ||
            points.some((v) => v.distanceTo(q) < radius + 6)
          )
            continue
          b.hidden = false
          b.style.left = q.x + 'px'
          b.style.top = q.y + 'px'
          Object.assign(b.querySelector('i')!.style, {
            width: len + 'px',
            transform: 'rotate(' + (a + Math.PI) + 'rad)',
          })
          placed.push({ tip: p, badge: q })
          return
        }
    })
  }
  const framingCenter = new Vector3()
  const basis = new Matrix4(),
    transform = new Matrix4(),
    bounds = new Box3()
  function frame() {
    let scale = Math.max(spanX / width, spanY / height)
    if (part < 0 && !spot && !terminal) {
      // Fit each assembly in the current orientation, preserving manual pan and zoom.
      basis.makeRotationFromQuaternion(camera.quaternion.clone().invert())
      basis.multiply(transform.makeTranslation(-framingCenter.x, -framingCenter.y, -framingCenter.z))
      scene.updateMatrixWorld()
      scene.traverseVisible((n) => {
        if (!(n instanceof Mesh)) return
        if (!n.geometry.boundingBox) n.geometry.computeBoundingBox()
        bounds.copy(n.geometry.boundingBox).applyMatrix4(transform.multiplyMatrices(basis, n.matrixWorld))
        scale = Math.max(
          scale,
          (2.06 * Math.max(-bounds.min.x, bounds.max.x)) / width,
          (2.06 * Math.max(-bounds.min.y, bounds.max.y)) / height,
        )
      })
    }
    camera.right = (width * scale) / 2
    camera.left = -camera.right
    camera.top = (height * scale) / 2
    camera.bottom = -camera.top
    camera.updateProjectionMatrix()
  }
  function draw() {
    if (raf) return
    raf = requestAnimationFrame(() => {
      raf = 0
      if (!width || !height) return
      frame()
      renderer.render(scene, camera)
      layoutPins()
    })
  }
  function resize() {
    width = sceneBox.clientWidth
    height = sceneBox.clientHeight
    if (!width || !height) return
    renderer.setSize(width, height)
    draw()
  }
  function aim(target: Vector3, dir: number[], w: number, h: number) {
    spanX = w
    spanY = h
    framingCenter.copy(target)
    camera.position.copy(new Vector3(...dir).normalize().multiplyScalar(5).add(target))
    orbit.target.copy(target)
    camera.zoom = 1
    orbit.update()
    resize()
  }
  function gapLabel() {
    const gap = Number(offset.value) - end
    return gap === 0 ? '齐平' : (gap < 0 ? '侵入 ' : '余 ') + Math.abs(gap) + ' mm'
  }
  function update() {
    const d = Number(offset.value),
      run = fitRun(level, d)
    // Isolate the rotating carriage for the one sightline blocked by the outlet.
    for (const n of module.children) n.visible = part !== 0 || n === unit
    casing.visible = part !== 0
    pivot.rotation.x = -radians(view === 0 ? angle : 0)
    root.rotation.y = flow * Math.PI
    root.updateMatrixWorld(true)
    bridge.visible = view === 0 && tray.checked && part < 0
    site.visible = view === 2 && part < 0
    wall.position.z = -(d + 97) / 1000
    face.position.z = -(d + 2) / 1000
    wall.material.opacity = d < end ? 0.36 : 0.95
    wall.material.color.setHex(d < end ? 0xc78256 : 0xb8b5ac)
    face.material.color.setHex(d < end ? 0xab5329 : 0x12645b)
    datum.position.z = (run.upstream + end + 3) / 1000
    pipes.forEach((mesh, i) => {
      const s = i % 2 === 0 ? 1 : -1
      mesh.position.copy(point(i < 2 ? 0 : s * 235.5, i < 2 ? s * 95.5 : 0, end + run.upstream / 2))
      mesh.scale.z = run.upstream
    })
    const { drop } = motion.contact(angle)
    const hit = tray.checked && angle >= motion.limit - 0.00001
    el('angle').textContent = Number(angle.toFixed(1)) + '°'
    swing.max = tray.checked ? motion.limit.toFixed(1) : '90'
    swing.value = angle.toFixed(1)
    for (const control of [swing, offset]) {
      const fraction =
        (control.valueAsNumber - Number(control.min)) / (Number(control.max) - Number(control.min))
      control.style.setProperty('--progress', 100 * fraction + '%')
    }
    swing.setAttribute('aria-valuetext', el('angle').textContent!)
    el('drop').textContent = '轴线下方 ' + Math.round(drop) + ' mm'
    el('clearance').textContent = tray.checked
      ? hit
        ? '已接触'
        : '余 ' + Math.round(fan.trayDrop - drop) + ' mm'
      : '距轴线 360 mm'
    el('clearance').classList.toggle('warn', hit)
    el('state').textContent = (flow ? 'EA' : 'SA') + '-0' + (level + 1) + ' · 停机示意'
    el('tag').textContent = (flow ? 'EA' : 'SA') + '-0' + (level + 1)
    el('distance').textContent = d + ' mm'
    el('run').textContent = '外墙管端至组合 ' + run.upstream + ' mm　·　' + gapLabel()
    el('run').classList.toggle('warn', run.gap < 0)
    el('contact').hidden = view === 2 ? terminal || part >= 0 : !hit || view !== 0 || part >= 0 || spot
    el('contact').textContent = view === 2 ? '近看管端　↗' : '近看接触处　↗'
    el('reset').textContent = part >= 0 || spot || terminal ? '返回全景' : '↺ 归位'
    let hint = mobile.matches ? '拖动旋转 · 双指缩放' : '拖动旋转　·　滚轮缩放　·　Shift 平移'
    if (view === 0 && hit) hint = '检修板接触桥架'
    if (view === 1) hint = flow ? '排风　室内 → 室外' : '送风　室外 → 室内'
    if (view === 2) hint = terminal ? '管端与隔墙' : '外墙管端 · 风机 · 隔墙'
    if (part >= 0) hint = names[part]
    if (spot) hint = '接触处 · ' + motion.limit.toFixed(1) + '°'
    el('hint').textContent = hint
    pressed('view', view)
    pressed('level', level)
    pressed('flow', flow)
    pressed('part', part)
    pressed('offset', d)
    el('position').hidden = view === 0
    el('service').hidden = view !== 0
    renderer.shadowMap.needsUpdate = true
    draw()
  }
  function home() {
    update()
    const turn = flow ? -1 : 1
    if (terminal) {
      aim(point(0, 15, -695), [1, 0, 0], 0.79, 0.67)
      return
    }
    if (spot) {
      const c = motion.contact(motion.limit)
      aim(point(215 * turn, -fan.trayDrop, c.z * turn), [turn, 0.28, -0.37 * turn], 0.41, 0.26)
      return
    }
    if (part >= 0) {
      const a = radians(view === 0 ? angle : 0)
      const dirs = [
        [0.54, Math.cos(a) - 0.22 * Math.sin(a), -Math.sin(a) - 0.22 * Math.cos(a)],
        [0.4, -1, 1.3],
        [0.35, -Math.cos(a) - 0.25, Math.sin(a)],
        [1, 0.48, 0.42],
        [0.75, 0.26, -1],
      ]
      const v = dirs[part]

      const size = [0.394, 0.17, 0.33, 0.39, 0.32][part]
      const focus = targets()
      focus[0] = local(drive, 0, 77, 0)
      focus[2] = local(panel, 84, -165, 53)
      const hand = choiceSide
      if (part === 1) focus[1] = local(root, 158 * hand, -136, 210)
      if (part === 3) focus[3] = local(root, 257 * hand, 0, (chosen?.position.z ?? 0.33) * 1000)
      if (part === 4) focus[4] = local(root, 270 * hand, 238, (chosen?.position.z ?? -0.182) * 1000)
      if (part === 1 || part === 3 || part === 4) v[0] *= hand
      aim(focus[part], [v[0] * turn, v[1], v[2] * turn], size, size * 0.96)
    } else if (view === 0) aim(point(0, -103, 0), [turn, -0.24, -0.98 * turn], 1.4, 1.14)
    else if (view === 1) aim(point(0, 73, 0), [1, 0.55, -0.73], 1.55, 1.01)
    else {
      const left = fan.roomFace[level] - 475 - fan.wallEnd
      aim(point(0, 20, (left - 1165) / 2), [1, 0, 0], (left + 1315) / 1000, 1.05)
    }
  }
  function select(v: number) {
    el('back').hidden = true
    cancelAnimationFrame(anim)
    view = v
    part = -1
    spot = false
    terminal = false
    home()
  }
  let choiceSide = 1
  function focusPart(i: number, obj?: Object3D, side = 1) {
    chosen = obj
    choiceSide = side
    spot = false
    terminal = false
    cancelAnimationFrame(anim)
    part = i
    home()
  }
  function locate(row: HTMLElement) {
    if (!mobile.matches) return
    last = row
    el('back').hidden = false
    el('back').focus({ preventScroll: true })
    el('stage').scrollIntoView({ block: 'start' })
  }
  function setAngle(to: number, animate = false) {
    cancelAnimationFrame(anim)
    const start = performance.now(),
      from = angle,
      target = Math.min(to, tray.checked ? motion.limit : 90)
    if (part >= 0 || spot) {
      el('back').hidden = true
      part = -1
      spot = false
      terminal = false
      home()
    }
    function tick() {
      const t = animate ? Math.min(1, (performance.now() - start) / 490) : 1
      angle = from + (target - from) * t * t * (3 - 2 * t)
      update()
      if (t < 1) anim = requestAnimationFrame(tick)
    }
    tick()
  }
  el('contact').onclick = () => {
    cancelAnimationFrame(anim)
    terminal = view === 2
    spot = !terminal
    home()
    if (mobile.matches) el('stage').scrollIntoView({ block: 'start' })
  }
  swing.oninput = () => setAngle(Number(swing.value))
  tray.onchange = () => setAngle(angle)
  el('shut').onclick = () => setAngle(0, true)
  el('open').onclick = () => setAngle(90, true)
  for (const b of buttons('view')) b.onclick = () => select(Number(b.dataset.view))
  for (const b of buttons('flow'))
    b.onclick = () => {
      flow = Number(b.dataset.flow)
      if (part >= 0) select(view)
      else update()
    }
  for (const b of buttons('level'))
    b.onclick = () => {
      level = Number(b.dataset.level)
      select(2)
    }
  function place(value: string) {
    offset.value = value
    if (view !== 2 || part >= 0) select(2)
    else update()
  }
  offset.oninput = () => place(offset.value)
  for (const b of buttons('offset')) b.onclick = () => place(b.dataset.offset!)
  el('back').onclick = () => {
    last?.focus({ preventScroll: true })
    last?.scrollIntoView({ block: 'center' })
    el('back').hidden = true
  }
  mobile.addEventListener('change', () => {
    el('back').hidden = true
    update()
  })
  function zoom(k: number) {
    camera.zoom = Math.min(orbit.maxZoom, Math.max(orbit.minZoom, camera.zoom * k))
    camera.updateProjectionMatrix()
    draw()
  }
  el('reset').onclick = () => {
    if (part >= 0 || spot || terminal) select(view)
    else home()
  }
  el('minus').onclick = () => zoom(0.8)
  el('plus').onclick = () => zoom(1.25)
  canvas.onkeydown = (e) => {
    if (e.key === 'Home') home()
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
      if (n instanceof Mesh) objects.push(n)
    })
    const first = ray.intersectObjects(objects, false)[0]
    if (!first) return
    let n: Object3D | null = first.object
    // The middle knuckle moves with the panel, while its two neighbours stay fixed.
    const localHit = root.worldToLocal(first.point.clone()).multiplyScalar(1000)
    if (Math.abs(Math.abs(localHit.x) - 158) <= 41 && Math.hypot(localHit.y + 136, localHit.z - 210) < 9) {
      focusPart(1, undefined, Math.sign(localHit.x))
      return
    }
    while (n) {
      const index = keys.findIndex((k) => n!.name.startsWith(k))
      if (index >= 0) {
        const side = root.worldToLocal(first.point.clone()).x < 0 ? -1 : 1
        focusPart(index, n, side)
        return
      }
      n = n.parent
    }
    if (part >= 0 || spot || terminal) select(view)
  }
  orbit.addEventListener('change', draw)
  angle = Math.min(angle, tray.checked ? motion.limit : 90)
  home()
  new ResizeObserver(resize).observe(sceneBox)
  el('status').hidden = true
}
start().catch((e) => {
  console.error(e)
  el('status').textContent = '风机加载失败，请刷新重试。下方仍可下载模型。'
  el('hint').textContent = '未载入模型'
  document
    .querySelectorAll<HTMLButtonElement | HTMLInputElement>('.bench button,.bench input')
    .forEach((n) => (n.disabled = true))
})

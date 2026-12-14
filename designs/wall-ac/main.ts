import {
  ACESFilmicToneMapping,
  Box3,
  Plane,
  CurvePath,
  LineCurve3,
  TubeGeometry,
  MeshBasicMaterial,
  SphereGeometry,
  Group,
  DirectionalLight,
  HemisphereLight,
  Matrix4,
  Mesh,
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
import { siteModel } from './site.ts'
import { pose, risers, edgeX, rad, drainRoute, floors, exitInspection, type Overview } from './layout.ts'
const el = (id: string) => document.getElementById(id)!
const input = (id: string) => el(id) as HTMLInputElement
const buttons = (key: string) => document.querySelectorAll<HTMLButtonElement>('button[data-' + key + ']')
const mobile = matchMedia('(max-width:860px),(max-width:960px) and (max-height:560px)')
const point = (...coords: number[]) => new Vector3(...coords).multiplyScalar(0.001)

const names = ['前盖转轴', '左右滤网', '蒸发器与风轮', '冷媒接头', '接水盘与排水管', '背挂板', '导风板与驱动']
const keys = [
  ['LID'],
  ['FILTER_L', 'FILTER_R'],
  ['EVAPORATOR', 'CROSS_FLOW', 'FAN_MOTOR'],
  ['STUBS', 'LINE_SET', 'JOINT_COVERS'],
  ['DRAIN'],
  ['WALL_PLATE'],
  ['OUTLET', 'VANE'],
]
const sceneBox = el('scene'),
  swing = input('swing'),
  vane = input('vane'),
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
async function start() {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const root = (await loader.loadAsync(new URL('./wall-ac.glb', import.meta.url).href)).scene
  const find = (name: string) => root.getObjectByName(name)!
  const scene = new Scene(),
    camera = new OrthographicCamera(-1, 1, 1, -1, 0.01, 40)
  const renderer = new WebGLRenderer({ antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(Math.max(devicePixelRatio, 1.5), 2))
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.toneMappingExposure = 0.97
  renderer.localClippingEnabled = true
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFSoftShadowMap
  renderer.shadowMap.autoUpdate = false
  const canvas = renderer.domElement
  canvas.tabIndex = 0
  canvas.setAttribute('aria-label', '壁挂空调，方向键旋转，加减键缩放，Home 归位')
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
  Object.assign(sun.shadow.camera, {
    left: -1.05,
    right: 1.05,
    top: 1.05,
    bottom: -1.05,
    near: 0.05,
    far: 10,
  })
  sun.shadow.camera.updateProjectionMatrix()
  sun.position.set(-2.3, 3.2, 2.1)
  const fill = new DirectionalLight(0xecf5ff, 1.02)
  fill.position.set(1.6, -2.4, 1.1)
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
  const ray = new Raycaster(),
    down = new Vector2()
  let view = 0,
    part = -1,
    angle = Number(swing.value),
    targetAngle = angle,
    raf = 0,
    width = 1,
    height = 1,
    spanX = 1,
    spanY = 1,
    anim = 0
  let last: HTMLElement | undefined

  const installed = find('JOINT_COVERS')
  const fixings = find('WALL_FIXINGS')
  const site = siteModel()
  scene.add(site.group)
  let origin: Overview | undefined
  let stop = 1,
    cut = false,
    side = 0
  const lid = find('LID'),
    filters = [find('FILTER_L'), find('FILTER_R')],
    flap = find('VANE')
  const rests = filters.map((n) => n.position.clone())
  const progress = [1, 0],
    out = [true, false]
  const plane = new Plane(new Vector3(1, 0, 0), 0.03)
  const section = [plane, new Plane(new Vector3(-1, 0, 0), 0.075)]
  const trace = new Group()
  const drainPath = new CurvePath<Vector3>()
  const route = drainRoute().map((p) => point(...p))
  for (let i = 1; i < route.length; i++) drainPath.add(new LineCurve3(route[i - 1], route[i]))
  const ink = new MeshBasicMaterial({
    color: 0x00818e,
    depthTest: false,
    depthWrite: false,
    transparent: true,
  })
  const path = new Mesh(new TubeGeometry(drainPath, 100, 0.003, 10), ink)
  path.renderOrder = 3
  trace.add(path)
  const bead = new SphereGeometry(0.007, 16, 12)
  const drops = Array.from({ length: 6 }, () => {
    const drop = new Mesh(bead, ink)
    drop.renderOrder = 4
    trace.add(drop)
    return drop
  })
  scene.add(trace)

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
      focusPart(i, i === 1 && out[1] && !out[0] ? 1 : 0)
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
    const show = progress[1] > progress[0] ? 1 : 0
    return [
      local(lid, -420, -41, 18),
      local(filters[show], 0, -47, 248),
      point(-166, 30, 191),
      point(-614, 54, installed.visible ? 92 : 81),
      point(678, -174, 196),
      point(258, 91, 0),
      ...(view === 1 ? [local(flap, 467, 4, 52)] : []),
    ]
  }
  function identify(n: Object3D | null) {
    while (n) {
      const index = keys.findIndex((set) => set.includes(n!.name))
      if (index >= 0) return { index, side: n.name === 'FILTER_R' ? 1 : 0 }
      n = n.parent
    }
  }
  // Treat the fine weave as a surface for both pointer hits and label occlusion.
  const screenPlane = new Plane(new Vector3(0, 0, 1))
  function pick(objects: Mesh[]) {
    const hit = ray
      .intersectObjects(objects, false)
      .find((h) => !cut || section.every((p) => p.distanceToPoint(h.point) >= 0))
    if (view === 0) {
      for (const [i, n] of filters.entries()) {
        screenPlane.constant = -(n.position.z + 0.235)
        const point = ray.ray.intersectPlane(screenPlane, new Vector3())
        if (!point || (hit && point.distanceTo(ray.ray.origin) >= hit.distance)) continue
        const y = point.y - n.position.y
        if (Math.abs(point.x - n.position.x) <= 0.243 && y >= -0.057 && y <= 0.117)
          return { index: 1, side: i, point }
      }
    }
    if (!hit) return
    if (fixings.getObjectById(hit.object.id))
      return { index: hit.point.x < -0.65 ? 3 : 5, side: 0, point: hit.point }
    const choice = identify(hit.object)
    if (choice) return { ...choice, point: hit.point }
  }
  function gapLabel(gap: number) {
    return gap === 0 ? '相切' : (gap < 0 ? '侵入 ' : '净距 ') + Math.abs(gap) + ' mm'
  }
  function layoutPins() {
    el('measure').hidden = true
    for (const b of pins) b.hidden = true
    if (part >= 0 || cut) return
    if (view === 2) {
      if (stop !== 1 || camera.position.clone().sub(orbit.target).normalize().z < 0.99999) return

      const l = risers(0, offset.valueAsNumber)[1]
      const top = floors[1].y + floors[1].h / 2
      const a = project(point(edgeX, top + 70, l.z)),
        b = project(point(l.x - l.r, top + 70, l.z))
      const x = Math.min(a.x, b.x),
        w = Math.abs(a.x - b.x)
      if (x < 0 || x + w > width || a.y < 30 || a.y > height - 20) return
      if (x + w > width - 160 && a.y > height - 60) return
      const line = el('measure'),
        tag = line.querySelector('span')!
      line.hidden = false
      Object.assign(line.style, { left: x + 'px', top: a.y + 'px', width: Math.max(1, w) + 'px' })
      tag.textContent = gapLabel(l.gap)
      tag.style.left =
        Math.min(width - tag.offsetWidth / 2 - 4, Math.max(tag.offsetWidth / 2 + 4, x + w / 2)) - x + 'px'
      line.classList.toggle('warn', l.gap < 0)
      return
    }
    const anchors = targets()
    const points = anchors.map((p) => project(p.clone())),
      placed: { tip: Vector2; badge: Vector2 }[] = []
    const surfaces: Mesh[] = []
    root.traverseVisible((n) => {
      if (n instanceof Mesh) surfaces.push(n)
    })
    const ndc = new Vector2()
    const radius = mobile.matches ? 14 : 17

    const offsets = [
      [-1, -1],
      [-1, 1],
      [1, -1],
      [-1, 1],
      [1, 1],
      [1, -1],
      [1, 1],
    ]
    points.forEach((p, i) => {
      if (p.x < 3 || p.y < 3 || p.x > width - 3 || p.y > height - 3) return
      ray.setFromCamera(ndc.set((p.x * 2) / width - 1, 1 - (p.y * 2) / height), camera)
      const picked = pick(surfaces)
      if (picked?.index !== i || picked.point.distanceTo(anchors[i]) > 0.038) return
      const b = pins[i]
      b.onclick = () => focusPart(i, picked.side)
      const [dx, dy] = offsets[i]
      const start = Math.atan2(dy, dx)
      for (const factor of [1, 0.65, 0.43])
        for (const turn of [0, 1, -1, 2, -2, 3, -3, 4]) {
          const a = start + (turn * Math.PI) / 4,
            len = Math.max(33, Math.min(99, height * 0.16) * factor)
          const q = new Vector2(p.x + Math.cos(a) * len, p.y + Math.sin(a) * len)
          if (q.x < radius + 2 || q.x > width - radius - 2 || q.y < radius + 2 || q.y > height - radius - 2)
            continue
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
    if ((part < 0 && !cut && (view !== 2 || stop === 3)) || part === 1 || part === 4 || part === 5) {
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
      if (trace.visible) {
        const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
        const t = reduced ? 0 : performance.now() / 5100
        drops.forEach((n, i) => n.position.copy(drainPath.getPointAt((i / drops.length + t) % 1)))
        if (!reduced) draw()
      }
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
    camera.position.copy(new Vector3(...dir).normalize().multiplyScalar(14).add(target))
    orbit.target.copy(target)
    camera.zoom = 1
    orbit.update()
    resize()
  }
  function update() {
    const d = offset.valueAsNumber,
      [gas, liquid] = risers(0, d)
    const state = pose(angle, progress[0], progress[1], view === 1 ? vane.valueAsNumber : undefined)
    lid.rotation.x = state.lid
    flap.rotation.x = state.vane
    filters.forEach((n, i) => {
      n.position.copy(rests[i]).add(point(...(i ? state.right : state.left)))
      n.visible = part === 1 ? i === side : part < 0 && view === 0
    })
    root.visible = view !== 2
    site.group.visible = !root.visible
    if (view === 2) site.set(d)
    const overview = part < 0
    installed.visible = overview && view === 0
    fixings.visible = overview
    lid.visible = part === 0 || (overview && view === 0)
    const visible = [
      ['BEZEL', 'INTAKE'],
      [],
      ['EVAPORATOR', 'CROSS_FLOW', 'FAN_MOTOR'],
      ['LINE_SET', 'STUBS', 'EVAPORATOR'],
      ['DRAIN'],
      ['WALL_PLATE'],
      ['OUTLET', 'VANE', 'FAN_MOTOR'],
    ]
    for (const key of [
      'BEZEL',
      'INTAKE',
      'CHASSIS',
      'WALL_PLATE',
      'LINE_SET',
      'STUBS',
      'DRAIN',
      'EVAPORATOR',
      'CROSS_FLOW',
      'FAN_MOTOR',
      'OUTLET',
      'VANE',
    ]) {
      find(key).visible = overview ? view === 0 || key !== 'BEZEL' : visible[part].includes(key)
    }
    if (part === 0) lid.rotation.x = -rad(72)
    swing.value = String(Math.round((-lid.rotation.x * 180) / Math.PI))
    trace.visible = part === 4
    renderer.clippingPlanes = cut ? section : []
    root.updateMatrixWorld(true)
    el('angle').textContent = Math.round((-lid.rotation.x * 180) / Math.PI) + '°'
    el('tilt').textContent = vane.value + '°'
    el('distance').textContent = d + ' mm'
    for (const [id, gap] of [
      ['gas', gas.gap],
      ['liquid', liquid.gap],
    ] as const) {
      el(id).textContent = gapLabel(gap)
      el(id).classList.toggle('warn', gap < 0)
    }
    for (const c of [swing, vane, offset]) {
      c.style.setProperty('--progress', (100 * c.valueAsNumber) / Number(c.max) + '%')
      c.setAttribute('aria-valuetext', c.value + (c === offset ? ' mm' : '°'))
    }
    for (const b of buttons('filter')) {
      const i = Number(b.dataset.filter)
      b.textContent = (out[i] ? '装回' : '抽出') + (i ? '右网' : '左网')
    }
    el('contact').hidden = view !== 2
    el('contact').textContent = stop === 3 ? '返回二层　↗' : '全楼管路　↗'
    el('reset').textContent = origin?.cut ? '返回剖面' : part >= 0 || cut ? '返回全景' : '↺ 归位'
    el('service').hidden = view !== 0
    el('inside').hidden = view !== 1
    el('position').hidden = el('routes').hidden = view !== 2
    el('inspect').hidden = view === 2
    el('cut').setAttribute('aria-pressed', String(cut))
    el('drain').setAttribute('aria-pressed', String(part === 4))
    pressed('view', view)
    pressed('part', part)
    pressed('stop', stop)
    pressed('offset', d)
    pressed('tilt', vane.valueAsNumber)
    let hint = mobile.matches ? '拖动旋转 · 双指缩放' : '拖动旋转　·　滚轮缩放　·　Shift 平移'
    if (view === 2)
      hint = [
        '一层接管 · 进深错开 1 m',
        '二层机壳 · 一层立管',
        '两组冷媒管 · 穿出屋面',
        '一层 → 二层 → 屋面',
      ][stop]
    if (part >= 0)
      hint =
        part === 4
          ? '接水盘 → 右侧出口 → 下排'
          : part === 1
            ? side
              ? '右侧滤网'
              : '左侧滤网'
            : part === 0
              ? '前盖转轴 · 72°'
              : names[part]
    if (part === 3) hint = innerWidth < 400 ? '接头 · 已移开保温套' : '冷媒接头 · 已移开保温套'
    if (cut) hint = '横剖 · 回风自上而下'
    if (innerWidth <= 420 && !el('back').hidden) {
      if (view === 2) hint = ['一层接管', '二层避让', '屋面引出', '全楼管路'][stop]
      if (part >= 0)
        hint = [
          '前盖转轴',
          side ? '右侧滤网' : '左侧滤网',
          '机内总成',
          '冷媒接头',
          '右侧下排',
          '背挂板',
          '导风驱动',
        ][part]
      if (cut) hint = '机身横剖'
    }
    if (part === 6) hint += ' · ' + vane.value + '°'
    el('hint').textContent = hint
    renderer.shadowMap.needsUpdate = true
    draw()
  }
  function home() {
    update()
    const shot = (p: number[], dir: number[], w: number, h: number) => aim(point(...p), dir, w, h)
    if (view === 2) {
      if (stop === 0) shot([4830, 2260, -7730], [0.64, 0.55, 1], 2.55, 1.72)
      if (stop === 1) shot([4080, 7270, -7220], [0, 0, 1], 1.73, 1.14)
      if (stop === 2) shot([3310, 9350, -8810], [0.78, 0.64, 1], 4.93, 3.28)
      if (stop === 3) shot([3750, 5750, -8510], [0.55, 0.25, 1], 5.3, 9.1)
      return
    }
    if (cut) return shot([-30, -35, 163], [-1, 0.13, 0.24], 0.66, 0.5)
    if (part === 0) return shot([-420, 149, 262], [-0.7, -0.72, 1], 0.18, 0.15)
    if (part === 1) return aim(local(filters[side], 0, 24, 235), [0.32, 0.32, 1], 0.59, 0.34)
    if (part === 2) return shot([348, 4, 137], [0.68, -0.53, 1], 0.68, 0.41)
    if (part === 3) return shot([-655, 55, 73], [-0.27, 0.24, 1], 0.48, 0.4)
    if (part === 4) return shot([78, -155, 196], [0.24, 1.7, 1], 1.36, 0.58)
    if (part === 5) return shot([0, 0, 0], [0.23, 0.44, 1], 1.13, 0.52)
    if (part === 6) return shot([469, -137, 146], [1, -0.32, 0.85], 0.235, 0.182)
    shot([-102, -9, 169], [-0.59, 0.16, 1], 1.71, 0.85)
  }
  function focusPart(i: number, s = 0) {
    // Settle both lid and screens before changing the inspection camera.
    cancelAnimationFrame(anim)
    progress.forEach((_, j) => (progress[j] = +out[j]))
    angle = targetAngle
    side = s
    if (part < 0) {
      origin = { view, cut }
      orbit.saveState()
    }
    if (i === 6) view = 1
    part = i
    cut = false
    home()
  }
  function select(v: number) {
    view = v
    origin = undefined
    part = -1
    stop = 1
    cut = false
    el('back').hidden = true
    home()
  }
  // A single scalar clock stages lid motion and both screens. Superseding a
  // command starts at the current pose, including part-way through reinsertion.
  function move(to: number, animate = true) {
    cancelAnimationFrame(anim)
    targetAngle = to
    if (part === 0) angle = 72
    if (part >= 0) select(0)
    const start = performance.now(),
      from = angle,
      prior = [...progress]
    const raise = to >= 72 && from < 72 && out.some(Boolean),
      lower = to < 72 && prior.some((t) => t > 0)
    const duration =
      animate && !matchMedia('(prefers-reduced-motion: reduce)').matches ? (raise || lower ? 740 : 460) : 0
    function tick() {
      const t = duration ? Math.min(1, (performance.now() - start) / duration) : 1
      const lerp = (x: number, y: number, f: number) => {
        const k = Math.max(0, Math.min(1, f))
        return x + (y - x) * k * k * (3 - 2 * k)
      }
      angle = lerp(from, to, raise ? 2 * t : lower ? 2 * t - 1 : t)
      swing.value = String(Math.round(angle))
      prior.forEach((p, i) => (progress[i] = lerp(p, +out[i], raise ? 2 * t - 1 : lower ? 2 * t : t)))
      update()
      if (t < 1) anim = requestAnimationFrame(tick)
    }
    tick()
  }
  function lift(a: number, animate = true) {
    if (a < 72) out.fill(false)
    move(a, animate)
  }
  swing.oninput = () => lift(swing.valueAsNumber, false)
  el('shut').onclick = () => lift(0)
  el('open').onclick = () => lift(80)
  for (const b of buttons('filter'))
    b.onclick = () => {
      const i = Number(b.dataset.filter)
      out[i] = !out[i]
      move(Math.max(angle, 72))
    }
  for (const b of buttons('view')) b.onclick = () => select(Number(b.dataset.view))
  function tilt(v: number) {
    vane.value = String(v)
    if (part >= 0 && part !== 6) resetView('adjust')
    else update()
  }
  vane.oninput = () => tilt(vane.valueAsNumber)
  for (const b of buttons('tilt')) b.onclick = () => tilt(Number(b.dataset.tilt))
  el('cut').onclick = () => {
    cut = !cut
    origin = undefined
    part = -1
    home()
    locate(el('cut'))
  }
  el('drain').onclick = () => {
    if (part === 4) resetView('adjust')
    else focusPart(4)
    locate(el('drain'))
  }
  offset.oninput = () => {
    update()
  }
  for (const b of buttons('offset'))
    b.onclick = () => {
      offset.value = b.dataset.offset!
      stop = 1
      home()
    }
  for (const b of buttons('stop'))
    b.onclick = () => {
      stop = Number(b.dataset.stop)
      home()
      locate(b)
    }
  el('contact').onclick = () => {
    stop = stop === 3 ? 1 : 3
    home()
  }
  function locate(row: HTMLElement) {
    if (!mobile.matches) return
    last = row
    el('back').hidden = false
    update()
    el('back').focus({ preventScroll: true })
    el('stage').scrollIntoView({ block: 'start' })
  }
  el('back').onclick = () => {
    last?.focus({ preventScroll: true })
    last?.scrollIntoView({ block: 'center' })
    el('back').hidden = true
    update()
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
  function resetView(action: 'return' | 'adjust') {
    const next = exitInspection(view, origin, action)
    view = next.view
    cut = next.cut
    origin = undefined
    part = -1
    el('back').hidden = true
    home()
    if (next.restoreCamera) orbit.reset()
  }
  el('reset').onclick = () => resetView('return')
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
  let dragged = false
  canvas.addEventListener('pointerdown', (e) => {
    dragged = !e.isPrimary
    down.set(e.clientX, e.clientY)
  })
  canvas.addEventListener('pointermove', (e) => {
    if (e.buttons && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) dragged = true
  })
  canvas.onclick = (e) => {
    if (view === 2 || part >= 0 || dragged) return
    if (down.distanceTo(new Vector2(e.clientX, e.clientY)) > 5) return
    const rect = canvas.getBoundingClientRect()
    ray.setFromCamera(
      new Vector2(((e.clientX - rect.left) * 2) / width - 1, 1 - ((e.clientY - rect.top) * 2) / height),
      camera,
    )
    const objects: Mesh[] = []
    root.traverseVisible((n) => {
      if (n instanceof Mesh) objects.push(n)
    })

    const hit = pick(objects)
    if (hit) focusPart(hit.index, hit.side)
  }
  orbit.addEventListener('change', draw)

  home()
  new ResizeObserver(resize).observe(sceneBox)
  el('status').hidden = true
}
start().catch((e) => {
  console.error(e)
  el('status').textContent = '空调加载失败，请刷新重试。下方仍可下载模型。'
  el('hint').textContent = '未载入模型'
  document
    .querySelectorAll<HTMLButtonElement | HTMLInputElement>('.bench button,.bench input')
    .forEach((n) => (n.disabled = true))
})

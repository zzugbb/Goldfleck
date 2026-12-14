import {
  ACESFilmicToneMapping,
  Box3,
  CanvasTexture,
  MeshBasicMaterial,
  PlaneGeometry,
  SpotLight,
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

import { cartX, cartProfile, bin, chassis, cabinet, lamp, mm, rad, docking, coverMotion } from './layout.ts'
const el = (id: string) => document.getElementById(id)!
const input = (id: string) => el(id) as HTMLInputElement
const buttons = (key: string) => document.querySelectorAll<HTMLButtonElement>('button[data-' + key + ']')
const mobile = matchMedia('(max-width:860px),(max-width:960px) and (max-height:560px)')
const point = (...coords: number[]) => new Vector3(...coords).multiplyScalar(0.001)

const names = ['台面与接地', '抽屉与滑轨', '挂板与料盒', '工作灯', '供电与理线', '台架与调平脚']
const keys = [['WORKTOP', 'EARTH'], ['CABINET'], ['PEGBOARD'], ['LIGHT'], ['POWER'], ['FRAME']]
const sceneBox = el('scene')
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
function value(id: string, v: number, unit = ' mm') {
  const n = input(id)
  n.value = String(v)
  n.setAttribute('aria-valuetext', v + unit)
  n.style.setProperty('--progress', (100 * (v - Number(n.min))) / (Number(n.max) - Number(n.min)) + '%')
}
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
  const root = (await loader.loadAsync(new URL('./workbench.glb', import.meta.url).href)).scene
  const find = (name: string) => root.getObjectByName(name)!
  const scene = new Scene(),
    camera = new OrthographicCamera(-1, 1, 1, -1, 0.01, 40)
  const renderer = new WebGLRenderer({ antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(Math.max(devicePixelRatio, 1.5), 2))
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.toneMappingExposure = 0.97

  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFSoftShadowMap
  renderer.shadowMap.autoUpdate = false
  const canvas = renderer.domElement
  canvas.tabIndex = 0
  canvas.setAttribute('aria-label', '检修工作台，方向键旋转，加减键缩放，Home 归位')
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
    left: -1.85,
    right: 1.85,
    top: 1.85,
    bottom: -1.85,
    near: 0.05,
    far: 10,
  })
  sun.shadow.camera.updateProjectionMatrix()
  sun.position.set(-2.2, 5, 2.3)
  sun.target.position.set(0, 0.8, 0.33)
  scene.add(sun.target)
  const fill = new DirectionalLight(0xecf5ff, 1.02)
  fill.position.set(1.6, -2.4, 1.1)
  scene.add(root, sun, fill, new HemisphereLight(0xf0fbff, 0xffefe5, 0.31))
  function shade(n: Object3D) {
    if (n instanceof Mesh) {
      n.castShadow = n.receiveShadow = true
      if (n.material.map) n.material.map.anisotropy = 4
    }
  }
  root.traverse(shade)
  const paper = document.createElement('canvas')
  paper.width = paper.height = 128
  const ctx = paper.getContext('2d')!,
    grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  grad.addColorStop(0, '#172332b0')
  grad.addColorStop(0.36, '#17233266')
  grad.addColorStop(1, '#17233200')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 128, 128)
  const shadowMap = new CanvasTexture(paper)
  function shadeFloor(x: number, z: number, w: number, d: number, opacity: number) {
    const mesh = new Mesh(
      new PlaneGeometry(w, d),
      new MeshBasicMaterial({ map: shadowMap, transparent: true, opacity, depthWrite: false }),
    )
    mesh.rotation.x = -Math.PI / 2
    mesh.position.set(x, 0.0001, z)
    scene.add(mesh)
    return mesh
  }
  for (const x of [-0.66, 0.66]) for (const z of [-0.396, 0.396]) shadeFloor(x, z, 0.23, 0.23, 0.98)
  shadeFloor(0.08, -0.065, 2.54, 1.67, 0.78)
  shadeFloor(0.32, 0.081, 1.36, 1.34, 0.43)
  const underCart = shadeFloor(mm(cartX), 0, 1.72, 1.02, 0.55)
  const beam = find('BEAM'),
    spot = new SpotLight(0xfff4d9, 0, 1.6, 1.03, 0.65)
  // Aim in beam coordinates so tilting the housing also moves its shadow.
  spot.castShadow = true
  spot.shadow.mapSize.set(1024, 1024)
  spot.shadow.camera.near = 0.04
  spot.shadow.normalBias = 0.0008
  spot.shadow.bias = -0.0001
  spot.position.y = -0.026
  spot.target.position.y = -1
  beam.add(spot, spot.target)
  const ray = new Raycaster(),
    down = new Vector2()
  let view = 0,
    part = -1,
    width = 1,
    height = 1,
    spanX = 1,
    spanY = 1,
    raf = 0
  let last: HTMLElement | undefined
  let row = 0,
    shift = 0,
    dist = 180,
    angle = 0,
    on = false,
    progress = 0,
    goal = 0
  let postZ = 0,
    rise = 0,
    postX = 0,
    change = 0
  let server: Object3D | undefined, cart: Object3D | undefined
  const requested = [180, 0, cabinet.stroke]
  const strokes = [180, 0, 0]
  const drawers = cabinet.centres.map((_, i) => find('DRAWER_' + i)),
    runners = cabinet.centres.map((_, i) => find('RUNNER_' + i))
  const park = () => docking(dist, postZ, requested[2])
  const motion = () => coverMotion(shift, progress)
  const travel = () => (view === 2 ? park().travel : requested[view])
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

  const surfaces: Mesh[] = []
  root.traverse((n) => {
    if (n instanceof Mesh) surfaces.push(n)
  })
  function pick(objects: Mesh[]) {
    const hit = ray.intersectObjects(objects, false)[0]
    if (!hit) return
    let n: Object3D | null = hit.object
    while (n) {
      const name = n.name
      const index = keys.findIndex((k) => k.includes(name))
      if (index >= 0)
        return {
          index,
          point: hit.point,
          layer: drawers.findIndex(
            (drawer, i) => drawer.getObjectById(hit.object.id) || runners[i].getObjectById(hit.object.id),
          ),
        }
      n = n.parent
    }
  }
  function targets() {
    return [
      point(-581, 923, 345),
      point(598, cabinet.centres[row] + 36, 496 + strokes[row]),
      point(-494, 1336, bin.front - 2),
      beam.localToWorld(point(-503, 4, 60)),
      point(544, 1012, -400),
      point(-660, 109, 428),
    ]
  }
  function layoutPins() {
    for (const pin of pins) pin.hidden = true
    const dot = el('marker')
    dot.hidden = true
    if (view) {
      const m = motion()
      const blocked = view === 1 ? m.blocked : park().blocked && park().travel === strokes[row]
      if (blocked && part >= 6) {
        const contact =
          view === 1
            ? point(chassis.x - chassis.width / 2, bin.base, bin.front)
            : point(postX, cabinet.centres[row] + 36, cabinet.front + cabinet.pull + strokes[row])
        const p = project(contact.clone())
        ray.setFromCamera(new Vector2((2 * p.x) / width - 1, 1 - (2 * p.y) / height), camera)
        const hit = ray.intersectObjects([root, view === 1 ? server! : cart!])[0]
        if (hit && hit.point.distanceTo(contact) > 0.045) return
        dot.style.left = p.x + 'px'
        dot.style.top = p.y + 'px'
        dot.hidden = p.x < 9 || p.x > width - 9 || p.y < 9 || p.y > height - 9
      }
      return
    }
    if (part >= 0) return
    const anchors = targets()
    const points = anchors.map((p) => project(p.clone())),
      placed: { tip: Vector2; badge: Vector2 }[] = []
    const ndc = new Vector2()
    const radius = mobile.matches ? 14 : 17

    const offsets = [
      [-1, -0.32],
      [1, 0.29],
      [-1, height < 360 ? 0.46 : -0.3],
      [-1, 0.2],
      [1, -0.35],
      [-1, 0.15],
    ]
    // Place the lamp first. On short screens its badge has little room above the lens.
    ;[3, 2, 0, 1, 4, 5].forEach((i) => {
      const p = points[i]
      if (p.x < 3 || p.y < 3 || p.x > width - 3 || p.y > height - 3) return
      ray.setFromCamera(ndc.set((p.x * 2) / width - 1, 1 - (p.y * 2) / height), camera)
      const picked = pick(surfaces)
      if (picked?.index !== i || picked.point.distanceTo(anchors[i]) > 0.038) return
      const b = pins[i]
      b.onclick = () => focusPart(i)
      const [dx, dy] = offsets[i]
      const start = Math.atan2(dy, dx)
      for (const factor of [1, 0.65, 0.43])
        for (const turn of [0, 1, -1, 2, -2, 3, -3, 4]) {
          const a = start + (turn * Math.PI) / 4,
            len = Math.max(32, Math.max(57, Math.min(99, height * 0.16)) * factor)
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
    if (part < 0 && view !== 1) {
      // Fit each assembly in the current orientation, preserving manual pan and zoom.
      basis.makeRotationFromQuaternion(camera.quaternion.clone().invert())
      basis.multiply(transform.makeTranslation(-framingCenter.x, -framingCenter.y, -framingCenter.z))
      scene.updateMatrixWorld()
      for (const asset of [root, cart])
        if (asset?.visible)
          asset.traverseVisible((n) => {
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
    if (canvas.clientWidth !== width || canvas.clientHeight !== height || !canvas.style.width)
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

  function home() {
    const y = cabinet.centres[row]
    switch (part) {
      case 0:
        return aim(point(-513, 961, -248), [0.4, 0.8, 1], 0.62, 0.45)
      case 1:
        return aim(point(446, y, 560), [0.86, 0.56, 1], 1.09, 0.85)
      case 2:
        return aim(point(-38, 1330, -341), [0.22, 0.24, 1], 1.41, 0.65)
      case 3:
        return aim(point(415, 1625, -165), [0.52, -0.41, 1], 0.98, 0.58)
      case 4:
        return aim(point(-95, 1013, -465), [-0.49, 0.37, -1], 1.54, 0.68)
      case 5:
        return aim(point(-597, 158, 317), [-0.8, 0.38, 1], 0.56, 0.46)
      case 6:
        return aim(point(-452, 1142, -226), [-1, 0.04, 0.15], 0.51, 0.47)
      case 7:
        return aim(point(postX, y + 36, 695), [1, -0.12, 0.018], 1.03, 0.61)
    }
    if (view === 1) return aim(point(-283, 1109, 44), [-0.75, 0.84, 1], 1.38, 1.25)
    if (view === 2) return aim(point(0, 820, 476), [1, 0.57, 0.58], 2.68, 2.28)
    aim(point(0, 867, 0), [0.375, 0.206, 1], 1.92, 1.96)
  }
  function update() {
    pressed('view', view)
    pressed('part', part)
    pressed('row', row)
    el('drawers').hidden = view === 1 || part === 3
    el('server').hidden = view !== 1
    el('parking').hidden = view !== 2
    el('lighting').hidden = part !== 3
    el('inspect').hidden = view !== 0
    el('hint').textContent =
      part >= 0
        ? [...names, '盖板后缘', '拉手与立柱'][part]
        : mobile.matches
          ? '拖动旋转 · 双指缩放'
          : '拖动旋转 · 滚轮缩放'
    if (server) server.visible = view === 1
    if (cart) cart.visible = view === 2
    underCart.visible = view === 2
    drawers.forEach((n, i) => {
      n.position.z = mm(strokes[i])
      runners[i].position.z = n.position.z / 2
    })
    value('extension', strokes[row])
    el('travel').textContent = strokes[row] + ' mm'
    const limit = view === 2 ? Math.min(Math.floor(park().limit), cabinet.stroke) : cabinet.stroke
    el('limit').textContent = '上限 ' + limit + ' mm'
    if (view === 1 && server) {
      const m = motion()
      server.position.copy(point(chassis.x, chassis.base, chassis.z + shift))
      const lid = server.getObjectByName('COVER')!
      lid.position.set(0, mm(m.lift), -mm(m.slide))
      lid.getObjectByName('LATCH')!.rotation.x = m.latch
      pressed('shift', shift)
      value('shift', shift)
      el('shiftVal').textContent = shift + ' mm'
      el('slide').textContent = m.slide + ' mm'
      el('raise').textContent = m.lift + ' mm'
      el('gap').textContent =
        (m.gap > 0 ? '净距 ' : m.gap === 0 ? '相切 ' : '重叠 ') + Math.abs(m.gap) + ' mm'
      el('edge').textContent = m.remaining + ' mm'
      el('feedback').classList.toggle('warn', m.blocked)
      el('feedback').textContent = m.blocked
        ? '盖板碰到下排料盒。将前移量调至 ' + (shift - m.gap + 1) + ' mm 或以上，再试拆盖。'
        : m.lift === chassis.lift
          ? '上盖已避开料盒，抬起到位。'
          : progress > 0
            ? goal === 0
              ? '上盖回落，向前推回后扣手闭合。'
              : '扣手翻起，上盖沿侧边支承后移，再向上抬起。'
            : '调整机箱位置会先合盖。点击拆盖，观察盖板后缘。'
    }
    if (view === 2 && cart) {
      const m = park()
      cart.position.copy(point(cartX, 0, m.centre))
      underCart.position.z = cart.position.z
      pressed('dist', dist)
      value('dist', dist)
      el('distVal').textContent = dist + ' mm'
      el('space').textContent = (m.limit - strokes[row]).toFixed(1) + ' mm'
      el('rise').textContent = rise + ' mm'
      el('obstacle').classList.toggle('warn', m.blocked && strokes[row] === m.travel)
      el('obstacle').textContent =
        m.blocked && m.travel === strokes[row]
          ? '立柱限制了抽屉行程。退开推车，抽屉会继续伸出。'
          : '沿垂直于台沿的方向移动推车，查看拉手和立柱间的余量。'
    }
    spot.visible = on
    renderer.shadowMap.needsUpdate = true
    draw()
  }
  function focusPart(i: number) {
    if (part < 0) orbit.saveState()
    part = i
    home()
    update()
  }
  function resetView() {
    const restore = part >= 0
    part = -1
    el('back').hidden = true
    home()
    if (restore) {
      orbit.reset()
      orbit.update()
    }
    update()
  }
  let anim = 0
  function move(snap = false) {
    cancelAnimationFrame(anim)
    const target = travel()
    const final = motionTarget()
    let lastTime = performance.now()
    function tick() {
      const now = performance.now()
      const step =
        snap || reduced.matches ? 1e4 : Math.max(1, Math.round(Math.min(now - lastTime, 45) * 0.94))
      lastTime = now
      const advance = (v: number, end: number, by: number) =>
        v + Math.sign(end - v) * Math.min(Math.abs(end - v), by)
      // Close the previous drawer before extending the selected one.
      const retract = !snap && !reduced.matches && strokes.some((s, i) => i !== row && s > 0)
      for (let i = 0; i < 3; i++) strokes[i] = advance(strokes[i], i === row && !retract ? target : 0, step)
      progress = advance(
        progress,
        final,
        progress < chassis.slide && !snap && !reduced.matches
          ? Math.ceil(step * 0.17)
          : Math.ceil(step * 0.56),
      )
      update()
      if (retract || strokes[row] !== target || progress !== final) anim = requestAnimationFrame(tick)
    }
    tick()
  }
  function motionTarget() {
    const m = coverMotion(shift, goal)
    return m.slide + m.lift
  }
  function adjustDrawer(n: number, snap = false) {
    if (part !== 1 && part !== 7 && part >= 0) resetView()
    requested[view] = n
    move(snap)
  }
  for (const b of buttons('row'))
    b.onclick = () => {
      if (part !== 1 && part !== 7 && part >= 0) resetView()
      row = Number(b.dataset.row)
      if (part >= 0) home()
      move()
    }
  el('extend').onclick = () => adjustDrawer(cabinet.stroke)
  el('shut').onclick = () => adjustDrawer(0)
  input('extension').oninput = () => adjustDrawer(+input('extension').value, true)
  function adjust(key: string, v: number) {
    if (key === 'dist') dist = v
    if (key === 'shift') {
      shift = v
      progress = goal = 0
    }
    if (key === 'angle') {
      angle = v
      beam.rotation.x = rad(angle)
      pressed(key, angle)
      value(key, angle, '°')
      el('angleVal').textContent = angle + '°'
      spot.intensity = on ? 1.45 : 0
      beam.traverse((n) => {
        if (n instanceof Mesh && n.material.name === 'Opal diffuser')
          n.material.emissiveIntensity = on ? 15 : 1
      })
      el('switch').setAttribute('aria-pressed', String(on))
      el('switch').textContent = on ? '关闭工作灯' : '开启工作灯'
    }
    move(true)
  }
  for (const key of ['shift', 'dist', 'angle']) {
    input(key).oninput = () => adjust(key, +input(key).value)
    for (const b of buttons(key)) b.onclick = () => adjust(key, Number(b.dataset[key]))
  }
  input('extension').max = String(cabinet.stroke)
  input('shift').max = String(chassis.shift)
  input('angle').min = String(-lamp.limit)
  input('angle').max = String(lamp.limit)
  el('switch').onclick = () => {
    on = !on
    adjust('angle', angle)
  }
  el('close').onclick = () => {
    goal = 0
    move()
  }
  el('lift').onclick = () => {
    goal = chassis.slide + chassis.lift
    move()
  }
  for (const [i, id] of ['inspectCase', 'inspectCart'].entries())
    el(id).onclick = () => {
      focusPart(i + 6)
      locate(el(id))
    }

  async function select(next: number) {
    // A slow sample must never replace a more recently selected view.
    const ticket = ++change
    el('status').hidden = true
    try {
      if ((next === 1 && !server) || (next === 2 && !cart)) {
        el('hint').textContent = '正在载入样板…'
        const url =
          next === 1
            ? new URL('./chassis.glb', import.meta.url)
            : new URL('../service-cart/service-cart.glb', import.meta.url)
        const asset = (await loader.loadAsync(url.href)).scene
        if (ticket !== change) return
        asset.traverse(shade)
        if (next === 1) server = asset
        else {
          ;({ postX, postZ, rise } = cartProfile(asset))
          cart = asset
        }
        scene.add(asset)
      }
      view = next
      part = -1
      el('back').hidden = true
      strokes.fill(0)
      move(true)
      home()
    } catch {
      if (ticket === change) el('hint').textContent = '样板加载失败，请重选'
    }
  }
  for (const b of buttons('view')) b.onclick = () => select(Number(b.dataset.view))
  function locate(row: HTMLElement) {
    if (!mobile.matches) return
    last = row
    el('back').hidden = false
    draw()
    el('back').focus({ preventScroll: true })
    el('stage').scrollIntoView({ block: 'start' })
  }
  el('back').onclick = () => {
    last?.focus({ preventScroll: true })
    last?.scrollIntoView({ block: 'center' })
    el('back').hidden = true
    draw()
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
  el('reset').onclick = () => resetView()
  el('minus').onclick = () => zoom(0.8)
  el('plus').onclick = () => zoom(1.25)
  canvas.onkeydown = (e) => {
    if (e.key === 'Home') resetView()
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
    if (view !== 0 || part >= 0 || dragged) return
    if (down.distanceTo(new Vector2(e.clientX, e.clientY)) > 5) return
    const rect = canvas.getBoundingClientRect()
    ray.setFromCamera(
      new Vector2(((e.clientX - rect.left) * 2) / width - 1, 1 - ((e.clientY - rect.top) * 2) / height),
      camera,
    )
    const hit = pick(surfaces)
    if (hit) {
      if (hit.layer >= 0 && hit.layer !== row) {
        row = hit.layer
        move(true)
      }
      focusPart(hit.index)
    }
  }
  orbit.addEventListener('change', draw)

  adjust('angle', 0)
  home()
  new ResizeObserver(resize).observe(sceneBox)
  el('status').hidden = true
}
start().catch((e) => {
  console.error(e)
  el('status').textContent = '工作台加载失败，请刷新重试。下方仍可下载模型。'
  el('hint').textContent = '未载入模型'
  document
    .querySelectorAll<HTMLButtonElement | HTMLInputElement>('.bench button,.bench input')
    .forEach((n) => (n.disabled = true))
})

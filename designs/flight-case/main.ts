import {
  ACESFilmicToneMapping,
  Box3,
  CanvasTexture,
  MeshBasicMaterial,
  PlaneGeometry,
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

import {
  cases,
  deck,
  depth,
  pivotZ,
  liner,
  pocket,
  mm,
  pose,
  stayAngles,
  rad,
  packing,
  pan,
  envelope,
  loading,
  seat,
  trayY,
} from './layout'
const el = (id: string) => document.getElementById(id)!
const input = (id: string) => el(id) as HTMLInputElement
const buttons = (key: string) => document.querySelectorAll<HTMLButtonElement>('button[data-' + key + ']')
const mobile = matchMedia('(max-width:860px),(max-width:960px) and (max-height:560px)')
const point = (...coords: number[]) => new Vector3(...coords).multiplyScalar(0.001)

const names = ['蝴蝶锁扣', '嵌入提手', '球形护角', '泡棉内托', '箱盖铰链', '台架与底脚']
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
  const root = (await loader.loadAsync(new URL('./station.glb', import.meta.url).href)).scene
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
  canvas.setAttribute('aria-label', '设备运输箱，方向键旋转，加减键缩放，Home 归位')
  sceneBox.append(canvas)
  const orbit = new OrbitControls(camera, canvas)
  orbit.minZoom = 0.4
  orbit.maxZoom = 12
  const env = new RoomEnvironment(),
    pmrem = new PMREMGenerator(renderer)
  scene.environment = pmrem.fromScene(env, 0.035).texture
  scene.environmentIntensity = 0.76
  scene.environmentRotation.set(0.23, -0.6, -0.18)
  env.dispose()
  pmrem.dispose()
  const sun = new DirectionalLight(0xfff6e9, 2.65)
  sun.shadow.mapSize.set(2048, 2048)
  sun.castShadow = true
  sun.shadow.bias = -0.0001
  sun.shadow.normalBias = 0.0004
  Object.assign(sun.shadow.camera, {
    left: -2.85,
    right: 2.85,
    top: 2.85,
    bottom: -2.85,
    near: 0.05,
    far: 10,
  })
  sun.shadow.camera.updateProjectionMatrix()
  sun.position.set(-1.3, 4, 4.8)
  sun.target.position.set(0, 0.8, 0.33)
  scene.add(sun.target)
  const fill = new DirectionalLight(0xecf5ff, 1.02)
  fill.position.set(1.6, -2.4, 1.1)
  scene.add(root, sun, fill, new HemisphereLight(0xf0fbff, 0xffefe5, 0.31))
  function shade(n: Object3D) {
    if (n instanceof Mesh) {
      n.castShadow = n.receiveShadow = !n.material.transparent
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

  const floor = shadeFloor(0, 0, 5.5, 2.16, 0.71)
  const contact = [-1.74, 0, 1.74].flatMap((x) => [-0.462, 0.462].map((z) => shadeFloor(x, z, 0.48, 0.39, 1)))
  const caseShadows = cases.map((c) => {
    const shade = shadeFloor(mm(c.x), 0, mm(c.width * 1.46), 1.08, 0.92)
    shade.position.y += mm(deck)
    const shadows = [shade]
    for (const s of [-1, 1])
      for (const a of [-1, 1]) {
        const foot = shadeFloor(mm(c.x + s * (c.width / 2 - 73)), mm(a * 312), 0.21, 0.21, 1)
        foot.position.y += mm(deck)
        shadows.push(foot)
      }
    return shadows
  })
  const cargo = ['LARGE', 'SMALL', 'CARRIER'].map(find)
  const sizes = cargo.map(envelope)
  const handle = find('SHELL_1').children.find(
    (o) => o.name.startsWith('RECESSED_HANDLE') && o.position.x > 0,
  )!
  const lids = cases.map((_, i) => find('LID_' + i))
  const hooks = cases.map((_, i) =>
    ['L', 'R'].map((s) => ({
      hook: find('HOOK_' + i + '_' + s),
      key: find('WING_' + i + '_' + s),
      lower: find('STAY_BASE_' + i + '_' + s),
      upper: find('STAY_TOP_' + i + '_' + s),
    })),
  )
  const angles = [100, 0]
  const ray = new Raycaster(),
    down = new Vector2()
  let view = 0,
    part = -1,
    width = 1,
    height = 1,
    spanX = 1,
    spanY = 1,
    raf = 0,
    which = 0,
    anim = 0,
    token = 0,
    shift = 0,
    load = 0,
    quarter = 0,
    drop = 0,
    travel = 0
  let last: HTMLElement | undefined
  let cart: Object3D | undefined,
    server: Object3D | undefined,
    opening: ReturnType<typeof pan>,
    serverSize: ReturnType<typeof envelope>
  const goods = cargo.map((o) => {
    const c = o.clone()
    c.visible = false
    scene.add(c)
    return c
  })
  function articulate(i: number, percent: number) {
    const p = pose(percent)
    lids[i].rotation.x = -rad(p.angle)
    const stay = stayAngles(p.angle)
    for (const { hook, key, lower, upper } of hooks[i]) {
      lower.rotation.x = stay.lower
      upper.rotation.x = stay.upper
      key.rotation.z = p.turn
      hook.position.y = mm(-65 + p.rise)
      hook.rotation.x = p.swing
    }
    return p
  }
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
  type Pick = { index: number; box: number; node: Object3D }
  const hits = new Map<Object3D, Pick>()
  const pattern = [
    /^LATCH_|^KEEPER/,
    /^RECESSED_HANDLE/,
    /^BALL_CORNER/,
    /^CARRIER|^SUPPORT|^DIVIDERS|^LID_CUSHIONS/,
    /^PIN_BLOCK|^HINGE_LEAF|^STAY_/,
    /^STAGING/,
  ]
  root.traverse((o) => {
    if (!(o instanceof Mesh)) return
    surfaces.push(o)
    let choice: Pick | undefined
    for (let n: Object3D | null = o; n; n = n.parent) {
      const index = pattern.findIndex((p) => p.test(n!.name))
      if (!choice && index >= 0) choice = { index, box: 0, node: n }
      if (choice && n === cargo[1]) choice.box = 1
    }
    if (choice) hits.set(o, choice)
  })
  function pick(objects: Mesh[]) {
    const hit = ray.intersectObjects(objects, false)[0]
    const result = hit && hits.get(hit.object)
    if (result) return { ...result, point: hit.point }
  }
  function targets() {
    const c = cases[1]
    return [
      point(c.x + c.width * 0.307, deck + c.seam - 75, 395),
      handle.localToWorld(point(0, -32, 5)),
      lids[1].localToWorld(point(c.width / 2 - 9, c.height - 21 - c.seam, depth / 2 + 11 - pivotZ)),
      point(cases[0].x + 230, deck + trayY + liner.height, 255),
      lids[0].localToWorld(point(-cases[0].width * 0.275, 25, 20)),
      point(1740, 695, 497),
    ]
  }
  function layoutPins() {
    for (const pin of pins) pin.hidden = true

    if (view || part >= 0) return
    const anchors = targets()
    const points = anchors.map((p) => project(p.clone())),
      placed: { tip: Vector2; badge: Vector2 }[] = []
    const ndc = new Vector2()
    const radius = mobile.matches ? 14 : 17

    const offsets = [
      [0.55, -1],
      [1, -0.36],
      [0.5, 1],
      [-1, -0.42],
      [1, height < 225 ? 0.65 : -0.35],
      [1, height < 225 ? -0.9 : -0.18],
    ]
    ;[3, 2, 0, 1, 4, 5].forEach((i) => {
      const p = points[i]
      if (p.x < 3 || p.y < 3 || p.x > width - 3 || p.y > height - 3) return
      ray.setFromCamera(ndc.set((p.x * 2) / width - 1, 1 - (p.y * 2) / height), camera)
      const picked = pick(surfaces)
      if (picked?.index !== i || picked.point.distanceTo(anchors[i]) > 0.038) return
      const b = pins[i]
      b.onclick = () => focusPart(i, picked)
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
    if (part < 0) {
      // Fit each assembly in the current orientation, preserving manual pan and zoom.
      basis.makeRotationFromQuaternion(camera.quaternion.clone().invert())
      basis.multiply(transform.makeTranslation(-framingCenter.x, -framingCenter.y, -framingCenter.z))
      scene.updateMatrixWorld()
      for (const asset of view === 0 ? [root] : view === 1 ? [cargo[0], server] : [cart, goods[load]])
        if (asset?.visible)
          asset.traverseVisible((n) => {
            if (!(n instanceof Mesh)) return
            if (!n.geometry.boundingBox) n.geometry.computeBoundingBox()
            bounds.copy(n.geometry.boundingBox).applyMatrix4(transform.multiplyMatrices(basis, n.matrixWorld))
            scale = Math.max(
              scale,
              (2.09 * Math.max(-bounds.min.x, bounds.max.x)) / width,
              (2.09 * Math.max(-bounds.min.y, bounds.max.y)) / height,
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

  let detail = point(0, 0, 0),
    side = 1,
    stayDetail = false,
    padDetail = false
  const bench = find('STAGING')
  function home() {
    if (part >= 0) {
      const dirs = [
        [0.18, 0.18, 1],
        [side, 0.26, 0.4],
        [side, detail.y > 0.96 ? 0.7 : 0.14, Math.sign(detail.z) || 1],
        padDetail ? [0.19, 0.42, 1] : [0.16, 1, 0.46],
        stayDetail ? [-side * 0.82, 0.65, 1] : [-0.36, 0.16, -1],
        [0.62, 0.38, Math.sign(detail.z)],
        [0, 1, 0.001],
        [0.54, 0.28, 1],
      ]
      const widths = [0.34, 0.32, 0.25, 1.14, stayDetail ? 0.61 : 0.28, 1.05, 1.06, 0.86]
      const w = widths[part]
      return aim(detail, dirs[part], w, w * (part === 6 ? 0.87 : 0.77))
    }
    if (view === 1) return aim(point(0, 1360, -115), [0.56, 1.12, 1], 1.55, 1.53)
    if (view === 2) return aim(point(opening.center.x * 1000, 760, 0), [0.68, 0.87, 1], 1.85, 1.76)
    aim(point(0, 858, 0), [0.43, 0.53, 1], 3.95, 1.82)
  }
  const mmText = (v: number) => Number(v.toFixed(2)) + ' mm'
  const dims = (v: { width: number; depth: number }) => v.width + ' × ' + v.depth + ' mm'
  function text(id: string, val: string) {
    el(id).textContent = val
  }
  function gap(id: string, n: number) {
    text(id, n < 0 ? '超出 ' + mmText(-n) : mmText(n))
    el(id).classList.toggle('warn', n < 0)
  }
  function update() {
    pressed('view', view)
    pressed('part', part)
    pressed('case', which)
    el('cases').hidden = el('inspect').hidden = view !== 0
    el('pack').hidden = view !== 1
    el('cart').hidden = view !== 2
    text(
      'hint',
      part >= 0
        ? part === 4 && stayDetail
          ? '限位撑杆'
          : part === 3 && padDetail
            ? '箱盖衬垫'
            : [...names, '俯视定位槽', '上盘卷边'][part]
        : mobile.matches
          ? '拖动旋转 · 双指缩放'
          : '拖动旋转 · 滚轮缩放',
    )
    el('alternate').hidden = !(part === 4 || (part === 3 && which === 0))
    if (!el('alternate').hidden)
      text('alternate', part === 4 ? (stayDetail ? '看铰链' : '看撑杆') : padDetail ? '看内托' : '看盖垫')
    root.visible = view !== 2
    root.position.x = view === 1 ? mm(-cases[0].x) : 0
    bench.visible = view === 0
    const isolate = part >= 0 && part < 5
    cargo[0].visible = !isolate || which === 0
    cargo[1].visible = view === 0 && (!isolate || which === 1)
    floor.visible = view !== 1
    floor.scale.x = view === 0 ? 1 : 0.4
    contact.forEach((o) => (o.visible = view === 0))
    caseShadows.forEach((shadows, i) => shadows.forEach((o) => (o.visible = view === 0 && cargo[i].visible)))
    if (cart) cart.visible = view === 2
    if (server) server.visible = view === 1
    goods.forEach((o, i) => (o.visible = view === 2 && load === i))
    if (view === 0) {
      angles.forEach((a, i) => articulate(i, a))
      const v = angles[which]
      text('dims', dims(sizes[which]))
      const current = pose(v)
      text('angle', +current.angle.toFixed(1) + '°')
      text(
        'step',
        v === 0
          ? '已上锁'
          : v < 9
            ? '蝶翼 ' + Math.round(current.turn / rad(1)) + '°'
            : v < 14
              ? '锁钩抬升 ' + mmText(current.rise)
              : v < 24
                ? '锁钩外翻 ' + +(current.swing / rad(1)).toFixed(1) + '°'
                : v === 100
                  ? '已全开'
                  : '已解锁',
      )
      value('motion', v, '%')
      input('motion').setAttribute('aria-valuetext', el('step').textContent + ' · ' + el('angle').textContent)
      text('open', v === 100 ? '重新开箱' : '解锁开盖')
    } else if (view === 1 && server) {
      articulate(0, 100)
      const m = packing(serverSize, shift, drop)
      text('slot', '槽口 ' + dims(pocket))
      server.position.set(mm(shift), mm(deck + trayY + seat + m.lift), 0)
      value('shift', shift)
      pressed('shift', shift)
      text('offset', (shift > 0 ? '+' : '') + mmText(shift))
      gap('left', m.left)
      gap('right', m.right)
      gap('front', m.front)
      gap('lift', m.lift)
      el('packing').classList.toggle('warn', !m.ok)
      text(
        'packing',
        !m.ok
          ? (m.blocked ? '机箱停在槽口。' : '机箱偏出槽口。') + '调回居中再试装。'
          : drop === 100
            ? '机箱已落在槽底。移动滑块会先取出机箱。'
            : '机箱横放，含侧面紧固件。点击试装检查余量。',
      )
    } else if (view === 2 && cart) {
      const m = loading(opening, sizes[load], !!quarter, travel)
      const item = goods[load]
      item.rotation.y = rad(90 * quarter)
      item.position.copy(opening.center)
      item.position.y += mm(m.lift)
      pressed('load', load)
      pressed('turn', quarter)
      text('mouth', dims(opening))
      text('size', dims(m.size))
      text('excess', mmText(Math.abs(m.front * 2)))
      text('metric', m.front < 0 ? '进深超出' : '进深余量')
      el('excess').classList.toggle('warn', m.front < 0)
      gap('side', m.left)
      gap('ends', m.front)
      gap('above', m.lift)
      el('result').classList.toggle('warn', !m.ok)
      text(
        'result',
        !m.ok
          ? (m.blocked ? '已停在卷边上方 1 mm。' : '外廓超出上盘净口。') +
              (load === 2 ? '换回原方向试放。' : quarter ? '改用原方向的内托。' : '换内托试放。')
          : travel === 100
            ? '内托已落到盘面。仅核对几何尺寸。'
            : '外廓在净口内，可以试放。',
      )
    }
    renderer.shadowMap.needsUpdate = true
    draw()
  }
  let saved: { angles: number[]; which: number } | undefined
  function focusPart(i: number, hit?: Pick & { point: Vector3 }, alternate?: boolean) {
    if (part < 0) orbit.saveState()
    // A manual latch movement commits its pose even if the close-up stays active.
    if (view === 0) {
      if (saved) angles.splice(0, 2, ...saved.angles)
      else saved = { angles: angles.slice(), which }
    }
    part = i
    if (view === 0) {
      cancelAnimationFrame(anim)
      if (i !== 5 && hit) which = hit.box
      stayDetail = i === 4 && (alternate || !!hit?.node.name.startsWith('STAY_'))
      padDetail = i === 3 && (alternate || !!hit?.node.name.startsWith('LID_CUSHIONS'))
      const c = cases[which],
        x = c.x,
        y = deck + c.seam
      if (i === 3 || stayDetail) angles[which] = 100
      if (i === 0 || i === 2 || (i === 4 && !stayDetail)) angles[which] = 0
      if (hit) side = hit.point.x < mm(x) ? -1 : 1
      else if (alternate === undefined) side = i === 4 ? -1 : 1
      const near = hit?.point
      detail = [
        point(x + side * c.width * 0.307, y - 26, 388),
        point(x + (side * c.width) / 2, deck + c.seam / 2, 0),
        point(
          x + (side * c.width) / 2,
          deck + (hit && hit.node.position.y < mm(c.seam) ? 18 : c.height - 12),
          hit && hit.node.position.z < 0 ? -385 : 385,
        ),
        padDetail ? point(x, y + 380, -400) : point(x, y - 60, 0),
        stayDetail
          ? point(x + side * (c.width / 2 - 19), y + 69, pivotZ + 8)
          : point(x + side * c.width * 0.275, y, pivotZ),
        point(near ? Math.round((near.x * 1000) / 1740) * 1740 : 1740, 389, near && near.z < 0 ? -462 : 462),
      ][i]
    } else
      detail =
        view === 1
          ? point(0, deck + trayY + seat, 0)
          : opening.center.clone().add(point(0, opening.lip + 39, opening.depth / 2))
    update()
    home()
  }
  el('alternate').onclick = () => focusPart(part, undefined, !(padDetail || stayDetail))
  function resetView() {
    const restore = part >= 0
    if (saved) {
      angles.splice(0, 2, ...saved.angles)
      which = saved.which
      saved = undefined
    }
    part = -1
    el('back').hidden = true
    home()
    if (restore) orbit.reset()
    update()
  }
  function leave() {
    if (part >= 0) resetView()
  }
  function run(from: number, to: number, duration: number, set: (value: number) => void, done?: () => void) {
    cancelAnimationFrame(anim)
    const start = performance.now()
    function tick() {
      const t =
        !duration || from === to || reduced.matches ? 1 : Math.min(1, (performance.now() - start) / duration)
      set(Math.round(from + (to - from) * t * t * (3 - 2 * t)))
      update()
      if (t < 1) anim = requestAnimationFrame(tick)
      else done?.()
    }
    tick()
  }
  async function select(next: number) {
    const id = ++token
    const status = el('status')
    status.hidden = true
    try {
      if ((next === 1 && !server) || (next === 2 && !cart)) {
        status.hidden = false
        status.classList.add('retry')
        text('status', next === 1 ? '正在载入服务器机箱…' : '正在载入检修推车…')
        const asset = (
          await loader.loadAsync(
            next === 1
              ? new URL('../workbench/chassis.glb', import.meta.url).href
              : new URL('../service-cart/service-cart.glb', import.meta.url).href,
          )
        ).scene
        if (token !== id) return
        asset.traverse(shade)
        if (next === 1) {
          asset.rotation.y = Math.PI / 2
          serverSize = envelope(asset)
          server = asset
        } else {
          opening = pan(asset)
          cart = asset
          for (const n of asset.getObjectsByProperty('isObject3D', true)) {
            if (!/^(BRAKED|FIXED)_CASTER_(NEAR|FAR)$/.test(n.name)) continue
            const pos = n.getWorldPosition(new Vector3())
            asset.add(shadeFloor(pos.x, pos.z, 0.34, 0.23, 1))
          }
        }
        scene.add(asset)
        status.hidden = true
      }
    } catch {
      if (token === id) text('status', '载入失败，请重新选择该视图重试')
      return
    }
    cancelAnimationFrame(anim)
    if (part >= 0) resetView()
    el('back').hidden = true
    view = next
    drop = travel = 0
    update()
    home()
  }
  for (const b of buttons('view')) b.onclick = () => select(Number(b.dataset.view))
  for (const b of buttons('case'))
    b.onclick = () => {
      cancelAnimationFrame(anim)
      leave()
      which = Number(b.dataset.case)
      update()
    }
  function openTo(v: number, instant = false) {
    cancelAnimationFrame(anim)
    saved = undefined
    if (part !== 0) leave()
    const i = which
    run(angles[i], v, instant ? 0 : Math.max(250, Math.abs(angles[i] - v) * 14), (n) => (angles[i] = n))
  }
  input('motion').oninput = () => openTo(+input('motion').value, true)
  el('close').onclick = () => openTo(0)
  el('open').onclick = () => {
    if (angles[which] === 100) {
      const i = which
      saved = undefined
      if (part !== 0) leave()
      run(
        100,
        0,
        850,
        (n) => (angles[i] = n),
        () => openTo(100),
      )
    } else openTo(100)
  }
  function offset(n: number) {
    cancelAnimationFrame(anim)
    drop = 0
    shift = n
    update()
  }
  for (const b of buttons('shift')) b.onclick = () => offset(Number(b.dataset.shift))
  input('shift').oninput = () => offset(+input('shift').value)
  el('liftOut').onclick = () => run(drop, 0, 730, (v) => (drop = v))
  el('insert').onclick = () => run(drop, 100, 860, (v) => (drop = v))
  for (const b of buttons('load'))
    b.onclick = () => {
      cancelAnimationFrame(anim)
      travel = 0
      load = Number(b.dataset.load)
      update()
    }
  for (const b of buttons('turn'))
    b.onclick = () => {
      cancelAnimationFrame(anim)
      travel = 0
      quarter = Number(b.dataset.turn)
      update()
    }
  el('raise').onclick = () => run(travel, 0, 690, (v) => (travel = v))
  el('lower').onclick = () => run(travel, 100, 780, (v) => (travel = v))
  for (const [k, id] of ['overhead', 'rim'].entries())
    el(id).onclick = () => {
      focusPart(k + 6)
      locate(el(id))
    }

  // On short touch screens the action buttons can be a whole screen below the model.
  for (const id of ['open', 'close', 'insert', 'liftOut', 'lower', 'raise']) {
    const button = el(id)
    button.addEventListener('click', () => {
      if (!mobile.matches) return
      const rect = canvas.getBoundingClientRect()
      if (rect.top < -1 || rect.bottom > innerHeight + 1) locate(button)
    })
  }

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
      focusPart(hit.index, hit)
    }
  }
  orbit.addEventListener('change', draw)
  update()
  home()
  new ResizeObserver(resize).observe(sceneBox)
  el('status').hidden = true
}
start().catch((e) => {
  console.error(e)
  el('status').textContent = '运输箱加载失败，请刷新重试。下方仍可下载模型。'
  el('hint').textContent = '未载入模型'
  document
    .querySelectorAll<HTMLButtonElement | HTMLInputElement>('.bench button,.bench input')
    .forEach((n) => (n.disabled = true))
})

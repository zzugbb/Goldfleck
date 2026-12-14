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
  sides,
  axis,
  hinge,
  opening,
  mm,
  boxLift,
  levels,
  thickness,
  shelfTop,
  reach,
  slide,
  face,
  front,
  clearance,
  outlines,
  pickUp,
  footprint,
} from './layout.ts'
const el = (id: string) => document.getElementById(id)!
const input = (id: string) => el(id) as HTMLInputElement
const buttons = (key: string) => document.querySelectorAll<HTMLButtonElement>('button[data-' + key + ']')
const mobile = matchMedia('(max-width:860px),(max-width:960px) and (max-height:560px)')
const point = (...coords: number[]) => new Vector3(...coords).multiplyScalar(0.001)

const names = ['透视门与料盒', '冲孔工具板', '手提工具箱', '铰链与门轴', '分隔抽屉', '门锁与连杆']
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
  const root = (await loader.loadAsync(new URL('./tool-cabinet.glb', import.meta.url).href)).scene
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
  canvas.setAttribute('aria-label', '工具柜，方向键旋转，加减键缩放，Home 归位')
  sceneBox.append(canvas)
  const orbit = new OrbitControls(camera, canvas)
  orbit.minZoom = 0.4
  orbit.maxZoom = 12
  const env = new RoomEnvironment(),
    pmrem = new PMREMGenerator(renderer)
  scene.environment = pmrem.fromScene(env, 0.035).texture
  scene.environmentIntensity = 0.68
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

  for (const x of [-0.851, 0, 0.851]) shadeFloor(x, -0.02, 1.48, 1.22, 0.86)
  shadeFloor(0.1, -0.06, 4.38, 1.65, 0.65)
  const below = shadeFloor(0, 1, 1.72, 1.09, 0.58),
    deskShadow = shadeFloor(0.2, 2.43, 1.68, 2.34, 0.69)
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
    bay = 1,
    level = 0,
    dist = 180,
    goal = 90,
    swing = 90,
    progress = 0,
    want = 0,
    anim = 0,
    ticket = 0
  let cart: Object3D | undefined, bench: Object3D | undefined, space: ReturnType<typeof footprint>
  const pairs = [1, 2, 3].map((i) => sides.map((s) => find('DOOR_' + s + '_' + i)))
  const shapes = outlines(pairs[1]),
    fullDepth = Math.round(front(shapes, 90) - face)
  const doors = [0, 90, 90],
    desired = doors.slice(),
    strokes = [0, 0, 0]
  const kit = find('SERVICE_KIT'),
    shelf = find('ADJUSTABLE')
  const top = Math.round(new Box3().setFromObject(kit, true).max.y * 1000)
  const room = () => levels[level] - thickness - top
  const trays = strokes.map((_, i) => find('TRAY_' + i))
  const mids = strokes.map((_, i) => find('MID_' + i))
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

  // Classify each pickable surface once, keeping the physical bay and hinge side.
  type Detail = { index: number; cabinet: number; layer?: number; side?: number }
  const hits = new Map<Object3D, Detail>()
  const surfaces: Mesh[] = []
  for (let cabinet = 0; cabinet < 3; cabinet++) {
    const bayRoot = find('BAY_' + (cabinet + 1))
    bayRoot.traverse((n) => {
      if (!(n instanceof Mesh)) return
      surfaces.push(n)
      for (let node: Object3D | null = n; node; node = node.parent) {
        const name = node.name
        const pivot = /^(?:PIVOT|HINGES)_([LR])_/.exec(name)
        const tray = /^(?:MID|TRAY)_(\d+)/.exec(name)
        if (pivot) hits.set(n, { index: 3, cabinet, side: pivot[1] === 'L' ? -1 : 1 })
        else if (name.startsWith('LATCH_')) hits.set(n, { index: 5, cabinet })
        else if (tray) hits.set(n, { index: 4, cabinet, layer: Number(tray[1]) })
        else if (name === 'SERVICE_KIT' || name === 'SPARE_KIT') hits.set(n, { index: 2, cabinet })
        else if (name === 'TOOL_WALL') hits.set(n, { index: 1, cabinet })
        else if (node === bayRoot && cabinet === 0) hits.set(n, { index: 0, cabinet })
        else continue
        break
      }
    })
  }
  function pick(objects: Mesh[]) {
    const hit = ray.intersectObjects(objects, false)[0]
    const detail = hit && hits.get(hit.object)
    if (detail) return { ...detail, point: hit.point }
  }
  let hingeSide = -1,
    hingeHeight = 1690
  function targets() {
    return [
      pairs[0][1].localToWorld(point(-180, 950, -9.5)),
      point(-76, 1500, -249),
      point(0, 970, 195),
      pairs[0][0].localToWorld(point(0, 1690, 7)),
      trays[row].localToWorld(point(100, 48, 233)),
      pairs[2][1].localToWorld(point(-348, 950, -47)),
    ]
  }
  const rulers = Array.from(document.querySelectorAll<HTMLElement>('.ruler'))
  function measurePlan() {
    for (const ruler of rulers) ruler.hidden = true
    if (
      part !== 7 ||
      !cart ||
      camera.position.y - orbit.target.y < 13.9999 ||
      camera.matrixWorld.elements[0] < 0.999
    )
      return
    const z = face + dist
    const ranges = [
      [face, z],
      [z + space.depth, face + space.gap],
    ]
    ranges.forEach(([start, end], i) => {
      const a = project(point(-686, 960, start)),
        b = project(point(-686, 960, end))
      const ruler = rulers[i]
      if (a.x < 12 || a.x > width - 18 || a.y < 4 || b.y > height - 4) return
      ruler.classList.toggle('inward', a.x < 78)
      ruler.hidden = false
      ruler.style.left = a.x + 'px'
      ruler.style.top = a.y + 'px'
      ruler.style.height = b.y - a.y + 'px'
      ruler.firstElementChild!.textContent = end - start + ' mm'
    })
  }
  function layoutPins() {
    for (const pin of pins) pin.hidden = true
    measurePlan()
    if (view || part >= 0) return
    const anchors = targets()
    const points = anchors.map((p) => project(p.clone())),
      placed: { tip: Vector2; badge: Vector2 }[] = []
    const ndc = new Vector2()
    const radius = mobile.matches ? 14 : 17

    const offsets = [
      [-1, -0.32],
      [1, -0.26],
      [-1, 0.38],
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
      for (const asset of [root, cart, bench])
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

  function home() {
    switch (part) {
      case 0:
        return aim(point(-851, 1100, 132), [0.21, 0.22, 1], 1.14, 1.31)
      case 1:
        return aim(point(0, 1470, -263), [0.055, 0.1, 1], 0.91, 0.67)
      case 2:
        return aim(bay === 2 ? point(axis(2), 1494, 43) : point(0, 919, 87), [0.14, 0.106, 1], 0.71, 0.414)
      case 3:
        return aim(
          point(axis(bay) + hingeSide * hinge.x, hingeHeight, hinge.z),
          [hingeSide * 0.76, 0.35, 1],
          0.208,
          0.17,
        )
      case 4:
        return aim(point(851, 740 - row * 200, 504), [0.56, 0.83, 1], 1.11, 0.8)
      case 5:
        return aim(point(axis(bay) + 357, 955, 632), [-0.75, 0.13, 1], 0.36, 0.46)
      case 6:
        return aim(point(165, 850, 216), [0.1, 0.015, 1], 0.33, 0.174)
      case 7:
        return aim(point(0, 600, 976), [0, 1, 0.001], 2.14, 2.06)
    }
    if (view === 1) return aim(point(0, 969, 299), [0.28, 0.09, 1], 1.04, 0.68)
    if (view === 2) return aim(point(0, 746, 1330), [-1, 0.92, 0.19], 3.96, 2.94)
    aim(point(0, 930, 100), [-0.235, 0.17, 1], 2.99, 2.17)
  }
  function update() {
    pressed('part', part)
    pressed('view', view)
    pressed('bay', bay)
    pressed('row', row)
    el('doors').hidden = el('inspect').hidden = view !== 0
    el('trays').hidden = view !== 0 || bay !== 2
    el('pick').hidden = view !== 1
    el('parking').hidden = view !== 2
    el('hint').textContent =
      part >= 0
        ? [...names, '箱底与挡边', '柜前俯视'][part]
        : mobile.matches
          ? '拖动旋转 · 双指缩放'
          : '拖动旋转 · 滚轮缩放'
    if (cart) cart.visible = view === 2
    if (bench) bench.visible = view === 2
    below.visible = deskShadow.visible = view === 2
    const parking = clearance(shapes, dist, swing)
    pairs.forEach((pair, i) => {
      const angle = view === 0 ? doors[i] : i !== 1 ? 0 : view === 1 ? 90 : parking.angle
      pair.forEach((d, j) => (d.rotation.y = opening(j, angle)))
    })
    trays.forEach((t, i) => {
      t.position.z = view === 0 ? mm(strokes[i]) : 0
      mids[i].position.z = t.position.z / 2
    })
    el('stroke').textContent = strokes[row] + ' mm'
    value('angle', doors[bay], '°')
    el('degrees').textContent = doors[bay] + '°'
    el('which').textContent = ['左列', '中列', '右列'][bay] + ' · ' + ['料盒柜', '工具箱柜', '抽屉柜'][bay]
    const m = pickUp(room(), view === 1 ? progress : 0)
    kit.position.set(0, mm(shelfTop + m.lift), mm(32 + m.travel))
    shelf.position.y = mm((view === 1 ? levels[level] : levels[2]) - thickness)
    if (view === 1) {
      value('level', level, '')
      input('level').setAttribute('aria-valuetext', levels[level] + ' mm')
      el('height').textContent = levels[level] + ' mm'
      ;(el('higher') as HTMLButtonElement).disabled = level === levels.length - 1
      ;(el('lower') as HTMLButtonElement).disabled = level === 0
      el('lip').textContent = progress > 0 && room() >= boxLift ? '放回并近看挡边　↗' : '近看挡边　↗'
      el('room').textContent = room() + ' mm'
      el('lift').textContent = m.lift + ' mm'
      el('travel').textContent = m.travel + ' mm'
      el('feedback').classList.toggle('warn', m.blocked)
      el('feedback').textContent = m.blocked
        ? '箱顶抵住层板，箱底未过挡边。升高一档后再取箱。'
        : m.travel === reach
          ? '工具箱已移出柜体。调整层板时，工具箱会放回原位。'
          : progress
            ? '先提起 ' + boxLift + ' mm 越过挡边，再水平移出。'
            : '点击取箱，检查上方是否留够提起 ' + boxLift + ' mm 的空间。'
    }
    if (view === 2 && cart) {
      cart.position.z = below.position.z = mm(face + dist + space.offset)
      value('dist', dist)
      pressed('dist', dist)
      pressed('goal', goal)
      el('distance').textContent = dist + ' mm'
      el('actual').textContent = parking.angle + '°'
      el('space').textContent = parking.space.toFixed(1) + ' mm'
      el('rear').textContent = space.max - dist + ' mm'
      el('obstacle').classList.toggle('warn', parking.blocked)
      el('obstacle').textContent = parking.blocked
        ? '柜门已到推车投影边界。推车距柜前沿至少 ' + fullDepth + ' mm 才能全开。'
        : '柜前沿到工作台端部 ' + space.gap + ' mm，推车占深 ' + space.depth + ' mm。'
    }
    renderer.shadowMap.needsUpdate = true
    draw()
  }

  function animate(snap = false) {
    cancelAnimationFrame(anim)
    let previous = performance.now()
    function tick() {
      const now = performance.now(),
        dt = snap || reduced.matches ? 1e5 : Math.max(1, Math.min(now - previous, 46))
      previous = now
      const step = (v: number, end: number, speed: number) =>
        v + Math.sign(end - v) * Math.min(Math.abs(end - v), Math.max(1, Math.round(speed * dt)))
      const retract = strokes.some((v, i) => v > 0 && (i !== row || !want || desired[2] < 90))
      for (let i = 0; i < 3; i++) {
        if (i === 2 && retract && !snap && !reduced.matches) continue
        doors[i] = step(doors[i], desired[i], 0.19)
      }
      for (let i = 0; i < 3; i++) {
        const ready = doors[2] === 90 && (!retract || snap || reduced.matches)
        strokes[i] = step(strokes[i], ready && row === i ? want : 0, 0.96)
      }
      update()
      if (doors.some((a, i) => a !== desired[i]) || strokes.some((a, i) => a !== (i === row ? want : 0)))
        anim = requestAnimationFrame(tick)
    }
    tick()
  }
  // Restore the pre-inspection pose when leaving a detail unless the operator
  // explicitly changes a drawer or the door opening.
  let saved: { angles: number[]; bay: number; row: number; want: number } | undefined
  function focusPart(i: number, hit?: Detail & { point: Vector3 }) {
    if (part < 0 && view === 0) saved = { angles: desired.slice(), bay, row, want }

    if (part < 0) orbit.saveState()
    part = i
    if (i < 6) {
      bay = hit?.cabinet ?? (i === 0 || i === 3 ? 0 : i <= 2 ? 1 : 2)
      if (i === 3) {
        hingeSide = hit?.side ?? -1
        const y = hit ? hit.point.y * 1000 : 1690
        hingeHeight = y < 580 ? 210 : y < 1320 ? 950 : 1690
        // Keep the neighbouring open door out of the close-up.
        const neighbor = bay + hingeSide
        if (neighbor >= 0 && neighbor < 3) desired[neighbor] = 0
      }
      desired[bay] = i === 0 ? 0 : i === 3 ? 34 : 90
      if (hit?.layer !== undefined) row = hit.layer
      if (i === 4) want = slide
      if (i === 5 || desired[2] < 90) want = 0
      animate(true)
    }
    home()
    update()
  }
  function resetView() {
    const restore = part >= 0
    if (saved && view === 0) {
      desired.splice(0, 3, ...saved.angles)
      bay = saved.bay
      row = saved.row
      want = saved.want
      saved = undefined
      animate(true)
    }
    part = -1
    el('back').hidden = true
    home()
    if (restore) {
      orbit.reset()
      orbit.update()
    }
    update()
  }

  function leave() {
    saved = undefined
    if (part >= 0) resetView()
  }
  for (const b of buttons('bay'))
    b.onclick = () => {
      leave()
      bay = Number(b.dataset.bay)
      update()
    }
  function openTo(n: number, snap = false) {
    leave()
    desired[bay] = n
    if (bay === 2 && n < 90) want = 0
    animate(snap)
  }
  input('angle').oninput = () => openTo(+input('angle').value, true)
  el('open').onclick = () => openTo(90)
  el('close').onclick = () => openTo(0)
  function pull(v: number, i = row) {
    saved = undefined
    if (part !== 4) leave()
    row = i
    want = v
    if (want) desired[2] = 90
    if (part === 4) home()
    animate()
  }
  for (const b of buttons('row')) b.onclick = () => pull(want, Number(b.dataset.row))
  el('extend').onclick = () => pull(slide)
  el('shut').onclick = () => pull(0)
  function storeAt(i: number) {
    cancelAnimationFrame(anim)
    level = i
    progress = 0
    update()
  }
  el('higher').onclick = () => storeAt(level + 1)
  el('lower').onclick = () => storeAt(level - 1)
  input('level').oninput = () => storeAt(+input('level').value)
  function take(out: boolean, done?: () => void) {
    cancelAnimationFrame(anim)
    if (part === 6 && out && room() >= boxLift) leave()
    const end = out ? (room() < boxLift ? room() + 1 : boxLift + reach) : 0
    let previous = performance.now()
    function tick() {
      const now = performance.now(),
        dt = Math.max(1, Math.min(now - previous, 45))
      const speed = progress < boxLift || (!out && progress === boxLift) ? 0.112 : 0.81
      previous = now
      const next = out
        ? Math.min(end, progress + Math.ceil(dt * speed))
        : Math.max(end, progress - Math.ceil(dt * speed))
      progress = reduced.matches
        ? end
        : out && progress < boxLift
          ? Math.min(next, boxLift)
          : !out && progress > boxLift
            ? Math.max(next, boxLift)
            : next
      update()
      if (progress !== end) anim = requestAnimationFrame(tick)
      else done?.()
    }
    tick()
  }
  el('take').onclick = () => take(true)
  el('return').onclick = () => take(false)
  for (const [i, id] of ['lip', 'plan'].entries())
    el(id).onclick = () => {
      const show = () => {
        focusPart(i + 6)
        locate(el(id))
      }
      if (i === 0 && room() >= boxLift) take(false, show)
      else show()
    }
  function parkAt(distance: number) {
    cancelAnimationFrame(anim)
    dist = distance
    swing = goal
    update()
  }
  input('dist').oninput = () => parkAt(+input('dist').value)
  for (const b of buttons('dist')) b.onclick = () => parkAt(Number(b.dataset.dist))
  for (const b of buttons('goal'))
    b.onclick = () => {
      cancelAnimationFrame(anim)
      swing = clearance(shapes, dist, swing).angle
      goal = Number(b.dataset.goal)
      const start = performance.now(),
        from = swing
      function move() {
        const end = clearance(shapes, dist, goal).angle
        const step = Math.round((performance.now() - start) * 1.9) / 10
        swing =
          reduced.matches || Math.abs(end - from) <= step
            ? goal
            : Math.round((from + Math.sign(end - from) * step) * 10) / 10
        update()
        if (swing !== goal) anim = requestAnimationFrame(move)
      }
      move()
    }
  async function select(next: number) {
    const token = ++ticket
    const status = el('status')
    status.hidden = true
    if (next === 2 && (!cart || !bench)) {
      status.classList.add('retry')
      status.hidden = false
      status.textContent = '正在载入推车和检修台…'
      try {
        const [a, b] = await Promise.all([
          loader.loadAsync(new URL('../service-cart/service-cart.glb', import.meta.url).href),
          loader.loadAsync(new URL('../workbench/workbench.glb', import.meta.url).href),
        ])
        if (token !== ticket) return
        cart = a.scene
        bench = b.scene
        bench.rotation.y = -Math.PI / 2
        bench.position.set(0.2, 0, 2.43)
        space = footprint(cart, bench)
        cart.traverse(shade)
        bench.traverse(shade)
        scene.add(cart, bench)
        status.hidden = true
      } catch {
        if (token === ticket) status.textContent = '工位载入失败，重选柜前停靠可重试'
        return
      }
    }
    cancelAnimationFrame(anim)
    if (saved) resetView()
    view = next
    swing = goal
    part = -1
    progress = 0
    el('back').hidden = true
    animate(true)
    home()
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
  el('status').textContent = '工具柜加载失败，请刷新重试。下方仍可下载模型。'
  el('hint').textContent = '未载入模型'
  document
    .querySelectorAll<HTMLButtonElement | HTMLInputElement>('.bench button,.bench input')
    .forEach((n) => (n.disabled = true))
})

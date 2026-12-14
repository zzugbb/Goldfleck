import {
  WebGLRenderer,
  CanvasTexture,
  MeshBasicMaterial,
  Group,
  Scene,
  PerspectiveCamera,
  Mesh,
  PlaneGeometry,
  ShadowMaterial,
  DirectionalLight,
  HemisphereLight,
  PointLight,
  SpotLight,
  PCFSoftShadowMap,
  Vector3,
  Box3,
  Matrix4,
  InstancedMesh,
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
import { defaultName, positionEntry } from './motion'
import { relief } from './letters'
import { personalize } from './personalize'

const el = (id: string) => document.getElementById(id)!
const stage = el('scene'),
  status = el('status'),
  input = el('name') as HTMLInputElement
const buttons = (key: string) =>
  Array.from(document.querySelectorAll<HTMLButtonElement>('button[data-' + key + ']'))
const parts = buttons('part'),
  views = buttons('view'),
  modes = buttons('mode')
const press = (list: HTMLButtonElement[], value: number) =>
  list.forEach((b, i) => b.setAttribute('aria-pressed', String(i === value)))
const links = ['entrance', 'monument'].map((id) =>
  document.querySelector<HTMLAnchorElement>('a[download="' + id + '.glb"]')!,
)
const urls = links.map((a) => a.href)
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

  const source = await read(urls[0])
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(source, '')
  const root = gltf.scene.children[0]
  const lamps = new Set<MeshStandardMaterial>()
  root.traverse((o) => {
    if (o instanceof Mesh) {
      o.castShadow = !o.material.transparent
      o.receiveShadow = true
      if (o.material.name === 'Diffuser') lamps.add(o.material)
      if (o.material.transparent) o.material.depthWrite = false
      if (o.material.map) o.material.map.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy())
    }
  })
  const key = new DirectionalLight(0xffefda, 3.2),
    sky = new HemisphereLight(0xfffcf7, 0xe0d2c7, 1.47)
  key.position.set(-13, 12, 9)
  key.castShadow = true
  key.shadow.mapSize.set(2048, 2048)
  Object.assign(key.shadow.camera, { left: -14, right: 14, top: 11, bottom: -11, near: 0.1, far: 45 })
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.normalBias = 0.009
  key.shadow.bias = -0.00013
  const shadow = new Mesh(new PlaneGeometry(96, 96), new ShadowMaterial({ opacity: 0.19 }))
  shadow.rotation.x = -Math.PI / 2
  shadow.receiveShadow = true
  scene.add(root, key, sky, shadow)
  const env = new RoomEnvironment(),
    pmrem = new PMREMGenerator(renderer)
  scene.environment = pmrem.fromScene(env, 0.04).texture
  pmrem.dispose()
  env.dispose()
  // Feathered contact shadows directly below foundations and planting.
  const mask = document.createElement('canvas')
  mask.width = mask.height = 128
  const pen = mask.getContext('2d')!
  const radial = pen.createRadialGradient(64, 64, 0, 64, 64, 64)
  radial.addColorStop(0, '#ffffff')
  radial.addColorStop(0.53, '#ffffff80')
  radial.addColorStop(1, '#ffffff00')
  pen.fillStyle = radial
  pen.fillRect(0, 0, 128, 128)
  const contact = new MeshBasicMaterial({
    map: new CanvasTexture(mask),
    transparent: true,
    depthWrite: false,
    color: 0x21150b,
    opacity: 0.54,
  })
  const shadows = new Group()
  for (const [x, y, z, w, h] of [
    [0, -0.286, 0, 34, 15],
    [-7.94, 0.136, 2.49, 7.73, 3.13],
    [-8.1, 0.137, 3.85, 7.3, 1.1],
    [6.5, 0.276, 3.18, 4, 2.24],
    [6.3, 0.122, 0, 5.4, 5.1],
    [9, 0.122, 0.56, 3.2, 0.89],
    ...[-1, 1].flatMap((s) => [
      [s * 4.25, 0.122, 0.24, 2.64, 2.58],
      [s * 3.86, 0.122, 1.94, 1.1, 1.13],
    ]),
  ]) {
    const mesh = new Mesh(new PlaneGeometry(w, h), contact)
    mesh.rotation.x = -Math.PI / 2
    mesh.position.set(x, y, z)
    shadows.add(mesh)
  }
  scene.add(shadows)
  // Luminaires in the model supply the positions. Move the light just clear of the diffuser.
  const pools: { lamp: PointLight | SpotLight; owner: string; day: number; dusk: number }[] = []
  function mount(owner: string, position: Vector3, day: number, dusk: number, range: number, aim?: Vector3) {
    const lamp = aim ? new SpotLight(0xffcd87, day, range, 1.05, 0.86) : new PointLight(0xffcd87, day, range)
    if (aim && lamp instanceof SpotLight) {
      lamp.target.position.copy(aim)
      scene.add(lamp.target)
    }
    lamp.position.copy(position)
    scene.add(lamp)
    pools.push({ lamp, owner, day, dusk })
  }
  const worldPosition = (name: string) => root.getObjectByName(name)!.getWorldPosition(new Vector3())
  for (const id of ['WestUplight', 'EastUplight']) {
    const top = worldPosition(id).add(new Vector3(0, 0.08, 0))
    mount('monument', top, 0, 8.2, 4.4, new Vector3((top.x - 7.98) / 2, 1.65, 3.36))
  }
  for (const side of [-1, 1]) {
    for (const face of [-1, 1])
      mount('Portico', new Vector3(4.25 * side, 2.35, 0.24 + face * 1.06), 0.34, 2.8, 2.8)
    mount('Portico', new Vector3(side * 1.86, 4.35, 0), 0, 35, 7, new Vector3(side * 1.86, 0, -0.25))
  }
  mount('booth', worldPosition('booth').add(new Vector3(0, 2.65, 0.22)), 2.8, 11, 4.5)
  for (const x of [-5.14, 5.01, 10.75]) mount('Plaza', new Vector3(x, 0.89, 4.68), 0, 2.35, 2.6)
  let part = -1,
    close = false,
    view = 0,
    night = false,
    frame = 0,
    dirty = true
  const states: [number, number] = [0, 0],
    targets = [0, 0]
  function draw() {
    if (!frame) frame = requestAnimationFrame(render)
  }
  function render() {
    frame = 0
    if (dirty) renderer.shadowMap.needsUpdate = true
    dirty = false
    renderer.render(scene, camera)
  }
  function changeLight(dark: boolean) {
    night = dark
    stage.classList.toggle('night', night)
    press(modes, +night)
    key.intensity = night ? 0.78 : 3.15
    key.color.set(night ? 0x9ebdff : 0xfff0dc)
    sky.intensity = night ? 0.59 : 1.18
    sky.color.set(night ? 0x789ccc : 0xfffcf8)
    scene.environmentIntensity = night ? 0.24 : 0.46
    for (const { lamp, owner, day, dusk } of pools) {
      lamp.intensity = night ? dusk : day
      lamp.visible = lamp.intensity > 0 && (part < 0 || parts[part].dataset.part === owner)
    }
    for (const m of lamps) m.emissiveIntensity = night ? 2.15 : 0.64
    draw()
  }
  function object(i: number) {
    return root.getObjectByName(parts[i].dataset.part!)!
  }
  const dir = [
    [-0.395, 0.105, 1],
    [0, 0, 1],
    [0, 1, 0.0001],
  ]
  const detail = [
    [-0.24, 0.17, 1],
    [-0.24, 0.27, 1],
    [-0.55, 0.27, 1],
    [-0.23, 0.42, 1],
    [0.57, 0.23, 1],
  ]
  const inspection = [
    {
      title: '立体字',
      node: 'LETTERING',
      offset: [0, 0, 0.05],
      eye: [-0.45, 0.19, 1],
      width: 4.35,
      height: 1.2,
    },
    { title: '轮轨', node: 'WHEEL_R', offset: [0, 0.039, 0], eye: [0.44, 0.17, 1], width: 0.8, height: 0.53 },
    {
      title: '后门拉手',
      node: 'OuterLever',
      offset: [-0.04, 0.015, -0.082],
      eye: [-0.6, 0.3, -1],
      width: 0.69,
      height: 0.48,
    },
    {
      title: '闸杆承托',
      node: 'barriers',
      offset: [0, 0.879, 0],
      eye: [-0.36, 0.31, 1],
      width: 1.66,
      height: 1.14,
    },
    {
      title: '门锁与拉手',
      node: 'pedestrian',
      offset: [0.626, 1.165, 0.12],
      eye: [-0.51, 0.23, 1],
      width: 1.05,
      height: 1.05,
    },
  ]
  const detailButton = el('detail')
  function inspect(w: number, h: number) {
    const { node, offset, eye, width, height } = inspection[part]
    const center = worldPosition(node).add(new Vector3(...offset))
    const distance = width * 1.45
    camera.aspect = w / h
    camera.fov =
      (360 / Math.PI) *
      Math.atan(
        Math.max(width / camera.aspect, (height * h) / (h - 2 * Math.min(70, h * 0.18))) / (2 * distance),
      )
    camera.near = 0.015
    camera.updateProjectionMatrix()
    controls.minDistance = distance * 0.24
    controls.maxDistance = distance * 5
    camera.position
      .set(...(eye as [number, number, number]))
      .normalize()
      .multiplyScalar(distance)
      .add(center)
    controls.target.copy(center)
    controls.update()
    press(views, -1)
    draw()
  }
  // Fit all visible submeshes in camera space. Isolated moving parts include both end positions.
  function frameView() {
    const w = stage.clientWidth,
      h = stage.clientHeight
    if (close) return inspect(w, h)
    camera.position
      .set(...((view === 0 && part !== -1 ? detail[part] : dir[view]) as [number, number, number]))
      .normalize()
      .multiplyScalar(50)
    camera.lookAt(0, 0, 0)
    camera.updateMatrixWorld()
    const corners: Vector3[] = []
    const bounds = new Box3(),
      m = new Matrix4()
    function measure() {
      root.updateMatrixWorld(true)
      root.traverseVisible((o) => {
        if (!(o instanceof Mesh)) return
        const geo = o instanceof InstancedMesh ? o : o.geometry
        if (!geo.boundingBox) geo.computeBoundingBox()
        m.multiplyMatrices(camera.matrixWorldInverse, o.matrixWorld)
        const { min, max } = geo.boundingBox!
        for (const x of [min.x, max.x])
          for (const y of [min.y, max.y])
            for (const z of [min.z, max.z]) {
              const pt = new Vector3(x, y, z).applyMatrix4(m)
              bounds.expandByPoint(pt)
              corners.push(pt)
            }
      })
    }
    if (part === 1 || part === 3) {
      positionEntry(root, 0, 0)
      measure()
      positionEntry(root, 1, 1)
      measure()
      positionEntry(root, ...states)
    } else measure()
    const center = bounds.getCenter(new Vector3())
    const distance = view === 0 ? bounds.getSize(new Vector3()).length() * (part < 0 ? 1.29 : 1.63) : 380
    const projected = new Box3()
    for (const c of corners) {
      c.sub(center)
      c.multiplyScalar(distance / (distance - c.z))
      projected.expandByPoint(c)
    }
    const offset = projected.getCenter(new Vector3())
    offset.z = 0
    const size = projected.getSize(new Vector3())
    const margin = Math.min(70, h * 0.17)
    const unit = Math.max(size.x / (w * (part < 0 ? 0.974 : 0.86)), size.y / (h - 2 * margin))
    camera.aspect = w / h
    camera.fov = (360 / Math.PI) * Math.atan((h * unit) / (2 * distance))
    camera.near = Math.max(0.05, distance * 0.1)
    controls.minDistance = distance * 0.17
    controls.maxDistance = distance * 3
    camera.updateProjectionMatrix()
    center.add(offset).applyMatrix4(camera.matrixWorld)
    camera.position.setLength(distance).add(center)
    controls.target.copy(center)
    controls.update()
    draw()
  }
  function choose(index: number, angle = 0, inspectPart = false) {
    close = inspectPart
    stage.classList.toggle('inspecting', close)
    detailButton.hidden = index < 0
    detailButton.setAttribute('aria-pressed', String(close))
    if (index >= 0) detailButton.textContent = close ? '返回构件' : inspection[index].title + '特写'
    part = index
    shadows.visible = index < 0
    view = angle
    for (const child of root.children) child.visible = part === -1 || child === object(part)
    shadow.position.y = part < 0 ? -0.283 : object(part).position.y - 0.002
    changeLight(night)
    press(parts, part)
    press(views, view)
    dirty = true
    frameView()
  }
  function resize() {
    renderer.setPixelRatio(Math.min(Math.max(1.5, devicePixelRatio), 2))
    renderer.setSize(stage.clientWidth, stage.clientHeight, false)
    frameView()
  }
  const show = () => {
    if (stage.getBoundingClientRect().top < -4) stage.scrollIntoView({ block: 'start' })
  }
  controls.addEventListener('change', draw)
  controls.addEventListener('change', () => {
    if (close) return
    const axis = camera.position.clone().sub(controls.target).normalize()
    const match = dir.findIndex(
      (d, i) => axis.distanceTo(new Vector3(...(part !== -1 && !i ? detail[part] : d)).normalize()) < 0.001,
    )
    press(views, match)
  })
  parts.forEach(
    (button, i) =>
      (button.onclick = () => {
        choose(i === part ? -1 : i)
        show()
      }),
  )
  views.forEach((button, i) => (button.onclick = () => choose(part, i)))
  modes.forEach((button, i) => (button.onclick = () => changeLight(!!i)))
  detailButton.onclick = () => choose(part, 0, !close)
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
  const pointer = new Vector2(),
    ray = new Raycaster()
  let pick = false
  canvas.addEventListener('pointerdown', (e) => {
    pick = e.isPrimary && e.button === 0
    pointer.set(e.clientX, e.clientY)
  })
  canvas.addEventListener('pointerup', (e) => {
    if (!pick || pointer.distanceTo(new Vector2(e.clientX, e.clientY)) > 5 || part !== -1) return
    const rect = canvas.getBoundingClientRect()
    ray.setFromCamera(
      new Vector2(
        (2 * (e.clientX - rect.left)) / rect.width - 1,
        1 - (2 * (e.clientY - rect.top)) / rect.height,
      ),
      camera,
    )
    let hit: Object3D | undefined = ray.intersectObject(root)[0]?.object
    while (hit && hit.parent !== root) hit = hit.parent ?? undefined
    const idx = parts.findIndex((_, i) => object(i) === hit)
    if (idx !== -1) choose(idx)
  })
  const reduced = matchMedia('(prefers-reduced-motion:reduce)')
  ;['gate', 'arms'].forEach((id, i) => {
    let raf = 0
    el(id).onclick = () => {
      if (part !== -1 && part !== (i === 0 ? 1 : 3)) choose(-1)
      show()
      targets[i] = 1 - targets[i]
      el(id).setAttribute('aria-checked', String(!!targets[i]))
      cancelAnimationFrame(raf)
      const from = states[i],
        start = performance.now(),
        distance = targets[i] - from
      function advance(now: number) {
        const t =
          reduced.matches || !distance
            ? 1
            : Math.min(1, Math.max(0, (now - start) / ((i ? 1050 : 2350) * Math.abs(distance))))
        states[i] = from + distance * t * t * (3 - 2 * t)
        const followWheel = close && part === 1
        const x = followWheel ? worldPosition('WHEEL_R').x : 0
        positionEntry(root, states[0], states[1])
        if (followWheel) {
          const dx = worldPosition('WHEEL_R').x - x
          camera.position.x += dx
          controls.target.x += dx
        }
        dirty = true
        draw()
        if (t < 1) raf = requestAnimationFrame(advance)
      }
      advance(start)
    }
  })
  const letters = root.getObjectByName('LETTERING') as Mesh
  const original = letters.geometry
  let pending: Promise<ArrayBuffer> | undefined
  let stone: ArrayBuffer | undefined,
    revision = 0
  const note = el('note'),
    hint = note.textContent
  async function rename() {
    const turn = ++revision
    const name = input.value.trim() || defaultName
    if (part !== -1 && part !== 0) choose(0)
    if (letters.geometry !== original) letters.geometry.dispose()
    letters.geometry = original
    for (const [i, a] of links.entries()) {
      if (a.href.startsWith('blob:')) URL.revokeObjectURL(a.href)
      a.href = urls[i]
    }
    note.textContent = hint
    if (name !== defaultName) {
      const mask = document.createElement('canvas')
      mask.width = 2200
      mask.height = 256
      const ctx = mask.getContext('2d')!
      ctx.font = 'bold 192px sans-serif'
      ctx.textBaseline = 'middle'
      ctx.fillText(name, 12, 128, 2176)
      const data = ctx.getImageData(0, 0, mask.width, mask.height).data
      const pixels = new Uint8Array(data.length / 4)
      for (let i = 0; i < pixels.length; i++) pixels[i] = data[4 * i + 3]
      try {
        letters.geometry = relief(pixels, mask.width)
      } catch {
        input.value = defaultName
        note.textContent = '未识别到可显示的文字，已恢复默认园名。'
      }
    }
    dirty = true
    draw()
    if (letters.geometry === original) return
    links.forEach((a) => a.removeAttribute('href'))
    note.textContent = '正在更新两份模型中的立体字…'
    try {
      stone ??= await (pending ??= read(urls[1]))
      if (turn !== revision) return
      for (const [i, buffer] of [source, stone].entries())
        links[i].href = URL.createObjectURL(personalize(buffer, letters.geometry))
      note.textContent = hint
    } catch {
      pending = undefined
      if (turn === revision) note.textContent = '换字模型生成失败，请重新编辑园名或清空恢复默认下载。'
    }
  }
  let timer = 0
  function schedule() {
    clearTimeout(timer)
    timer = window.setTimeout(() => {
      timer = 0
      void rename()
    }, 120)
  }
  input.oninput = (e) => {
    if (!(e as InputEvent).isComposing) schedule()
  }
  input.addEventListener('compositionend', schedule)
  input.onblur = () => {
    input.value = input.value.trim() || defaultName
    if (timer) {
      clearTimeout(timer)
      timer = 0
      void rename()
    }
  }
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault()
    message('三维预览已中断，仍可下载模型', true)
  })
  canvas.addEventListener('webglcontextrestored', () => location.reload())
  input.value = defaultName
  changeLight(false)
  choose(-1)
  resize()
  new ResizeObserver(resize).observe(stage)
  status.hidden = true
  enabled(true)
}

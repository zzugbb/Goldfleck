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
  const pools = [
    [-9.2, 0.8, 4.72, 3.5, 3.6],
    [-6.68, 0.8, 4.72, 3.5, 3.6],
    [-4.25, 2.42, 1.32, 2, 2.7],
    [4.25, 2.42, 1.32, 2, 2.7],
    [0, 3.92, 0, 18, 7],
    [6.24, 2.53, 0.57, 10, 4],
    [9.05, 2.42, 1.61, 3, 3.9],
    ...[-5.14, 5.01, 10.75].map((x) => [x, 0.92, 4.68, 1.7, 2.39]),
  ].map(([x, y, z, power, d]) => {
    const lamp = new PointLight(0xffbf72, power, d)
    lamp.position.set(x, y, z)
    scene.add(lamp)
    return lamp
  })
  let part = -1,
    view = 0,
    night = false,
    frame = 0,
    dirty = true
  const states = [0, 0],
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
    key.intensity = night ? 0.82 : 3.09
    key.color.set(night ? 0x9ebdff : 0xfff0dc)
    sky.intensity = night ? 0.53 : 1.09
    sky.color.set(night ? 0x789ccc : 0xfffcf8)
    scene.environmentIntensity = night ? 0.22 : 0.43
    for (const [i, lamp] of pools.entries()) {
      lamp.visible = night || [2, 3, 5].includes(i)
      if (i === 5) lamp.intensity = night ? 12 : 4
    }
    for (const m of lamps) m.emissiveIntensity = night ? 2.15 : 0.64
    draw()
  }
  function object(i: number) {
    return root.getObjectByName(parts[i].dataset.part!)!
  }
  const dir = [
    [-0.38, 0.014, 1],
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
  // Fit all visible submeshes in camera space. Isolated moving parts include both end positions.
  function frameView() {
    const w = stage.clientWidth,
      h = stage.clientHeight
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
      positionEntry(root, ...(states as [number, number]))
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
  function choose(index: number, angle = 0) {
    part = index
    shadows.visible = index < 0
    view = angle
    for (const child of root.children) child.visible = part === -1 || child === object(part)
    shadow.position.y = part < 0 ? -0.283 : object(part).position.y - 0.002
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
        positionEntry(root, states[0], states[1])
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

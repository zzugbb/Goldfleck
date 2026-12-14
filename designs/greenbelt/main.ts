import {
  CanvasTexture,
  MeshBasicMaterial,
  Scene,
  OrthographicCamera,
  WebGLRenderer,
  Mesh,
  InstancedMesh,
  DirectionalLight,
  HemisphereLight,
  PlaneGeometry,
  ShadowMaterial,
  PCFSoftShadowMap,
  Box3,
  Vector3,
  Matrix4,
  Raycaster,
  Vector2,
  Spherical,
  Quaternion,
  type Object3D,
} from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'

const el = (id: string) => document.getElementById(id)!
const buttons = (key: string) => document.querySelectorAll<HTMLButtonElement>('button[data-' + key + ']')
const narrow = matchMedia('(max-width:860px),(max-width:960px) and (max-height:560px)')
const layers = [
  ['GROVE', '林荫树阵', '3 株', '树高与分枝逐株变化，步道两边的树冠留出空隙。'],
  ['HEDGE', '转角绿篱', '22 株', '两段绿篱让开步道，东端沿场地边缘折回。'],
  ['SHRUBS', '自然灌丛', '23 株', '深绿、黄绿和铜红色灌木错落排列，填补树下空隙。'],
  ['GRASSES', '观赏草带', '12 丛', '近路缘分三段布置。细叶向外弯垂，花穗高出叶丛。'],
  ['GROUNDCOVER', '树池与地被', '3 处树池', '圆形树池围住覆土和树皮，低矮草丛与碎石穿插在路缘内侧。'],
]
const hidden = new Set<number>()
let closeUp = false
let part = -1,
  view = 0,
  mode = -1,
  request = 0,
  pending = 0
const scene = new Scene(),
  camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 110)
const stage = el('scene'),
  loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
const models: Object3D[] = []
function init() {
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('webgl2', { alpha: true, antialias: true })
  if (!context) {
    el('status').querySelector('span')!.textContent = '无法显示三维预览，仍可下载模型'
    document.querySelectorAll('main button').forEach((button) => button.setAttribute('disabled', ''))
    return
  }
  return new WebGLRenderer({ canvas, context, alpha: true, antialias: true })
}
const preview = init()
if (preview) start(preview)
function start(renderer: WebGLRenderer) {
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFSoftShadowMap
  renderer.shadowMap.autoUpdate = false
  const canvas = renderer.domElement
  const status = el('status')
  let paused = false
  let loadMessage = ''
  let failed = false
  function showStatus(message = loadMessage, error = failed) {
    loadMessage = message
    failed = error
    status.hidden = !paused && !message
    status.querySelector('span')!.textContent = paused ? '三维预览暂停，等待恢复…' : message
    el('retry').hidden = paused || !error
  }
  canvas.addEventListener('webglcontextlost', () => {
    paused = true
    showStatus()
  })
  canvas.addEventListener('webglcontextrestored', () => {
    paused = false
    showStatus()
    renderer.shadowMap.needsUpdate = true
    draw()
  })
  canvas.tabIndex = 0
  canvas.setAttribute('aria-label', '园区绿化带，方向键旋转，加减键缩放，Home 归位')
  stage.append(canvas)
  const orbit = new OrbitControls(camera, canvas)
  orbit.minZoom = 0.55
  orbit.maxZoom = 14
  const sun = new DirectionalLight(0xfff2d2, 3.2)
  sun.position.set(-6, 10, -5)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 0.2, far: 32 })
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.normalBias = 0.008
  sun.shadow.bias = -0.00022
  const front = new DirectionalLight(0xfff1da, 0.64)
  front.position.set(-2, 5, 6)
  const shadow = new Mesh(
    new PlaneGeometry(60, 60),
    new ShadowMaterial({ opacity: 0.185, transparent: true }),
  )
  shadow.rotation.x = -Math.PI / 2
  shadow.receiveShadow = true
  scene.add(sun, front, new HemisphereLight(0xfffdf5, 0xd4c8ac, 1.39), shadow)
  // Only the assembled sample has a lawn to receive contact shadows.
  const mask = document.createElement('canvas')
  mask.width = mask.height = 96
  const paint = mask.getContext('2d')!
  const fade = paint.createRadialGradient(48, 48, 0, 48, 48, 48)
  fade.addColorStop(0, 'rgba(31,19,5,.72)')
  fade.addColorStop(0.56, 'rgba(36,24,8,.38)')
  fade.addColorStop(1, 'rgba(38,27,9,0)')
  paint.fillStyle = fade
  paint.fillRect(0, 0, 96, 96)
  const patch = new MeshBasicMaterial({ map: new CanvasTexture(mask), transparent: true, depthWrite: false })
  const plane = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
  const contacts: InstancedMesh[] = []
  function placeContacts(root: Object3D) {
    const m = new Matrix4(),
      c = new Matrix4()
    const sizes: Record<string, number> = {
      Clipped: 1.04,
      Mixed: 1.47,
      Blades: 1.14,
      Sedges: 1.09,
      Fieldstone: 2.96,
    }
    layers.forEach(([name], i) => {
      const stamps: Matrix4[] = []
      function place(x: number, y: number, z: number, d: number) {
        stamps.push(c.makeScale(d, 1, d).setPosition(x, y, z).clone())
      }
      root.getObjectByName(name)!.traverse((o) => {
        if (i === 0 && o.name.startsWith('TREE_')) place(o.position.x, 0.013, o.position.z, 1.26)
        const diameter = sizes[o.name]
        if (o instanceof InstancedMesh && diameter) {
          for (let j = 0; j < o.count; j++) {
            o.getMatrixAt(j, m)
            place(m.elements[12], 0.002, m.elements[14], diameter * Math.hypot(m.elements[0], m.elements[2]))
          }
        }
      })
      const group = new InstancedMesh(plane, patch, stamps.length)
      stamps.forEach((stamp, i) => group.setMatrixAt(i, stamp))
      contacts.push(group)
      scene.add(group)
    })
  }
  let width = 1,
    height = 1
  const center = new Vector3(),
    bounds: Box3[] = [],
    matrix = new Matrix4(),
    box = new Box3()
  // Close-ups keep a fixed physical scale and target when switching density.
  const details = [
    [-4.41, 3.1, -0.65, 6.8],
    [6.12, 0.51, -2.08, 2.75],
    [-2.6, 0.53, -1.14, 3.2],
    [-3.88, 0.5, 0.91, 2.65],
    [-0.73, 0.04, -0.42, 2.3],
  ]
  function measure() {
    bounds.length = 0
    scene.updateMatrixWorld(true)
    // Keep the overall frame when hiding and re-showing tall layers.
    const frame = part < 0 ? models[mode] : models[mode].getObjectByName(layers[part][0])!
    frame.traverse((o) => {
      if (!(o instanceof Mesh)) return
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox()
      if (o instanceof InstancedMesh) {
        for (let i = 0; i < o.count; i++) {
          o.getMatrixAt(i, matrix)
          bounds.push(o.geometry.boundingBox.clone().applyMatrix4(matrix.premultiply(o.matrixWorld)))
        }
      } else bounds.push(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld))
    })
    if (closeUp) {
      center.fromArray(details[part])
      return
    }
    const total = new Box3()
    for (const b of bounds) total.union(b)
    total.getCenter(center)
  }
  const basis = new Matrix4()
  function draw() {
    if (paused || mode < 0 || !bounds.length || width < 1 || height < 1) return
    basis
      .makeRotationFromQuaternion(camera.quaternion.clone().invert())
      .multiply(matrix.makeTranslation(-center.x, -center.y, -center.z))
    let x = 0,
      y = 0
    for (const b of bounds) {
      box.copy(b).applyMatrix4(basis)
      x = Math.max(x, box.max.x, -box.min.x)
      y = Math.max(y, box.max.y, -box.min.y)
    }
    const margin = height < 330 ? 88 : 118
    const scale = closeUp
      ? details[part][3] / Math.min(width, height - margin)
      : Math.max((2 * x) / (width * 0.94), (2 * y) / (height - margin))
    camera.left = (-width * scale) / 2
    camera.right = -camera.left
    // Leave room for the shadow cast in front of the ground section.
    const offset =
      part < 0 && height > 400
        ? Math.min(19, height * 0.023) * Math.max(0, 1 - camera.quaternion.x ** 2 * 6)
        : 0
    camera.top = (height / 2 - offset) * scale
    camera.bottom = camera.top - height * scale
    camera.updateProjectionMatrix()
    renderer.render(scene, camera)
  }
  function resize() {
    width = stage.clientWidth
    height = stage.clientHeight
    renderer.setPixelRatio(Math.min(2, Math.max(1.5, devicePixelRatio)))
    renderer.setSize(width, height, false)
    draw()
  }
  function pressed(key: string, n: number) {
    buttons(key).forEach((b, i) => b.setAttribute('aria-pressed', String(i === n)))
  }
  const dirs = [new Vector3(0.32, 0.36, 1), new Vector3(0, 1, 0.00001), new Vector3(0, 0.04, 1)]
  const rotations = dirs.map((dir) =>
    new Quaternion().setFromRotationMatrix(new Matrix4().lookAt(dir, new Vector3(), camera.up)),
  )
  // A top view can spin around the vertical axis without changing its viewing direction.
  function syncView() {
    const active = rotations.findIndex((q) => camera.quaternion.angleTo(q) < 0.001)
    if (active >= 0) view = active
    pressed('view', active)
  }
  function aim(i: number) {
    orbit.target.copy(center)
    camera.position.copy(center).addScaledVector(dirs[i], 32 / dirs[i].length())
    camera.zoom = 1
    orbit.update()
    syncView()
    draw()
  }
  function update(reframe = true) {
    if (mode < 0) return
    const root = models[mode]
    const close = part >= 0
    el('near').hidden = !close
    el('near').textContent = closeUp ? '整组' : '近看'
    root.getObjectByName('SITE')!.visible = !close
    shadow.position.y = close ? -0.001 : -0.492
    buttons('eye').forEach((b, i) => {
      const visible = close ? part === i : !hidden.has(i)
      root.getObjectByName(layers[i][0])!.visible = visible
      contacts[i].visible = visible && !close
      b.setAttribute('aria-pressed', String(visible))
      b.setAttribute('aria-label', (visible ? '隐藏' : '显示') + layers[i][1])
    })
    pressed('layer', part)
    pressed('mode', mode)
    const overview = close
      ? layers[part]
      : hidden.size
        ? [
            '',
            '当前视图',
            '14 × 6 m',
            hidden.size === layers.length
              ? '仅显示道路、步道和草坪。'
              : '可见图层 · ' +
                layers
                  .filter((_, i) => !hidden.has(i))
                  .map((l) => l[1])
                  .join('、'),
          ]
        : ['', '当前视图', '14 × 6 m', '园区道路旁的复层种植，步道连接入口。']
    const summary = el('summary')
    summary.querySelector('h3')!.textContent = overview[1]
    summary.querySelector('strong')!.textContent = overview[2]
    summary.querySelector('p')!.textContent = overview[3]
    el('hint').textContent = close
      ? overview[1]
      : narrow.matches
        ? '拖动旋转 · 双指缩放'
        : '拖动旋转 · 滚轮缩放'
    renderer.shadowMap.needsUpdate = true
    if (reframe) {
      measure()
      aim(view)
    } else draw()
  }
  function backToStage(trigger: HTMLElement) {
    if (!narrow.matches) return
    const back = el('back')
    back.hidden = false
    back.onclick = () => {
      back.hidden = true
      trigger.focus({ preventScroll: true })
      trigger.scrollIntoView({ block: 'center' })
    }
    back.focus({ preventScroll: true })
    stage.scrollIntoView({ block: 'start' })
  }
  function focus(i: number) {
    if (mode < 0) return
    part = part === i ? -1 : i
    closeUp = false
    update()
  }
  for (const [i, [, name]] of layers.entries()) {
    const row = document.createElement('div')
    row.className = 'row'
    row.innerHTML =
      '<button class="eye" data-eye="' +
      i +
      '" aria-label="隐藏' +
      name +
      '" aria-pressed="true"><svg viewBox="0 0 28 22" stroke="currentColor" stroke-width="1.8" fill="none" aria-hidden="true"><path d="M1 11Q14 -5 27 11Q14 27 1 11Z"/><circle cx="14" cy="11" r="3.5" fill="currentColor"/><path d="M4 2L24 20"/></svg></button><button class="choose" data-layer="' +
      i +
      '" aria-pressed="false"><i>0' +
      (i + 1) +
      '</i>' +
      name +
      '</button>'
    el('layers').append(row)
  }
  buttons('layer').forEach(
    (b, i) =>
      (b.onclick = () => {
        focus(i)
        backToStage(b)
      }),
  )
  buttons('eye').forEach(
    (b, i) =>
      (b.onclick = () => {
        if (mode < 0) return
        const visible = b.getAttribute('aria-pressed') === 'true'
        const close = part >= 0
        if (close) {
          hidden.clear()
          for (let k = 0; k < layers.length; k++) if (k !== part) hidden.add(k)
        }
        part = -1
        closeUp = false
        if (visible) hidden.add(i)
        else hidden.delete(i)
        update(close)
        backToStage(b)
      }),
  )
  buttons('view').forEach((b, i) => (b.onclick = () => aim(i)))
  el('reset').onclick = () => {
    part = -1
    view = 0
    closeUp = false
    hidden.clear()
    update()
  }
  el('near').onclick = () => {
    closeUp = !closeUp
    update()
  }
  function zoom(amount: number) {
    camera.zoom = Math.min(orbit.maxZoom, Math.max(orbit.minZoom, camera.zoom * amount))
    draw()
  }
  el('minus').onclick = () => zoom(0.8)
  el('plus').onclick = () => zoom(1.25)
  canvas.onkeydown = (e) => {
    if (e.key === 'Home') el('reset').click()
    else if (['+', '='].includes(e.key)) zoom(1.25)
    else if (e.key === '-') zoom(0.8)
    else if (e.key.startsWith('Arrow')) {
      const angles = new Spherical().setFromVector3(camera.position.clone().sub(orbit.target))
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight')
        angles.theta += e.key === 'ArrowLeft' ? -0.15 : 0.15
      else angles.phi += e.key === 'ArrowUp' ? -0.15 : 0.15
      camera.position.setFromSpherical(angles.makeSafe()).add(orbit.target)
      orbit.update()
    } else return
    e.preventDefault()
  }
  const pointer = new Vector2(),
    ray = new Raycaster()
  let moved = false
  canvas.addEventListener('pointerdown', (e) => {
    moved = !e.isPrimary
    pointer.set(e.clientX, e.clientY)
  })
  canvas.addEventListener('pointermove', (e) => {
    if (e.buttons && Math.hypot(e.clientX - pointer.x, e.clientY - pointer.y) > 5) moved = true
  })
  canvas.onclick = (e) => {
    if (mode < 0 || moved || Math.hypot(e.clientX - pointer.x, e.clientY - pointer.y) > 5) return
    const r = canvas.getBoundingClientRect()
    ray.setFromCamera(
      new Vector2(((e.clientX - r.left) * 2) / width - 1, 1 - ((e.clientY - r.top) * 2) / height),
      camera,
    )
    const visible: Mesh[] = []
    models[mode].traverseVisible((o) => {
      if (o instanceof Mesh) visible.push(o)
    })
    const hit = ray.intersectObjects(visible, false)[0]
    if (!hit) return
    for (let o: Object3D | null = hit.object; o; o = o.parent) {
      const i = layers.findIndex((l) => l[0] === o!.name)
      if (i >= 0) {
        focus(i)
        break
      }
    }
  }
  orbit.addEventListener('change', draw)
  orbit.addEventListener('change', syncView)
  narrow.addEventListener('change', () => {
    el('back').hidden = true
    update(false)
  })
  new ResizeObserver(resize).observe(stage)
  resize()
  async function select(i: number) {
    const token = ++request
    pending = i
    showStatus(i ? '正在载入轻量版…' : '正在载入精细版…', false)
    try {
      const root =
        models[i] ??
        (await loader.loadAsync(document.querySelectorAll<HTMLAnchorElement>('#model-download a')[i].href))
          .scene
      if (token !== request) return
      if (!models[i]) {
        root.traverse((o) => {
          if (o instanceof Mesh) {
            o.castShadow = o.receiveShadow = true
            if (o.material.map) o.material.map.anisotropy = 4
          }
        })
        models[i] = root
        scene.add(root)
      }
      if (mode >= 0) models[mode].visible = false
      const first = mode < 0
      mode = i
      root.visible = true
      if (first) placeContacts(root)
      update(first)
      showStatus('', false)
    } catch (err) {
      if (token !== request) return
      showStatus('模型加载失败', true)
      console.error(err)
    }
  }
  el('retry').onclick = () => select(pending)
  buttons('mode').forEach(
    (b, i) =>
      (b.onclick = () => {
        select(i)
        if (stage.getBoundingClientRect().top < 0) backToStage(b)
      }),
  )
  select(0)
}

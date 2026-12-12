import {
  ACESFilmicToneMapping,
  DirectionalLight,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  OrthographicCamera,
  PlaneGeometry,
  PMREMGenerator,
  PointLight,
  Raycaster,
  Scene,
  ShadowMaterial,
  Vector2,
  Vector3,
  WebGLRenderer,
  VSMShadowMap,
  type Object3D,
} from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { load, door, tracks, inside, maxInset } from './layout'
import { makeCargo, makeLanding } from './cargo'

const views = {
  // focus, sightline from subject, minimum width and height in metres
  front: [
    [0, 1.35, -0.84],
    [2.3, 1.35, 7],
    [4.6, 4.28],
  ],
  section: [
    [0, 1.26, -0.91],
    [6, 3.6, -3.5],
    [5.1, 5.24],
  ],
  plan: [
    [0, 1, -0.88],
    [0, 9, 0.001],
    [4.56, 4.12],
  ],
  sill: [
    [0.72, 0.04, 0.15],
    [-1.4, 1.35, 1.5],
    [1.02, 0.73],
  ],
  contact: [
    [load.width / 2000, 1, tracks[0].z / 1000],
    [0, 9, 0.001],
    [0.96, 0.78],
  ],
  station: [
    [1.22, 1.21, 0.46],
    [0.33, 0.09, 1],
    [0.68, 0.73],
  ],
  console: [
    [1.05, 1.525, -0.303],
    [-1, 0.1, -0.27],
    [0.87, 1.21],
  ],
  lining: [
    [0, 1.39, -2.1],
    [0.62, -0.32, 3],
    [3.5, 3.84],
  ],
}
export type View = keyof typeof views
const url = new URL('./freight-lift.glb', import.meta.url)

export type Pick = { point: Vector3; direction: Vector3; label: string }
export async function mount(host: HTMLElement, pick: (view: View, detail?: Pick) => void) {
  const { scene: lift } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url.href)
  const part = (name: string) => {
    const node = lift.getObjectByName(name)
    if (!node) throw Error('货梯缺少构件 ' + name)
    return node
  }
  const leaves = tracks.flatMap((track) =>
    [-1, 1].map((sign) => ({
      track,
      sign,
      node: part(track.id + (sign < 0 ? '_L' : '_R')),
    })),
  )
  const cargo = makeCargo()
  const landing = makeLanding()
  const scene = new Scene()
  scene.add(lift, cargo, landing)
  const renderer = new WebGLRenderer({ alpha: true, antialias: true })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = VSMShadowMap
  renderer.shadowMap.autoUpdate = false
  const room = new RoomEnvironment()
  const pmrem = new PMREMGenerator(renderer)
  scene.environment = pmrem.fromScene(room, 0.022).texture
  scene.environmentIntensity = 0.81
  scene.environmentRotation.y = -0.5
  room.dispose()
  pmrem.dispose()
  const key = new DirectionalLight('#fff3dd', 2.35)
  key.position.set(-3, 7, 4)
  key.target.position.set(0, 1, -1)
  key.castShadow = true
  key.shadow.mapSize.set(1536, 1536)
  Object.assign(key.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 0.1, far: 17 })
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.bias = -0.00012
  key.shadow.normalBias = 0.001
  key.shadow.radius = 9
  const rim = new DirectionalLight('#e3f3ff', 1.3)
  rim.position.set(4, 3, -4)
  scene.add(key, key.target, rim, new HemisphereLight('#fffef6', '#b2b5ae', 0.84))
  const ceilingLights: PointLight[] = []
  for (const z of [-0.58, -1.9]) {
    const light = new PointLight('#fff2da', 1.45, 3.5, 1.3)
    light.position.set(0, 2.5, z)
    scene.add(light)
    ceilingLights.push(light)
  }
  const ground = new Mesh(
    new PlaneGeometry(30, 30),
    new ShadowMaterial({ color: '#354340', opacity: 0.15, depthWrite: false }),
  )
  ground.rotation.x = -Math.PI / 2
  ground.position.y = -0.211
  ground.receiveShadow = true
  scene.add(ground)
  for (const group of [lift, cargo, landing])
    group.traverse((node) => {
      if (!(node instanceof Mesh)) return
      node.receiveShadow = node.castShadow = true
      const mat = node.material
      if (mat instanceof MeshStandardMaterial) {
        for (const tex of [mat.map, mat.normalMap])
          if (tex) tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())
        if (mat.name === 'Diffuser') mat.emissiveIntensity = 3
      }
    })
  const camera = new OrthographicCamera(-2, 2, 2, -2, 0.01, 40)
  const canvas = renderer.domElement
  canvas.tabIndex = 0
  canvas.setAttribute('aria-label', '货梯三维模型。方向键旋转，加减号缩放，Home 归位。')
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('aria-hidden', 'true')
  host.append(canvas, svg)
  const controls = new OrbitControls(camera, canvas)
  controls.minZoom = 0.55
  controls.maxZoom = 10
  controls.zoomToCursor = true
  controls.rotateSpeed = 0.62
  let view: View = 'front',
    opening = 1800,
    inset: number | null = null
  let detail: Pick | undefined
  let width = 1,
    height = 1,
    frame = 0
  function annotate() {
    svg.replaceChildren()
    if (detail) return
    if (
      (view !== 'plan' && view !== 'contact') ||
      controls.getPolarAngle() > 0.003 ||
      Math.abs(controls.getAzimuthalAngle()) > 0.03
    )
      return
    if (view === 'contact' && inset !== null) {
      // Mark the common segment of the package's right corner and the leading
      // car leaf, not the centre of the door or the outboard landing leaf.
      const z = Math.min(-inset, inside + door.thickness)
      const x = load.width / 2000
      const a = new Vector3(x, 0, inside / 1000).project(camera)
      const b = new Vector3(x, 0, z / 1000).project(camera)
      const px = ((a.x + 1) * width) / 2,
        y1 = ((1 - a.y) * height) / 2,
        y2 = ((1 - b.y) * height) / 2
      svg.insertAdjacentHTML(
        'beforeend',
        `<path d="M${px} ${y1}V${y2}" stroke="white" stroke-width="6" stroke-linecap="round"/>
        <path d="M${px} ${y1}V${y2}" stroke="#b84e19" stroke-width="3" stroke-linecap="round"/>`,
      )
      const mid = (y1 + y2) / 2
      for (const [sign, text] of [
        [-1, '包装'],
        [1, '轿门'],
      ] as const) {
        const x = px + sign * 62
        if (x < 31 || x > width - 31 || mid < 72 || mid > height - 15 || px < 0 || px > width) continue
        svg.insertAdjacentHTML(
          'beforeend',
          `<path stroke="#244445" d="M${px + sign * 5} ${mid}h${sign * 36}"/>
          <rect x="${x - 25}" y="${mid - 12}" rx="2" width="50" height="24" fill="#173838"/>
          <text x="${x}" y="${mid + 4}" fill="white" font-size="12" text-anchor="middle">${text}</text>`,
        )
      }
      return
    }
    function mark(x: number, z: number, endX: number, endZ: number, label: string, warning = false) {
      const project = (x: number, z: number) => {
        const p = new Vector3(x / 1000, 0, z / 1000).project(camera)
        return [((1 + p.x) * width) / 2, ((1 - p.y) * height) / 2]
      }
      const [a, b] = project(x, z),
        [c, d] = project(endX, endZ)
      const mx = (a + c) / 2,
        my = (b + d) / 2
      if (mx < 37 || mx > width - 37 || my < 14 || my > height - 13) return
      const color = warning ? '#a64416' : '#134f50'
      const caps = x === endX ? 'h10' : 'v10'
      const shift = x === endX ? 'm-5 0' : 'm0 -5'
      svg.insertAdjacentHTML(
        'beforeend',
        `<path stroke="#fff" stroke-width="3" d="M${a} ${b}L${c} ${d}"/>
        <path stroke="${color}" stroke-width="1.6" d="M${a} ${b}L${c} ${d}M${a} ${b}${shift}${caps}M${c} ${d}${shift}${caps}"/>
        <rect x="${mx - 36}" y="${my - 11}" width="72" height="22" rx="2" fill="${color}"/>
        <text x="${mx}" y="${my + 4}" text-anchor="middle" font-size="12" font-weight="600" fill="white">${label} mm</text>`,
      )
    }
    // Keep the width legend beyond the load and clear of the signed gap,
    // even at the outer limit on a narrow phone.
    const mmPerPx = (1000 * (camera.top - camera.bottom)) / (height * camera.zoom)
    const widthZ = Math.max(510, -(inset ?? 0) + 140, (inside - (inset ?? 0)) / 2 + 27 * mmPerPx)
    mark(-opening / 2, widthZ, opening / 2, widthZ, String(opening))
    if (inset !== null) {
      mark(728, inside, 728, -inset, String(inset + inside), inset + inside < 0)
      mark(-728, -load.depth - inset, -728, -load.depth - maxInset, String(maxInset - inset))
    }
  }
  function draw() {
    if (frame) return
    frame = requestAnimationFrame(() => {
      frame = 0
      renderer.render(scene, camera)
      annotate()
    })
  }
  function fit() {
    width = Math.max(1, host.clientWidth)
    height = Math.max(1, host.clientHeight)
    renderer.setSize(width, height, false)
    const aspect = width / height
    const [w, h] = detail ? [1.0, 0.76] : views[view][2]
    const top = (Math.max(w / aspect, h) / 2) * (width < 600 ? 1.08 : 1)
    const offset = width < 600 ? top * 0.14 : 0
    Object.assign(camera, {
      left: -top * aspect,
      right: top * aspect,
      top: top + offset,
      bottom: -top + offset,
    })
    camera.updateProjectionMatrix()
    draw()
  }
  function show(next: View, target?: Pick) {
    detail = target
    view = next
    const cut = view === 'section',
      plan = view === 'plan' || view === 'contact',
      interior = view === 'lining' || view === 'console'
    part('ROOF').visible = !plan && !cut
    for (const light of ceilingLights) light.visible = !plan && !cut
    part('RIGHT').visible = !cut
    part('CONTROLS').visible = !cut
    part('LEFT').visible = view !== 'console'
    for (const name of ['PORTAL', 'CALL', 'FLOOR_DISPLAY']) part(name).visible = !plan && !interior
    for (const leaf of leaves)
      leaf.node.visible = !interior && (view !== 'contact' || leaf.track.id === 'CAR_FAST')
    const [centre, direction] = views[view]
    controls.target.fromArray(centre)
    camera.position.fromArray(direction)
    if (detail) {
      controls.target.copy(detail.point)
      camera.position.copy(detail.direction)
    }
    camera.position.normalize().multiplyScalar(10).add(controls.target)
    camera.zoom = 1
    controls.update()
    renderer.shadowMap.needsUpdate = true
    fit()
  }
  function update(mm: number, depth: number | null) {
    opening = mm
    inset = depth
    landing.visible = cargo.visible = depth !== null
    cargo.position.z = -((depth ?? 0) + load.depth / 2) / 1000
    for (const { track, node, sign } of leaves) {
      node.position.x = (sign * (track.start + (track.travel * mm) / door.width + door.leaf / 2)) / 1000
    }
    renderer.shadowMap.needsUpdate = true
    draw()
  }
  function zoom(factor: number) {
    camera.zoom = Math.max(controls.minZoom, Math.min(controls.maxZoom, camera.zoom * factor))
    camera.updateProjectionMatrix()
    draw()
  }
  controls.addEventListener('change', draw)
  canvas.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.altKey || e.metaKey) return
    if (e.key === 'Home') show(view, detail)
    else if (['+', '=', '-'].includes(e.key)) zoom(e.key === '-' ? 0.8 : 1.25)
    else if (e.key.startsWith('Arrow')) {
      const v = camera.position.clone().sub(controls.target)
      const az =
        controls.getAzimuthalAngle() + 0.12 * (Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft'))
      const polar =
        controls.getPolarAngle() + 0.12 * (Number(e.key === 'ArrowDown') - Number(e.key === 'ArrowUp'))
      v.setFromSphericalCoords(v.length(), Math.min(Math.PI - 0.002, Math.max(0.002, polar)), az)
      camera.position.copy(v).add(controls.target)
      controls.update()
    } else return
    e.preventDefault()
  })
  let tap: Vector2 | undefined
  canvas.addEventListener('pointerdown', (e) => {
    tap = e.isPrimary ? new Vector2(e.clientX, e.clientY) : undefined
  })
  canvas.addEventListener('pointermove', (e) => {
    if (tap && Math.hypot(tap.x - e.clientX, tap.y - e.clientY) > 6) tap = undefined
  })
  canvas.addEventListener('pointercancel', () => {
    tap = undefined
  })
  canvas.addEventListener('pointerup', (e) => {
    const start = tap
    tap = undefined
    if (
      !start ||
      inset !== null ||
      e.button !== 0 ||
      Math.hypot(start.x - e.clientX, start.y - e.clientY) > 6
    )
      return
    const rect = canvas.getBoundingClientRect()
    const ray = new Raycaster()
    ray.setFromCamera(
      new Vector2(((e.clientX - rect.left) / width) * 2 - 1, 1 - ((e.clientY - rect.top) / height) * 2),
      camera,
    )
    const hits = ray.intersectObject(lift, true)
    for (const hit of hits) {
      let node: Object3D = hit.object
      while (node.parent && node.parent.name !== 'FREIGHT_LIFT') node = node.parent
      if (!node.visible) continue
      const id = node.name
      // For broad parts, keep the precise hit and the incident sightline,
      // including clicks from the back, below the car or through a cutaway.
      if (id === 'CALL' || id === 'CONTROLS') pick(id === 'CALL' ? 'station' : 'console')
      else {
        const labels: Record<string, string> = {
          ROOF: '轿顶与灯板',
          REAR: '轿厢后壁',
          LEFT: '轿厢左壁',
          RIGHT: '轿厢右壁',
          PORTAL: '门框与门袋',
          FLOOR_DISPLAY: '楼层显示',
          LANDING_SILL: '层门地坎',
          CAR_SILL: '轿门地坎',
          PLATFORM_BASE: '轿底与底架',
          LANDING_BASE: '层门地坎支座',
        }
        const label = labels[id] ?? (id.startsWith('CAR_') ? '轿门门扇' : '层门门扇')
        pick(view, {
          label,
          point: hit.point.clone(),
          direction: camera.getWorldDirection(new Vector3()).negate(),
        })
      }
      break
    }
  })
  new ResizeObserver(fit).observe(host)
  return { show, update, zoom, reset: () => show(view, detail) }
}

import {
  ACESFilmicToneMapping, DirectionalLight, HemisphereLight, MathUtils, Mesh, OrthographicCamera, PCFSoftShadowMap,
  PMREMGenerator, Raycaster, Scene, Spherical, Vector2, Vector3, WebGLRenderer, type Object3D, type WebGLRenderTarget,
} from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { elevation, gapMM, points, type Point, type State } from './data'
import { createModel } from './model'

const normal = new Vector3(.13,.32,1).normalize()
const panAngle = new Vector3(.22,.67,1).normalize()
const overview = { target: new Vector3(-.115,.36,-.02), width: 1.87, height: .99 }
const views: Record<Point, typeof overview> = {
  pan: { target: new Vector3(-.666,.577,-.01), width: .47, height: .45 },
  trap: { target: new Vector3(-.559,.275,0), width: .52, height: .40 },
  run: { target: new Vector3(.08,.191,0), width: 1.05, height: .35 },
  drain: { target: new Vector3(.566,.115,-.003), width: .41, height: .31 },
}
const arrows = { ArrowLeft: [-.13,0], ArrowRight: [.13,0], ArrowUp: [0,-.12], ArrowDown: [0,.12] }

export function mountScene(host: HTMLElement, onPick: (point: Point, close: boolean) => void, onLoss: () => void) {
  const marker = host.querySelector<HTMLButtonElement>('#part-tag')!
  const leader = host.querySelector<HTMLElement>('#part-leader')!
  const gap = host.querySelector<HTMLElement>('#air-gap')!
  const gapLabel = host.querySelector<HTMLElement>('#gap-label')!
  let renderer: WebGLRenderer
  try { renderer = new WebGLRenderer({ alpha: true, antialias: true }) }
  catch { host.dataset.renderState = 'failed'; return }
  const canvas = renderer.domElement
  canvas.className = 'model-canvas'
  canvas.tabIndex = 0
  canvas.setAttribute('aria-label', '冷凝水排水三维模型。方向键可旋转。')
  canvas.setAttribute('aria-keyshortcuts', 'ArrowLeft ArrowRight ArrowUp ArrowDown')
  host.prepend(canvas)
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.01
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFSoftShadowMap
  renderer.shadowMap.autoUpdate = false

  const stage = new Scene()
  const model = createModel()
  model.root.traverse(object => {
    if (!(object instanceof Mesh)) return
    object.receiveShadow = true
    object.castShadow = !/slab|water retained|standing water/i.test(object.name)
  })
  stage.add(model.root)
  const key = new DirectionalLight('#fff2df',2.50)
  key.position.set(-1.1,2,1.45)
  key.castShadow = true
  key.shadow.mapSize.set(1536,1536)
  Object.assign(key.shadow.camera,{ left:-1.15,right:1.15,top:1.1,bottom:-1.0,far:5 })
  key.shadow.normalBias = .005
  const rim = new DirectionalLight('#dae9f7',1.15)
  rim.position.set(.84,.67,-1.12)
  stage.add(key,rim,new HemisphereLight('#f0f6ff','#7a7870',1))
  let environment: WebGLRenderTarget | undefined
  function lightEnvironment() {
    const room = new RoomEnvironment(), pmrem = new PMREMGenerator(renderer)
    try {
      environment?.dispose()
      environment = pmrem.fromScene(room,.04)
      stage.environment = environment.texture
      stage.environmentIntensity = .86
    } finally { pmrem.dispose(); room.dispose() }
    renderer.shadowMap.needsUpdate = true
  }

  const camera = new OrthographicCamera(-1,1,1,-1,.01,15)
  const controls = new OrbitControls(camera,canvas)
  controls.enableDamping = true
  controls.dampingFactor = .20
  controls.rotateSpeed = .54
  controls.enablePan = controls.enableZoom = false
  controls.minPolarAngle = .35
  controls.maxPolarAngle = 1.70
  canvas.style.touchAction = 'pan-y'
  const eye = new Vector3(), projected = new Vector3(), spherical = new Spherical(), pointer = new Vector2(), ray = new Raycaster()
  let width = 1, height = 1, pending = 0, failed = false
  let current: State = { point:'trap', condition:'grade', section:true, close:false }
  let press: { id:number; x:number; y:number } | undefined

  function frame(reset: boolean) {
    const fit = current.close ? views[current.point] : overview
    const ratio = width/height
    if (reset) eye.copy(current.close && current.point === 'pan' ? panAngle : normal).multiplyScalar(3)
    else eye.copy(camera.position).sub(controls.target)
    camera.left = -ratio/2; camera.right = ratio/2
    camera.top = .5; camera.bottom = -.5
    camera.zoom = Math.min((width < 540 ? .91 : .92)*ratio/fit.width,.87/fit.height)
    camera.updateProjectionMatrix()
    controls.target.copy(fit.target)
    camera.position.copy(controls.target).add(eye)
    controls.update()
  }

  function redraw() {
    if (!pending && !failed) pending = requestAnimationFrame(draw)
  }

  function onScreen(vector: Vector3) {
    projected.copy(vector).project(camera)
    return { x:(projected.x+1)*width/2, y:(1-projected.y)*height/2, inView:Math.max(Math.abs(projected.x),Math.abs(projected.y))<.96 }
  }

  function firstVisibleHit(x: number,y: number) {
    ray.setFromCamera(pointer.set(x/width*2-1,1-y/height*2),camera)
    for (const hit of ray.intersectObject(model.root,true)) {
      let visible = true
      for (let item: Object3D | null = hit.object; item; item = item.parent) {
        if (!item.visible) { visible = false; break }
      }
      if (visible) return hit
    }
  }

  function hitAt(x: number,y: number): Point | undefined {
    const hit = firstVisibleHit(x,y)
    for (let item: Object3D | null = hit?.object ?? null; item; item = item.parent) {
      if (item.userData.point) return item.userData.point as Point
    }
  }

  function clearanceVisible(world: Vector3, screen: ReturnType<typeof onScreen>) {
    const hit = firstVisibleHit(screen.x,screen.y)
    // Allow the visible pipe lip or grate bar just in front of the measurement axis.
    return !hit || hit.distance + .023 >= ray.ray.origin.distanceTo(world)
  }

  function placeOverlays() {
    const anchor = model.anchors[current.point].clone()
    if (current.point === 'run') anchor.y = elevation(.50,current.condition)
    const yOffsets = [0,.014,-.014,.026,-.026]
    const target = yOffsets.map(dy => onScreen(anchor.clone().add(new Vector3(0,dy,0))))
      .find(p => p.inView && hitAt(p.x,p.y) === current.point)
    marker.hidden = leader.hidden = !target
    if (target) {
      const x = MathUtils.clamp(target.x + 28,10,width - marker.offsetWidth - 10)
      const y = MathUtils.clamp(target.y - marker.offsetHeight - 25,54,height - marker.offsetHeight - 56)
      marker.style.left = `${x}px`
      marker.style.top = `${y}px`
      const dx = MathUtils.clamp(target.x,x+3,x+marker.offsetWidth-3) - target.x, dy = y+marker.offsetHeight-target.y
      leader.style.left = `${target.x}px`
      leader.style.top = `${target.y}px`
      leader.style.width = `${Math.hypot(dx,dy)}px`
      leader.style.transform = `rotate(${Math.atan2(dy,dx)}rad)`
    }
    const { mouth, grate } = model.clearance
    const a = onScreen(mouth), b = onScreen(grate)
    gap.hidden = gapLabel.hidden = current.point !== 'drain' || !current.close || !a.inView || !b.inView
      || Math.hypot(b.x-a.x,b.y-a.y)<15 || !clearanceVisible(mouth,a) || !clearanceVisible(grate,b)
    if (!gap.hidden) {
      marker.hidden = leader.hidden = true
      gap.style.left = `${a.x}px`; gap.style.top = `${a.y}px`
      gap.style.width = `${Math.hypot(b.x-a.x,b.y-a.y)}px`
      gap.style.transform = `rotate(${Math.atan2(b.y-a.y,b.x-a.x)}rad)`
      gapLabel.textContent = `${gapMM} mm`
      gapLabel.style.left = `${MathUtils.clamp((a.x+b.x)/2+9,8,width-gapLabel.offsetWidth-8)}px`
      gapLabel.style.top = `${(a.y+b.y)/2}px`
    }
  }

  function draw() {
    pending = 0
    if (failed) return
    if (controls.update()) redraw()
    try {
      renderer.render(stage,camera)
      placeOverlays()
      if (host.dataset.renderState !== 'ready') host.dataset.renderState = 'ready'
    } catch { fail() }
  }

  function fail() {
    const active = host.contains(document.activeElement)
    failed = true
    controls.enabled = false
    if (pending) cancelAnimationFrame(pending)
    pending = 0
    for (const label of [marker,leader,gap,gapLabel]) label.hidden = true
    host.dataset.renderState = 'failed'
    if (active) onLoss()
  }

  function setState(next: State, reset = false) {
    const fit = next.close !== current.close || (next.close && next.point !== current.point)
    const changedGeometry = next.section !== current.section || next.condition !== current.condition
    current = next
    model.trap.outer.visible = !next.section
    model.trap.section.visible = next.section
    for (const [condition, run] of Object.entries(model.runs)) {
      run.group.visible = condition === next.condition
      run.outer.visible = !next.section
      run.section.visible = next.section
    }
    marker.textContent = points[next.point].label
    marker.setAttribute('aria-label', `近看${points[next.point].label}`)
    if (fit || reset) frame(true)
    if (changedGeometry || reset) renderer.shadowMap.needsUpdate = true
    redraw()
  }
  function resize() {
    width = Math.max(1,host.clientWidth); height = Math.max(1,host.clientHeight)
    renderer.setPixelRatio(Math.min(devicePixelRatio,2,Math.sqrt(2_100_000/(width*height))))
    renderer.setSize(width,height,false)
    frame(false)
    redraw()
  }
  marker.addEventListener('click',()=>onPick(current.point,true))
  controls.addEventListener('change',redraw)
  canvas.addEventListener('keydown',event => {
    const movement = arrows[event.key as keyof typeof arrows]
    if (!movement || event.metaKey || event.ctrlKey || event.altKey || failed) return
    event.preventDefault()
    spherical.setFromVector3(eye.copy(camera.position).sub(controls.target))
    spherical.theta += movement[0]; spherical.phi += movement[1]
    camera.position.copy(eye.setFromSpherical(spherical).add(controls.target))
    controls.update(); redraw()
  })
  canvas.addEventListener('pointerdown',event => {
    if (event.isPrimary && event.button === 0) press = { id:event.pointerId,x:event.clientX,y:event.clientY }
  })
  canvas.addEventListener('pointermove',event => {
    if (press?.id === event.pointerId && Math.hypot(event.clientX-press.x,event.clientY-press.y)>6) press = undefined
  })
  canvas.addEventListener('pointercancel',() => { press = undefined })
  canvas.addEventListener('pointerup',event => {
    if (!press || press.id !== event.pointerId) return
    const start = press; press = undefined
    if (failed || Math.hypot(event.clientX-start.x,event.clientY-start.y)>6) return
    const rect = canvas.getBoundingClientRect(), x = event.clientX-rect.left, y = event.clientY-rect.top
    const offsets = event.pointerType === 'touch' ? [[0,0],[0,4],[0,-4],[4,0],[-4,0]] : [[0,0]]
    for (const [dx,dy] of offsets) {
      const point = hitAt(x+dx,y+dy)
      if (point) { onPick(point,current.close); break }
    }
  })
  canvas.addEventListener('webglcontextlost',event => { event.preventDefault(); stage.environment = null; environment = undefined; fail() })
  canvas.addEventListener('webglcontextrestored',() => {
    try { lightEnvironment(); failed = false; controls.enabled = true; redraw() } catch { fail() }
  })
  lightEnvironment()
  new ResizeObserver(resize).observe(host)
  frame(true); resize(); setState(current,true)
  return { setState, reset:() => { frame(true); redraw() } }
}

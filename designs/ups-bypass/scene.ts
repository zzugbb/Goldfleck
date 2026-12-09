import {
  ACESFilmicToneMapping, BoxGeometry, Color, DirectionalLight, Group, HemisphereLight, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  OrthographicCamera, PCFSoftShadowMap, Plane, PMREMGenerator, Scene, Vector3, WebGLRenderer, type BufferGeometry,
} from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import {
  colors, equipment, equipmentIds, front, loadIds, physical, rightWall, routeIds, routeOwners, routeSignal, terminals,
  type Focus, type Mark, type Point, type View, type evaluate, type Route,
} from './data.ts'
import { buildSwitchroom } from './model.ts'

export type RenderStatus = 'loading' | 'ready' | 'unavailable'
type Frame = { center: Point; eye: Point; width: number; height: number }
const views: Record<View, Frame> = {
  room: { center: [-.13,1.23,-.42], eye: [3.8,3.9,7.3], width: 6.8, height: 4.13 },
  ac: { center: [-.13,2.08,-1.10], eye: [2.8,7.5,3.45], width: 6.55, height: 3.30 },
  dc: { center: [-.43,-.03,-.93], eye: [-.70,2.63,-2.70], width: 1.75, height: 1.35 },
}
const marks: Record<Mark, Point> = {
  lv: [equipment.lv.x,1.91,front+.09],
  bypass: [equipment.bypass.x,1.31,front+.13],
  ups: [equipment.ups.x,1.79,front+.09],
  battery: [equipment.battery.x,1.62,front+.10],
  output: [equipment.output.x,1.72,front+.09],
  ...Object.fromEntries(loadIds.map(id => [id, terminals[id]])) as Record<typeof loadIds[number], Point>,
}
const routeCodes = new Set<Mark>(loadIds)
const overheadRoutePoints = routeIds.filter(id => id !== 'battery')
  .flatMap(id => Array.from(physical[id].points, point => new Vector3(...point)))
const jacket = new Color('#23292b')
const signalTint = new Color()
const wireColor = new Color()
const indicator = new Color()
const up = new Vector3(0,1,0)

function lighting(scene: Scene, renderer: WebGLRenderer) {
  const room = new RoomEnvironment()
  const pmrem = new PMREMGenerator(renderer)
  const environment = pmrem.fromScene(room,.028)
  scene.environment = environment.texture
  scene.environmentIntensity = .78
  room.dispose()
  pmrem.dispose()
  scene.add(new HemisphereLight('#e6f3ff','#827b6d',1.34))
  const key = new DirectionalLight('#fff0d3',2.56)
  key.position.set(-3.6,7,5.3)
  key.castShadow = true
  Object.assign(key.shadow.camera, { left:-5.7, right:5.7, top:5, bottom:-5 })
  key.shadow.mapSize.set(2048,2048)
  key.shadow.bias = -.00011
  key.shadow.normalBias = .009
  const edge = new DirectionalLight('#c2e5f4',1.76)
  edge.position.set(3.6,5,-4.7)
  scene.add(key,edge)
}

function equipmentOutline() {
  const group = new Group()
  const material = new MeshBasicMaterial({ color:'#e8d593' })
  for (const x of [-1,1]) for (const side of [-1,1]) {
    const along = new Mesh(new BoxGeometry(.154,.007,.012),material)
    along.position.set(x*.41,.008,side*.495)
    group.add(along)
    const across = new Mesh(new BoxGeometry(.012,.007,.14),material)
    across.position.set(x*.481,.008,side*.429)
    group.add(across)
  }
  group.visible = false
  return group
}

function isLoad(id: Focus): id is typeof loadIds[number] {
  return id !== null && routeCodes.has(id)
}

function isEquipment(id: Focus): id is typeof equipmentIds[number] {
  return id !== null && !isLoad(id)
}

function frame(view: View, focus: Focus): Frame {
  if (view === 'ac' && isLoad(focus)) {
    const port = terminals[focus]
    return { center: [port[0]-.72,2.24,-1.40], eye: [port[0]+1.48,5.35,.87], width: 3.38, height: 2.30 }
  }
  if (view === 'ac' && isEquipment(focus)) {
    const x = equipment[focus].x
    return { center: [x,1.98,-.82], eye: [x+1.6,5.7,2.62], width: 3.20, height: 2.56 }
  }
  if (view === 'room' && isEquipment(focus)) {
    const x = equipment[focus].x
    return { center: [x,.99,-.32], eye: [x+2.15,2.84,5.75], width: 3.52, height: 2.67 }
  }
  return views[view]
}

export function createScene(host: HTMLElement, markers: Map<Mark, HTMLButtonElement>, onStatus: (status: RenderStatus) => void) {
  const renderer = new WebGLRenderer({ alpha:true, antialias:true })
  renderer.setClearColor(0x000000,0)
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.03
  renderer.localClippingEnabled = true
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFSoftShadowMap
  renderer.shadowMap.autoUpdate = false
  const canvas = renderer.domElement
  canvas.tabIndex = 0
  canvas.setAttribute('aria-label','配电区三维模型，方向键旋转')
  const scene = new Scene()
  const camera = new OrthographicCamera(-1,1,1,-1,.04,55)
  const controls = new OrbitControls(camera,canvas)
  controls.enablePan = false
  controls.minZoom = .75
  controls.maxZoom = 2.65
  controls.minPolarAngle = .08
  controls.maxPolarAngle = Math.PI / 2 - .01
  canvas.style.touchAction = 'pan-y'
  const { root, upper, cabinets, cables } = buildSwitchroom()
  const dcCut = new Plane(new Vector3(0,-1,0),.077)
  const trenchRails = new Set<Mesh<BufferGeometry,MeshStandardMaterial>>()
  root.traverse(part => {
    if (!(part instanceof Mesh) || part.name !== 'Steel cross rail supporting cabinet feet over DC trench' ||
      !(part.material instanceof MeshStandardMaterial)) return
    part.material = part.material.clone()
    trenchRails.add(part as Mesh<BufferGeometry,MeshStandardMaterial>)
  })
  const dcMaterials = new Map<string,MeshStandardMaterial>()
  for (const id of ['ups','battery'] as const) {
    cabinets.get(id)!.traverse(part => {
      if (!(part instanceof Mesh) || !(part.material instanceof MeshStandardMaterial)) return
      const source = part.material
      const material = dcMaterials.get(source.uuid) ?? source.clone()
      dcMaterials.set(source.uuid,material)
      part.material = material
    })
  }
  const outline = equipmentOutline()
  const trenchCables = new Set<Route>(['battery'])
  const lights = new Map([...cabinets].map(([id,cabinet]) => {
    const matches: Mesh<BufferGeometry, MeshStandardMaterial>[] = []
    cabinet.traverse(part => {
      if (part instanceof Mesh && part.material instanceof MeshStandardMaterial && part.name === 'Cabinet status light guide') {
        part.material = part.material.clone()
        matches.push(part as Mesh<BufferGeometry, MeshStandardMaterial>)
      }
    })
    return [id,matches]
  }))
  scene.add(root,outline)
  host.replaceChildren(canvas)
  lighting(scene,renderer)

  const leaders = new Map([...markers].map(([id,marker]) => {
    const leader = document.createElement('span')
    leader.className = 'marker-leader'
    leader.hidden = true
    leader.setAttribute('aria-hidden','true')
    marker.before(leader)
    return [id,leader]
  }))
  let view: View = 'room'
  let focus: Focus = null
  let width = 1, height = 1, span = 1, raf = 0
  let failed = false
  let state: ReturnType<typeof evaluate> | undefined
  let transition: { at:number; eye:Vector3; center:Vector3; span:number; zoom:number } | undefined
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  const projected = new Vector3(), tmp = new Vector3()
  const viewRight = new Vector3(), viewUp = new Vector3()
  const observer = new ResizeObserver(resize)
  observer.observe(host)

  function requestDraw() {
    if (!failed && !raf) raf = requestAnimationFrame(draw)
  }

  function frameSpan(next: Frame) {
    return Math.max(next.width,next.height * width / height)
  }

  function projection(fittedSpan = span) {
    Object.assign(camera, {
      left: -fittedSpan/2, right: fittedSpan/2,
      top: fittedSpan*height/(2*width), bottom: -fittedSpan*height/(2*width),
    })
    camera.updateProjectionMatrix()
  }

  function overheadOverviewSpan() {
    camera.updateMatrixWorld()
    viewRight.setFromMatrixColumn(camera.matrixWorld,0)
    viewUp.setFromMatrixColumn(camera.matrixWorld,1)
    let horizontal = 0, vertical = 0
    for (const point of overheadRoutePoints) {
      tmp.copy(point).sub(controls.target)
      horizontal = Math.max(horizontal, Math.abs(tmp.dot(viewRight)))
      vertical = Math.max(vertical, Math.abs(tmp.dot(viewUp)))
    }
    // Reserve room for the leader lines and badges at either end of the ladder.
    const usableWidth = Math.max(width*.65,width-64)
    const usableHeight = Math.max(height*.65,height-116)
    return Math.max(span,2*horizontal*width/usableWidth,2*vertical*width/usableHeight)
  }

  function resize() {
    width = Math.max(1,host.clientWidth)
    height = Math.max(1,host.clientHeight)
    renderer.setPixelRatio(Math.min(devicePixelRatio,1.7,Math.sqrt(1_900_000/(width*height))))
    renderer.setSize(width,height,false)
    span = frameSpan(frame(view,focus))
    projection()
    requestDraw()
  }

  function placeMarkers() {
    const occupied: { x:number; y:number; w:number; h:number }[] = []
    for (const [id,marker] of markers) {
      const leader = leaders.get(id)!
      const relevant = focus ? id === focus || (view === 'dc' && (id === 'ups' || id === 'battery'))
        : view === 'room' ? !isLoad(id) : view === 'dc' ? id === 'ups' || id === 'battery' : isLoad(id)
      if (transition || !relevant || (view === 'room' && camera.position.z <= front)) {
        marker.hidden = leader.hidden = true
        continue
      }
      if (view === 'dc' && (id === 'ups' || id === 'battery')) projected.fromArray(id === 'ups' ? terminals.upsBottom : terminals.batteryBottom)
      else if (view === 'ac' && isEquipment(id)) {
        const cabinet = equipment[id]
        projected.set(cabinet.x,cabinet.h+.08,front-cabinet.d/2)
      } else {
        projected.fromArray(marks[id])
        if (view === 'ac' && isLoad(id) && camera.position.x <= rightWall) projected.x = rightWall-.015
      }
      projected.project(camera)
      const x = (projected.x+1)*width/2
      const y = (1-projected.y)*height/2
      if (x < 7 || x > width-7 || y < 7 || y > height-7) {
        marker.hidden = leader.hidden = true
        continue
      }
      marker.hidden = false
      const w = marker.offsetWidth, h = marker.offsetHeight
      const choices = view === 'ac'
        ? [
            [-w*.68,-22],[-w*.68,22],[0,-50],[0,53],
            [-w-11,0],[w*.68+11,-22],[w*.68+11,22],
            [-w-33,-33],[-w-33,34],[-w-24,69],[-w-24,-67],
            [w+21,-42],[w+21,42],[-w*2-40,-40],[-w*2-40,40],
          ]
        : [[0,-20],[0,21],[0,-53],[0,52],[-w*.70,-34],[w*.70,-34]]
      const pos = choices.map(([dx,dy]) => ({
        x: Math.max(w/2+5,Math.min(width-w/2-5,x+dx)),
        y: Math.max(41+h/2,Math.min(height-h/2-35,y+dy)),
      })).find(p => occupied.every(box => Math.abs(box.x-p.x) >= (box.w+w)/2+5 || Math.abs(box.y-p.y) >= (box.h+h)/2+4))
      if (!pos) {
        marker.hidden = leader.hidden = true
        continue
      }
      marker.style.left = pos.x+'px'
      marker.style.top = pos.y+'px'
      const edgeX = Math.min(pos.x+w/2,Math.max(pos.x-w/2,x))
      const edgeY = Math.min(pos.y+h/2,Math.max(pos.y-h/2,y))
      const dx = edgeX-x, dy = edgeY-y
      leader.hidden = Math.hypot(dx,dy) < 1
      leader.style.left = x+'px'
      leader.style.top = y+'px'
      leader.style.width = Math.hypot(dx,dy)+'px'
      leader.style.transform = `rotate(${Math.atan2(dy,dx)}rad)`
      occupied.push({...pos,w,h})
    }
  }

  function draw(now: number) {
    raf = 0
    let frameProgress = 1
    if (transition) {
      const to = frame(view,focus)
      const t = Math.min(1,(now-transition.at)/410)
      const k = 1-(1-t)**3
      frameProgress = k
      camera.position.copy(transition.eye).lerp(tmp.fromArray(to.eye),k)
      controls.target.copy(transition.center).lerp(tmp.fromArray(to.center),k)
      span = transition.span+(frameSpan(to)-transition.span)*k
      camera.zoom = transition.zoom+(1-transition.zoom)*k
      controls.update()
      if (t === 1) cancelTransition()
      else requestDraw()
    }
    const fit = view === 'ac' && focus === null ? overheadOverviewSpan() : span
    projection(span+(fit-span)*frameProgress)
    renderer.render(scene,camera)
    placeMarkers()
  }

  function setFrame(next: View, target: Focus, animate = true) {
    view = next
    focus = target
    const nextFrame = frame(view,focus)
    if (animate && !motion.matches) {
      host.dataset.camera = 'moving'
      transition = { at:performance.now(),eye:camera.position.clone(),center:controls.target.clone(),span,zoom:camera.zoom }
    } else {
      cancelTransition()
      camera.position.fromArray(nextFrame.eye)
      controls.target.fromArray(nextFrame.center)
      camera.zoom = 1
      span = frameSpan(nextFrame)
      projection()
      controls.update()
    }
    const trench = view === 'dc'
    if (upper.visible === trench) {
      upper.visible = !trench
      for (const material of dcMaterials.values()) {
        material.clippingPlanes = trench ? [dcCut] : null
        material.clipShadows = true
        material.needsUpdate = true
      }
      for (const [id,cabinet] of cabinets) cabinet.visible = !trench || id === 'battery' || id === 'ups'
      for (const rail of trenchRails) {
        rail.material.opacity = trench ? .23 : 1
        rail.material.transparent = trench
        rail.material.depthWrite = !trench
        rail.castShadow = !trench
        rail.material.needsUpdate = true
      }
      for (const route of routeIds) cables.get(route)!.visible = !trench || route === 'battery'
      for (const part of root.getObjectByName('Field_routes_and_wall_terminations')!.children) {
        if (part.name === 'Wrapped circuit identification sleeve') part.visible = !trench || part.position.y < .05
      }
      renderer.shadowMap.needsUpdate = true
    }
    outline.visible = isEquipment(focus) && view !== 'dc'
    if (isEquipment(focus)) {
      const cabinet = equipment[focus]
      outline.position.set(cabinet.x,0,front-cabinet.d/2)
      outline.scale.set(cabinet.w+.14,1,cabinet.d+.14)
    }
    refreshCables()
  }

  function refreshCables() {
    if (!state) return
    for (const route of routeIds) {
      const cable = cables.get(route)!
      const signal = routeSignal(route,state)
      const owners: readonly Mark[] = routeOwners[route]
      const current = (!focus || owners.includes(focus)) && (view !== 'dc' || trenchCables.has(route))
      const vivid = current && signal !== 'off'
      wireColor.set(colors[signal])
      signalTint.copy(wireColor).multiplyScalar(focus ? .36 : .25)
      cable.material.color.copy(jacket).lerp(signalTint,vivid ? .93 : .08)
    }
    const led = state.edges.inverter
    for (const part of lights.get('ups') ?? []) {
      const material = part.material
      indicator.set(colors[led])
      material.color.copy(indicator)
      material.emissive.copy(indicator)
      material.emissiveIntensity = led === 'off' ? 0 : .35
    }
    requestDraw()
  }

  function cancelTransition() {
    transition = undefined
    host.dataset.camera = 'settled'
  }

  function zoom(factor: number) {
    cancelTransition()
    camera.zoom = Math.max(controls.minZoom,Math.min(controls.maxZoom,camera.zoom*factor))
    camera.updateProjectionMatrix()
    requestDraw()
  }

  controls.addEventListener('change',requestDraw)
  controls.addEventListener('start',cancelTransition)
  canvas.addEventListener('keydown',event => {
    const angles: Record<string, [number,number]> = { ArrowLeft:[-.13,0],ArrowRight:[.13,0],ArrowUp:[0,-.075],ArrowDown:[0,.075] }
    const delta = angles[event.key]
    if (!delta) return
    event.preventDefault()
    cancelTransition()
    tmp.copy(camera.position).sub(controls.target)
    const [yaw,pitch] = delta
    const phi = Math.atan2(Math.hypot(tmp.x,tmp.z),tmp.y)
    if (yaw) tmp.applyAxisAngle(up,yaw)
    else tmp.setFromSphericalCoords(tmp.length(),Math.min(controls.maxPolarAngle,Math.max(controls.minPolarAngle,phi+pitch)),Math.atan2(tmp.x,tmp.z))
    camera.position.copy(controls.target).add(tmp)
    controls.update()
    requestDraw()
  })
  canvas.addEventListener('webglcontextlost',event => {
    event.preventDefault()
    failed = true
    cancelAnimationFrame(raf)
    raf = 0
    for (const marker of markers.values()) marker.hidden = true
    for (const leader of leaders.values()) leader.hidden = true
    onStatus('unavailable')
  })
  canvas.addEventListener('webglcontextrestored',() => {
    failed = false
    renderer.shadowMap.needsUpdate = true
    onStatus('ready')
    requestDraw()
  })

  resize()
  setFrame('room',null,false)
  renderer.shadowMap.needsUpdate = true
  onStatus('ready')
  return { setFrame, zoom, setState(next: ReturnType<typeof evaluate>) { state = next; refreshCables() } }
}

import {
  ACESFilmicToneMapping, BoxGeometry, Color, CylinderGeometry, DataTexture, DirectionalLight, Group,
  HemisphereLight, LatheGeometry, Line, LineBasicMaterial, LineDashedMaterial, LinearFilter, LinearMipmapLinearFilter,
  Mesh, MeshStandardMaterial, OrthographicCamera, PCFShadowMap, PlaneGeometry,
  PMREMGenerator, RepeatWrapping, Scene, SRGBColorSpace, Vector2, Vector3, WebGLRenderer, BufferGeometry,
} from 'three'
import type { Object3D } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { radius, rollerAt, tread, travel } from './rolling.ts'
import type { Direction, Pattern } from './rolling.ts'
import d from './dimensions.json' with { type: 'json' }

export type View = 'installed' | 'grate' | 'body' | 'outlet' | 'wheel'
export type ModelState = { view: View; pattern: Pattern; direction: Direction; step: number; position: number }
type Point = [number, number, number]
type Frame = { eye: Point; target: Point; width: number; height: number }

const frames: Record<Exclude<View,'wheel'>, Frame> = {
  installed: { eye: [1.45,.96,1.43], target: [.04,-.047,0], width: 1.76, height: 1.00 },
  grate: { eye: [-.55,.87,.56], target: [-.27,-.01,.039], width: .73, height: .51 },
  body: { eye: [1.06,1.16,1.02], target: [.035,-.068,0], width: 1.43, height: .95 },
  outlet: { eye: [1.47,.09,.66], target: [.48,-.115,.015], width: .65, height: .46 },
}

function texture(base: Point, amplitude: number) {
  const size = 128
  const bytes = new Uint8Array(size * size * 4)
  let seed = 9601
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      seed = (Math.imul(seed,1664525)+1013904223) >>> 0
      const grain = amplitude*(seed / 4294967296-.5)
      const broad = 2.1*(Math.sin(x/19)+Math.sin((x+2*y)/27))
      bytes.set(base.map(value => value+grain+broad).concat(255),4*(y*size+x))
    }
  }
  const tex = new DataTexture(bytes,size,size)
  tex.colorSpace = SRGBColorSpace
  tex.wrapS = tex.wrapT = RepeatWrapping
  tex.repeat.set(4, 2)
  tex.generateMipmaps = true
  tex.magFilter = LinearFilter
  tex.minFilter = LinearMipmapLinearFilter
  tex.needsUpdate = true
  return tex
}

function tracedLine(points: Point[], color: string, dashed = false) {
  const material = dashed
    ? new LineDashedMaterial({ color, toneMapped: false, dashSize: .014, gapSize: .008 })
    : new LineBasicMaterial({ color, toneMapped: false })
  const geometry = new BufferGeometry().setFromPoints(points.map(point => new Vector3(...point)))
  const line = new Line(geometry,material)
  line.computeLineDistances()
  return line
}

function member(parent: Group, size: Point, at: Point, material: MeshStandardMaterial) {
  const item = new Mesh(new BoxGeometry(...size),material)
  item.position.set(...at)
  item.castShadow = item.receiveShadow = true
  parent.add(item)
  return item
}

export async function createScene(host: HTMLElement, assets: Record<Pattern,string>, initial: ModelState) {
  const loader = new GLTFLoader()
  const [transverse,longitudinal] = await Promise.all([
    loader.loadAsync(assets.transverse),loader.loadAsync(assets.longitudinal),
  ])
  const byPattern = { transverse: transverse.scene, longitudinal: longitudinal.scene }
  function node(parent: Object3D, name: string) {
    const object = parent.getObjectByName(name)
    if (!object) throw new Error(`模型中缺少 ${name}`)
    return object
  }
  const grates = {
    transverse: ['GRATE_01','GRATE_02'].map(name => node(byPattern.transverse,name)),
    longitudinal: ['GRATE_01','GRATE_02'].map(name => node(byPattern.longitudinal,name)),
  }
  const renderer = new WebGLRenderer({ antialias: true })
  renderer.setPixelRatio(Math.min(devicePixelRatio,2))
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.toneMappingExposure = .96
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFShadowMap
  const canvas = renderer.domElement
  canvas.tabIndex = 0
  canvas.setAttribute('aria-label','截水沟三维模型，可拖动或用方向键旋转')
  host.append(canvas)
  const scene = new Scene()
  const camera = new OrthographicCamera(-1,1,1,-1,.01,15)
  const orbit = new OrbitControls(camera,canvas)
  orbit.enableDamping = true
  orbit.enableZoom = orbit.enablePan = false
  orbit.minPolarAngle = .07
  orbit.maxPolarAngle = .68*Math.PI

  const room = new RoomEnvironment()
  const generator = new PMREMGenerator(renderer)
  scene.environment = generator.fromScene(room,.026).texture
  scene.environmentIntensity = .64
  generator.dispose()
  room.dispose()
  scene.add(new HemisphereLight('#f1f3ee','#9e8b75',1.24))
  const key = new DirectionalLight('#fff3dd',2.35)
  key.position.set(-1.3,2.3,1.0)
  key.castShadow = true
  key.shadow.mapSize.set(2048,2048)
  Object.assign(key.shadow.camera,{ left: -1.2, right: 1.2, top: 1.2, bottom: -1.2, near: .1, far: 5 })
  key.shadow.normalBias = .0016
  key.shadow.bias = -.00008
  key.shadow.radius = 3
  const lift = new DirectionalLight('#d9eaf7',.88)
  lift.position.set(.4,1.0,-1.6)
  scene.add(key,lift)
  for (const model of Object.values(byPattern)) {
    model.traverse(item => {
      if (item instanceof Mesh) item.castShadow = item.receiveShadow = true
    })
    scene.add(model)
  }

  const support = new Group()
  scene.add(support)
  const cement = new MeshStandardMaterial({ map: texture([130,127,113],31), roughness: .93 })
  const outside = new MeshStandardMaterial({ map: texture([155,150,129],44), roughness: .96 })
  const fill = new MeshStandardMaterial({ map: texture([114,103,88],49), roughness: .99 })
  const base = new MeshStandardMaterial({ color:'#5c6159', roughness: .96 })
  const { edge,maximum } = d.pavement
  const shoulders = [-1,1].map(side => {
    const group = new Group()
    const width = maximum-edge
    const z = side*(edge+width/2)
    member(group,[1.19,.094,width],[.025,-.047,z],side === 1 ? cement : outside)
    member(group,[1.19,.216,width],[.025,-.202,z],fill)
    // Saw-cut joints open at the top instead of adding two coplanar faces.
    for (const x of [-.271,.284]) {
      const line = tracedLine([[x,.00032,side*(edge+.004)],[x,.00032,side*(maximum-.001)]],'#454944')
      group.add(line)
    }
    support.add(group)
    return group
  })
  const bedding = new Group()
  member(bedding,[1.17,.084,.266],[-.001,-.268,0],cement)
  support.add(bedding)
  const ground = new Mesh(new PlaneGeometry(24,24).rotateX(-Math.PI/2),base)
  ground.position.y = -.310
  ground.receiveShadow = true
  scene.add(ground)

  const wheelPivot = new Group()
  const wheel = new Group()
  const half = tread/2
  const rollProfile = [
    [0,-half],[radius-.0017,-half],[radius-.0005,-half+.0005],[radius,-half+.0012],
    [radius,half-.0012],[radius-.0005,half-.0005],[radius-.0017,half],[0,half],
  ].map(([r,y]) => new Vector2(r,y))
  const roller = new Mesh(new LatheGeometry(rollProfile,64),new MeshStandardMaterial({
    color: '#a36c37', roughness: .57, metalness: .04,
  }))
  roller.rotation.x = Math.PI/2
  roller.castShadow = roller.receiveShadow = true
  const hubMaterial = new MeshStandardMaterial({ color: '#778480',roughness: .37,metalness: .69 })
  const bearingMaterial = new MeshStandardMaterial({ color: '#282d29',roughness: .58,metalness: .14 })
  for (const side of [-1,1]) {
    for (const [r,width,offset,mat] of [[.023,.002,.001,hubMaterial],[.013,.002,.0025,bearingMaterial],[.0075,.004,.0047,hubMaterial]] as const) {
      const part = new Mesh(new CylinderGeometry(r,r,width,42),mat)
      part.rotation.x = Math.PI/2
      part.position.z = side*(tread/2+offset)
      part.castShadow = true
      wheel.add(part)
    }
  }
  wheel.add(roller)
  wheelPivot.add(wheel)
  let path = tracedLine([[0,0,0],[0,0,0]],'#f0a174',true)
  scene.add(wheelPivot,path)

  let state = initial
  let frame: Frame = frames.installed
  let zoom = 1
  let pending = false
  function draw() {
    if (pending) return
    pending = true
    requestAnimationFrame(() => {
      pending = false
      if (orbit.update()) draw()
      renderer.render(scene,camera)
    })
  }

  function resize() {
    const { clientWidth: w, clientHeight: h } = host
    if (!w || !h) return
    const aspect = w/h
    const size = Math.max(frame.height,frame.width/aspect)
    camera.left = -size*aspect/2
    camera.right = -camera.left
    camera.top = size/2
    camera.bottom = -camera.top
    camera.zoom = zoom
    camera.updateProjectionMatrix()
    renderer.setSize(w,h,false)
    draw()
  }

  function frameWheel(): Frame {
    return state.direction === 'across'
      ? { eye: [.58,.53,.32], target: [-.23,.002,0], width: .60, height: .43 }
      : { eye: [.08,.42,.60], target: [-.245,.014,0], width: .50, height: .35 }
  }

  function reset() {
    frame = state.view === 'wheel' ? frameWheel() : frames[state.view]
    zoom = 1
    orbit.target.set(...frame.target)
    camera.position.set(...frame.eye)
    camera.position.sub(orbit.target).multiplyScalar(2).add(orbit.target)
    orbit.update()
    resize()
  }

  function renderState(next: ModelState) {
    const changeView = next.view !== state.view || (next.view === 'wheel' && next.direction !== state.direction)
    const changePath = next.direction !== state.direction || next.pattern !== state.pattern || next.step !== state.step
      || (next.view === 'wheel' && state.view !== 'wheel')
    state = next
    const { view, pattern, direction, step, position } = state
    byPattern.transverse.visible = pattern === 'transverse'
    byPattern.longitudinal.visible = pattern === 'longitudinal'
    for (const covers of Object.values(grates)) {
      covers[0].position.y = view === 'body' ? .155 : 0
      covers[0].position.z = view === 'body' ? -.113 : 0
      covers[1].visible = view !== 'body'
    }
    support.visible = view === 'installed' || view === 'wheel'
    for (const shoulder of shoulders) shoulder.position.y = step
    wheelPivot.visible = path.visible = view === 'wheel'
    const rollerPosition = rollerAt(pattern,direction,step,position)
    wheelPivot.position.set(rollerPosition.x,rollerPosition.y,rollerPosition.z)
    wheelPivot.rotation.y = direction === 'across' ? -Math.PI/2 : 0
    wheel.rotation.z = -(rollerPosition.s-travel[direction][0])/radius
    if (changePath) {
      scene.remove(path)
      path.geometry.dispose()
      path.material.dispose()
      const [start,end] = travel[direction]
      const x = rollerPosition.x
      const y = .002
      path = tracedLine(direction === 'across'
        ? [[x,y+step,start],[x,y+step,-edge],[x,y,-d.channel.width/2],[x,y,d.channel.width/2],[x,y+step,edge],[x,y+step,end]]
        : [[start,y,rollerPosition.z],[end,y,rollerPosition.z]],'#f2a173',true)
      path.visible = view === 'wheel'
      scene.add(path)
    }
    scene.background = new Color(view === 'outlet' || view === 'body' ? '#777970' : '#797d73')
    if (changeView) reset()
    else draw()
  }

  canvas.addEventListener('keydown',event => {
    const horizontal = event.key === 'ArrowLeft' ? -.11 : event.key === 'ArrowRight' ? .11 : 0
    const vertical = event.key === 'ArrowUp' ? -.09 : event.key === 'ArrowDown' ? .09 : 0
    if (!horizontal && !vertical) return
    event.preventDefault()
    const radius = camera.position.distanceTo(orbit.target)
    const phi = orbit.getPolarAngle()+vertical
    const theta = orbit.getAzimuthalAngle()+horizontal
    camera.position.copy(orbit.target).add(new Vector3().setFromSphericalCoords(radius,phi,theta))
    orbit.update()
    draw()
  })
  orbit.addEventListener('change',draw)
  new ResizeObserver(resize).observe(host)
  renderState(initial)
  reset()
  return {
    renderState,
    reset,
    zoom(factor: number) {
      zoom = Math.min(2.6,Math.max(.7,zoom*factor))
      resize()
    },
  }
}

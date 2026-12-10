import {
  ACESFilmicToneMapping, BufferGeometry, BoxGeometry, DataTexture, DirectionalLight,
  DoubleSide, Float32BufferAttribute, Group, HemisphereLight, Line, LineBasicMaterial,
  LineDashedMaterial, LinearFilter, LinearMipmapLinearFilter, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, OrthographicCamera, PCFShadowMap, PlaneGeometry, PMREMGenerator,
  RepeatWrapping, RingGeometry, Scene, SRGBColorSpace, Vector3, WebGLRenderer,
} from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { gate, layouts, panel, sweepOutline } from './clearance.ts'
import type { inspectSwing, Layout } from './clearance.ts'
import { readGateFootprint } from './gate-footprint.ts'

type Check = ReturnType<typeof inspectSwing>
type Point = readonly [number,number,number]
type Frame = { eye: Point; target: Point; width: number; height: number }
const cornerX = gate.postCenters+panel.pitch+.035
const frames = {
  overview: { eye: [6.1,4.8,7.9], target: [.52,.79,.99], width: 7.62, height: 4.56 },
  plan: { eye: [.53,12,.611], target: [.53,0,.61], width: 3.93, height: 3.26 },
  hinge: { eye: [-1.12,1.77,2.83], target: [gate.hingeX,1.62,.031], width: .43, height: .42 },
  latch: { eye: [2.34,1.56,3.42], target: [1.006,.995,0], width: .67, height: .74 },
  corner: { eye: [cornerX-1.65,2.31,2.20], target: [cornerX-.018,1.43,.035], width: .98, height: 1.06 },
  foot: { eye: [cornerX-1.12,.86,4.20], target: [cornerX-.016,.15,panel.pitch], width: .62, height: .48 },
} satisfies Record<string,Frame>
export type View = keyof typeof frames

const satin = (color: string, roughness=.69, metalness=.04) => new MeshStandardMaterial({color,roughness,metalness})

function box(parent: Group, name: string, center: Point, size: Point, material: MeshStandardMaterial, bevel = 0) {
  const geometry = bevel ? new RoundedBoxGeometry(...size,2,bevel) : new BoxGeometry(...size)
  const mesh = new Mesh(geometry,material)
  mesh.name = name
  mesh.position.set(...center)
  mesh.castShadow = true
  mesh.receiveShadow = true
  parent.add(mesh)
  return mesh
}

function concrete() {
  const size = 128
  const bytes = new Uint8Array(size*size*4)
  let seed = 813
  for(let y=0;y<size;y++) {
    for(let x=0;x<size;x++) {
      seed = (Math.imul(seed,1664525)+1013904223)>>>0
      const aggregate = seed/4294967296-.5
      const patch = Math.sin(x*2*Math.PI/size)*Math.sin(y*4*Math.PI/size)
      const tone = 1+.027*patch+.10*aggregate
      const i = 4*(y*size+x)
      bytes.set([184*tone,181*tone,166*tone,255],i)
    }
  }
  const texture = new DataTexture(bytes,size,size)
  texture.colorSpace = SRGBColorSpace
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.repeat.set(6,4)
  texture.generateMipmaps = true
  texture.minFilter = LinearMipmapLinearFilter
  texture.magFilter = LinearFilter
  texture.needsUpdate = true
  return new MeshStandardMaterial({map:texture,roughness:.95})
}

function floor() {
  const ground = new Group()
  const outside = satin('#424b42',.95)
  const slab = concrete()
  const joint = satin('#74786d',.90)
  const foot = satin('#b1afa0',.96)
  box(ground,'Undyed ground', [.52,-.112,.95],[17,.09,14],outside)
  box(ground,'Broom-finished equipment apron',[.44,-.040,.95],[6.90,.078,3.87],slab)
  for(const x of [-1.76,2.30]) {
    box(ground,'Saw-cut slab joint',[x,-.0008,.95],[.007,.001,3.865],joint)
  }
  box(ground,'Transverse slab joint',[.44,-.0007,1.90],[6.89,.001,.007],joint)
  for(const x of [-2.555,0,gate.postCenters,cornerX]) {
    box(ground,'Patch at post fixing',[x,-.001,0],[.232,.004,.232],foot)
  }
  box(ground,'Patch at return post',[cornerX,-.001,panel.pitch],[.232,.004,.232],foot)
  return ground
}

function toolCase() {
  const result = new Group()
  const body = satin('#b09456',.64,.08)
  const trim = satin('#524a35',.76)
  const buckle = satin('#8e9486',.47,.64)
  box(result,'Moulded case body',[0,.220,0],[.419,.422,.331],body,.016)
  box(result,'Overlapping lid',[0,.431,0],[.429,.039,.339],body,.009)
  box(result,'Recessed case gasket',[0,.411,0],[.423,.006,.333],trim,.003)
  box(result,'Lid handle recess',[0,.452,0],[.168,.007,.076],trim)
  box(result,'Folding handle',[0,.458,-.010],[.134,.017,.027],body)
  for(const x of [-.155,.155]) {
    box(result,'Draw latch',[x,.406,.169],[.046,.072,.010],buckle)
    box(result,'Lid catch',[x,.439,.169],[.040,.024,.012],trim)
    for(const z of [-.114,.114]) {
      box(result,'Moulded stacking foot',[x,.016,z],[.062,.032,.061],trim)
    }
  }
  for(const x of [-.187,-.103,.103,.187]) {
    box(result,'Raised protective rib',[x,.232,.168],[.017,.284,.007],body)
  }
  return result
}

function planRect(width: number, depth: number, color: string) {
  const geometry = new PlaneGeometry(width,depth)
  geometry.rotateX(-Math.PI/2)
  return new Mesh(geometry,new MeshBasicMaterial({color,transparent:true,opacity:.48,depthWrite:false}))
}

function line(points: Point[], color: string, dash?: number) {
  const geometry = new BufferGeometry().setFromPoints(points.map(point=>new Vector3(...point)))
  const material = dash ? new LineDashedMaterial({color,dashSize:dash,gapSize:dash*.75,depthWrite:false})
    : new LineBasicMaterial({color,depthWrite:false})
  const item = new Line(geometry,material)
  item.computeLineDistances()
  return item
}

function replaceLine(item: Line, points: Point[]) {
  item.geometry.dispose()
  item.geometry = new BufferGeometry().setFromPoints(points.map(point=>new Vector3(...point)))
  item.computeLineDistances()
}

export async function createScene(
  host: HTMLElement,
  onStatus: (status:'ready'|'unavailable') => void,
  assets: Record<'straight'|'corner'|'gate',string>,
) {
  const loader = new GLTFLoader()
  const [straight,corner,gateAsset] = await Promise.all([
    loader.loadAsync(assets.straight),loader.loadAsync(assets.corner),loader.loadAsync(assets.gate),
  ]).then(items=>items.map(item=>item.scene))
  const footprint = readGateFootprint(gateAsset)
  const [pivotX,pivotZ] = footprint.pivot
  const tipReach = Math.max(...footprint.hull.map(([x])=>x))
  const hinge = gateAsset.getObjectByName('GATE_HINGE_PIVOT')
  if (!hinge) throw Error('Model is missing its gate hinge pivot')
  straight.getObjectByName('POST_END')?.removeFromParent()
  corner.getObjectByName('POST_ARM_X')?.removeFromParent()
  straight.position.x = -panel.pitch-.035
  corner.position.x = cornerX

  const canvasLabel = '围栏与检修门三维模型，方向键可旋转'
  const renderer = new WebGLRenderer({alpha:true,antialias:true})
  renderer.setPixelRatio(Math.min(devicePixelRatio,2))
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.01
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFShadowMap
  const canvas = renderer.domElement
  canvas.tabIndex = 0
  canvas.setAttribute('aria-label',canvasLabel)
  host.append(canvas)

  const stage = new Scene()
  const camera = new OrthographicCamera(-1,1,1,-1,.025,45)
  const orbit = new OrbitControls(camera,canvas)
  orbit.enablePan = false
  orbit.enableZoom = false
  orbit.minPolarAngle = .001
  orbit.maxPolarAngle = Math.PI*.495
  const room = new RoomEnvironment()
  const pmrem = new PMREMGenerator(renderer)
  stage.environment = pmrem.fromScene(room,.03).texture
  stage.environmentIntensity = .82
  room.dispose()
  pmrem.dispose()

  const sun = new DirectionalLight('#fff3df',2.28)
  sun.position.set(-3.8,8.6,5.4)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048,2048)
  sun.shadow.camera.left = sun.shadow.camera.bottom = -5.8
  sun.shadow.camera.right = sun.shadow.camera.top = 5.8
  sun.shadow.camera.far = 18
  sun.shadow.normalBias = .0035
  sun.shadow.bias = -.00011
  const fill = new DirectionalLight('#e4ede8',.80)
  fill.position.set(3.4,3.1,-4.9)
  stage.add(sun,fill,new HemisphereLight('#eff4eb','#565c50',1.02))

  for(const asset of [straight,corner,gateAsset]) {
    asset.traverse(item=>{
      if(item instanceof Mesh) {
        item.castShadow = true
        item.receiveShadow = true
      }
    })
  }
  stage.add(straight,corner,gateAsset,floor())

  const obstacles = new Group()
  const equipment = toolCase()
  const aisleRect = layouts.near.passage
  const aisle = planRect(aisleRect.width,aisleRect.depth,'#477d67')
  const a = aisleRect.width/2, b = aisleRect.depth/2
  const lane = line([[-a,.005,-b],[a,.005,-b],[a,.005,b],[-a,.005,b],[-a,.005,-b]], '#2e6656',.092)
  obstacles.add(equipment,aisle,lane)
  stage.add(obstacles)
  const sweep = new Mesh(new BufferGeometry(),new MeshBasicMaterial({
    color:'#b95e36',transparent:true,opacity:.47,depthWrite:false,side:DoubleSide,
  }))
  const sweptEdge = line([], '#9d4829')
  const targetEdge = line([], '#6d361d',.038)
  const measurement = line([], '#293d34')
  const hingeDot = new Mesh(new RingGeometry(.021,.033,24),new MeshBasicMaterial({color:'#faf3db',side:DoubleSide}))
  hingeDot.rotation.x = -Math.PI/2
  hingeDot.position.set(pivotX,.008,pivotZ)
  sweep.renderOrder = 1
  sweptEdge.renderOrder = 2
  targetEdge.renderOrder = 2
  measurement.renderOrder = 3
  let view: View = 'overview'
  let pending = false
  let lost = false
  let check: Check | undefined
  const projected = new Vector3()
  const reading = host.parentElement!.querySelector<HTMLElement>('#plan-gap')!
  stage.add(sweep,sweptEdge,targetEdge,measurement,hingeDot)

  function queueDraw() {
    if(pending || lost) return
    pending = true
    requestAnimationFrame(()=>{
      pending = false
      if(lost) return
      renderer.render(stage,camera)
      if(view==='plan' && check && check.clearance > .01) {
        projected.set(footprint.latchLimit-check.clearance/2,.011,-.38).project(camera)
        reading.style.left = `${(projected.x+1)*50}%`
        reading.style.top = `${(1-projected.y)*50}%`
        reading.textContent = `${Math.floor(check.clearance*1000+1e-8)} mm`
        reading.hidden = Math.abs(projected.x) > .71 || Math.abs(projected.y) > .69
      } else {
        reading.hidden = true
      }
    })
  }

  function fit() {
    const width = host.clientWidth, height = host.clientHeight
    if(!width || !height) return
    const frame = frames[view]
    const ratio = width/height
    const span = Math.max(frame.height,frame.width/ratio)/2
    camera.left = -span*ratio
    camera.right = span*ratio
    camera.top = span
    camera.bottom = -span
    camera.updateProjectionMatrix()
    queueDraw()
  }

  function setLayerVisibility() {
    const checking = view==='overview' || view==='plan'
    obstacles.visible = checking
    sweep.visible = sweptEdge.visible = checking && Boolean(check?.goal)
    hingeDot.visible = view==='plan'
    targetEdge.visible = view==='plan' && Boolean(check?.goal)
    measurement.visible = view==='plan' && Boolean(check?.clearance)
    const opening = view==='latch' ? 0 : view==='hinge' ? 42 : (check?.stoppedAt ?? 0)
    hinge!.rotation.y = -opening*Math.PI/180
  }

  function setView(next: View) {
    view = next
    const {target,eye} = frames[next]
    camera.position.set(...eye)
    orbit.target.set(...target)
    orbit.enableRotate = view!=='plan'
    camera.zoom = 1
    setLayerVisibility()
    orbit.update()
    fit()
  }

  function setCheck(layout: Layout, state: Check) {
    check = state
    const locations = layouts[layout]
    equipment.position.set(locations.equipment.x,0,locations.equipment.z)
    aisle.position.set(locations.passage.x,.0025,locations.passage.z)
    lane.position.set(locations.passage.x,0,locations.passage.z)
    aisle.material.color.set(state.aisle === null ? '#477d67' : '#b39362')
    const outline = sweepOutline(footprint,state.goal)
    const center = [pivotX,.004,pivotZ]
    const positions = [ ...center, ...outline.flatMap(([x,z])=>[x,.004,z]) ]
    const faces = outline.slice(1).flatMap((_,i)=>[0,i+1,i+2])
    sweep.geometry.dispose()
    sweep.geometry = new BufferGeometry()
    sweep.geometry.setAttribute('position',new Float32BufferAttribute(positions,3))
    sweep.geometry.setIndex(faces)
    sweep.material.color.set(state.contact === null && state.aisle === null ? '#cfad61' : '#bd5f40')
    const outlineMaterial = sweptEdge.material as LineBasicMaterial
    outlineMaterial.color.copy(sweep.material.color).multiplyScalar(.75)
    replaceLine(sweptEdge,outline.map(([x,z]):Point=>[x,.006,z]))
    const direction = state.goal*Math.PI/180
    replaceLine(targetEdge,[[pivotX,.008,pivotZ],[
      pivotX+tipReach*Math.cos(direction),.008,pivotZ+tipReach*Math.sin(direction),
    ]])
    const end = footprint.latchLimit
    const start = end-state.clearance
    replaceLine(measurement,[[start,.008,-.267],[start,.008,-.332],[start,.008,-.30],
      [end,.008,-.30],[end,.008,-.332],[end,.008,-.267]])
    setLayerVisibility()
    queueDraw()
  }

  const resize = new ResizeObserver(()=>{
    renderer.setSize(host.clientWidth,host.clientHeight,false)
    fit()
  })
  resize.observe(host)
  orbit.addEventListener('change',queueDraw)
  canvas.addEventListener('keydown',event=>{
    const {key} = event
    if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(key) || view==='plan') return
    event.preventDefault()
    const arm = camera.position.clone().sub(orbit.target)
    if(key==='ArrowLeft' || key==='ArrowRight') {
      arm.applyAxisAngle(camera.up,key==='ArrowLeft'?.14:-.14)
    } else {
      const axis = new Vector3().crossVectors(arm,camera.up).normalize()
      arm.applyAxisAngle(axis,key==='ArrowUp'?.096:-.096)
    }
    camera.position.copy(orbit.target).add(arm)
    orbit.update()
    queueDraw()
  })
  canvas.addEventListener('webglcontextlost',event=>{
    event.preventDefault()
    lost = true
    onStatus('unavailable')
  })
  canvas.addEventListener('webglcontextrestored',()=>{
    lost = false
    onStatus('ready')
    queueDraw()
  })
  setView('overview')
  return {
    footprint,
    setView,
    setCheck,
    zoom(factor: number) {
      camera.zoom = Math.max(.66,Math.min(3.6,camera.zoom*factor))
      camera.updateProjectionMatrix()
      queueDraw()
    },
  }
}

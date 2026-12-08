import {
  ACESFilmicToneMapping, AmbientLight, Box3, BoxGeometry, DirectionalLight, EdgesGeometry, Group,
  HemisphereLight, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial, MeshStandardMaterial, OrthographicCamera,
  PCFShadowMap, PMREMGenerator, Raycaster, Scene, Vector2, Vector3, WebGLRenderer, type Object3D,
} from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { fiberGeometry } from './optics.ts'
import {
  cabinetIds, cabinets, links, linkState, portPoint, rackZ, sectionIds, sections,
  stateColors, trayWidth, unknownLink,
  type Cabinet, type End, type LinkId, type Point, type Section,
} from './data.ts'

export type View = 'iso' | 'plan'
export type MarkId = Cabinet | Section | End
export type Target = MarkId | LinkId
export type RenderState = { section: Section|null; selected: LinkId|null; filter: Cabinet|null; missing: boolean; end: End|null }
export type Graphics = 'ready' | 'recovering' | 'unavailable'
export const modelUrl = new URL('./room.glb',import.meta.url).href
const workColor = '#ffc092'
const overview = new Vector3(0,1.52,-.14)
const markerPositions: Record<Cabinet|Section,Point> = {
  R01:[cabinets.R01.x,1.48,rackZ+.64], R02:[cabinets.R02.x,1.48,rackZ+.64],
  N01:[cabinets.N01.x,1.48,rackZ+.64], N02:[cabinets.N02.x,1.48,rackZ+.64],
  'T-01':[(sections['T-01'].from+sections['T-01'].to)/2,sections['T-01'].y+.17,sections['T-01'].z+.16],
  'T-02':[(sections['T-02'].from+sections['T-02'].to)/2,sections['T-02'].y+.12,sections['T-02'].z-.09],
}

export async function createScene(stage: HTMLElement, markers: Map<MarkId,HTMLButtonElement>,
  select:(target:Target)=>void, setStatus:(status:Graphics)=>void) {
  const renderer = new WebGLRenderer({antialias:true,powerPreference:'high-performance'})
  const canvas = renderer.domElement
  const room = new Scene()
  let sample: Object3D
  const namedGroups = new Map<string,Target>()
  try {
    const gltf = await new GLTFLoader().loadAsync(modelUrl)
    const root = gltf.scene.getObjectByName('Uplink_Maintenance_Sample')
    if (!root) throw Error('GLB 缺少样板机房')
    sample = root
    room.add(gltf.scene)
    for (const id of cabinetIds) {
      namedGroups.set('Cabinet_'+id,id)
      namedGroups.set('Switch_'+cabinets[id].name,id)
    }
    for (const id of sectionIds) namedGroups.set('Tray_'+id,id)
    for (const link of links) {
      namedGroups.set(link.id,link.id)
      for (const end of ['source','target'] as const)
        if (!sample.getObjectByName(`Connector_${link.id}_${end}`))
          throw Error('GLB 缺少上联接头 '+link.id+' '+end)
    }
    for (const name of namedGroups.keys())
      if (!sample.getObjectByName(name)) throw Error('GLB 缺少部件 '+name)
    const environment = new RoomEnvironment()
    const generator = new PMREMGenerator(renderer)
    try { room.environment = generator.fromScene(environment,.034).texture }
    finally { environment.dispose(); generator.dispose() }
  } catch (error) {
    room.environment?.dispose()
    renderer.dispose()
    throw error
  }

  canvas.setAttribute('aria-hidden','true')
  stage.prepend(canvas)
  renderer.setClearColor('#18212c')
  renderer.setPixelRatio(Math.min(devicePixelRatio,2))
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.04
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFShadowMap
  renderer.shadowMap.autoUpdate = false
  renderer.shadowMap.needsUpdate = true
  room.environmentIntensity = .8
  const light = new DirectionalLight('#fff0db',2.66)
  light.position.set(-4,9,7)
  light.castShadow = true
  Object.assign(light.shadow.camera,{left:-6.5,right:6.5,top:6.5,bottom:-6.5,far:24})
  light.shadow.mapSize.set(2048,2048)
  light.shadow.normalBias = .012
  light.shadow.bias = -.00031
  light.shadow.radius = 3
  const rim = new DirectionalLight('#bddef3',1.92)
  rim.position.set(6,7,-4)
  room.add(light,rim,new HemisphereLight('#e2edf4','#78664e',.91),new AmbientLight('#e0e4d9',.23))
  sample.traverse(node => {
    if (node instanceof Mesh) {
      node.castShadow = node.parent?.name!=='Raised_floor'
      node.receiveShadow = true
    }
  })

  const lineSurface = (color:string) => new MeshBasicMaterial({color,toneMapped:false})
  const subduedJacket = new MeshStandardMaterial({color:'#435962',metalness:.1,roughness:.61})
  const traces = links.map(link => {
    const jacket = sample.getObjectByName(link.id)?.getObjectByName('OM4_jacket_'+link.id)
    if (!(jacket instanceof Mesh)) throw Error('GLB 缺少光纤护套 '+link.id)
    const trace = new Mesh(fiberGeometry(link,.0087),lineSurface(stateColors.survives))
    trace.name = link.id
    room.add(trace)
    return {link,jacket,trace,finish:jacket.material}
  })
  const bands = sectionIds.map(id => {
    const {from,to,y,z} = sections[id]
    const band = new Group()
    band.name = id
    const m = lineSurface('#b76b4e')
    for (const sign of [-1,1]) {
      const stripe = new Mesh(new BoxGeometry(to-from,.010,.021),m)
      stripe.position.set((to+from)/2,y+.056,z+sign*(trayWidth/2+.005))
      band.add(stripe)
      for (const x of [from,to]) {
        const boundary = new Mesh(new BoxGeometry(.028,.104,.031),lineSurface(workColor))
        boundary.position.set(x,y+.013,z+sign*(trayWidth/2+.009))
        band.add(boundary)
      }
    }
    room.add(band)
    return {id,band}
  })
  const portFrames = ['source','target'].map(() => {
    const geometry = new BoxGeometry(.025,.019,.005)
    const frame = new LineSegments(new EdgesGeometry(geometry),new LineBasicMaterial({color:'#ffe7a6',toneMapped:false}))
    geometry.dispose()
    room.add(frame)
    return frame
  })
  const camera = new OrthographicCamera(-1,1,1,-1,.015,100)
  const controls = new OrbitControls(camera,canvas)
  controls.enablePan = false
  controls.enableZoom = false
  controls.minAzimuthAngle = -.48
  controls.maxAzimuthAngle = .70
  controls.rotateSpeed = .55
  const ray = new Raycaster()
  const ndc = new Vector2()
  const point = new Vector3()
  const bounds = new Box3()
  const corners: Vector3[] = []
  for (const part of sample.children) {
    bounds.setFromObject(part)
    if (bounds.isEmpty()) continue
    for (const x of [bounds.min.x,bounds.max.x]) for (const y of [bounds.min.y,bounds.max.y]) for (const z of [bounds.min.z,bounds.max.z])
      corners.push(new Vector3(x,y,z))
  }
  let state:RenderState = {section:'T-01',selected:null,filter:null,missing:false,end:null}
  let view:View = 'iso', width = 1, height = 1, zoom = 1, ready = true, frame = 0
  let pointer:{id:number; x:number; y:number}|null = null

  function currentLink() { return links.find(link => link.id === state.selected) }
  function endpointTarget() {
    const link = currentLink()
    return link && state.end ? new Vector3(...portPoint(link[state.end])) : null
  }

  function fit() {
    const ratio = width/height
    let field = 0
    if (state.end) field = Math.max(.087,.106/ratio)
    else {
      const rotation = camera.quaternion.clone().invert()
      for (const corner of corners) {
        point.copy(corner).sub(overview).applyQuaternion(rotation)
        field = Math.max(field,Math.abs(point.x)/ratio,Math.abs(point.y))
      }
      field *= width<520 ? 1.08 : 1.115
    }
    camera.left = -field*ratio
    camera.right = field*ratio
    camera.top = field
    camera.bottom = -field
    camera.zoom = zoom
    camera.updateProjectionMatrix()
  }

  function placeMarkers() {
    const link = currentLink()
    const box = stage.getBoundingClientRect()
    const covered = [...stage.querySelectorAll('.stage-caption,.legend:not([hidden])')].map(el=>el.getBoundingClientRect())
    const present:{x:number;y:number;half:number}[] = []
    const priority = [...(link ? ['source','target'] as const : []),...(state.section ? [state.section] : []),
      ...cabinetIds,...sectionIds]
    for (const id of new Set([...priority,...markers.keys()])) {
      const label = markers.get(id)!
      const endpoint = id==='source' || id==='target'
      const cabinet = cabinetIds.includes(id as Cabinet)
      const show = state.end ? endpoint&&state.end===id
        : endpoint ? !!link : cabinet ? !link
          : !link || state.section===id
      label.hidden = true
      if (!show) continue
      if (endpoint && link) {
        point.fromArray(portPoint(link[id]))
        point.z += state.end ? .014 : .105
        if (!state.end) point.y += .016
      } else {
        point.fromArray(markerPositions[id as Cabinet|Section])
        if (view==='plan'&&cabinet) point.z = rackZ+.34
      }
      point.project(camera)
      const x = (point.x*.5+.5)*width, y = (.5-point.y*.5)*height
      const half = endpoint ? (state.end ? 52 : 34) : 23
      if (x<half+2 || x>width-half-2 || y<0 || y>height) continue
      const positions = endpoint ? state.end ? [64,-64,82,-82,48] : [33,-35,50,-53,0] : [0,-28,28,-46,46,63]
      const d = positions.find(offset => {
        const cy = y+offset
        return cy>=17 && cy<=height-17 &&
          !present.some(placed=>Math.abs(placed.x-x)<placed.half+half+4&&Math.abs(placed.y-cy)<30) &&
          !covered.some(item=>x+half>item.left-box.left&&x-half<item.right-box.left &&
            cy+14>item.top-box.top&&cy-14<item.bottom-box.top)
      })
      if (d===undefined) continue
      label.style.left = x+'px'
      label.style.top = y+d+'px'
      label.style.setProperty('--stem',Math.max(0,Math.abs(d)-10)+'px')
      label.dataset.stem = d>0?'above':'below'
      label.hidden = false
      present.push({x,y:y+d,half})
    }
  }

  function invalidate() {
    if (!ready || frame) return
    frame = requestAnimationFrame(() => {
      frame = 0
      if (!ready) return
      camera.updateMatrixWorld()
      placeMarkers()
      renderer.render(room,camera)
    })
  }

  function centerCamera() {
    const detail = endpointTarget()
    const target = detail ?? overview.clone()
    if (!detail && zoom>1) {
      const link = currentLink()
      if (link) {
        const data = sections[link.section]
        target.lerp(new Vector3((cabinets[link.source.cabinet].x+cabinets[link.target.cabinet].x)/2, data.y-.35,data.z+.60),Math.min(.86,(zoom-1)*.63))
      } else if (state.section) {
        const data = sections[state.section]
        target.lerp(new Vector3((data.from+data.to)/2,data.y,data.z),Math.min(.86,(zoom-1)*.73))
      }
    }
    camera.position.add(target.clone().sub(controls.target))
    controls.target.copy(target)
    controls.update()
    fit()
    invalidate()
  }

  function setView(next: View) {
    view = next
    zoom = 1
    const detail = endpointTarget()
    controls.enableRotate = !detail && view==='iso'
    const detailOffset = state.end==='source' ? -.98 : .98
    const detailAzimuth = detail ? Math.atan2(detailOffset,2.9) : 0
    controls.minAzimuthAngle = controls.enableRotate ? -.48 : detailAzimuth
    controls.maxAzimuthAngle = controls.enableRotate ? .70 : detailAzimuth
    controls.minPolarAngle = detail ? .6 : view==='iso' ? .52 : 0
    controls.maxPolarAngle = detail ? Math.PI/2 : view==='iso' ? 1.29 : .001
    if (detail) {
      controls.target.copy(detail)
      camera.position.copy(detail).add(new Vector3(detailOffset,.42,2.9))
    } else {
      controls.target.copy(overview)
      camera.position.set(...(view==='iso' ? [5.3,10.9,22] as Point : [0,23,-.139] as Point))
    }
    controls.update()
    fit()
    invalidate()
  }

  function update(next: RenderState,requestedView: View) {
    const changed = next.end!==state.end || next.selected!==state.selected ||
      next.section!==state.section || next.filter!==state.filter || requestedView!==view
    state = {...next}
    const link = currentLink()
    for (const item of traces) {
      const missing = state.missing && item.link.id===unknownLink
      const matches = link ? item.link.id===link.id
        : !state.filter || item.link.source.cabinet===state.filter || item.link.target.cabinet===state.filter
      item.jacket.visible = !missing
      item.jacket.material = matches ? item.finish : subduedJacket
      item.trace.visible = !missing && !state.end && matches
      const status = linkState(item.link,state.section,state.missing)
      item.trace.material.color.set(stateColors[status])
    }
    for (const item of bands) item.band.visible = item.id===state.section&&!state.end
    for (const [i,end] of (['source','target'] as const).entries()) {
      const frame = portFrames[i]
      frame.visible = !!link && (!state.end || state.end===end)
      if (link) {
        frame.position.set(...portPoint(link[end]))
        frame.position.z += .043
      }
    }
    if (changed) setView(requestedView)
    else invalidate()
  }

  const pickTargets = () => [...sample.children,...traces.filter(item=>item.trace.visible).map(item=>item.trace),...bands.filter(item=>item.band.visible).map(item=>item.band)]
  canvas.addEventListener('pointerdown',event => {
    if (event.isPrimary && event.button===0) pointer = {id:event.pointerId,x:event.clientX,y:event.clientY}
  })
  canvas.addEventListener('pointermove',event => {
    if (pointer?.id===event.pointerId&&Math.hypot(pointer.x-event.clientX,pointer.y-event.clientY)>6) pointer = null
  })
  canvas.addEventListener('pointercancel',() => { pointer = null })
  canvas.addEventListener('pointerup',event => {
    if (pointer?.id!==event.pointerId || !ready) return
    pointer = null
    const rect = canvas.getBoundingClientRect()
    ndc.set((event.clientX-rect.left)/width*2-1,1-(event.clientY-rect.top)/height*2)
    ray.setFromCamera(ndc,camera)
    const hit = ray.intersectObjects(pickTargets(),true).find(item=>item.object.visible && item.object.parent?.visible!==false)
    for (let node:Object3D|null = hit?.object??null; node; node=node.parent) {
      const target = namedGroups.get(node.name) ?? (sectionIds.includes(node.name as Section) ? node.name as Section : undefined)
      if (!target) continue
      if (sectionIds.includes(target as Section) && hit) {
        const range = sections[target as Section]
        // The rigid ladder extends past the service window.
        if (hit.point.x<range.from-.018 || hit.point.x>range.to+.018) break
      }
      select(target)
      break
    }
  })
  controls.addEventListener('change',()=>{fit();invalidate()})
  const resize = () => {
    width = Math.max(stage.clientWidth,1)
    height = Math.max(stage.clientHeight,1)
    renderer.setSize(width,height)
    fit()
    invalidate()
  }
  new ResizeObserver(resize).observe(stage)
  canvas.addEventListener('webglcontextlost',event => {
    event.preventDefault()
    ready = false
    for (const label of markers.values()) label.hidden = true
    setStatus('recovering')
  })
  canvas.addEventListener('webglcontextrestored',() => {
    ready = true
    renderer.shadowMap.enabled = true
    renderer.shadowMap.needsUpdate = true
    setStatus('ready')
    resize()
  })
  setView('iso')
  resize()
  setStatus('ready')
  return {
    update,
    reset:()=>setView(view),
    zoom:(scale:number) => {
      zoom = Math.min(state.end ? 2.25 : 2.8,Math.max(1,zoom*scale))
      centerCamera()
    },
  }
}

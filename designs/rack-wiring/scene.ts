import {
  ACESFilmicToneMapping, Box3, CanvasTexture, Color, DirectionalLight, Group, HemisphereLight, Mesh,
  MeshBasicMaterial, OrthographicCamera, PlaneGeometry, PMREMGenerator, RectAreaLight, Scene, Vector3, WebGLRenderer,
} from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { cableSupports, createCable } from './cable-geometry'
import { createPowerAssembly } from './power-geometry'
import { links, rackContext, type Family } from './wiring'

type View = 'rack' | 'ports' | 'power'

function frameOf(bounds: Box3) {
  const center = bounds.getCenter(new Vector3())
  const corners: Vector3[] = []
  for (const x of [bounds.min.x, bounds.max.x]) {
    for (const y of [bounds.min.y, bounds.max.y]) {
      for (const z of [bounds.min.z, bounds.max.z]) corners.push(new Vector3(x, y, z).sub(center))
    }
  }
  return { center, corners }
}

function reflection(renderer: WebGLRenderer) {
  const room = new Scene()
  room.background = new Color(.16, .18, .19)
  const panels = [
    { xyz: [-2.7, 1.7, 3.5], size: [2.4, 4.2], color: [1.48, 1.68, 1.83] },
    { xyz: [2.3, .5, -3.3], size: [2.3, 4.7], color: [.83, .92, 1.08] },
    { xyz: [.2, 4.1, -.4], size: [3.0, 2.4], color: [.79, .91, 1.08] },
  ] as const
  for (const { xyz, size, color } of panels) {
    const panel = new Mesh(new PlaneGeometry(...size), new MeshBasicMaterial({
      color: new Color(...color), toneMapped: false,
    }))
    panel.position.set(xyz[0], xyz[1], xyz[2])
    panel.lookAt(0, 0, 0)
    room.add(panel)
  }
  const generator = new PMREMGenerator(renderer)
  const map = generator.fromScene(room, .024)
  generator.dispose()
  for (const panel of room.children) {
    if (panel instanceof Mesh) {
      panel.geometry.dispose()
      panel.material.dispose()
    }
  }
  return map
}

function pavement() {
  const pad = document.createElement('canvas')
  pad.width = pad.height = 96
  const ctx = pad.getContext('2d')!
  const falloff = ctx.createRadialGradient(48, 48, 12, 48, 48, 48)
  falloff.addColorStop(0, '#080b0bed')
  falloff.addColorStop(.55, '#080b0b88')
  falloff.addColorStop(1, '#080b0b00')
  ctx.fillStyle = falloff
  ctx.fillRect(0, 0, 96, 96)
  const shadow = new Mesh(new PlaneGeometry(1.45, 2.25),
    new MeshBasicMaterial({ map: new CanvasTexture(pad), transparent: true, depthWrite: false }))
  shadow.rotation.x = -Math.PI / 2
  shadow.position.y = -.002
  return shadow
}

function pin(host: HTMLElement, name: string) {
  const tag = document.createElement('span')
  tag.className = 'wiring-pin'
  tag.textContent = name
  tag.setAttribute('aria-hidden', 'true')
  tag.hidden = true
  host.append(tag)
  return tag
}

function segmentDistance(x: number, y: number, first: Vector3, second: Vector3) {
  const dx = second.x - first.x
  const dy = second.y - first.y
  const fraction = Math.max(0, Math.min(1, ((x - first.x) * dx + (y - first.y) * dy) / (dx * dx + dy * dy || 1)))
  return (x - first.x - dx * fraction) ** 2 + (y - first.y - dy * fraction) ** 2
}

export async function createWiringScene(host: HTMLElement, modelUrl: string, onSelect: (id: string) => void) {
  const { scene: cabinet } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(modelUrl)
  const renderer = new WebGLRenderer({ antialias: true, alpha: true })
  const canvas = renderer.domElement
  canvas.setAttribute('role', 'img')
  canvas.setAttribute('aria-label', 'DGX GB300 液冷机柜的三维接线路径')
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.toneMappingExposure = .92
  host.append(canvas)

  const scene = new Scene()
  const cables = links.map(wire => createCable(wire))
  const surrounding = rackContext.map(({ wire, layer }) => createCable(wire, layer))
  const network = new Group()
  network.add(cableSupports(), ...cables.map(cable => cable.group), ...surrounding.map(cable => cable.group))
  scene.add(cabinet, network)
  const networkFrame = frameOf(new Box3().setFromObject(scene))
  const power = createPowerAssembly(cabinet)
  const powerFrame = frameOf(new Box3().setFromObject(cabinet).union(new Box3().setFromObject(power.group)))
  scene.add(power.group)
  let environment = reflection(renderer)
  scene.environment = environment.texture
  scene.environmentIntensity = 1.04
  const key = new DirectionalLight('#fff6e6', 2.5)
  key.position.set(-3.4, 4.4, 4.2)
  const rim = new DirectionalLight('#b8d7fc', 2.6)
  rim.position.set(3.3, 2.7, -2.1)
  RectAreaLightUniformsLib.init()
  const rearLight = new RectAreaLight('#f2f6ff', 0, .9, 2.52)
  rearLight.position.set(-.85, 1.52, -1.37)
  rearLight.lookAt(0, 1.37, 0)
  scene.add(key, rim, rearLight, new HemisphereLight('#edf4fa', '#919690', 1.44), pavement())

  const camera = new OrthographicCamera(-1, 1, 1, -1, .05, 15)
  const orbit = new OrbitControls(camera, canvas)
  orbit.enablePan = false
  orbit.minZoom = .75
  orbit.maxZoom = 2.7
  orbit.minAzimuthAngle = -.95
  orbit.maxAzimuthAngle = .95
  orbit.minPolarAngle = 1
  orbit.maxPolarAngle = 1.65
  orbit.rotateSpeed = .55
  canvas.style.touchAction = 'pan-y pinch-zoom'

  const cabinetPin = pin(host, 'U37 · 可追踪')
  const exitPin = pin(host, '机柜出线 → 柜外')
  const sourcePin = pin(host, '')
  const targetPin = pin(host, '')
  const powerPins = [
    { label: pin(host, '柜外配电盘 · AC'), point: power.pins.facility, offset: -23, id: '' },
    { label: pin(host, 'U39–42 · 上组 AC'), point: power.pins.upper, offset: -49, id: 'ac-upper' },
    { label: pin(host, 'U6–9 · 下组 AC'), point: power.pins.lower, offset: -49, id: 'ac-lower' },
    { label: pin(host, '柜内直流母排'), point: power.pins.busbar, offset: 56, id: 'dc-busbar' },
  ]
  for (const { label, id } of powerPins) label.dataset.powerPin = id || 'facility'
  const tray = new Vector3(-.313, 1.746, .751)
  const exit = new Vector3(.62, 2.50, .90)
  const projected = new Vector3()
  const axisX = new Vector3()
  const axisY = new Vector3()
  const clip = new Vector3()
  const clickPoints = Array.from({ length: 2 }, () => new Vector3())
  let width = 1
  let height = 1
  let activeView: View = 'rack'
  let activeFamily: Family | null = null
  let selected: string | null = null
  let frame = 0

  function project(position: Vector3, out: Vector3) {
    out.copy(position).project(camera)
    out.x = (out.x + 1) * width / 2
    out.y = (1 - out.y) * height / 2
    return out
  }

  function place(tag: HTMLElement, position: Vector3 | undefined, offsetX = 0, minY = 27) {
    if (!position) {
      tag.hidden = true
      return
    }
    const p = project(position, projected)
    tag.hidden = p.x < 6 || p.x > width - 6 || p.y < minY || p.y > height - 8
    if (tag.hidden) return
    const margin = tag.offsetWidth / 2 + 5
    tag.style.left = Math.max(margin, Math.min(width - margin, p.x + offsetX)) + 'px'
    tag.style.top = Math.max(tag.offsetHeight + 5, p.y - 5) + 'px'
  }

  function draw() {
    frame = 0
    const aspect = width / height
    const chosen = cables.find(cable => cable.wire.id === selected)
    let halfHeight = Math.max(.124, .46 / aspect)
    if (chosen?.wire.end) {
      halfHeight = Math.max(halfHeight, (chosen.wire.end[1] - chosen.wire.start[1]) / 2 + .075)
    }
    if (activeView !== 'ports') {
      camera.updateMatrixWorld()
      axisX.setFromMatrixColumn(camera.matrixWorld, 0)
      axisY.setFromMatrixColumn(camera.matrixWorld, 1)
      halfHeight = 0
      const { corners } = activeView === 'power' ? powerFrame : networkFrame
      for (const corner of corners) {
        halfHeight = Math.max(halfHeight, Math.abs(corner.dot(axisY)), Math.abs(corner.dot(axisX)) / aspect)
      }
      halfHeight *= activeView === 'power' ? 1.155 : 1.12
    }
    camera.left = -halfHeight * aspect
    camera.right = halfHeight * aspect
    camera.top = halfHeight
    camera.bottom = -halfHeight
    camera.updateProjectionMatrix()
    renderer.render(scene, camera)

    place(cabinetPin, activeView === 'rack' && !chosen ? tray : undefined, -31)
    place(exitPin, activeView === 'rack' && !chosen && cables.some(cable => cable.group.visible && !cable.wire.end) ? exit : undefined)
    if (chosen) clip.set(...chosen.wire.start)
    place(sourcePin, chosen ? clip : undefined)
    place(targetPin, chosen?.terminal)
    for (const { label, point, offset, id } of powerPins) {
      label.dataset.active = String(Boolean(id && id === selected))
      place(label, activeView === 'power' ? point : undefined, offset, 13)
    }
  }

  function requestDraw() {
    if (!frame) frame = requestAnimationFrame(draw)
  }

  function resetView() {
    const chosen = cables.find(cable => cable.wire.id === selected)?.wire
    const rear = activeView === 'power'
    orbit.minAzimuthAngle = rear ? Math.PI - .60 : -.95
    orbit.maxAzimuthAngle = rear ? Math.PI + .60 : .95
    if (rear) {
      orbit.target.copy(powerFrame.center)
      camera.position.setFromSphericalCoords(6, Math.PI * .489, Math.PI * .956).add(orbit.target)
    } else if (activeView === 'ports') {
      const y = chosen?.end ? (chosen.start[1] + chosen.end[1]) / 2 : chosen?.start[1] ?? 1.764
      orbit.target.set(.026, y, .63)
      camera.position.setFromSphericalCoords(5, Math.PI * .49, Math.PI * .018).add(orbit.target)
    } else {
      orbit.target.copy(networkFrame.center)
      camera.position.setFromSphericalCoords(6, Math.PI * .472, Math.PI * .066).add(orbit.target)
    }
    camera.zoom = 1
    orbit.update()
    requestDraw()
  }

  function resize() {
    width = Math.max(1, host.clientWidth)
    height = Math.max(1, host.clientHeight)
    const ratio = Math.min(Math.max(devicePixelRatio || 1, 1.7), 2.25, Math.sqrt(3_700_000 / (width * height)))
    renderer.setPixelRatio(ratio)
    renderer.setSize(width, height, false)
    requestDraw()
  }

  function updateLinks() {
    const powered = activeView === 'power'
    network.visible = !powered
    power.update(powered, selected)
    rearLight.intensity = powered ? 13.2 : 0
    for (const cable of cables) {
      const active = cable.wire.id === selected
      cable.group.visible = !activeFamily || cable.wire.family === activeFamily
      cable.material.color.set(cable.color).multiplyScalar(selected && !active ? .28 : 1)
      cable.material.emissive.set(cable.color)
      cable.material.emissiveIntensity = active ? .27 : selected ? 0 : .045
    }
    for (const cable of surrounding) {
      cable.group.visible = !activeFamily || cable.wire.family === activeFamily
      cable.material.color.set(cable.color).multiplyScalar(selected ? .16 : .61)
    }
    const wire = links.find(candidate => candidate.id === selected)
    sourcePin.textContent = wire?.source ?? ''
    targetPin.textContent = wire?.end ? wire.target : '出柜 → ' + (wire?.target.split(' · ')[0] === '柜外' ? '带外汇聚' : wire?.target.split(' · ')[0] ?? '')
    requestDraw()
  }

  let press: { x: number, y: number } | null = null
  canvas.addEventListener('pointerdown', event => {
    if (event.isPrimary && event.button === 0) press = { x: event.clientX, y: event.clientY }
  })
  canvas.addEventListener('pointercancel', () => { press = null })
  canvas.addEventListener('pointerup', event => {
    if (!event.isPrimary || !press) return
    const moved = Math.hypot(event.clientX - press.x, event.clientY - press.y)
    press = null
    if (moved > 6) return
    const rect = canvas.getBoundingClientRect()
    const x = event.clientX - rect.left
    const y = event.clientY - rect.top
    let closest = event.pointerType === 'touch' ? 12 ** 2 : 8 ** 2
    let match: string | null = null
    const targets = activeView === 'power' ? power.targets : cables
      .filter(cable => cable.group.visible)
      .map(cable => ({ id: cable.wire.id, samples: cable.samples }))
    for (const cable of targets) {
      const [first, second] = clickPoints
      project(cable.samples[0], first)
      for (let index = 1; index < cable.samples.length; index++) {
        project(cable.samples[index], second)
        const distance = segmentDistance(x, y, first, second)
        if (distance < closest) {
          closest = distance
          match = cable.id
        }
        first.copy(second)
      }
    }
    if (match) onSelect(match)
  })
  canvas.addEventListener('webglcontextrestored', () => {
    environment.dispose()
    environment = reflection(renderer)
    scene.environment = environment.texture
    requestDraw()
  })
  orbit.addEventListener('change', requestDraw)
  new ResizeObserver(resize).observe(host)
  resize()
  updateLinks()
  resetView()

  return {
    select(id: string | null) {
      const previous = selected
      selected = id
      updateLinks()
      if (activeView === 'ports' && previous !== id) resetView()
    },
    filter(family: Family | null) {
      activeFamily = family
      updateLinks()
    },
    view(view: View) {
      activeView = view
      updateLinks()
      resetView()
    },
  }
}

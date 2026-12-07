import { cduWires, routes, type RouteId, type View, type WiringId } from './data'
import type { createLoopScene } from './scene'

type Scene = Awaited<ReturnType<typeof createLoopScene>>

const host = document.querySelector<HTMLElement>('#loop-stage')!
const loading = document.querySelector<HTMLElement>('#load-status')!
const sceneRoute = document.querySelector<HTMLElement>('#scene-route')!
const summary = document.querySelector<HTMLElement>('#route-summary')!
const supply = document.querySelector<HTMLElement>('#supply-path')!
const returning = document.querySelector<HTMLElement>('#return-path')!
const gesture = document.querySelector<HTMLElement>('#scene-gesture')!
const portZoom = document.querySelector<HTMLElement>('#port-zoom')!
const legend = document.querySelectorAll<HTMLElement>('.line-key')
const routeButtons = document.querySelectorAll<HTMLButtonElement>('button[data-route]')
const viewButtons = document.querySelectorAll<HTMLButtonElement>('button[data-view]')
const schematic = document.querySelector<HTMLElement>('#loop-schematic')!
const schematicButtons = schematic.querySelectorAll<HTMLButtonElement>('button')
const inspectorTitle = document.querySelector<HTMLElement>('#inspector-title')!
const fluidPanel = document.querySelector<HTMLElement>('#fluid-panel')!
const wiringPanel = document.querySelector<HTMLElement>('#wiring-panel')!
const wireOptions = document.querySelector<HTMLElement>('#wire-options')!
const wireSource = document.querySelector<HTMLElement>('#wire-source')!
const wireTarget = document.querySelector<HTMLElement>('#wire-target')!
const wireNote = document.querySelector<HTMLElement>('#wire-note')!
const wireReference = document.querySelector<HTMLAnchorElement>('#wire-reference')!
const wireSchematic = document.querySelector<HTMLElement>('#wire-schematic')!
const diagramSource = document.querySelector<HTMLElement>('#diagram-source')!
const diagramTarget = document.querySelector<HTMLElement>('#diagram-target')!

let scene: Scene | undefined
let route: RouteId = 'rack-a'
let view: View = 'system'
let wire: WiringId = 'power-a'

const wireButtons = (Object.keys(cduWires) as WiringId[]).map(id => {
  const button = document.createElement('button')
  button.type = 'button'
  button.dataset.wire = id
  button.textContent = cduWires[id].name
  button.style.setProperty('--wire-color', cduWires[id].color)
  button.setAttribute('aria-controls', 'loop-stage wire-details')
  button.addEventListener('click', () => showWire(id))
  wireOptions.append(button)
  return button
})

function showWire(id: WiringId) {
  wire = id
  updateWireReadout()
  scene?.selectWire(id)
}

function updateWireReadout() {
  const connection = cduWires[wire]
  host.dataset.wire = wire
  sceneRoute.textContent = `CDU · ${connection.name}`
  wireSource.textContent = connection.source
  diagramSource.textContent = connection.source
  wireTarget.textContent = connection.target
  diagramTarget.textContent = connection.target
  wireSchematic.style.setProperty('--wire-color', connection.color)
  wireNote.textContent = connection.note
  const power = wire === 'power-a'
  const page = power ? 32 : 44
  wireReference.hash = `page=${page}`
  wireReference.textContent = `原厂${power ? '电源' : '通信'}接线说明 · PDF 第 ${page} 页`
  for (const button of wireButtons) button.setAttribute('aria-pressed', String(button.dataset.wire === wire))
}

function updateFluidReadout(mode: Exclude<View, 'cdu-wiring'>) {
  const selected = routes[route]
  const rack = route === 'rack-b' ? 'B 柜' : 'A 柜'
  const rackPorts = mode === 'rack-ports'
  const names = {
    system: selected.name,
    unit: 'Vertiv XDU2300',
    ports: 'XDU2300 · 顶部四口',
    'rack-ports': `${rack} · GB300 接管`,
  }
  sceneRoute.textContent = names[mode]
  summary.textContent = rackPorts ? `${rack} · 机柜顶部接管` : selected.subtitle
  supply.textContent = rackPorts ? `供液支管 → ${rack}供液口` : selected.supply
  returning.textContent = rackPorts ? `${rack}回液口 → 回液支管` : selected.return
}

function updateReadout() {
  const wiring = view === 'cdu-wiring'
  const failed = host.dataset.state === 'error'
  for (const key of legend) key.hidden = view !== 'system' && view !== 'ports'
  inspectorTitle.textContent = wiring ? '接线核对' : '回路追踪'
  fluidPanel.hidden = wiring
  wiringPanel.hidden = !wiring
  portZoom.hidden = !scene || (view !== 'rack-ports' && !wiring)
  schematic.hidden = !failed || wiring
  wireSchematic.hidden = !failed || !wiring
  if (failed) loading.textContent = wiring
    ? '三维模型暂时无法加载，可在接线面板选择要核对的连接。'
    : '三维模型暂时无法加载，点选下图可追踪回路。'
  if (view === 'cdu-wiring') updateWireReadout()
  else {
    delete host.dataset.wire
    updateFluidReadout(view)
  }
}

function showRoute(id: RouteId) {
  if (view === 'rack-ports' && id === 'facility') showView('system')
  route = id
  host.dataset.route = id
  for (const button of routeButtons) button.setAttribute('aria-pressed', String(button.dataset.route === id))
  for (const button of schematicButtons) button.setAttribute('aria-pressed', String(button.dataset.fallbackRoute === id))
  updateReadout()
  scene?.select(id)
}

function showView(id: View) {
  if (id === 'rack-ports' && route === 'facility') showRoute('rack-a')
  view = id
  host.dataset.view = id
  updateReadout()
  for (const button of viewButtons) button.setAttribute('aria-pressed', String(button.dataset.view === id))
  const gestureHints: Partial<Record<View, string>> = {
    system: '拖动旋转 · 点选设备或管路',
    'cdu-wiring': '拖动旋转 · 点选线缆',
  }
  gesture.textContent = gestureHints[id] ?? '拖动旋转 · 缩放查看'
  if (id === 'cdu-wiring') scene?.selectWire(wire)
  scene?.view(id)
}

for (const button of routeButtons) {
  const id = button.dataset.route as RouteId
  button.textContent = routes[id].name
  button.addEventListener('click', () => {
    if (scene && (view === 'unit' || view === 'ports')) showView('system')
    showRoute(id)
  })
}
for (const button of viewButtons) {
  const id = button.dataset.view as View
  button.addEventListener('click', () => showView(id))
}
for (const button of schematicButtons) {
  button.addEventListener('click', () => showRoute(button.dataset.fallbackRoute as RouteId))
}
for (const button of portZoom.querySelectorAll<HTMLButtonElement>('button')) {
  const direction = button.dataset.zoom as 'in' | 'out'
  button.addEventListener('click', () => scene?.zoom(direction))
}
document.querySelector('#locate-route')!.addEventListener('click', () => {
  if (scene && (view === 'unit' || view === 'ports')) showView('system')
})
showRoute(route)

async function start() {
  try {
    const { createLoopScene } = await import('./scene')
    const cdu = new URL('./cdu.glb', import.meta.url).href
    const rack = new URL('../liquid-rack/rack.glb', import.meta.url).href
    scene = await createLoopScene(host, cdu, rack, showRoute, showWire)
    scene.select(route)
    if (view === 'cdu-wiring') scene.selectWire(wire)
    scene.view(view)
    for (const button of viewButtons) button.disabled = false
    gesture.hidden = false
    loading.remove()
    host.dataset.state = 'ready'
  } catch {
    scene = undefined
    host.dataset.state = 'error'
  } finally {
    updateReadout()
    host.setAttribute('aria-busy', 'false')
  }
}

void start()

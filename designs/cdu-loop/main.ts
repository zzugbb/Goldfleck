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
const mobileEnds = document.querySelector<HTMLElement>('#mobile-endpoints')!
const firstLabel = document.querySelector<HTMLElement>('#mobile-first-label')!
const secondLabel = document.querySelector<HTMLElement>('#mobile-second-label')!
const firstEnd = document.querySelector<HTMLElement>('#mobile-first-end')!
const secondEnd = document.querySelector<HTMLElement>('#mobile-second-end')!

let scene: Scene | undefined
let route: RouteId = 'rack-a'
let view: View = 'system'
let wire: WiringId = 'power-a'
type AssetState = 'idle' | 'loading' | 'ready' | 'error'
const rackAssets: Record<'overview' | 'detail', AssetState> = { overview: 'idle', detail: 'idle' }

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

function updateMobileEnds(wiring: boolean, first: string, second: string) {
  mobileEnds.dataset.kind = wiring ? 'wiring' : 'fluid'
  firstLabel.textContent = wiring ? 'CDU 端' : '供液'
  secondLabel.textContent = wiring ? '柜外对端' : '回液'
  firstEnd.textContent = first
  secondEnd.textContent = second
}

function updateWireReadout() {
  const connection = cduWires[wire]
  host.dataset.wire = wire
  sceneRoute.textContent = `CDU · ${connection.name}`
  wireSource.textContent = connection.source
  diagramSource.textContent = connection.source
  wireTarget.textContent = connection.target
  diagramTarget.textContent = connection.target
  updateMobileEnds(true, connection.source, connection.target)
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
  const facility = route === 'facility'
  const names = {
    system: selected.name,
    unit: 'Vertiv XDU2300',
    ports: facility ? 'XDU2300 · FWS 一次侧' : `${rack} · TCS 共用接口`,
    'rack-ports': `${rack} · GB300 接管`,
  }
  sceneRoute.textContent = names[mode]
  let title: string = selected.subtitle
  let outward: string = selected.supply
  let inward: string = selected.return
  if (mode === 'rack-ports') {
    title = `${rack} · 机柜顶部接管`
    outward = `供液支管 → ${rack}供液口`
    inward = `${rack}回液口 → 回液支管`
  } else if (mode === 'ports') {
    title = facility ? 'FWS · 设施水侧的两个接口' : 'TCS · A、B 柜共用这对接口'
    outward = facility ? '设施供水 → CDU 供水入口' : 'CDU 供液出口 → A、B 柜供液主管'
    inward = facility ? 'CDU 回水出口 → 设施回水' : 'A、B 柜回液主管 → CDU 回液入口'
  }
  summary.textContent = title
  supply.textContent = outward
  returning.textContent = inward
  updateMobileEnds(false, outward, inward)
}

function updateStage() {
  const wiring = view === 'cdu-wiring'
  const overviewReady = rackAssets.overview === 'ready'
  const detailReady = rackAssets.detail === 'ready'
  const hasRack = overviewReady || detailReady
  const needsRack = view === 'system' || view === 'rack-ports'
  const diagram = !scene || (needsRack && !hasRack)
  host.dataset.presentation = diagram ? 'schematic' : 'model'
  schematic.hidden = !diagram || wiring
  wireSchematic.hidden = !diagram || !wiring
  portZoom.hidden = diagram || (view !== 'ports' && view !== 'rack-ports' && !wiring)
  gesture.hidden = diagram

  let message = ''
  if (host.dataset.state === 'error') {
    message = wiring
      ? '三维模型暂时无法加载，可在接线面板选择要核对的连接。'
      : '三维模型暂时无法加载，点选下图可追踪回路。'
  } else if (!scene) {
    message = wiring ? '正在载入 CDU 模型，可先核对接线两端。' : '正在载入设备模型，可先点选回路。'
  } else if (view === 'system' && !hasRack) {
    message = rackAssets.overview === 'error'
      ? '整柜概览暂时无法加载，点选下图可追踪回路。'
      : '正在载入整柜概览，可先点选回路。'
  } else if (view === 'rack-ports' && !detailReady) {
    if (rackAssets.detail === 'error') {
      message = overviewReady ? '接管细节暂时无法加载，当前显示概览模型。' : '机柜模型暂时无法显示，可先核对供回端点。'
    } else {
      message = overviewReady ? '当前显示概览模型，接管细节载入中…' : '正在载入机柜接管，可先核对供回端点。'
    }
  }
  if (loading.textContent !== message) loading.textContent = message
  loading.hidden = !message
}

function onRackState(part: 'overview' | 'detail', state: AssetState) {
  rackAssets[part] = state
  host.dataset[part === 'overview' ? 'overviewState' : 'detailState'] = state
  updateStage()
}

function updateReadout() {
  const wiring = view === 'cdu-wiring'
  for (const key of legend) key.hidden = view !== 'system' && view !== 'ports'
  inspectorTitle.textContent = wiring ? '接线核对' : '回路追踪'
  fluidPanel.hidden = wiring
  wiringPanel.hidden = !wiring
  mobileEnds.hidden = view === 'unit'
  updateStage()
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
    if (view === 'unit') showView('system')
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
  if (view === 'unit') showView('system')
})
showRoute(route)

async function start() {
  try {
    const { createLoopScene } = await import('./scene')
    const assets = {
      cduUrl: new URL('./cdu.glb', import.meta.url).href,
      overviewRackUrl: new URL('./rack-overview.glb', import.meta.url).href,
      detailRackUrl: new URL('../liquid-rack/rack.glb', import.meta.url).href,
    }
    scene = await createLoopScene(host, assets, showRoute, showWire, onRackState)
    host.dataset.state = 'ready'
    scene.select(route)
    if (view === 'cdu-wiring') scene.selectWire(wire)
    scene.view(view)
  } catch {
    scene = undefined
    host.dataset.state = 'error'
    if (view !== 'system' && view !== 'cdu-wiring') showView('system')
    for (const button of viewButtons) button.disabled = button.dataset.view !== 'system' && button.dataset.view !== 'cdu-wiring'
  } finally {
    updateReadout()
    host.setAttribute('aria-busy', 'false')
  }
}

void start()

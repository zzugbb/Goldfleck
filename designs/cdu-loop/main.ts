import { routes, type RouteId, type View } from './data'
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

let scene: Scene | undefined
let route: RouteId = 'rack-a'
let view: View = 'system'

function updateReadout() {
  const selected = routes[route]
  const rack = route === 'rack-b' ? 'B 柜' : 'A 柜'
  const rackPorts = view === 'rack-ports'
  const names = {
    system: selected.name,
    unit: 'Vertiv XDU2300',
    ports: 'XDU2300 · 顶部四口',
    'rack-ports': `${rack} · GB300 接管`,
  }
  sceneRoute.textContent = names[view]
  for (const key of legend) key.hidden = view === 'unit' || rackPorts
  summary.textContent = rackPorts ? `${rack} · 机柜顶部接管` : selected.subtitle
  supply.textContent = rackPorts ? `供液支管 → ${rack}供液口` : selected.supply
  returning.textContent = rackPorts ? `${rack}回液口 → 回液支管` : selected.return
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
  portZoom.hidden = id !== 'rack-ports'
  updateReadout()
  for (const button of viewButtons) button.setAttribute('aria-pressed', String(button.dataset.view === id))
  gesture.textContent = id === 'system' ? '拖动旋转 · 点选设备或管路' : '拖动旋转 · 缩放查看'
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
    scene = await createLoopScene(host, cdu, rack, showRoute)
    scene.select(route)
    scene.view(view)
    for (const button of viewButtons) button.disabled = false
    gesture.hidden = false
    loading.remove()
    host.dataset.state = 'ready'
  } catch {
    scene = undefined
    host.dataset.state = 'error'
    loading.textContent = '三维模型暂时无法加载，点选下图可追踪回路。'
    schematic.hidden = false
  } finally {
    host.setAttribute('aria-busy', 'false')
  }
}

void start()

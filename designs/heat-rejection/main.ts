import { routes, systems, type RouteId, type Selection, type SystemId, type View } from './data'

const host = document.querySelector<HTMLElement>('#scene')!
const viewport = host.parentElement!
const status = document.querySelector<HTMLElement>('#scene-status')!
const title = document.querySelector<HTMLElement>('#view-title')!
const note = document.querySelector<HTMLElement>('#view-note')!
const destination = document.querySelector<HTMLElement>('#destination')!
const routeNote = document.querySelector<HTMLElement>('#route-note')!
const systemList = document.querySelector<HTMLElement>('#systems')!
const routeList = document.querySelector<HTMLElement>('#routes')!
const overview = document.querySelector<HTMLButtonElement>('#overview')!
const connection = document.querySelector<HTMLButtonElement>('#connection')!
const wiring = document.querySelector<HTMLButtonElement>('#wiring')!
const back = document.querySelector<HTMLButtonElement>('#back-list')!
const mobile = matchMedia('(max-width: 790px)')
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const systemButtons = new Map<SystemId, HTMLButtonElement>()
const routeButtons = new Map<RouteId, HTMLButtonElement>()
let selected: Selection = { system: 'condenser' }
let activeView: View = 'overview'
let scene: ReturnType<typeof import('./scene').mountScene>

function scrollBehavior(): ScrollBehavior {
  return reduced.matches ? 'instant' : 'smooth'
}

function revealModel(event: MouseEvent) {
  if (!mobile.matches || host.dataset.renderState !== 'ready') return
  if (event.detail === 0) title.focus({ preventScroll: true })
  viewport.scrollIntoView({ block: 'start', behavior: scrollBehavior() })
}

for (const [id, system] of Object.entries(systems) as [SystemId, typeof systems[SystemId]][]) {
  const button = document.createElement('button')
  button.className = 'system-row'
  button.type = 'button'
  button.dataset.system = id
  button.setAttribute('aria-controls', 'scene routes')
  button.innerHTML = `<strong class="unit-number">${system.number}</strong>
    <span><b>${system.name}</b><small lang="en">${system.model}</small></span><span class="action" aria-hidden="true">↗</span>`
  button.addEventListener('click', event => {
    select({ system: id })
    revealModel(event)
  })
  systemButtons.set(id, button)
  systemList.append(button)
}

for (const [id, route] of Object.entries(routes) as [RouteId, typeof routes[RouteId]][]) {
  const button = document.createElement('button')
  button.className = 'route-row'
  button.type = 'button'
  button.dataset.route = id
  button.style.setProperty('--route', route.color)
  button.setAttribute('aria-controls', 'scene')
  button.innerHTML = `<i aria-hidden="true"></i><span><b>${route.name}</b><small>${route.from} <span aria-hidden="true">→</span><span class="sr-only">流向</span> ${route.to}</small></span><span class="action" aria-hidden="true">↗</span>`
  button.addEventListener('click', event => {
    select({ system: route.system, route: selected.route === id ? undefined : id })
    revealModel(event)
  })
  routeButtons.set(id, button)
  routeList.append(button)
}

function update() {
  const ready = host.dataset.renderState === 'ready'
  const system = systems[selected.system]
  const route = selected.route ? routes[selected.route] : undefined
  host.setAttribute('aria-busy', String(host.dataset.renderState === 'loading'))
  status.hidden = ready
  status.textContent = host.dataset.renderState === 'failed' ? '三维画面暂不可用，可继续用清单核对管线。' : '正在加载排热区…'
  overview.disabled = connection.disabled = wiring.disabled = !ready
  overview.setAttribute('aria-pressed', String(activeView === 'overview'))
  connection.setAttribute('aria-pressed', String(activeView === 'connection'))
  wiring.setAttribute('aria-pressed', String(activeView === 'wiring'))
  title.textContent = activeView === 'overview' ? '设备总览' : `${system.number} · ${activeView === 'connection' ? '接管近景' : '配线近景'}`
  note.textContent = `${system.room} · ${system.name}${route ? ` · ${route.name}` : ''}`
  destination.textContent = `${system.room} · ${system.endpoint}`
  routeNote.textContent = activeView === 'wiring' ? '设备从电气箱底部进线。电源和控制线分别经保护管穿墙。'
    : route ? `管内介质为${route.medium}。` : '点管线可单独查看走向。'
  back.hidden = !ready
  for (const [id, button] of systemButtons) button.setAttribute('aria-pressed', String(selected.system === id))
  for (const [id, button] of routeButtons) {
    button.hidden = routes[id].system !== selected.system
    button.setAttribute('aria-pressed', String(selected.route === id))
  }
}

function select(next: Selection) {
  selected = next
  scene?.select(next)
  if (activeView === 'wiring' && next.route) showView('connection')
  update()
}

function focusedRow() {
  return selected.route ? routeButtons.get(selected.route) : systemButtons.get(selected.system)
}

function showView(next: typeof activeView) {
  activeView = next
  if (next === 'wiring' && selected.route) {
    selected = { system: selected.system }
    scene?.select(selected)
  }
  scene?.frame(next)
  update()
}

overview.addEventListener('click', () => showView('overview'))
connection.addEventListener('click', () => showView('connection'))
wiring.addEventListener('click', () => showView('wiring'))
back.addEventListener('click', () => {
  const row = focusedRow()
  row?.focus({ preventScroll: true })
  row?.scrollIntoView({ block: 'center', behavior: scrollBehavior() })
})

new MutationObserver(update).observe(host, { attributes: true, attributeFilter: ['data-render-state'] })
update()
void import('./scene').then(({ mountScene }) => {
  scene = mountScene(host, select, () => focusedRow()?.focus())
  scene?.select(selected)
}).catch(() => { host.dataset.renderState = 'failed' })

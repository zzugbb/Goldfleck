import { circuits, type Circuit } from './model'
import type { Focus, Pick } from './assembly'
import type { ViewState } from './scene'

const host = document.querySelector<HTMLElement>('#scene')!
const viewport = document.querySelector<HTMLElement>('#viewport')!
const title = document.querySelector<HTMLElement>('#view-title')!
const inspection = document.querySelector<HTMLElement>('#inspection-title')!
const placeholder = document.querySelector<HTMLElement>('#scene-status')!
const viewNote = document.querySelector<HTMLElement>('#view-note')!
const reset = document.querySelector<HTMLButtonElement>('#reset')!
const back = document.querySelector<HTMLButtonElement>('#back-list')!
const flow = document.querySelector<HTMLElement>('#flow-ends')!
const circuitButtons = [...document.querySelectorAll<HTMLButtonElement>('[data-circuit]')]
const viewButtons = [...document.querySelectorAll<HTMLButtonElement>('[data-view]')]
const stateButtons = [...document.querySelectorAll<HTMLButtonElement>('[data-separated]')]
const partButtons = [...document.querySelectorAll<HTMLButtonElement>('[data-part]')]
const ends = {
  node: flow.querySelector<HTMLButtonElement>('[data-end="node"]')!,
  manifold: flow.querySelector<HTMLButtonElement>('[data-end="manifold"]')!,
}
const plugPart = document.querySelector<HTMLElement>('#plug-part')!
const socketPart = document.querySelector<HTMLElement>('#socket-part')!
document.querySelector<HTMLAnchorElement>('a.download')!.href = new URL('./uqd04.glb', import.meta.url).href
const mobile = matchMedia('(max-width: 790px)')
const motion = matchMedia('(prefers-reduced-motion: reduce)')
let current: ViewState = { circuit: 'supply', view: 'overview', separated: false }
let scene: ReturnType<typeof import('./scene').mountScene>

function render() {
  const { circuit, view, separated, focus } = current
  const info = circuits[circuit]
  const ready = host.dataset.renderState === 'ready'
  const failed = host.dataset.renderState === 'failed'
  host.setAttribute('aria-busy', String(!ready && !failed))
  placeholder.hidden = ready
  placeholder.textContent = failed ? '三维预览暂不可用，可继续查看接管台账或下载模型。' : '正在加载三维模型…'
  reset.disabled = !ready
  document.documentElement.dataset.circuit = circuit
  title.textContent = view === 'overview' ? '柜后接管总览' : separated ? '快接近景 · 分离' : '快接近景 · 插合'
  for (const button of circuitButtons) button.setAttribute('aria-pressed', String(button.dataset.circuit === circuit))
  for (const button of viewButtons) button.setAttribute('aria-pressed', String(button.dataset.view === view))
  for (const button of stateButtons) button.setAttribute('aria-pressed', String(view === 'detail' && (button.dataset.separated === 'true') === separated))
  for (const button of partButtons) button.setAttribute('aria-pressed', String(button.dataset.part === focus))
  const start = circuit === 'supply' ? ends.manifold : ends.node
  const target = circuit === 'supply' ? ends.node : ends.manifold
  if (flow.firstElementChild !== start) flow.prepend(start)
  for (const [button, label, name] of [[start, '从', info.from], [target, '到', info.to]] as const) {
    button.querySelector('small')!.textContent = label
    button.querySelector('b')!.textContent = name
    button.setAttribute('aria-pressed', String(button.dataset.end === focus))
  }
  plugPart.textContent = info.plug
  socketPart.textContent = info.socket
  let description = circuit === 'supply'
    ? `柜外 CDU → ${info.from} → ${info.to}`
    : `${info.from} → ${info.to} → 柜外 CDU`
  if (view === 'detail') {
    description = separated ? '分离 · 可查看插座口、锁扣和插头配合面' : '插合 · 软管插座与节点端插头沿同一轴线连接'
    if (focus === 'plug') description = '插头 · SAE-6 螺纹固定在节点端'
    if (focus === 'socket') description = '插座 · 倒钩接软管，顶部为拇指锁扣'
  }
  if (view === 'overview' && focus) description = `${focus === 'node' ? '节点端' : '歧管端'} · ${description}`
  viewNote.textContent = description
}

function set(next: ViewState, locate = false) {
  current = next
  scene?.setState(next, locate)
  render()
}

function focusScene(event: MouseEvent) {
  if (!mobile.matches || host.dataset.renderState !== 'ready') return
  if (event.detail === 0) title.focus({ preventScroll: true })
  viewport.scrollIntoView({ block: 'start', behavior: motion.matches ? 'instant' : 'smooth' })
}

function fromModel(selection: Pick) {
  set({ ...current, ...selection, focus: selection.focus })
}

for (const button of circuitButtons) button.addEventListener('click', event => {
  set({ ...current, circuit: button.dataset.circuit as Circuit, focus: undefined })
  focusScene(event)
})
for (const button of viewButtons) button.addEventListener('click', () => {
  const view = button.dataset.view as ViewState['view']
  if (current.view !== view) set({ ...current, view, focus: undefined })
})
for (const button of stateButtons) button.addEventListener('click', event => {
  set({ ...current, view: 'detail', separated: button.dataset.separated === 'true', focus: undefined })
  focusScene(event)
})
for (const [focus, button] of Object.entries(ends)) button.addEventListener('click', event => {
  set({ ...current, view: 'overview', focus: focus as Focus }, true)
  focusScene(event)
})
for (const button of partButtons) button.addEventListener('click', event => {
  set({ ...current, view: 'detail', focus: button.dataset.part as Focus }, true)
  focusScene(event)
})
reset.addEventListener('click', () => scene?.reset())
back.addEventListener('click', () => {
  const active = document.querySelector<HTMLElement>('.inspection [aria-pressed="true"][data-end], .inspection [aria-pressed="true"][data-part]') ?? inspection
  active.focus({ preventScroll: true })
  active.scrollIntoView({ block: 'center', behavior: motion.matches ? 'instant' : 'smooth' })
})
new MutationObserver(render).observe(host, { attributes: true, attributeFilter: ['data-render-state'] })
render()
void import('./scene').then(({ mountScene }) => {
  scene = mountScene(host, fromModel, () => inspection.focus())
  scene?.setState(current)
}).catch(() => { host.dataset.renderState = 'failed' })

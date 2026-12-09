import './style.css'
import { issueIds, issues, type Condition, type Focus, type Issue } from './data.ts'
import type { createScene } from './scene.ts'

document.querySelector<HTMLAnchorElement>('.download')!.href = new URL('./containment.glb', import.meta.url).href

const stage = document.querySelector<HTMLElement>('#scene')!
const viewport = document.querySelector<HTMLElement>('#viewport')!
const legend = document.querySelector<HTMLElement>('#legend')!
const leakLegend = document.querySelector<HTMLElement>('#leak-legend')!
const markerList = document.querySelector<HTMLElement>('#markers')!
const quickFind = document.querySelector<HTMLElement>('#quick-find')!
const list = document.querySelector<HTMLElement>('#inspection-list')!
const count = document.querySelector<HTMLOutputElement>('#count')!
const note = document.querySelector<HTMLElement>('#finding-note')!
const title = document.querySelector<HTMLElement>('#finding-title')!
const reading = document.querySelector<HTMLElement>('#scene-reading')!
const notice = document.querySelector<HTMLElement>('#notice')!
const overview = document.querySelector<HTMLButtonElement>('#overview')!
const reset = document.querySelector<HTMLButtonElement>('#reset')!
const flow = document.querySelector<HTMLInputElement>('#flow')!
const conditionButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-condition][aria-pressed]'))
const zoomButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-zoom]'))
const markers = new Map<Issue, HTMLButtonElement>()
const rows = new Map<Issue, { row: HTMLButtonElement; state: HTMLElement }>()
const shortcuts = new Map<Issue, HTMLButtonElement>()
let focus: Focus = 'overview'
let condition: Condition = 'survey'
let viewer: Awaited<ReturnType<typeof createScene>> | undefined

for (const id of issueIds) {
  const issue = issues[id]
  const row = document.createElement('button')
  row.type = 'button'
  row.className = 'checkpoint'
  const number = document.createElement('span')
  const content = document.createElement('span')
  const label = document.createElement('strong')
  const sub = document.createElement('small')
  const state = document.createElement('span')
  const arrow = document.createElement('span')
  number.className = 'number'
  number.textContent = issue.number
  label.textContent = issue.title
  sub.textContent = issue.position
  state.className = 'status'
  arrow.textContent = '↗'
  arrow.setAttribute('aria-hidden', 'true')
  content.append(label, sub, state)
  row.append(number, content, arrow)
  row.addEventListener('click', event => {
    select(id)
    if (event.detail && viewer && !matchMedia('(min-width: 921px)').matches && viewport.getBoundingClientRect().top < -90) {
      document.querySelector('.toolbar')?.scrollIntoView({ block: 'start' })
    }
  })
  rows.set(id, { row, state })
  list.append(row)

  const quick = document.createElement('button')
  quick.type = 'button'
  quick.textContent = issue.number + ' ' + issue.short
  quick.addEventListener('click', () => select(id))
  shortcuts.set(id, quick)
  quickFind.append(quick)

  const marker = document.createElement('button')
  marker.type = 'button'
  marker.className = 'marker'
  marker.hidden = true
  marker.textContent = issue.number
  marker.setAttribute('aria-label', '定位' + issue.title)
  marker.addEventListener('click', () => {
    select(id)
    stage.querySelector('canvas')?.focus({ preventScroll: true })
  })
  markers.set(id, marker)
  markerList.append(marker)
}

function refresh() {
  viewport.dataset.focus = focus
  viewport.dataset.condition = count.dataset.condition = list.dataset.condition = condition
  overview.setAttribute('aria-pressed', String(focus === 'overview'))
  count.value = condition === 'survey' ? issueIds.length + ' 处待整改' : issueIds.length + ' 处已封闭'
  for (const button of conditionButtons) {
    button.setAttribute('aria-pressed', String(button.dataset.condition === condition))
  }
  const finding = focus === 'overview' ? undefined : issues[focus]
  title.textContent = finding?.title ?? '从入口开始检查'
  note.textContent = finding?.note ?? '先看端门，再沿两侧柜列查空位与柜顶。选择检查项，可在同一镜头对照整改前后。'
  reading.textContent = finding ? finding.number + ' · ' + finding.position : '两列机柜 · 柜前相对'
  for (const id of issueIds) {
    const { row, state } = rows.get(id)!
    for (const button of [row, shortcuts.get(id)!, markers.get(id)!]) {
      button.setAttribute('aria-pressed', String(focus === id))
    }
    state.textContent = issues[id][condition]
  }
  legend.hidden = !flow.checked || (focus !== 'overview' && condition === 'repaired')
  legend.dataset.detail = String(focus !== 'overview')
  leakLegend.hidden = condition === 'repaired'
}

function select(next: Focus) {
  const changed = focus !== next
  focus = next
  if (changed) viewer?.setFocus(focus)
  refresh()
}

function setGraphics(ready: boolean) {
  viewport.dataset.status = ready ? 'ready' : 'unavailable'
  notice.hidden = ready
  if (!ready) notice.textContent = '三维预览暂不可用。仍可核对巡检清单，或下载围护 GLB。'
  for (const button of [reset, ...zoomButtons]) button.disabled = !ready
}

overview.addEventListener('click', () => {
  if (focus === 'overview') viewer?.setFocus('overview')
  else select('overview')
})
reset.addEventListener('click', () => viewer?.setFocus(focus))
for (const button of zoomButtons) button.addEventListener('click', () => viewer?.zoom(button.dataset.zoom === 'in' ? 1.22 : 1 / 1.22))
for (const button of conditionButtons) button.addEventListener('click', () => {
  condition = button.dataset.condition === 'repaired' ? 'repaired' : 'survey'
  viewer?.setCondition(condition)
  refresh()
})
flow.addEventListener('change', () => {
  viewer?.showAirflow(flow.checked)
  refresh()
})
stage.addEventListener('graphics-restored', () => setGraphics(true))

refresh()
for (const button of [reset, ...zoomButtons]) button.disabled = true
void import('./scene.ts').then(({ createScene }) => createScene(stage, markers, () => setGraphics(false))).then(scene => {
  viewer = scene
  viewer.setFocus(focus, false)
  viewer.setCondition(condition)
  viewer.showAirflow(flow.checked)
  setGraphics(true)
}).catch(error => {
  console.error(error)
  setGraphics(false)
})

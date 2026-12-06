import { families, links, type Family } from './wiring'
import { powerLinks } from './power'
import type { createWiringScene } from './scene'

type Scene = Awaited<ReturnType<typeof createWiringScene>>
type View = 'rack' | 'ports' | 'power'

const asset = new URL('../liquid-rack/rack.glb', import.meta.url).href
const host = document.querySelector<HTMLElement>('#wiring-stage')!
const status = document.querySelector<HTMLElement>('#load-status')!
const readout = document.querySelector<HTMLElement>('#route-readout')!
const routeName = document.querySelector<HTMLElement>('#route-name')!
const routeMedium = document.querySelector<HTMLElement>('#route-medium')!
const filterNote = document.querySelector<HTMLElement>('#filter-note')!
const filterHint = filterNote.textContent
const resetButton = document.querySelector<HTMLButtonElement>('#show-all')!
const filterList = document.querySelector<HTMLElement>('#family-filters')!
const linkList = document.querySelector<HTMLElement>('#wiring-links')!
const ledgerTitle = document.querySelector<HTMLElement>('#ledger-title')!
const columnLabels = document.querySelectorAll<HTMLSpanElement>('.column-labels span')
const powerPath = document.querySelector<HTMLElement>('#power-path')!
const cameraButtons = document.querySelectorAll<HTMLButtonElement>('.camera-control button')
const locateButton = document.createElement('button')
locateButton.type = 'button'
locateButton.id = 'locate-selection'
locateButton.setAttribute('aria-controls', 'wiring-stage')
locateButton.textContent = '在机柜上查看 ↑'
locateButton.addEventListener('click', () => {
  host.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })
})

let scene: Scene | undefined
let view: View = 'rack'
let filter: Family | null = null
let selected: string | null = null

const filterButtons = (Object.keys(families) as Family[]).map(family => {
  const item = families[family]
  const button = document.createElement('button')
  button.type = 'button'
  button.dataset.family = family
  button.textContent = item.name
  button.style.setProperty('--cable', item.color)
  button.setAttribute('aria-controls', 'wiring-links wiring-stage')
  button.addEventListener('click', () => {
    filter = filter === family ? null : family
    selected = null
    scene?.filter(filter)
    scene?.select(null)
    render()
  })
  filterList.append(button)
  return { family, button }
})

const records = [
  ...links.map(link => ({ link, family: link.family, color: families[link.family].color })),
  ...powerLinks.map(link => ({ link, family: null, color: link.color })),
]
const rows = records.map(({ link, color, family }) => {
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'link-row'
  button.dataset.link = link.id
  button.style.setProperty('--cable', color)
  button.setAttribute('aria-controls', 'wiring-stage route-readout')
  button.setAttribute('aria-label', `${link.source} 到 ${link.target}，${family ? families[family].name : '供电'}，${link.scope}，${link.medium}`)
  const source = document.createElement('span')
  const target = document.createElement('span')
  const detail = document.createElement('span')
  source.className = 'source'
  target.className = 'target'
  detail.className = 'row-detail'
  source.textContent = link.source
  target.textContent = link.target
  detail.textContent = `${link.scope} · ${link.medium}`
  button.append(source, target, detail)
  button.addEventListener('click', () => choose(link.id))
  return { link, button, family, color }
})

function choose(id: string) {
  const row = rows.find(({ link }) => link.id === id)
  if (!row || (view === 'power') !== (row.family === null)) return
  if (filter && filter !== row.family) {
    filter = null
    scene?.filter(null)
  }
  selected = selected === id ? null : id
  scene?.select(selected)
  render()
}

function render() {
  const power = view === 'power'
  const mode = power ? 'power' : 'network'
  const visibleRows = rows.filter(row => (row.family === null) === power)
  if (linkList.dataset.mode !== mode) {
    linkList.dataset.mode = mode
    linkList.replaceChildren(...visibleRows.map(row => row.button))
    linkList.setAttribute('aria-label', power ? '供电路径列表' : '网络接线列表')
    ledgerTitle.textContent = power ? '供电台账' : '端口台账'
    columnLabels[0].textContent = power ? '供电端' : '源端口'
    columnLabels[1].textContent = power ? '受电端' : '对端'
    filterList.hidden = power
    powerPath.hidden = !power
  }
  const activeRow = visibleRows.find(({ link }) => link.id === selected)
  const chosen = activeRow?.link
  if (activeRow && scene) activeRow.button.after(locateButton)
  else locateButton.remove()
  let displayed = 0
  for (const { link, button, family } of visibleRows) {
    button.hidden = filter !== null && family !== filter
    button.setAttribute('aria-pressed', String(selected === link.id))
    button.dataset.muted = String(Boolean(selected && selected !== link.id))
    if (!button.hidden) displayed++
  }
  for (const { family, button } of filterButtons) {
    button.setAttribute('aria-pressed', String(filter === family))
  }
  linkList.dataset.filtered = String(filter !== null)
  for (const button of cameraButtons) {
    button.setAttribute('aria-pressed', String(button.dataset.view === view))
  }
  host.dataset.view = view
  if (selected) host.dataset.selected = selected
  else delete host.dataset.selected
  resetButton.disabled = !selected && !filter
  if (power) {
    filterNote.textContent = selected === 'dc-busbar'
      ? '已展开母排局部，露出中央的直流导体。电源层架整流后由母排为计算和互联托盘供电。'
      : '本例的交流线从柜顶进入，接入上下两组电源层架。层架整流后，经母排为计算和互联托盘供电。'
    readout.style.setProperty('--cable', activeRow?.color ?? '#d2b89a')
    routeName.textContent = '电源层架与直流母排'
    routeMedium.textContent = '两组交流进线 · 一条直流配电路径'
  } else {
    filterNote.textContent = filter ? families[filter].description : filterHint
    readout.style.setProperty('--cable', activeRow?.color ?? (filter ? families[filter].color : '#c5c8c1'))
    routeName.textContent = filter ? families[filter].name : 'U37 计算托盘与柜顶交换机'
    routeMedium.textContent = `${displayed} 条示例接线`
  }
  if (chosen) {
    routeName.textContent = `${chosen.source} → ${chosen.target}`
    routeMedium.textContent = `${chosen.scope} · ${chosen.medium}`
  }
}

resetButton.addEventListener('click', () => {
  selected = null
  filter = null
  scene?.filter(null)
  scene?.select(null)
  render()
})
for (const button of cameraButtons) {
  button.addEventListener('click', () => {
    const next = button.dataset.view as View
    if ((next === 'power') !== (view === 'power')) {
      filter = null
      selected = null
      scene?.filter(null)
      scene?.select(null)
    }
    view = next
    scene?.view(view)
    render()
  })
}

async function start() {
  render()
  try {
    const { createWiringScene } = await import('./scene')
    scene = await createWiringScene(host, asset, choose)
    scene.view(view)
    scene.filter(filter)
    scene.select(selected)
    for (const button of cameraButtons) button.disabled = false
    status.remove()
    host.dataset.state = 'ready'
    render()
  } catch {
    host.dataset.state = 'error'
    status.textContent = '三维机柜暂时无法加载，仍可切换「整柜」与「背面供电」核对台账。'
  } finally {
    host.setAttribute('aria-busy', 'false')
  }
}

void start()

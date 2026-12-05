import { families, links, type Family } from './wiring'
import type { createWiringScene } from './scene'

type Scene = Awaited<ReturnType<typeof createWiringScene>>
type View = 'rack' | 'ports'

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

const rows = links.map(link => {
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'link-row'
  button.dataset.link = link.id
  button.style.setProperty('--cable', families[link.family].color)
  button.setAttribute('aria-controls', 'wiring-stage route-readout')
  button.setAttribute('aria-label', `${link.source} 到 ${link.target}，${families[link.family].name}，${link.scope}，${link.medium}`)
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
  linkList.append(button)
  return { link, button }
})

function choose(id: string) {
  const link = links.find(item => item.id === id)
  if (!link) return
  if (filter && filter !== link.family) {
    filter = null
    scene?.filter(null)
  }
  selected = selected === id ? null : id
  scene?.select(selected)
  render()
}

function render() {
  const activeRow = rows.find(({ link }) => link.id === selected)
  const chosen = activeRow?.link
  if (activeRow && scene) activeRow.button.after(locateButton)
  else locateButton.remove()
  let displayed = 0
  for (const { link, button } of rows) {
    button.hidden = filter !== null && link.family !== filter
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
  filterNote.textContent = filter ? families[filter].description : filterHint
  readout.style.setProperty('--cable', chosen ? families[chosen.family].color : filter ? families[filter].color : '#c5c8c1')
  routeName.textContent = chosen ? `${chosen.source} → ${chosen.target}` : filter ? families[filter].name : 'U37 计算托盘与柜顶交换机'
  routeMedium.textContent = chosen ? `${chosen.scope} · ${chosen.medium}` : `${displayed} 条示例接线`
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
    view = button.dataset.view as View
    scene?.view(view)
    render()
  })
}

async function start() {
  render()
  try {
    const { createWiringScene } = await import('./scene')
    scene = await createWiringScene(host, asset, choose)
    scene.filter(filter)
    scene.select(selected)
    scene.view(view)
    for (const button of cameraButtons) button.disabled = false
    status.remove()
    host.dataset.state = 'ready'
    render()
  } catch {
    host.dataset.state = 'error'
    status.textContent = '三维机柜暂时无法加载，仍可在端口台账中核对接线。'
  } finally {
    host.setAttribute('aria-busy', 'false')
  }
}

void start()

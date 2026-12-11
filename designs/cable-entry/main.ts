import { stations, type StationId, type View } from './data'
import { mountScene, type Marker } from './scene'

const canvasHost = document.querySelector<HTMLElement>('#scene')!
const sceneStatus = document.querySelector<HTMLElement>('#scene-status')!
const markLayer = document.querySelector<HTMLElement>('#model-marks')!
const list = document.querySelector<HTMLOListElement>('#stations')!
const viewNote = document.querySelector<HTMLElement>('#view-note')!
const backOverview = document.querySelector<HTMLButtonElement>('#back-overview')!
const turnView = document.querySelector<HTMLButtonElement>('#turn-view')!
const backList = document.querySelector<HTMLButtonElement>('#back-list')!
const viewButtons = [...document.querySelectorAll<HTMLButtonElement>('[data-view]')]
const stacked = matchMedia('(max-width: 720px)')
let view: View = 'surface'
let active: StationId | null = null
let rear = false
let show: Awaited<ReturnType<typeof mountScene>> | undefined

const rows = stations.map(station => {
  const row = document.createElement('li')
  row.className = 'station'
  row.innerHTML = `
    <button type="button" class="station-button" aria-pressed="false" aria-controls="detail-${station.id}">
      <span class="station-number" aria-hidden="true">${station.number}</span>
      <span class="station-name">${station.name}</span>
      <span class="station-code" aria-hidden="true">${station.code}</span>
      <span class="station-summary">${station.summary}</span>
    </button>
    <div class="station-detail" id="detail-${station.id}" hidden>
      <p>${station.detail}</p>
      <dl class="reading"><dt>${station.reading}</dt><dd>${station.value}</dd></dl>
    </div>`
  const button = row.querySelector<HTMLButtonElement>('button')!
  const detail = row.querySelector<HTMLElement>('.station-detail')!
  list.append(row)

  const marker = document.createElement('button')
  marker.type = 'button'
  marker.className = 'model-mark'
  marker.setAttribute('aria-label', `定位${station.name}`)
  marker.setAttribute('aria-pressed', 'false')
  const number = document.createElement('span')
  number.textContent = station.number
  marker.append(number)
  marker.hidden = true
  markLayer.append(marker)
  marker.addEventListener('click', () => select(station.id))
  button.addEventListener('click', () => {
    select(station.id)
    if (!show || !stacked.matches) return
    const bounds = canvasHost.getBoundingClientRect()
    if (bounds.top < 0 || bounds.bottom > window.innerHeight) {
      canvasHost.parentElement!.scrollIntoView({ block: 'start' })
      canvasHost.querySelector('canvas')?.focus({ preventScroll: true })
    }
  })
  return { station, row, button, detail, marker }
})

function update() {
  canvasHost.dataset.view = view
  canvasHost.dataset.station = active ?? 'overview'
  canvasHost.dataset.angle = rear ? 'rear' : 'front'
  turnView.setAttribute('aria-pressed', String(rear))
  turnView.hidden = active === 'vault'
  for (const entry of rows) {
    const open = entry.station.id === active
    entry.row.dataset.active = String(open)
    entry.button.setAttribute('aria-pressed', String(open))
    entry.marker.setAttribute('aria-pressed', String(open))
    entry.detail.hidden = !open
  }
  for (const button of viewButtons) button.setAttribute('aria-pressed', String(button.dataset.view === view))
  const station = stations.find(entry => entry.id === active)
  const label = station ? `${station.code} · ${station.name}` : 'FE-01 · 备用电源接入'
  viewNote.textContent = rear ? `${label} · 背面` : label
  backOverview.hidden = active === null
  backList.hidden = !active || !stacked.matches
}

function select(id: StationId) {
  active = id
  view = 'section'
  if (id === 'vault') rear = false
  update()
  show?.(view, active, rear)
}

function overview(nextView: View, restoreFocus = false) {
  view = nextView
  active = null
  if (!restoreFocus) rear = false
  update()
  show?.(view, active, rear)
  if (restoreFocus) {
    const focus = rear ? turnView : viewButtons.find(button => button.dataset.view === view)
    focus?.focus()
  }
}

for (const button of viewButtons) button.addEventListener('click', () => overview(button.dataset.view as View))
turnView.addEventListener('click', () => {
  rear = !rear
  update()
  show?.(view, active, rear)
})
backOverview.addEventListener('click', () => overview(view, true))
backList.addEventListener('click', () => {
  const button = rows.find(entry => entry.station.id === active)?.button
  button?.focus({ preventScroll: true })
  button?.scrollIntoView({ block: 'center' })
})
stacked.addEventListener('change', update)

function moveMarkers(markers: Marker[]) {
  for (const { id, left, top, visible } of markers) {
    const entry = rows.find(row => row.station.id === id)!
    entry.marker.style.left = `${left}px`
    entry.marker.style.top = `${top}px`
    entry.marker.hidden = !visible
  }
}

update()
mountScene(canvasHost, moveMarkers, select).then(changeView => {
  show = changeView
  show(view, active, rear, false)
  turnView.disabled = false
  canvasHost.dataset.renderState = 'ready'
  canvasHost.removeAttribute('aria-busy')
  sceneStatus.hidden = true
}).catch(() => {
  canvasHost.dataset.renderState = 'unavailable'
  canvasHost.removeAttribute('aria-busy')
  sceneStatus.textContent = '暂时无法打开三维视图，可查看核对清单或下载 GLB。'
})

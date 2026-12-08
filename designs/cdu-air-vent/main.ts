import { firstSpot, manual, spotIds, spots, type Spot, type View } from './data'
import type { CameraPose } from './scene'

type InspectionState = { spot: Spot; view: View; pose?: CameraPose }

const host = document.querySelector<HTMLElement>('#scene')!
const viewport = document.querySelector<HTMLElement>('#viewport')!
const viewTitle = document.querySelector<HTMLElement>('#view-title')!
const viewNote = document.querySelector<HTMLElement>('#view-note')!
const notice = document.querySelector<HTMLElement>('#scene-status')!
const frameNotice = document.querySelector<HTMLElement>('#frame-status')!
const points = document.querySelector<HTMLElement>('#points')!
const selectedNumber = document.querySelector<HTMLElement>('#selected-number')!
const selectedName = document.querySelector<HTMLElement>('#selected-name')!
const selectedNote = document.querySelector<HTMLElement>('#selected-note')!
const source = document.querySelector<HTMLAnchorElement>('#point-source')!
const detail = document.querySelector<HTMLButtonElement>('#detail')!
const overview = document.querySelector<HTMLButtonElement>('#overview')!
const reset = document.querySelector<HTMLButtonElement>('#reset')!
const zoomOut = document.querySelector<HTMLButtonElement>('#zoom-out')!
const zoomIn = document.querySelector<HTMLButtonElement>('#zoom-in')!
const back = document.querySelector<HTMLButtonElement>('#back')!
const layout = document.querySelector<HTMLElement>('.layout')!
const mobile = matchMedia('(max-width: 800px)')
const shortLandscape = matchMedia('(orientation: landscape) and (max-height: 520px) and (max-width: 960px)')
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const pointButtons = new Map<Spot, HTMLButtonElement>()
const faceNames = { front: '柜前', rear: '柜后', side: '柜侧' } as const
const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined
const previousInspection = navigation?.type === 'back_forward' ?
  history.state?.airVentInspection as InspectionState | undefined : undefined
let scene: ReturnType<typeof import('./scene').mountScene>
let active = previousInspection?.spot ?? firstSpot
let view: View = previousInspection?.view ?? 'detail'
let pendingPose = previousInspection?.pose
let zoom = { min: false, max: false }
let viewportWidth = innerWidth, viewportHeight = innerHeight
let realignmentFrame = 0
let modelAligned = false
let wasShortLandscape = shortLandscape.matches

function scrollTo(element: HTMLElement, block: ScrollLogicalPosition) {
  element.scrollIntoView({ block, behavior: reduced.matches ? 'instant' : 'smooth' })
}

function rememberModelAlignment() {
  const { top } = viewport.getBoundingClientRect()
  modelAligned = top >= -8 && top <= 24
}
rememberModelAlignment()
window.addEventListener('scroll', () => {
  if (!realignmentFrame && innerWidth === viewportWidth && innerHeight === viewportHeight) {
    rememberModelAlignment()
  }
}, { passive: true })

window.addEventListener('resize', () => {
  const keepModelInView = (wasShortLandscape || shortLandscape.matches) && modelAligned
  viewportWidth = innerWidth
  viewportHeight = innerHeight
  wasShortLandscape = shortLandscape.matches
  if (realignmentFrame) return
  if (!keepModelInView) { rememberModelAlignment(); return }
  realignmentFrame = requestAnimationFrame(() => {
    const bounds = viewport.getBoundingClientRect()
    if (bounds.height <= innerHeight && (bounds.top < 0 || bounds.bottom > innerHeight)) {
      viewport.scrollIntoView({ block: 'start', behavior: 'instant' })
    }
    realignmentFrame = 0
    rememberModelAlignment()
  })
})

for (const side of ['柜前', '柜后']) {
  const group = document.createElement('fieldset')
  group.className = 'point-group'
  const title = document.createElement('legend')
  title.textContent = side
  group.append(title)
  for (const id of spotIds.filter(id => spots[id].side === side)) {
    const spot = spots[id]
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'point'
    button.dataset.point = id
    button.innerHTML = `<span class="point-number">${spot.number}</span><span class="point-text"><b>${spot.name}</b><small>${spot.height}</small></span><span class="point-arrow" aria-hidden="true">↗</span>`
    button.addEventListener('click', event => {
      select(id, view, true)
      if ((mobile.matches || shortLandscape.matches) && host.dataset.state !== 'failed') {
        if (event.detail === 0 && getComputedStyle(layout).display === 'block') {
          viewTitle.focus({ preventScroll: true })
        }
        scrollTo(viewport, 'start')
      }
    })
    pointButtons.set(id, button)
    group.append(button)
  }
  points.append(group)
}

for (const id of spotIds) {
  const { number, name } = spots[id]
  const marker = document.createElement('button')
  marker.type = 'button'
  marker.className = 'marker'
  marker.dataset.marker = id
  marker.setAttribute('aria-label', `${number} ${name}近景`)
  marker.innerHTML = `<b>${number}</b><span>排气阀</span>`
  marker.hidden = true
  host.append(marker)
}

function render() {
  const ready = host.dataset.state === 'ready'
  const failed = host.dataset.state === 'failed'
  const frameFailed = host.dataset.frame === 'failed'
  const whole = view === 'overview'
  const spot = spots[active]
  host.setAttribute('aria-busy', String(!ready && !failed))
  notice.hidden = ready
  notice.textContent = failed ? '三维画面暂不可用，仍可查看点位和原厂图。' : '正在加载排气组件…'
  frameNotice.hidden = !ready || !whole || host.dataset.frame === 'ready'
  frameNotice.textContent = frameFailed ? '柜架未能加载，已保留排气点和管件位置。' : '正在加载原厂柜架…'
  detail.disabled = overview.disabled = reset.disabled = !ready
  zoomOut.disabled = zoomIn.disabled = !ready
  zoomOut.setAttribute('aria-disabled', String(!ready || zoom.min))
  zoomIn.setAttribute('aria-disabled', String(!ready || zoom.max))
  detail.setAttribute('aria-pressed', String(!whole))
  overview.setAttribute('aria-pressed', String(whole))
  for (const [id, button] of pointButtons) button.setAttribute('aria-pressed', String(id === active))
  const face = faceNames[host.dataset.face as keyof typeof faceNames] ?? spot.side
  const visibleMarkers = host.dataset.markers?.split(' ').filter(Boolean) ?? []
  const title = whole ? `整柜定位 · ${face}` : `${spot.side} · ${spot.mount}`
  const guidance = failed ? '可在点位清单切换并查看原厂图。' :
    visibleMarkers.includes(active) ? '点模型上的编号进入近景。' :
    visibleMarkers.length ? '点可见编号查看近景，或复位回到所选点位。' :
    '当前角度看不到编号，点「复位」回到所选点位。'
  const note = whole ? `已选 ${spot.number} · ${spot.side}${spot.height}。${guidance}` :
    active === 'pump-header' ? '沿阀体向下可看到安装座与横向集管的连接。' : '沿阀体向下可看到六角接头与滤筒顶部的安装座。'
  if (viewTitle.textContent !== title) viewTitle.textContent = title
  if (viewNote.textContent !== note) viewNote.textContent = note
  selectedNumber.textContent = spot.number
  selectedName.textContent = spot.name
  if (selectedNote.textContent !== spot.note) selectedNote.textContent = spot.note
  source.href = `${manual}#page=${spot.page}`
  source.textContent = active === 'pump-header' ? '柜后部件位置图 ↗' : '滤筒检修原厂图 ↗'
}

function select(id: Spot, nextView: View, refocus = false) {
  if (refocus || active !== id || view !== nextView) {
    active = id
    view = nextView
    pendingPose = undefined
    if (scene) zoom = scene.setState(active, view)
  }
  render()
}

detail.addEventListener('click', () => select(active, 'detail'))
overview.addEventListener('click', () => select(active, 'overview'))
reset.addEventListener('click', () => {
  scene?.reset()
  zoom = { min: false, max: false }
  render()
})
function changeZoom(direction: number) {
  if (!scene || host.dataset.state !== 'ready' || (direction < 0 ? zoom.min : zoom.max)) return
  zoom = scene.zoom(direction)
  render()
}
zoomIn.addEventListener('click', () => changeZoom(1))
zoomOut.addEventListener('click', () => changeZoom(-1))
back.addEventListener('click', () => {
  const target = pointButtons.get(active)!
  target.focus({ preventScroll: true })
  scrollTo(target, 'center')
})
for (const link of document.querySelectorAll<HTMLAnchorElement>('#point-source, .sources a')) {
  link.addEventListener('click', () => {
    const inspection: InspectionState = { spot: active, view, pose: scene?.getPose() ?? pendingPose }
    history.replaceState({ ...history.state, airVentInspection: inspection }, '')
  })
}
new MutationObserver(render).observe(host, { attributes: true, attributeFilter: ['data-state', 'data-frame', 'data-face', 'data-markers'] })
render()
void import('./scene').then(({ mountScene }) => {
  scene = mountScene(host, id => select(id, 'detail'), () => {
    if (viewport.contains(document.activeElement)) viewTitle.focus({ preventScroll: true })
  })
  if (scene) zoom = scene.setState(active, view, pendingPose)
}).catch(() => { host.dataset.state = 'failed' })

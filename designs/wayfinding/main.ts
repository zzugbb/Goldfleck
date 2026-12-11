import { isIsolated, partNotes, routes, signs, type Part, type Route, type View } from './data'
import { mount } from './scene'

const stage = document.querySelector<HTMLElement>('#stage')!
const host = document.querySelector<HTMLElement>('#scene')!
const notice = document.querySelector<HTMLElement>('#notice')!
const caption = document.querySelector<HTMLElement>('#caption-label')!
const captionRoute = document.querySelector<HTMLElement>('#caption-route')!
const routeNote = document.querySelector<HTMLElement>('#route-note')!
const detail = document.querySelector<HTMLElement>('#detail')!
const size = document.querySelector<HTMLElement>('#size')!
const note = document.querySelector<HTMLElement>('#note')!
const detach = document.querySelector<HTMLButtonElement>('#detach')!
const backView = document.querySelector<HTMLButtonElement>('#back-view')!
const clampView = document.querySelector<HTMLButtonElement>('#clamp-view')!
const baseView = document.querySelector<HTMLButtonElement>('#base-view')!
const backList = document.querySelector<HTMLButtonElement>('#back-list')!
const zoomIn = document.querySelector<HTMLButtonElement>('#zoom-in')!
const zoomOut = document.querySelector<HTMLButtonElement>('#zoom-out')!
const routeButtons = [...document.querySelectorAll<HTMLButtonElement>('button[data-route]')]
const partButtons = [...document.querySelectorAll<HTMLButtonElement>('button[data-part]')]
const viewButtons = [...document.querySelectorAll<HTMLButtonElement>('button[data-view]')]
const mobile = matchMedia('(max-width: 760px)')
let view: View = 'overview'
let part: Part | null = null
let route: Route | null = null
let viewer: Awaited<ReturnType<typeof mount>> | undefined

function update() {
  stage.dataset.view = view
  stage.dataset.part = part ?? ''
  stage.dataset.route = route ?? ''
  const isolated = isIsolated(view)
  const suffix = ({
    front: ' · 独立正面',
    rear: ' · 安装背面',
    clamp: ' · 牌盒和立柱抱箍',
    'base-plate': ' · 底板和锚栓',
  } as Partial<Record<View, string>>)[view] ?? ''
  caption.textContent = part ? signs[part].name + suffix : view === 'plan' ? 'A 栋门前与岔口 · 俯视' : 'A 栋门前与岔口'
  const visibleRoute = isolated ? null : route
  captionRoute.textContent = visibleRoute ? '岔口 → ' + routes[visibleRoute].name : '园区岔口 · 人行入口 · 设备入口'
  routeNote.textContent = route ? routes[route].detail : '选择入口，在同一张沙盘上查看从岔口到门前的路线。'
  for (const button of routeButtons) button.setAttribute('aria-pressed', String(button.dataset.route === route))
  for (const button of partButtons) button.setAttribute('aria-pressed', String(button.dataset.part === part))
  for (const button of viewButtons) button.setAttribute('aria-pressed', String(button.dataset.view === view))
  detail.hidden = !part
  if (part) {
    const model = signs[part]
    size.textContent = `${Math.round(model.width * 1000)} × ${Math.round(model.height * 1000)} mm`
      + (part === 'junction' ? `／单片 · 立柱高 ${signs.junction.postHeight.toFixed(2)} m` : '／牌面外廓')
    note.textContent = partNotes[part]
  }
  detach.textContent = isolated ? '回到安装位置' : '查看单件'
  detach.hidden = !viewer
  backView.textContent = view === 'front' ? '查看背面' : '查看正面'
  backView.hidden = !isolated || !viewer
  clampView.hidden = baseView.hidden = !isolated || part !== 'junction' || !viewer
  clampView.setAttribute('aria-pressed', String(view === 'clamp'))
  baseView.setAttribute('aria-pressed', String(view === 'base-plate'))
  backList.hidden = !viewer || !mobile.matches || (!part && !route)
}

function show(fromList = false) {
  update()
  viewer?.show(view, part, route)
  if (!viewer || !fromList || !mobile.matches) return
  const bounds = stage.getBoundingClientRect()
  if (bounds.top < 0 || bounds.bottom > innerHeight) stage.scrollIntoView({ block: 'start' })
  caption.focus({ preventScroll: true })
}

function select(next: Part, fromList: boolean) {
  part = next
  view = 'mounted'
  show(fromList)
}

for (const button of viewButtons) button.addEventListener('click', () => {
  part = null
  view = button.dataset.view as 'overview' | 'plan'
  show()
})
for (const button of routeButtons) button.addEventListener('click', () => {
  const next = button.dataset.route as Route
  route = route === next ? null : next
  part = null
  view = 'overview'
  show(true)
})
for (const button of partButtons) button.addEventListener('click', () => select(button.dataset.part as Part, true))
detach.addEventListener('click', () => { view = view === 'mounted' ? 'front' : 'mounted'; show(true) })
backView.addEventListener('click', () => { view = view === 'front' ? 'rear' : 'front'; show(true) })
clampView.addEventListener('click', () => { view = 'clamp'; show(true) })
baseView.addEventListener('click', () => { view = 'base-plate'; show(true) })
backList.addEventListener('click', () => {
  const origin = part ? partButtons.find(button => button.dataset.part === part)
    : routeButtons.find(button => button.dataset.route === route)
  origin?.focus({ preventScroll: true })
  origin?.scrollIntoView({ block: 'center' })
})
zoomIn.addEventListener('click', () => viewer?.zoom(1.23))
zoomOut.addEventListener('click', () => viewer?.zoom(1 / 1.23))
mobile.addEventListener('change', update)

update()
mount(host, next => select(next, false)).then(scene => {
  viewer = scene
  stage.dataset.state = 'ready'
  host.removeAttribute('aria-busy')
  notice.hidden = true
  for (const button of [...viewButtons, zoomIn, zoomOut]) button.disabled = false
  show()
}).catch(error => {
  if (import.meta.env.DEV) console.warn(error)
  stage.dataset.state = 'unavailable'
  host.removeAttribute('aria-busy')
  notice.textContent = '无法打开三维沙盘。可继续查看入口说明和下载 GLB。'
})

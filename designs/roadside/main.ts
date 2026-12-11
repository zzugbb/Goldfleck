import type { Box3 } from 'three'
import { isPart, parts, type View } from './data'
import { mountScene } from './scene'

const stage = document.querySelector<HTMLElement>('#stage')!
const model = document.querySelector<HTMLElement>('#model')!
const notice = document.querySelector<HTMLElement>('#notice')!
const label = document.querySelector<HTMLElement>('#view-name')!
const size = document.querySelector<HTMLElement>('#size')!
const detail = document.querySelector<HTMLElement>('#detail')!
const lampBase = document.querySelector<HTMLButtonElement>('#lamp-base')!
const listReturn = document.querySelector<HTMLButtonElement>('#return-list')!
const zoomOut = document.querySelector<HTMLButtonElement>('#zoom-out')!
const zoomIn = document.querySelector<HTMLButtonElement>('#zoom-in')!
const cameras = [...document.querySelectorAll<HTMLButtonElement>('button[data-view]')]
const small = matchMedia('(max-width: 760px)')
let view: View = 'overview'
let scene: Awaited<ReturnType<typeof mountScene>> | undefined

function updateView() {
  const part = view === 'lamp-base' ? parts.lamp : isPart(view) ? parts[view] : undefined
  stage.dataset.view = view
  label.textContent = view === 'plan' ? '停车区与楼栋入口 · 俯视'
    : view === 'lamp-base' ? '路灯 · 底座和检修盖' : part?.name ?? '停车区与楼栋入口'
  size.textContent = part?.size ?? '停车区 · 步道 · 楼栋入口'
  detail.textContent = part?.note ?? '从停车位沿标线经过降低的路缘，接上步道，再沿绿化带转向入口。'
  lampBase.hidden = !scene || (view !== 'lamp' && view !== 'lamp-base')
  lampBase.innerHTML = view === 'lamp-base'
    ? '查看整根路灯 <span aria-hidden="true">↗</span>'
    : '近看灯杆底座 <span aria-hidden="true">↗</span>'
  listReturn.hidden = !scene || !small.matches || !part
  for (const button of cameras)
    button.setAttribute('aria-pressed', String(button.dataset.view === (view === 'lamp-base' ? 'lamp' : view)))
}

function select(next: View, fromList = false, picked?: Box3) {
  view = next
  updateView()
  scene?.show(next, true, picked)
  if (!scene || !fromList || !small.matches) return
  const { top, bottom } = stage.getBoundingClientRect()
  if (top < 0 || bottom > window.innerHeight) stage.scrollIntoView({ block: 'start' })
  label.focus({ preventScroll: true })
}

for (const button of cameras) {
  button.addEventListener('click', () => {
    const next = button.dataset.view as View
    select(next, isPart(next))
  })
}
lampBase.addEventListener('click', () => select(view === 'lamp-base' ? 'lamp' : 'lamp-base', true))
listReturn.addEventListener('click', () => {
  const button = cameras.find(item => item.dataset.view === (view === 'lamp-base' ? 'lamp' : view))
  button?.focus({ preventScroll: true })
  button?.scrollIntoView({ block: 'center' })
})
zoomOut.addEventListener('click', () => scene?.zoom(1 / 1.24))
zoomIn.addEventListener('click', () => scene?.zoom(1.24))
small.addEventListener('change', updateView)

mountScene(model, (next, picked) => select(next, false, picked)).then(ready => {
  scene = ready
  stage.dataset.state = 'ready'
  model.removeAttribute('aria-busy')
  notice.hidden = true
  for (const button of [...cameras, zoomIn, zoomOut]) button.disabled = false
  updateView()
}).catch(error => {
  if (import.meta.env.DEV) console.warn(error)
  stage.dataset.state = 'unavailable'
  model.removeAttribute('aria-busy')
  notice.textContent = '无法打开三维沙盘。可查看构件说明并下载 GLB。'
  for (const button of cameras) button.disabled = false
})

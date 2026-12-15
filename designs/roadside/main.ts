import { modelProgress, offerRetry } from '../../src/model-loading'
import type { Box3 } from 'three'
import { isPart, parts, selectedPart, type View } from './data'
import { mountScene } from './scene'

const stage = document.querySelector<HTMLElement>('#stage')!
const model = document.querySelector<HTMLElement>('#model')!
const notice = document.querySelector<HTMLElement>('#notice')!
const label = document.querySelector<HTMLElement>('#view-name')!
const size = document.querySelector<HTMLElement>('#size')!
const detail = document.querySelector<HTMLElement>('#detail')!
const ramp = document.querySelector<HTMLButtonElement>('#ramp')!
const lampHead = document.querySelector<HTMLButtonElement>('#lamp-head')!
const lampBase = document.querySelector<HTMLButtonElement>('#lamp-base')!
const listReturn = document.querySelector<HTMLButtonElement>('#return-list')!
const zoomOut = document.querySelector<HTMLButtonElement>('#zoom-out')!
const zoomIn = document.querySelector<HTMLButtonElement>('#zoom-in')!
const cameras = [...document.querySelectorAll<HTMLButtonElement>('button[data-view]')]
const small = matchMedia('(max-width: 760px)')
let view: View = 'overview'
let scene: Awaited<ReturnType<typeof mountScene>> | undefined

function updateView() {
  const id = selectedPart(view)
  const part = id ? parts[id] : undefined
  stage.dataset.view = view
  label.textContent = view === 'plan' ? '停车区与楼栋入口 · 俯视'
    : view === 'lamp-base' ? '路灯 · 底座和检修盖'
      : view === 'lamp-head' ? '路灯 · 灯头和光学组件'
        : view === 'ramp' ? '降缘 · 坡面和提示铺装' : part?.name ?? '停车区与楼栋入口'
  size.textContent = view === 'ramp' ? '降缘净宽 1.44 m · 坡段长 1.68 m' : part?.size ?? '停车区 · 步道 · 楼栋入口'
  detail.textContent = view === 'ramp' ? '两侧斜翼接平步道，中间从低路缘逐渐升到步道。压纹提示铺装嵌在坡面。'
    : part?.note ?? '从停车位沿标线经过降低的路缘，接上步道，再沿绿化带转向入口。'
  const actions = [
    [ramp, 'ramp', 'sidewalk', '近看降缘', '查看铺装'],
    [lampBase, 'lamp-base', 'lamp', '近看灯杆底座', '查看整根路灯'],
    [lampHead, 'lamp-head', 'lamp', '近看灯头', '查看整根路灯'],
  ] as const
  for (const [button, close, parent, enter, leave] of actions) {
    button.hidden = !scene || id !== parent
    button.innerHTML = `${view === close ? leave : enter} <span aria-hidden="true">↗</span>`
  }
  listReturn.hidden = !scene || !small.matches || !part
  for (const button of cameras)
    button.setAttribute('aria-pressed', String(button.dataset.view === (id ?? view)))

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
lampHead.addEventListener('click', () => select(view === 'lamp-head' ? 'lamp' : 'lamp-head', true))
ramp.addEventListener('click', () => select(view === 'ramp' ? 'sidewalk' : 'ramp', true))
listReturn.addEventListener('click', () => {
  const button = cameras.find(item => item.dataset.view === (selectedPart(view) ?? view))
  button?.focus({ preventScroll: true })
  button?.scrollIntoView({ block: 'center' })
})
zoomOut.addEventListener('click', () => scene?.zoom(1 / 1.24))
zoomIn.addEventListener('click', () => scene?.zoom(1.24))
small.addEventListener('change', updateView)

mountScene(model, (next, picked) => select(next, false, picked), modelProgress(notice)).then(ready => {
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
  offerRetry(notice, () => location.reload())
  for (const button of cameras) button.disabled = false
})

import { bay, parkingAt, setbackRange, vehicle, type View } from './layout'
import type { mount } from './scene'

const stage = document.querySelector<HTMLElement>('#stage')!
const host = document.querySelector<HTMLElement>('#scene')!
const visual = document.querySelector<HTMLElement>('#visual')!
const status = document.querySelector<HTMLElement>('#status')!
const title = document.querySelector<HTMLElement>('#view-label')!
const back = document.querySelector<HTMLButtonElement>('#back-inspection')!
const zoomIn = document.querySelector<HTMLButtonElement>('#zoom-in')!
const zoomOut = document.querySelector<HTMLButtonElement>('#zoom-out')!
const buttons = [...document.querySelectorAll<HTMLButtonElement>('button[data-view]')]
const part = document.querySelector<HTMLElement>('#part-details')!
const parking = document.querySelector<HTMLElement>('#parking-details')!
const partNote = document.querySelector<HTMLElement>('#part-note')!
const slider = document.querySelector<HTMLInputElement>('#setback')!
const distance = document.querySelector<HTMLOutputElement>('#setback-value')!
const intrusion = document.querySelector<HTMLElement>('#intrusion')!
const clearWidth = document.querySelector<HTMLElement>('#clear-width')!
const compact = matchMedia('(max-width: 760px)')
const mm = (metres: number) => Math.round(metres * 1000)

let view: View = 'object'
let setback: number = setbackRange.initial
let scene: Awaited<ReturnType<typeof mount>> | undefined
let origin: HTMLButtonElement | undefined

slider.min = String(mm(setbackRange.min))
slider.max = String(mm(setbackRange.max))
slider.value = String(mm(setback))
document.querySelector('#parking-note')!.textContent =
  `样板步道宽 ${bay.walkWidth.toFixed(2)} m，轮胎直径 ${mm(2 * vehicle.wheelRadius)} mm，前轴至保险杠 ${mm(vehicle.frontOverhang)} mm。净宽按车头的水平投影计算。`

function measure() {
  const reading = parkingAt(setback)
  distance.value = mm(setback) + ' mm'
  intrusion.textContent = String(mm(reading.intrusion))
  clearWidth.textContent = reading.clearWidth.toFixed(3)
  slider.setAttribute('aria-valuetext',
    `${mm(setback)} 毫米，车头伸入 ${mm(reading.intrusion)} 毫米，步道净宽 ${reading.clearWidth.toFixed(3)} 米`)
}

function showReturn() {
  back.hidden = !origin || !scene || !compact.matches
}

function select(next: View, button?: HTMLButtonElement, fromBelow = false) {
  view = next
  const active = buttons.find(item => item.dataset.view === next)!
  for (const item of buttons) item.setAttribute('aria-pressed', String(item === active))
  stage.dataset.view = view
  const holeNumber = scene?.show(next, fromBelow)
  title.textContent = stage.dataset.state === 'unavailable' ? '单件封面' : active.textContent
  if (holeNumber) title.textContent = `${fromBelow ? '底面孔口' : '固定孔近景'} · ${holeNumber} / 4`
  const placed = view === 'plan' || view === 'side'
  parking.hidden = !placed
  part.hidden = placed
  if (view === 'fixing') {
    partNote.textContent = fromBelow
      ? '从底面看小孔出口与倒角。选择「固定孔近景」可翻到同一孔的上口，查看承托台阶。'
      : '从单件正面看，四个孔由左至右编号。近看上口倒角、承托台阶和贯穿底面的孔道。'
  } else partNote.textContent = '绕看橡胶本体与黄色反光标，点顶面或底面的孔口可从这一面放大查看。'
  if (button) origin = button
  showReturn()
}

buttons.forEach(button => button.addEventListener('click', () => {
  select(button.dataset.view as View, button)
  if (compact.matches && scene) {
    visual.scrollIntoView({ block: 'start' })
    title.focus({ preventScroll: true })
  }
}))

slider.addEventListener('input', () => {
  setback = slider.valueAsNumber / 1000
  measure()
  scene?.setSetback(setback)
})
back.addEventListener('click', () => {
  origin?.focus({ preventScroll: true })
  origin?.scrollIntoView({ block: 'center' })
})
zoomIn.addEventListener('click', () => scene?.zoom(1.25))
zoomOut.addEventListener('click', () => scene?.zoom(1 / 1.25))
compact.addEventListener('change', showReturn)
measure()

import('./scene').then(({ mount }) => mount(host, (picked, fromBelow) => {
  select(picked, buttons.find(item => item.dataset.view === picked), fromBelow)
})).then(ready => {
  scene = ready
  stage.dataset.state = 'ready'
  host.removeAttribute('aria-busy')
  status.hidden = true
  zoomIn.disabled = zoomOut.disabled = false
  scene.setSetback(setback)
  select(view)
}).catch(error => {
  if (import.meta.env.DEV) console.warn(error)
  stage.dataset.state = 'unavailable'
  host.removeAttribute('aria-busy')
  title.textContent = '单件封面'
  status.textContent = '三维暂时无法显示，可查看停车读数或下载模型。'
})

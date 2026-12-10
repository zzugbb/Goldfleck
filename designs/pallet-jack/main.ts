import d from './dimensions.json'
import { clearance } from './turn.ts'
import { createScene, outerWall } from './scene.ts'
import type { Load, View, Width } from './scene.ts'

const element = <T extends HTMLElement = HTMLElement>(id: string) => document.querySelector<T>(`#${id}`)!
const stage = element('stage')
const name = element('view-name')
const note = element('view-note')
const notice = element('notice')
const result = element('result-note')
const angle = element<HTMLInputElement>('angle')
const angleValue = element('angle-value')
const legend = element('legend')
const labels = [...document.querySelectorAll<HTMLSpanElement>('.plan-labels span')]
const views = [...document.querySelectorAll<HTMLButtonElement>('[data-view]')].filter(button => button instanceof HTMLButtonElement)
const widths = [...document.querySelectorAll<HTMLButtonElement>('[data-width]')]
const loads = [...document.querySelectorAll<HTMLButtonElement>('[data-load]')]
const zoomOut = element<HTMLButtonElement>('zoom-out')
const zoomIn = element<HTMLButtonElement>('zoom-in')
const reset = element<HTMLButtonElement>('reset')
const controls = [angle, ...views, ...widths, ...loads, zoomOut, zoomIn, reset]
const asset = new URL('./am22-short.glb', import.meta.url).href
document.querySelector<HTMLAnchorElement>('[data-asset]')!.href = asset

const notes: Record<View, string> = {
  overview: '拖动查看涂层钢叉、双滚轮与转向泵。',
  fork: '货叉前段开口可见滚轮，收尖处的小滚轮引导叉尖越过托盘横板。',
  roller: '每根货叉下有一对聚氨酯滚轮，钢制摇架共用一根转轴。',
  hydraulics: '镀铬柱塞进入泵体，升降油缸顶住黄色叉架。下方同轴安装两只转向轮。',
  plan: '拖动角度查看当前位置。浅色细线标出当前外廓，着色区域是已走过的扫掠。',
}
let view: View = 'overview'
let width: Width = 'base'
let load: Load = 'truck'
let scene: Awaited<ReturnType<typeof createScene>> | undefined

function setView(next: View, reveal = false) {
  view = next
  stage.dataset.view = next
  scene?.setView(next)
  name.textContent = next === 'plan' ? '转角俯视' :
    views.find(button => button.dataset.view === next)!.firstChild!.textContent!.trim()
  note.textContent = notes[next]
  legend.hidden = next !== 'plan'
  labels[0].parentElement!.hidden = next !== 'plan'
  for (const button of views) button.setAttribute('aria-pressed', String(button.dataset.view === next))
  if (reveal && matchMedia('(max-width: 850px)').matches) {
    stage.scrollIntoView({ block: 'nearest' })
  }
}

function renderGap(id: string, distance: number) {
  const field = element(id)
  const mm = Math.floor(distance * 1000 + 1e-7)
  field.dataset.state = mm < 0 ? 'over' : 'clear'
  field.textContent = `${mm < 0 ? '−' : '+'}${Math.abs(mm)} mm`
}

function refresh() {
  if (!scene) return
  const degrees = angle.valueAsNumber
  angleValue.textContent = `${degrees}°`
  angle.setAttribute('aria-valuetext', `${degrees} 度`)
  scene.setCheck(degrees, width, load)
  const pallet = clearance(scene.sweeps.pallet, d.innerLimit, outerWall[width])
  const truck = clearance(scene.sweeps.truck, d.innerLimit, outerWall[width])
  renderGap('pallet-in', pallet.inner)
  renderGap('pallet-out', pallet.outer)
  renderGap('truck-in', truck.inner)
  renderGap('truck-out', truck.outer)
  const overhang = Math.ceil(-truck.outer * 1000 - 1e-7)
  result.textContent = overhang > 0
    ? `托盘留在通道内，含车轮廓越过外侧 ${overhang} mm。`
    : '两种轮廓均在弯道边界内。正值表示仍有余量。'
  result.dataset.state = overhang > 0 ? 'over' : 'clear'
  element('over-key').hidden = overhang <= 0
}
for (const button of views) {
  button.addEventListener('click', () => setView(button.dataset.view as View, true))
}
for (const button of widths) {
  button.textContent = `${(outerWall[button.dataset.width as Width] - d.innerLimit).toFixed(3)} m`
  button.addEventListener('click', () => {
    width = button.dataset.width as Width
    widths.forEach(choice => choice.setAttribute('aria-pressed', String(button === choice)))
    if (view !== 'plan') setView('plan', true)
    else if (stage.getBoundingClientRect().bottom < 120 && matchMedia('(max-width: 850px)').matches) {
      stage.scrollIntoView({ block: 'nearest' })
    }
    refresh()
  })
}
for (const button of loads) {
  button.addEventListener('click', () => {
    load = button.dataset.load as Load
    loads.forEach(choice => choice.setAttribute('aria-pressed', String(button === choice)))
    if (view !== 'plan') setView('plan', true)
    else if (stage.getBoundingClientRect().bottom < 120 && matchMedia('(max-width: 850px)').matches) {
      stage.scrollIntoView({ block: 'nearest' })
    }
    refresh()
  })
}
angle.addEventListener('input', () => {
  if (view !== 'plan') setView('plan')
  refresh()
})
zoomIn.addEventListener('click', () => scene?.zoom(1.24))
zoomOut.addEventListener('click', () => scene?.zoom(1 / 1.24))
reset.addEventListener('click', () => setView(view))
createScene(element('model'), asset, labels).then(next => {
  scene = next
  controls.forEach(control => { control.disabled = false })
  notice.hidden = true
  stage.dataset.state = 'ready'
  refresh()
}).catch(error => {
  console.warn('短叉搬运车预览加载失败', error)
  stage.dataset.state = 'unavailable'
  notice.textContent = '三维预览暂不可用，仍可下载独立 GLB。'
  result.textContent = '模型加载后可核对扫掠。'
})

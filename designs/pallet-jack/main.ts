import d from './dimensions.json'
import { clearance, formatGap, gapMillimetres } from './turn.ts'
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
const angleControls = element('angle-controls')
const mobileAngle = element('mobile-angle')
const angleSlot = element('angle-slot')
const phone = matchMedia('(max-width: 850px)')
const legend = element('legend')
const labels = document.querySelector<HTMLElement>('.plan-labels')!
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
  fork: '叉面是压制钢板。前段开口露出承载滚轮，圆弧叉尖盖住引入滚轮。',
  roller: '从叉底看双滚轮、共用摇架和推杆。叉尖另有一只小滚轮。',
  hydraulics: '手柄下方可见柱塞回位弹簧，镀铬升降活塞托住叉架。下方是两只转向轮。',
  plan: '点选一行查看内外侧的测量位置。拖动角度改变扫过的范围，同心弯道的最小余量保持相同。放大后可拖动平移。',
}
let view: View = 'overview'
let width: Width = 'base'
let load: Load = 'truck'
let scene: Awaited<ReturnType<typeof createScene>> | undefined
let revealOnAngleCommit = false

function placeAngle() {
  const docked = phone.matches && view === 'plan' && !revealOnAngleCommit
  mobileAngle.hidden = !docked
  const destination = docked ? mobileAngle : angleSlot
  if (angleControls.parentElement !== destination) {
    const retainFocus = document.activeElement === angle
    destination.append(angleControls)
    if (retainFocus) angle.focus({ preventScroll: true })
  }
}
phone.addEventListener('change', placeAngle)

function setView(next: View, reveal = false) {
  view = next
  stage.dataset.view = next
  scene?.setView(next)
  name.textContent = next === 'plan' ? '转角俯视' :
    views.find(button => button.dataset.view === next)!.firstChild!.textContent!.trim()
  note.textContent = notes[next]
  legend.hidden = next !== 'plan'
  labels.hidden = next !== 'plan'
  for (const button of views) button.setAttribute('aria-pressed', String(button.dataset.view === next))
  placeAngle()
  if (reveal && phone.matches) {
    stage.scrollIntoView({ block: 'nearest' })
  }
}

function renderGap(id: string, distance: number) {
  const field = element(id)
  field.dataset.state = gapMillimetres(distance) < 0 ? 'over' : 'clear'
  field.textContent = formatGap(distance)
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
  const overhang = -gapMillimetres(truck.outer)
  result.textContent = overhang > 0
    ? `托盘留在通道内，含车轮廓越过外侧 ${overhang} mm。`
    : '两种轮廓均在弯道边界内。正值表示仍有余量。'
  result.dataset.state = overhang > 0 ? 'over' : 'clear'
  element('over-key').hidden = overhang <= 0
}
function revealComparison() {
  if (view !== 'plan') setView('plan', true)
  else if (stage.getBoundingClientRect().bottom < 120 && phone.matches) {
    stage.scrollIntoView({ block: 'nearest' })
  }
}

for (const button of views) {
  button.addEventListener('click', () => setView(button.dataset.view as View, true))
}
for (const button of widths) {
  button.textContent = `${(outerWall[button.dataset.width as Width] - d.innerLimit).toFixed(3)} m`
  button.addEventListener('click', () => {
    width = button.dataset.width as Width
    widths.forEach(choice => choice.setAttribute('aria-pressed', String(button === choice)))
    revealComparison()
    refresh()
  })
}
for (const button of loads) {
  button.addEventListener('click', () => {
    load = button.dataset.load as Load
    loads.forEach(choice => choice.setAttribute('aria-pressed', String(button === choice)))
    revealComparison()
    refresh()
  })
}
angle.addEventListener('input', () => {
  if (view !== 'plan') {
    revealOnAngleCommit = true
    setView('plan')
  }
  refresh()
})
angle.addEventListener('change', () => {
  if (!revealOnAngleCommit) return
  revealOnAngleCommit = false
  placeAngle()
  revealComparison()
})
zoomIn.addEventListener('click', () => scene?.zoom(1.24))
zoomOut.addEventListener('click', () => scene?.zoom(1 / 1.24))
reset.addEventListener('click', () => setView(view))
createScene(element('model'), asset).then(next => {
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

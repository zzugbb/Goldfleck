import { mount, type Stack, type View } from './scene'

const stage = document.querySelector<HTMLElement>('#stage')!
const host = document.querySelector<HTMLElement>('#scene')!
const visual = document.querySelector<HTMLElement>('#visual')!
const status = document.querySelector<HTMLElement>('#status')!
const label = document.querySelector<HTMLElement>('#view-label')!
const height = document.querySelector<HTMLElement>('#assembly-height')!
const note = document.querySelector<HTMLElement>('#detail-note')!
const zoomIn = document.querySelector<HTMLButtonElement>('#zoom-in')!
const zoomOut = document.querySelector<HTMLButtonElement>('#zoom-out')!
const back = document.querySelector<HTMLButtonElement>('#back-inspection')!
const stackButtons = [...document.querySelectorAll<HTMLButtonElement>('button[data-stack]')]
const viewButtons = [...document.querySelectorAll<HTMLButtonElement>('button[data-view]')]
const compact = matchMedia('(max-width: 760px)')

const stacks = {
  double: { name: '双层围板', height: 534, note: '两道围板沿底托叠放，转角处的金属件略伸出托盘边缘。' },
  single: { name: '单层围板', height: 339, note: '一道围板的木板高 195 mm、厚 19.5 mm，四角由金属铰链连接。' },
  bare: { name: '裸托', height: 144, note: '取下两道围板后可从上方查看铺板，也可转到短端查看入叉开口。' },
}
const views: Record<View, string> = { whole: '总览', fork: '短端入叉面', hinge: '前右角铰链' }
let stack: Stack = 'double'
let view: View = 'whole'
let origin: HTMLButtonElement | undefined
let viewer: Awaited<ReturnType<typeof mount>> | undefined

function paint() {
  stage.dataset.stack = stack
  stage.dataset.view = view
  height.textContent = String(stacks[stack].height)
  label.textContent = stage.dataset.state === 'unavailable' ? '封面 · 双层围板'
    : stacks[stack].name + ' · ' + views[view]
  note.textContent = view === 'whole' ? stacks[stack].note : view === 'fork'
    ? '镜头对准底托的 800 mm 短端。沿两处开口向内看，可辨认铺板、垫块与底板。'
    : '镜头对准下层围板前右角。转动模型可查看相邻木板上的两片合页、铰轴和下伸定位片。'
  for (const button of stackButtons) button.setAttribute('aria-pressed', String(stack === button.dataset.stack))
  for (const button of viewButtons) button.setAttribute('aria-pressed', String(view === button.dataset.view))
  back.hidden = !viewer || !compact.matches || !origin
}

function show(button: HTMLButtonElement) {
  origin = button
  const bareClearedHinge = button.dataset.stack === 'bare' && view === 'hinge'
  if (bareClearedHinge) view = 'whole'
  paint()
  if (button.dataset.view || bareClearedHinge) viewer?.show(stack, view)
  else viewer?.setStack(stack)
  if (!compact.matches || !viewer) return
  if (visual.getBoundingClientRect().top < 0 || label.getBoundingClientRect().bottom > innerHeight) {
    visual.scrollIntoView({ block: 'start' })
  }
  label.focus({ preventScroll: true })
}

for (const button of stackButtons) {
  button.addEventListener('click', () => {
    stack = button.dataset.stack as Stack
    show(button)
  })
}
for (const button of viewButtons) {
  button.addEventListener('click', () => {
    view = button.dataset.view as View
    if (view === 'hinge' && stack === 'bare') stack = 'single'
    show(button)
  })
}
back.addEventListener('click', () => {
  origin?.focus({ preventScroll: true })
  origin?.scrollIntoView({ block: 'center' })
})
zoomIn.addEventListener('click', () => viewer?.zoom(1.25))
zoomOut.addEventListener('click', () => viewer?.zoom(1 / 1.25))
compact.addEventListener('change', paint)
paint()

mount(host).then(scene => {
  viewer = scene
  viewer.show(stack, view)
  stage.dataset.state = 'ready'
  host.removeAttribute('aria-busy')
  status.hidden = true
  zoomIn.disabled = zoomOut.disabled = false
  paint()
}).catch(error => {
  if (import.meta.env.DEV) console.warn(error)
  host.removeAttribute('aria-busy')
  stage.dataset.state = 'unavailable'
  status.textContent = '三维暂时无法打开，可查看尺寸或下载完整模型。'
  paint()
})

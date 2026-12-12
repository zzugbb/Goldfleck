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
const views: Record<View, string> = {
  whole: '总览', underside: '托盘底面', fork: '短端叉孔', 'side-fork': '长侧叉孔',
  hinge: '下层前右角', 'upper-hinge': '上层前右角',
}
const detailNotes: Record<Exclude<View, 'whole'>, string> = {
  underside: '从底部查看三根底板、钉帽与轮子越过底板时接触的斜边。',
  fork: '短端两处叉孔各净宽 227.5 mm，地面到横板底面高 100 mm。三根底板沿进叉方向延伸。',
  'side-fork': '长侧两处叉孔各净宽 382.5 mm。横向进叉需越过三根底板，底板顶面到上方铺板净高 100 mm。',
  hinge: '下层前右角。定位片向下套在托盘边缘，转动可查看木板内侧的铆尾。',
  'upper-hinge': '上层前右角。沿铰链向下看，可以看到定位片怎样套住下层箱角。',
}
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
  note.textContent = view === 'whole' ? stacks[stack].note : detailNotes[view]
  for (const button of stackButtons) button.setAttribute('aria-pressed', String(stack === button.dataset.stack))
  for (const button of viewButtons) button.setAttribute('aria-pressed', String(view === button.dataset.view))
  back.hidden = !viewer || !compact.matches || !origin
}

function show(button: HTMLButtonElement, reframe: boolean) {
  origin = button
  paint()
  if (reframe) viewer?.show(stack, view)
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
    const previous = view
    if (view === 'upper-hinge' && stack !== 'double') view = 'hinge'
    if (view === 'hinge' && stack === 'bare') view = 'whole'
    show(button, view !== previous)
  })
}
for (const button of viewButtons) {
  button.addEventListener('click', () => {
    view = button.dataset.view as View
    if (view === 'hinge' && stack === 'bare') stack = 'single'
    if (view === 'upper-hinge') stack = 'double'
    show(button, true)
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

import type { View, mount } from './scene'
import type { BayReading, Placement } from './layout'

const stage = document.querySelector<HTMLElement>('#stage')!
const host = document.querySelector<HTMLElement>('#scene')!
const status = document.querySelector<HTMLElement>('#status')!
const viewLabel = document.querySelector<HTMLElement>('#view-label')!
const back = document.querySelector<HTMLButtonElement>('#back-inspection')!
const reset = document.querySelector<HTMLButtonElement>('#reset-view')!
const zoomIn = document.querySelector<HTMLButtonElement>('#zoom-in')!
const zoomOut = document.querySelector<HTMLButtonElement>('#zoom-out')!
const angle = document.querySelector<HTMLInputElement>('#angle')!
const goalValue = document.querySelector<HTMLOutputElement>('#goal-value')!
const widthValue = document.querySelector<HTMLElement>('#clear-width')!
const actualAngle = document.querySelector<HTMLElement>('#actual-angle')!
const contactNote = document.querySelector<HTMLElement>('#contact-note')!
const inspectContact = document.querySelector<HTMLButtonElement>('#inspect-contact')!
const modes = document.querySelectorAll<HTMLButtonElement>('button[data-mode]')
const options = [...document.querySelectorAll<HTMLButtonElement>('button[data-view]')]
const narrow = window.matchMedia('(max-width: 760px)')
const notes = {
  object: '推把端装两只带刹万向轮，另一端为定向轮。点选构件可以拉近查看。',
  tray: '两层盘面距地分别为 248 和 870 mm，四周翻边高 40 mm。旋转模型可查看托盘背面与立柱连接处。',
  handle: '横向推把的两端焊在立柱上。左右按站在推把端、面向车身时的方向区分。',
  brake: '推把端的两只万向轮都带双止动刹车，可同时锁住滚动和转向。左右按站在推把端、面向车身时的方向区分。',
}

let viewer: Awaited<ReturnType<typeof mount>> | undefined
let view: View = 'object'
let lastPart: keyof typeof notes = 'object'
let lastBay: Placement = 'wall'
let returnTo: HTMLButtonElement | undefined

function presentReading(reading: BayReading) {
  const degrees = Number(reading.stoppedAt.toFixed(1))
  actualAngle.textContent = degrees + '°'
  widthValue.textContent = Math.round(reading.clearance * 1000).toLocaleString('en-US')
  contactNote.dataset.blocked = String(Boolean(reading.contactPart))
  inspectContact.hidden = !reading.contact
  if (inspectContact.hidden && returnTo === inspectContact) returnTo = options.find(button => button.dataset.view === view)
  const info = reading.contactPart
    ? '柜门在 ' + degrees + '° 首次碰到' + reading.contactPart + '。'
    : reading.goal === 0 ? '柜门已闭合。' : '柜门可以打开到目标角度。'
  const note = info + '净宽从车后外缘量到对侧通道线。'
  if (contactNote.textContent !== note) contactNote.textContent = note
}

function updateCaption() {
  const selected = options.find(button => button.dataset.view === view)!
  const caption = viewer?.getDetail() ?? selected.querySelector('span')!.textContent
  if (viewLabel.textContent !== caption) viewLabel.textContent = caption
}

function showFigure(from: HTMLButtonElement) {
  returnTo = from
  if (narrow.matches) {
    back.hidden = !viewer
    viewLabel.focus({ preventScroll: true })
    document.querySelector('#visual')!.scrollIntoView({ block: 'start' })
  }
}

function select(next: View, from?: HTMLButtonElement, fromModel = false) {
  view = next
  const bay = next === 'wall' || next === 'service'
  if (bay) lastBay = next
  else lastPart = next
  stage.dataset.view = next
  document.querySelector<HTMLElement>('#part-panel')!.hidden = bay
  document.querySelector<HTMLElement>('#bay-panel')!.hidden = !bay
  for (const button of modes) button.setAttribute('aria-pressed', String(button.dataset.mode === (bay ? 'bay' : 'part')))
  const selected = options.find(button => button.dataset.view === next)!
  for (const button of options) button.setAttribute('aria-pressed', String(button === selected))
  if (!bay) document.querySelector<HTMLElement>('#part-note')!.textContent = notes[next]
  const reading = viewer?.show(next)
  updateCaption()
  if (reading) presentReading(reading)
  if (from) showFigure(from)
  else if (fromModel) returnTo = selected
  back.hidden = !narrow.matches || !viewer || !returnTo
}

inspectContact.addEventListener('click', () => {
  if (viewer?.focusContact()) showFigure(inspectContact)
})
for (const button of options) button.addEventListener('click', () => select(button.dataset.view as View, button))
for (const button of modes) button.addEventListener('click', () => select(button.dataset.mode === 'bay' ? lastBay : lastPart, button))
back.addEventListener('click', () => { returnTo?.focus({ preventScroll: true }); returnTo?.scrollIntoView({ block: 'center' }) })
narrow.addEventListener('change', () => { back.hidden = !narrow.matches || !viewer || !returnTo })
reset.addEventListener('click', () => viewer?.show(view))
zoomIn.addEventListener('click', () => viewer?.zoom(1.25))
zoomOut.addEventListener('click', () => viewer?.zoom(1 / 1.25))
angle.addEventListener('input', () => {
  goalValue.value = angle.value + '°'
  const reading = viewer?.setAngle(angle.valueAsNumber)
  if (reading) presentReading(reading)
})

async function start() {
  try {
    const { mount } = await import('./scene')
    viewer = await mount(host, next => select(next, undefined, true), updateCaption)
    viewer.setAngle(angle.valueAsNumber)
    select(view)
    stage.dataset.state = 'ready'
    for (const button of [reset, zoomIn, zoomOut]) button.disabled = false
    status.hidden = true
  } catch (err) {
    viewer = undefined
    select('object')
    for (const button of [...modes, ...options]) button.disabled = true
    stage.dataset.state = 'unavailable'
    host.replaceChildren()
    viewLabel.textContent = '整车封面'
    document.querySelector<HTMLElement>('#part-note')!.textContent = '推把端为两只带刹万向轮，对端为两只定向轮。两层盘面距地分别为 248 和 870 mm。'
    for (const hint of document.querySelectorAll<HTMLElement>('.caption-text > span, .tools')) hint.hidden = true
    status.textContent = '三维预览暂不可用。可查看整车封面或下载下方的 GLB。'
    console.error('检修推车预览载入失败', err)
  } finally {
    host.setAttribute('aria-busy', 'false')
  }
}
void start()

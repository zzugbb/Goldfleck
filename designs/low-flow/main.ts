import { defaultSampleIndex, lowFlowLimit, samples } from './data'
import type { FocusTarget } from './scene'
import { mountTrend } from './trend'

const equipment = {
  flow: { label: '流量计', location: '位于循环泵出口后的供液管上，测量多柜共用的总流量。' },
  pump: { label: '循环泵', location: '冷却液从泵正面的吸入口进入，经顶部排出口流向供液管。' },
  supply: { label: '供液阀', location: '位于流量计下游，靠近去往柜侧供液总管的接口。' },
  return: { label: '回液阀', location: '位于柜侧回液进入 CDU 的一端，阀后接入板式换热器。' },
} satisfies Record<FocusTarget, { label: string; location: string }>

const snapshot = document.querySelector<HTMLElement>('#snapshot')!
const sampleTime = document.querySelector<HTMLTimeElement>('#sample-time')!
const flowReading = document.querySelector<HTMLElement>('#flow-reading')!
const flowUnit = document.querySelector<HTMLElement>('#flow-unit')!
const flowStatus = document.querySelector<HTMLElement>('#flow-status')!
const flowContext = document.querySelector<HTMLElement>('#flow-context')!
const announcement = document.querySelector<HTMLElement>('#sample-announcement')!
const previous = document.querySelector<HTMLButtonElement>('#previous')!
const next = document.querySelector<HTMLButtonElement>('#next')!
const readings = [...snapshot.querySelectorAll<HTMLButtonElement>('[data-target]')]
const sceneHost = document.querySelector<HTMLElement>('#scene')!
const sceneStatus = document.querySelector<HTMLElement>('#scene-status')!
const viewTitle = document.querySelector<HTMLElement>('#view-title')!
const viewReading = document.querySelector<HTMLElement>('#view-reading')!
const viewTime = viewReading.querySelector('time')!
const viewValue = viewReading.querySelector('strong')!
const handleNote = document.querySelector<HTMLElement>('#handle-note')!
const viewNote = document.querySelector<HTMLElement>('#view-note')!
const backReadings = document.querySelector<HTMLButtonElement>('#back-readings')!
const reset = document.querySelector<HTMLButtonElement>('#reset-camera')!
const zoomIn = document.querySelector<HTMLButtonElement>('#zoom-in')!
const zoomOut = document.querySelector<HTMLButtonElement>('#zoom-out')!
const compact = matchMedia('(max-width: 760px)')
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')

let activeIndex = defaultSampleIndex
let focusTarget: FocusTarget | null = null
let scene: ReturnType<typeof import('./scene').mountScene> | undefined
const updateTrend = mountTrend(selectSample)

document.querySelector('#limit-key')!.textContent = String(lowFlowLimit)

function selectSample(index: number) {
  const sample = samples[index]
  if (!sample) return
  activeIndex = index
  const { flow } = sample
  const state = flow === null ? 'missing' : flow < lowFlowLimit ? 'low' : 'normal'
  snapshot.dataset.state = state
  sampleTime.dateTime = sampleTime.textContent = sample.time
  flowReading.textContent = flow === null ? '—' : String(flow)
  flowUnit.hidden = flow === null
  flowStatus.textContent = state === 'missing' ? '流量断采' : state === 'low' ? '低于演示下限' : '达到演示下限'
  flowContext.textContent = flow === null ? '该时刻没有流量样本' : '下限 ' + lowFlowLimit + ' L/min'

  for (const button of readings) {
    const target = button.dataset.target as FocusTarget
    const value = button.querySelector('.reading-state')!
    if (target === 'flow') {
      button.dataset.readingState = state
      value.textContent = flow === null ? '无采样' : flow + ' L/min'
    } else {
      const reading = sample[target]
      button.dataset.readingState = reading.status
      value.textContent = reading.status === 'valid' ? reading.value : reading.status === 'stale' ? '读数过期' : '无采样'
    }
  }

  previous.disabled = index === 0
  next.disabled = index === samples.length - 1
  updateTrend(index)
  updateViewReading()
  announcement.textContent = sample.time + '，' + (flow === null ? '流量断采' : flow + ' L/min，' + flowStatus.textContent)
}

function updateViewReading() {
  const reading = readings.find(button => button.dataset.target === focusTarget)
  viewReading.hidden = !reading
  if (!reading) return
  viewTime.dateTime = viewTime.textContent = samples[activeIndex].time
  viewValue.textContent = reading.querySelector('.reading-state')!.textContent
  viewReading.dataset.readingState = reading.dataset.readingState
  handleNote.hidden = focusTarget !== 'supply' && focusTarget !== 'return'
}

function updateView() {
  const state = sceneHost.dataset.renderState
  const ready = state === 'ready'
  sceneHost.setAttribute('aria-busy', String(state === 'loading'))
  sceneStatus.hidden = ready
  if (!ready) sceneStatus.textContent = state === 'failed' ? '三维画面暂不可用，可继续核对读数和设备位置。' : '正在加载柜侧水路…'
  reset.disabled = zoomIn.disabled = zoomOut.disabled = !ready
  viewTitle.textContent = focusTarget ? (ready ? '近景 · ' : '') + equipment[focusTarget].label : '柜侧水路'
  viewNote.textContent = focusTarget ? equipment[focusTarget].location
    : ready ? '箭头标示设计流向。点设备标签或时刻快照里的读数查看近景。'
      : '回液阀 → 板式换热器 → 循环泵 → 流量计 → 供液阀'
  backReadings.hidden = !focusTarget
  updateViewReading()
}

function locate(target: FocusTarget | null) {
  if (target !== focusTarget || target === null) scene?.focus(target)
  focusTarget = target
  for (const button of readings) {
    const active = button.dataset.target === target
    button.setAttribute('aria-pressed', String(active))
    button.querySelector('.reading-arrow')!.textContent = active ? '◎' : '↗'
  }
  updateView()
}

const scrollBehavior = (): ScrollBehavior => reducedMotion.matches ? 'instant' : 'smooth'
const observer = new MutationObserver(updateView)
observer.observe(sceneHost, { attributes: true, attributeFilter: ['data-render-state'] })
previous.addEventListener('click', () => selectSample(activeIndex - 1))
next.addEventListener('click', () => selectSample(activeIndex + 1))
reset.addEventListener('click', () => locate(null))
zoomIn.addEventListener('click', () => scene?.zoom(1.25))
zoomOut.addEventListener('click', () => scene?.zoom(1 / 1.25))

for (const button of readings) {
  const target = button.dataset.target as FocusTarget
  button.addEventListener('click', event => {
    locate(target)
    if (!compact.matches) return
    if (event.detail === 0) viewTitle.focus({ preventScroll: true })
    sceneHost.parentElement!.scrollIntoView({ block: 'start', behavior: scrollBehavior() })
  })
}

backReadings.addEventListener('click', () => {
  const button = readings.find(item => item.dataset.target === focusTarget)
  if (!button) return
  button.focus({ preventScroll: true })
  snapshot.scrollIntoView({ block: 'start', behavior: scrollBehavior() })
})

selectSample(defaultSampleIndex)
void import('./scene').then(({ mountScene }) => {
  scene = mountScene(sceneHost, target => locate(target))
  if (focusTarget) scene.focus(focusTarget)
}).catch(() => {
  sceneHost.dataset.renderState = 'failed'
})

import { defaultSampleIndex, samples, temperatureDifference, type PointId, type Reading, type Sample } from './data'
import type { SceneTarget } from './scene'
import { mountTrend } from './trend'

const points = {
  'TT-31': { name: '供水温度', detail: '温套位于设施侧下方接管。水从干式冷却器流入板换。' },
  'TT-32': { name: '回水温度', detail: '温套位于设施侧上方接管。水从板换流向干式冷却器。' },
  'FT-31': { name: '回水流量', detail: '流量计位于设施侧上方出口后的回水直管。' },
  'TT-21': { name: '供液温度', detail: '温套位于柜侧下方接管。冷却液从板换流向计算柜。' },
  'TT-22': { name: '回液温度', detail: '温套位于柜侧上方接管。冷却液从计算柜流入板换。' },
  'FT-21': { name: '供液流量', detail: '流量计位于柜侧下方出口后的供液直管。' },
} satisfies Record<PointId, { name: string; detail: string }>

const sides = {
  facility: ['TT-31', 'TT-32', 'FT-31'],
  cabinet: ['TT-21', 'TT-22', 'FT-21'],
} as const
type Side = keyof typeof sides

const sampleTime = document.querySelector<HTMLTimeElement>('#sample-time')!
const sampleSummary = document.querySelector<HTMLElement>('#sample-summary')!
const announcement = document.querySelector<HTMLElement>('#time-announcement')!
const previous = document.querySelector<HTMLButtonElement>('#previous')!
const next = document.querySelector<HTMLButtonElement>('#next')!
const eventJump = document.querySelector<HTMLButtonElement>('#event-jump')!
const sceneHost = document.querySelector<HTMLElement>('#scene')!
const sceneStatus = document.querySelector<HTMLElement>('#scene-status')!
const viewTitle = document.querySelector<HTMLElement>('#view-title')!
const viewNote = document.querySelector<HTMLElement>('#view-note')!
const viewReading = document.querySelector<HTMLElement>('#view-reading')!
const viewTime = viewReading.querySelector('time')!
const viewValue = viewReading.querySelector('strong')!
const viewObservation = viewReading.querySelector('small')!
const focusExchanger = document.querySelector<HTMLButtonElement>('#focus-exchanger')!
const backReadings = document.querySelector<HTMLButtonElement>('#back-readings')!
const reset = document.querySelector<HTMLButtonElement>('#reset-camera')!
const zoomIn = document.querySelector<HTMLButtonElement>('#zoom-in')!
const zoomOut = document.querySelector<HTMLButtonElement>('#zoom-out')!
const compact = matchMedia('(max-width: 880px)')
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
const rows = new Map<PointId, ReturnType<typeof createRow>>()
const deltaPanels = [...document.querySelectorAll<HTMLElement>('[data-delta]')].map(panel => ({
  panel,
  readings: sides[panel.dataset.delta as Side],
  value: panel.querySelector<HTMLElement>('.delta-value')!,
  reason: panel.querySelector<HTMLElement>('.delta-reason')!,
}))

let activeIndex = defaultSampleIndex
let selected: SceneTarget | null = null
let scene: ReturnType<typeof import('./scene').mountScene> | undefined

function formatPoint(id: PointId, reading: Reading) {
  if (reading.quality === 'missing') return '缺采'
  if (reading.quality === 'stale') return '读数过期'
  return reading.value.toFixed(1) + (id.startsWith('TT') ? ' °C' : ' L/min')
}

function observation(reading: Reading, sample: Sample) {
  if (reading.quality === 'stale') return '上次 ' + reading.observedAt
  if (reading.quality === 'valid' && reading.observedAt !== sample.time) return '采自 ' + reading.observedAt
  return ''
}

function createRow(id: PointId) {
  const button = document.createElement('button')
  button.type = 'button'
  button.dataset.point = id
  button.setAttribute('aria-controls', 'scene')
  button.setAttribute('aria-pressed', 'false')
  button.innerHTML = `<span class="point-label"><b>${points[id].name}</b><small>${id}</small></span>
    <span class="point-measure"><strong class="point-value"></strong><small class="point-observation" hidden></small></span>
    <span class="point-action" aria-hidden="true">↗</span>`
  button.addEventListener('click', event => {
    selectPoint(id)
    if (!compact.matches) return
    if (event.detail === 0) viewTitle.focus({ preventScroll: true })
    sceneHost.parentElement!.scrollIntoView({ block: 'start', behavior: scrollBehavior() })
  })
  return {
    button,
    value: button.querySelector<HTMLElement>('.point-value')!,
    observed: button.querySelector<HTMLElement>('.point-observation')!,
    action: button.querySelector<HTMLElement>('.point-action')!,
  }
}

for (const side of Object.keys(sides) as Side[]) {
  const host = document.querySelector('#' + side + '-points')!
  for (const id of sides[side]) {
    const row = createRow(id)
    rows.set(id, row)
    host.append(row.button)
  }
}

const updateTrend = mountTrend(selectSample)
const scrollBehavior = (): ScrollBehavior => reducedMotion.matches ? 'instant' : 'smooth'

function selectSample(index: number) {
  const sample = samples[index]
  if (!sample) return
  activeIndex = index
  sampleTime.dateTime = sampleTime.textContent = sample.time
  sampleSummary.textContent = index === defaultSampleIndex ? '柜侧供液升温' : '回放快照'
  if (index === defaultSampleIndex && document.activeElement === eventJump) {
    document.querySelector<HTMLButtonElement>(`[data-sample="${index}"]`)?.focus({ preventScroll: true })
  }
  eventJump.hidden = index === defaultSampleIndex
  previous.disabled = index === 0
  next.disabled = index === samples.length - 1
  for (const [id, row] of rows) {
    const reading = sample.readings[id]
    row.button.dataset.quality = reading.quality
    row.value.textContent = formatPoint(id, reading)
    row.observed.textContent = observation(reading, sample)
    row.observed.hidden = !row.observed.textContent
  }
  for (const { panel, readings, value, reason } of deltaPanels) {
    const difference = temperatureDifference(sample, readings[0], readings[1])
    value.textContent = difference.value === null ? '—' : difference.value.toFixed(1) + ' °C'
    panel.dataset.available = String(difference.value !== null)
    reason.textContent = difference.reason
    reason.hidden = difference.reason === null
  }
  updateTrend(index)
  updateViewReading()
  announcement.textContent = `${sample.time}，设施供水 ${formatPoint('TT-31', sample.readings['TT-31'])}，柜侧供液 ${formatPoint('TT-21', sample.readings['TT-21'])}`
}

function updateViewReading() {
  viewReading.hidden = !selected || selected === 'exchanger'
  if (!selected || selected === 'exchanger') return
  const sample = samples[activeIndex]
  const reading = sample.readings[selected]
  viewReading.dataset.quality = reading.quality
  viewTime.dateTime = viewTime.textContent = sample.time
  viewValue.textContent = formatPoint(selected, reading)
  viewObservation.textContent = observation(reading, sample)
  viewObservation.hidden = !viewObservation.textContent
}

function updateView() {
  const state = sceneHost.dataset.renderState
  const ready = state === 'ready'
  sceneHost.setAttribute('aria-busy', String(state === 'loading'))
  sceneStatus.hidden = ready
  sceneStatus.textContent = state === 'failed' ? '三维画面暂不可用，仍可核对读数和接管位置。' : '正在加载板换与接管…'
  reset.disabled = zoomIn.disabled = zoomOut.disabled = focusExchanger.disabled = !ready
  const instrument = selected === 'exchanger' ? null : selected
  viewTitle.textContent = selected === 'exchanger' ? '板换近景'
    : instrument ? instrument + ' · ' + points[instrument].name : '板式换热器'
  viewNote.textContent = selected === 'exchanger' ? '旋转查看压紧板片、承载梁和后立柱。'
    : instrument ? points[instrument].detail
    : ready ? '箭头标示流向。点仪表或板换本体查看近景。'
      : '设施侧下进上出，柜侧上进下出。'
  focusExchanger.setAttribute('aria-pressed', String(selected === 'exchanger'))
  backReadings.hidden = !instrument
  updateViewReading()
}

function selectPoint(id: SceneTarget | null) {
  selected = id
  scene?.focus(id)
  for (const [key, row] of rows) {
    const active = key === id
    row.button.setAttribute('aria-pressed', String(active))
    row.action.textContent = active ? '◎' : '↗'
  }
  updateView()
}

previous.addEventListener('click', () => selectSample(activeIndex - 1))
next.addEventListener('click', () => selectSample(activeIndex + 1))
eventJump.addEventListener('click', () => selectSample(defaultSampleIndex))
reset.addEventListener('click', () => selectPoint(null))
focusExchanger.addEventListener('click', () => selectPoint('exchanger'))
zoomIn.addEventListener('click', () => scene?.zoom(1.25))
zoomOut.addEventListener('click', () => scene?.zoom(1 / 1.25))
backReadings.addEventListener('click', () => {
  const button = selected && selected !== 'exchanger' ? rows.get(selected)?.button : undefined
  button?.focus({ preventScroll: true })
  button?.scrollIntoView({ block: 'center', behavior: scrollBehavior() })
})

selectSample(defaultSampleIndex)
new MutationObserver(updateView).observe(sceneHost, { attributes: true, attributeFilter: ['data-render-state'] })
void import('./scene').then(({ mountScene }) => {
  scene = mountScene(sceneHost, selectPoint)
  if (selected) scene.focus(selected)
}).catch(() => {
  sceneHost.dataset.renderState = 'failed'
})

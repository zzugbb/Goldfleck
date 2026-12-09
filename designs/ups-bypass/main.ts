import './style.css'
import {
  equipment, equipmentIds, evaluate, labels, loadIds, loads, reserveLabels,
  type Focus, type Mark, type Mode, type View,
} from './data.ts'
import { createDiagram } from './diagram.ts'
import type { createScene, RenderStatus } from './scene.ts'

const download = document.querySelector<HTMLAnchorElement>('#download')!
download.href = new URL('./switchroom.glb',import.meta.url).href

const stage = document.querySelector<HTMLElement>('#stage')!
const model = document.querySelector<HTMLElement>('#model')!
const markers = document.querySelector<HTMLElement>('#markers')!
const equipmentList = document.querySelector<HTMLElement>('#equipments')!
const loadList = document.querySelector<HTMLElement>('#loads')!
const notice = document.querySelector<HTMLElement>('#notice')!
const reading = document.querySelector<HTMLElement>('#reading')!
const detailTitle = document.querySelector<HTMLElement>('#detail-title')!
const detail = document.querySelector<HTMLElement>('#detail')!
const powered = document.querySelector<HTMLOutputElement>('#powered')!
const backed = document.querySelector<HTMLOutputElement>('#backed')!
const clear = document.querySelector<HTMLButtonElement>('#clear')!
const outage = document.querySelector<HTMLInputElement>('#simulate-outage')!
const reset = document.querySelector<HTMLButtonElement>('#reset')!
const zooms = [...document.querySelectorAll<HTMLButtonElement>('[data-zoom]')]
const modes = [...document.querySelectorAll<HTMLButtonElement>('[data-mode]')]
const views = [...document.querySelectorAll<HTMLButtonElement>('[data-view][aria-pressed]')]
const equipmentButtons = new Map<Mark,HTMLButtonElement>()
const markerButtons = new Map<Mark,HTMLButtonElement>()
const loadButtons = new Map<typeof loadIds[number], {
  button: HTMLButtonElement; power: HTMLSpanElement; reserve: HTMLSpanElement;
}>()
const viewNames: Record<View,string> = { room:'设备总览', ac:'柜顶进出线', dc:'柜底直流剖视' }
let state = evaluate('normal',true)
let mode: Mode = 'normal'
let focus: Focus = null
let view: View = 'room'
let viewer: ReturnType<typeof createScene> | undefined

function componentButton(code: string, label: string) {
  const button = document.createElement('button')
  button.type = 'button'
  const identifier = document.createElement('b')
  identifier.textContent = code
  const name = document.createElement('span')
  name.textContent = label
  button.append(identifier,name)
  return button
}

for (const id of equipmentIds) {
  const item = equipment[id]
  const button = componentButton(item.code,item.label)
  button.addEventListener('click',event => locate(id,event))
  equipmentList.append(button)
  equipmentButtons.set(id,button)
}

for (const id of loadIds) {
  const data = loads[id]
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'load-row'
  const identity = document.createElement('span')
  const code = document.createElement('strong')
  code.textContent = data.code
  const label = document.createElement('span')
  label.textContent = data.label
  identity.append(code,label)
  const power = document.createElement('span')
  const reserve = document.createElement('span')
  power.className = 'power'
  reserve.className = 'reserve'
  button.append(identity,power,reserve)
  button.addEventListener('click',event => locate(id,event))
  loadList.append(button)
  loadButtons.set(id,{button,power,reserve})
}

for (const [id, item] of Object.entries(labels) as [Mark,typeof labels[Mark]][]) {
  const marker = document.createElement('button')
  marker.type = 'button'
  marker.className = 'marker'
  marker.textContent = item.code
  marker.setAttribute('aria-label','定位'+item.label)
  marker.hidden = true
  marker.addEventListener('click',() => {
    locate(id)
    model.querySelector('canvas')?.focus({ preventScroll:true })
  })
  markerButtons.set(id,marker)
  markers.append(marker)
}

const diagram = createDiagram(document.querySelector<HTMLElement>('#diagram')!,locate)

function refresh() {
  stage.dataset.view = view
  stage.dataset.focus = focus ?? 'all'
  stage.dataset.mode = mode
  stage.dataset.mains = String(!outage.checked)
  reading.textContent = focus ? viewNames[view]+' · '+labels[focus].code : viewNames[view]
  for (const button of modes) button.setAttribute('aria-pressed',String(button.dataset.mode===mode))
  for (const button of views) button.setAttribute('aria-pressed',String(button.dataset.view===view))
  for (const [id,button] of equipmentButtons) button.setAttribute('aria-pressed',String(focus===id))
  for (const [id,button] of markerButtons) button.setAttribute('aria-pressed',String(focus===id))
  for (const [id, item] of loadButtons) {
    const load = state.readings[id]
    item.button.setAttribute('aria-pressed',String(focus===id))
    item.power.textContent = load.powered ? '有电' : '失电'
    item.power.dataset.signal = load.signal
    item.reserve.textContent = reserveLabels[load.reserve]
    item.reserve.dataset.reserve = load.reserve
  }
  powered.value = String(state.powered)
  backed.value = String(state.backed)
  clear.hidden = focus === null
  detailTitle.textContent = focus ? labels[focus].label : (mode === 'normal' ? '正常供电' : '检修旁路')
  if (focus && focus in loads) {
    const output = state.readings[focus as typeof loadIds[number]]
    detail.textContent = output.from+'。'+labels[focus].detail
  } else detail.textContent = focus ? labels[focus].detail : state.summary
  diagram.update(state,focus)
}

function locate(id: Mark, event?: MouseEvent) {
  focus = id
  if (id in loads || (view === 'ac' && (id === 'lv' || id === 'bypass' || id === 'output'))) view = 'ac'
  else if (id === 'battery' || (view === 'dc' && id === 'ups')) view = 'dc'
  else view = 'room'
  viewer?.setFrame(view,focus)
  refresh()
  if (event && stage.getBoundingClientRect().bottom < 170) {
    document.querySelector('.stage-tools')?.scrollIntoView({block:'start'})
    if (event.detail === 0) model.querySelector('canvas')?.focus({preventScroll:true})
  }
}

function applyScenario() {
  state = evaluate(mode,!outage.checked)
  viewer?.setState(state)
  refresh()
}

function graphics(status: RenderStatus) {
  stage.dataset.graphics = status
  notice.hidden = status === 'ready'
  notice.textContent = status === 'unavailable' ? '三维预览不可用。供电单线、负载清单和模型下载可继续使用。' : '正在加载三维配电区…'
  for (const button of [reset,...zooms]) button.disabled = status !== 'ready'
}

for (const button of modes) button.addEventListener('click',() => {
  mode = button.dataset.mode === 'maintenance' ? 'maintenance' : 'normal'
  applyScenario()
})
outage.addEventListener('change',applyScenario)
for (const button of views) button.addEventListener('click',() => {
  view = button.dataset.view as View
  if (view === 'dc' && focus !== 'battery' && focus !== 'ups') focus = null
  if (view === 'room' && focus && focus in loads) focus = null
  viewer?.setFrame(view,focus)
  refresh()
})
clear.addEventListener('click',() => {
  focus = null
  viewer?.setFrame(view,focus)
  refresh()
  document.querySelector<HTMLButtonElement>(`button[data-view="${view}"]`)?.focus({preventScroll:true})
})
reset.addEventListener('click',() => viewer?.setFrame(view,focus))
for (const button of zooms) button.addEventListener('click',() => viewer?.zoom(button.dataset.zoom === 'in' ? 1.23 : 1/1.23))

graphics('loading')
refresh()
void import('./scene.ts').then(({ createScene }) => {
  viewer = createScene(model,markerButtons,graphics)
  viewer.setFrame(view,focus,false)
  viewer.setState(state)
}).catch(error => {
  console.error(error)
  graphics('unavailable')
})

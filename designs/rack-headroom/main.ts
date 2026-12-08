import {
  evaluate, initial, measureState, rackIds, racks, rackSize, slotState,
  type Focus, type Measure, type Mode, type RackId, type Range,
} from './data.ts'
import { createScene, modelUrl, type MarkerId, type View } from './scene.ts'

const byId = <T extends HTMLElement = HTMLElement>(name: string) => document.getElementById(name) as T
byId<HTMLAnchorElement>('model-download').href = modelUrl
const stage = byId('stage')
const markerContainer = byId('markers')
const candidates = byId('candidates')
const detail = byId('detail-rows')
const form = byId<HTMLFormElement>('server-form')
const unitsInput = byId<HTMLInputElement>('server-units')
const powerInput = byId<HTMLInputElement>('server-power')
const liquidInput = byId<HTMLInputElement>('server-liquid')
const error = byId('input-error')
const pending = byId('input-pending')

const modes = {
  space: { title:'连续 U 位', legend:[['trial','预占机位']] },
  power: { title:'单路供电', legend:[['a','A 路'],['b','B 路']] },
  cooling: { title:'冷却容量', legend:[['supply','供液'],['return','回液']] },
}
const markerNames: Record<MarkerId,string> = { R01:'R01',R02:'R02',R03:'R03',A:'A 路',B:'B 路','CDU-01':'CDU-01','CDU-02':'CDU-02' }
const missing = new Set<RackId>()
let selected: RackId = 'R01', activeMode: Mode = 'cooling', view: View = 'iso'
let focus: Focus = 'liquid'
const metricModes = { A:'power',B:'power',liquid:'cooling',air:'cooling' } as const
let server = initial
let scene: Awaited<ReturnType<typeof createScene>> | undefined
const evaluation = (id: RackId) => evaluate(id,server,missing.has(id))
const kw = (value: number) => (value/10).toFixed(1)
const unitRange = ([first,last]: Range) => first === last ? `U${first}` : `U${first}–U${last}`
const gap = (metric: Measure) => metric.limit === null ? '待核实' : metric.limit < metric.next
  ? `缺 ${kw(metric.next-metric.limit)} kW`
  : metric.next === metric.limit ? '已达上限' : `余 ${kw(metric.limit-metric.next)} kW`

const labelButtons = new Map<MarkerId,HTMLButtonElement>()
for (const [key,title] of Object.entries(markerNames)) {
  const id = key as MarkerId
  const button = document.createElement('button')
  button.type = 'button'
  button.textContent = title
  button.className = 'marker'
  button.addEventListener('click',() => selectMarker(id))
  button.hidden = true
  markerContainer.append(button)
  labelButtons.set(id,button)
}

const cardButtons = new Map<RackId,HTMLButtonElement>()
for (const id of rackIds) {
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'candidate'
  button.addEventListener('click',() => selectRack(id))
  candidates.append(button)
  cardButtons.set(id,button)
}

const modeBodies = new Map<Mode,HTMLElement>()
const modeButtons = new Map<Mode,HTMLButtonElement>()
for (const [key,{title}] of Object.entries(modes)) {
  const id = key as Mode
  const section = document.createElement('section')
  section.className = 'check'
  const heading = document.createElement('h3')
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'check-focus'
  button.innerHTML = `<span>${title}</span><span class="locate" aria-hidden="true">⌖ 定位</span>`
  button.setAttribute('aria-label',`在模型中定位${title}`)
  button.addEventListener('click',event => {
    showMode(id,id === 'cooling' ? 'liquid' : null)
    revealStage(event)
  })
  heading.append(button)
  const body = document.createElement('div')
  body.className = 'check-body'
  section.append(heading,body)
  detail.append(section)
  modeBodies.set(id,body)
  modeButtons.set(id,button)
}

const limitButton = document.createElement('button')
limitButton.type = 'button'
limitButton.className = 'text-button'
limitButton.addEventListener('click',() => {
  if (missing.has(selected)) missing.delete(selected)
  else missing.add(selected)
  showMode('power','B',true)
  limitButton.focus({preventScroll:true})
})

function revealStage(event: MouseEvent) {
  scene?.setView(view)
  if (event.detail && stage.dataset.status === 'ready' && matchMedia('(max-width: 860px)').matches)
    byId('room-title').parentElement?.scrollIntoView({block:'start'})
}

function selectRack(id: RackId) {
  if (selected === id) return
  selected = id
  const result = evaluation(id)
  showMode(result.mode,result.focus,true,result.mode === 'space' && view !== 'front')
}
function selectMarker(id: MarkerId) {
  if (id === 'A' || id === 'B') {
    showMode('power',id)
    return
  }
  if (id === 'CDU-01' || id === 'CDU-02') {
    if (racks[selected].cdu !== id) selected = rackIds.find(rack => racks[rack].cdu === id)!
    showMode('cooling','liquid',true)
    return
  }
  if (id === selected) showMode('space')
  else selectRack(id)
}
function showMode(mode: Mode, target: Focus = null, announce = false, keepOverview = false) {
  activeMode = mode
  focus = target
  if ((mode === 'space' && !keepOverview) || target === 'air') {
    if (view !== 'front') setView('front')
  } else if (view === 'front') setView('iso')
  render(announce)
}

function metric(key: NonNullable<Focus>, label: string, measure: Measure) {
  const { used,next,limit } = measure
  const max = Math.max(next,limit??0,1) / .94
  const pos = (value: number) => value/max*100
  const state = measureState(measure)
  return `<div class="metric" data-state="${state}">
    <button class="metric-name" type="button" data-metric="${key}" aria-pressed="${focus === key}" aria-label="定位${label}，${gap(measure)}">
      <strong>${label}</strong><span>${gap(measure)}</span>
    </button>
    <div class="meter" aria-hidden="true">
      <i style="width:${pos(used)}%"></i><i style="left:${pos(used)}%;width:${pos(next-used)}%"></i>
      ${limit === null ? '' : `<b style="left:${pos(limit)}%"></b>`}
    </div>
    <dl class="readings">
      <div><dt>已用</dt><dd>${kw(used)} <small>kW</small></dd></div>
      <div><dt>装上后</dt><dd>${kw(next)} <small>kW</small></dd></div>
      <div><dt>上限</dt><dd>${limit === null ? '缺资料' : `${kw(limit)} <small>kW</small>`}</dd></div>
    </dl>
  </div>`
}

type Result = ReturnType<typeof evaluate>
function summary(id: RackId,result: Result) {
  if (!result.space) return `最长连续 ${result.longest} U · 需要 ${server.units} U`
  if (result.mode === 'power') {
    const aBlocked = measureState(result.a) === 'blocked'
    const bBlocked = measureState(result.b) === 'blocked'
    if (aBlocked && bBlocked) return 'A / B 路均不足'
    if (aBlocked) return `A 路${gap(result.a)}`
    if (bBlocked) return `B 路${gap(result.b)}`
    return '缺 B 路承载上限'
  }
  if (result.mode === 'cooling') {
    if (measureState(result.liquid) === 'blocked') {
      if (measureState(result.airflow) === 'blocked') return '液冷和风冷均不足'
      return `${racks[id].cdu} ${gap(result.liquid)}`
    }
    return `风冷${gap(result.airflow)}`
  }
  return `${unitRange(result.space)} · 可试放 ${server.units} U`
}

function render(announce = false) {
  const result = evaluation(selected)
  const rack = racks[selected]
  let passed = 0
  for (const [id,card] of cardButtons) {
    const test = evaluation(id)
    if (test.status === 'pass') passed++
    card.setAttribute('aria-pressed',String(id === selected))
    card.dataset.state = test.status
    const status = test.failures.length > 1 ? `${test.failures.length} 项未通过` : test.label
    card.innerHTML = `<span class="candidate-title"><strong>${id}</strong><span aria-hidden="true" class="status-dot"></span></span>
      <span class="candidate-status">${status}</span><small>${summary(id,test)}</small>`
  }
  byId('candidate-count').textContent = `${passed} / ${rackIds.length} 台可安排`
  byId('detail-heading').textContent = selected
  const verdict = byId('verdict')
  const verdicts = result.failures.length
    ? result.failures.map(failure => ({label:failure.label,state:'blocked'}))
    : [{label:result.label,state:result.status}]
  if (result.failures.length && result.missingB) verdicts.push({label:'B 路待核实',state:'unknown'})
  verdict.innerHTML = verdicts.map(({label,state}) => `<span class="verdict-tag" data-state="${state}">${label}</span>`).join('')

  const slots = Array.from({length:rackSize},(_,index) => {
    const unit = rackSize-index
    const state = result.space && unit >= result.space[0] && unit <= result.space[1] ? 'trial' : slotState(selected,unit)
    return `<i data-slot="${state}" title="U${unit}"></i>`
  }).join('')
  modeBodies.get('space')!.innerHTML = `
    <div class="space-result"><strong>${result.space ? unitRange(result.space) : '找不到连续机位'}</strong><span>最长空位 ${result.longest} U · 需要 ${server.units} U</span></div>
    <div class="rack-strip" aria-hidden="true">${slots}</div>
    <div class="strip-key" aria-hidden="true"><span>U42</span><div><i class="dot" data-color="occupied"></i>已占 <i class="dot" data-color="reserved"></i>预留 <i class="dot" data-color="free"></i>空位 ${result.space ? '<i class="dot" data-color="trial"></i>试放' : ''}</div><span>U01</span></div>`

  const power = modeBodies.get('power')!
  power.innerHTML = metric('A','A 路承载',result.a) + metric('B','B 路承载',result.b)
  power.insertAdjacentHTML('beforeend','<div class="detail-note"><span>A / B 各自核对整柜负载。</span></div>')
  limitButton.textContent = result.missingB ? '恢复 B 路上限' : '模拟 B 路缺资料'
  power.lastElementChild!.append(limitButton)

  const peers = result.peers.filter(id => id !== selected)
  const shareText = peers.length ? `与 ${peers.join('、')} 共用 ${rack.cdu}，装上后只计入这一次试放。` : `${rack.cdu} 服务本柜，风冷核对剩余热量。`
  const breakdown = peers.length ? `<p class="shared-load">${result.peers.map(id => `${id} ${kw(racks[id].liquid)} kW`).join(' + ')}</p>` : ''
  modeBodies.get('cooling')!.innerHTML = metric('liquid',`${rack.cdu} · 液冷`,result.liquid)
    + metric('air','本柜 · 风冷',result.airflow) + `<p class="detail-note">${shareText}</p>` + breakdown

  for (const [mode,button] of modeButtons) button.setAttribute('aria-pressed',String(mode === activeMode))
  for (const button of layerButtons) button.setAttribute('aria-pressed',String(button.dataset.mode === activeMode))
  for (const [id,button] of labelButtons) {
    button.dataset.active = String(id === selected || (activeMode === 'cooling' && id === rack.cdu) || (activeMode === 'power' && (id === 'A' || id === 'B')))
    if (rackIds.includes(id as RackId)) button.setAttribute('aria-pressed',String(id === selected))
  }
  byId('stage-focus').textContent = {
    space: result.space ? `${selected} · ${unitRange(result.space)}` : `${selected} · 无连续机位`,
    power: `${focus === 'A' || focus === 'B' ? focus+' 路' : 'A / B'} → ${selected}`,
    cooling: focus === 'air' ? `${selected} · 柜前进风` : `${selected} → ${rack.cdu}`,
  }[activeMode]
  byId('stage-description').textContent = {
    space: result.space ? `试放 ${server.units} U` : `最长空位 ${result.longest} U`,
    power: '每一路按整柜需求核对',
    cooling: focus === 'air' ? '本柜风冷预算' : peers.length ? `${result.peers.join('、')} 共用` : `仅服务 ${selected}`,
  }[activeMode]
  const legend = activeMode === 'space' && !result.space ? []
    : focus === 'air' ? [['air','柜前进风']]
    : focus === 'A' || focus === 'B' ? [[focus.toLowerCase(),focus+' 路']]
    : modes[activeMode].legend
  const legendElement = byId('legend')
  legendElement.hidden = !legend.length
  legendElement.innerHTML = legend.map(([color,title]) =>
    `<span><i class="dot" data-color="${color}"></i>${title}</span>`).join('')
  if (announce) byId('announcement').textContent = `${selected}，${verdicts.map(({label}) => label).join('、')}。 ${summary(selected,result)}。`
  scene?.update(selected,activeMode,result.space,focus)
}

detail.addEventListener('click',event => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-metric]')
  if (!button) return
  const key = button.dataset.metric as NonNullable<Focus>
  showMode(metricModes[key],key)
  detail.querySelector<HTMLButtonElement>(`[data-metric="${key}"]`)?.focus({preventScroll:true})
  revealStage(event)
})

function markPending() {
  const changed = unitsInput.valueAsNumber !== server.units || powerInput.valueAsNumber !== server.power/10 ||
    liquidInput.valueAsNumber !== server.liquid/10
  pending.hidden = !changed
  pending.textContent = changed
    ? `尚未试放。当前结果仍按 ${server.units} U、${kw(server.power)} kW 电力、${kw(server.liquid)} kW 液冷计算。`
    : ''
}
type InputIssue = readonly [HTMLInputElement,string]

function inputIssue(): InputIssue | null {
  if (!unitsInput.validity.valid) return [unitsInput,'设备高度需为 1–42 U 的整数。']
  if (!powerInput.validity.valid) return [powerInput,'新增电力需为 0.1–100 kW，最多一位小数。']
  if (!liquidInput.validity.valid || liquidInput.valueAsNumber>powerInput.valueAsNumber)
    return [liquidInput,'液冷带走的热量需在 0 到新增电力之间，最多一位小数。']
  return null
}

function showInputIssue(issue: InputIssue | null) {
  for (const input of [unitsInput,powerInput,liquidInput]) {
    if (input === issue?.[0]) {
      input.setAttribute('aria-describedby','input-error')
      input.setAttribute('aria-invalid','true')
    } else {
      input.removeAttribute('aria-describedby')
      input.removeAttribute('aria-invalid')
    }
  }
  error.hidden = !issue
  const message = issue?.[1] ?? ''
  if (error.textContent !== message) error.textContent = message
}

form.addEventListener('input',() => {
  markPending()
  if (!error.hidden) showInputIssue(inputIssue())
})

form.addEventListener('submit',event => {
  event.preventDefault()
  const issue = inputIssue()
  showInputIssue(issue)
  if (issue) {
    issue[0].focus()
    return
  }
  server = {
    units:unitsInput.valueAsNumber,
    power:Math.round(powerInput.valueAsNumber*10),
    liquid:Math.round(liquidInput.valueAsNumber*10),
  }
  markPending()
  const result = evaluation(selected)
  showMode(result.mode,result.focus,true,result.mode === 'space' && view !== 'front')
})

const layerButtons = [...document.querySelectorAll<HTMLButtonElement>('[data-mode]')]
for (const button of layerButtons) button.addEventListener('click',() => {
  const mode = button.dataset.mode as Mode
  showMode(mode,mode === 'cooling' ? 'liquid' : null)
})
const viewButtons = [...document.querySelectorAll<HTMLButtonElement>('[data-view]')]
function setView(next: View) {
  view = next
  scene?.setView(view)
  for (const option of viewButtons) option.setAttribute('aria-pressed',String(option.dataset.view === view))
}
for (const button of viewButtons) button.addEventListener('click',() => {
  const next = button.dataset.view as View
  if (next === 'front') showMode('space')
  else setView(next)
})
for (const button of document.querySelectorAll<HTMLButtonElement>('[data-zoom]'))
  button.addEventListener('click',() => scene?.zoom(Number(button.dataset.zoom)))
byId('reset-view').addEventListener('click',() => scene?.setView(view))

function setStatus(status: 'ready'|'recovering'|'unavailable') {
  stage.dataset.status = status
  const notice = byId('stage-notice')
  notice.hidden = status === 'ready'
  notice.textContent = status === 'recovering' ? '正在恢复三维视图' : '三维视图不可用，仍可通过候选机柜与读数核对。'
  for (const button of document.querySelectorAll<HTMLButtonElement>('.view-tools button')) button.disabled = status !== 'ready'
}
for (const button of document.querySelectorAll<HTMLButtonElement>('.view-tools button')) button.disabled = true
render()
createScene(stage,labelButtons,selectMarker,setStatus).then(instance => {
  scene = instance
  scene.setView(view)
  render()
}).catch(error => {
  console.warn('余量三维视图加载失败',error)
  setStatus('unavailable')
})

import cduUrl from '../cdu-loop/cdu.glb?url'
import rackUrl from '../cdu-loop/rack-overview.glb?url'
import type { ValveSceneState } from './scene'

type Scene = Awaited<ReturnType<typeof import('./scene').createValveScene>>
type Rack = ValveSceneState['rack']
type View = ValveSceneState['view']
type Flow = Exclude<View, 'row'>
type Position = ValveSceneState['positions'][Rack][Flow]
type Result = { label: string; detail: string; status: 'pending' | 'open' | 'closed' }
type StageStatus = 'ready' | 'recovering' | 'error'

const flows: Flow[] = ['supply', 'return']
const rackNames: Record<Rack, string> = { a: 'A 柜', b: 'B 柜' }
const flowNames: Record<Flow, string> = { supply: '供液', return: '回液' }
const stage = document.querySelector<HTMLElement>('#stage')!
const stageMessage = document.querySelector<HTMLElement>('#stage-message')!
const viewer = document.querySelector<HTMLElement>('#viewer')!
const viewerContext = document.querySelector<HTMLElement>('#viewer-context')!
const viewControls = document.querySelector<HTMLElement>('#view-controls')!
const viewFooter = document.querySelector<HTMLElement>('#view-footer')!
const cameraControls = document.querySelector<HTMLElement>('#camera-controls')!
const locator = document.querySelector<HTMLElement>('#locator')!
const locatorLabel = document.querySelector<HTMLElement>('#locator-label')!
const locatorNote = document.querySelector<HTMLElement>('#locator-note')!
const locatorCanvas = document.querySelector<HTMLCanvasElement>('#locator-image')!
const locatorMarker = document.querySelector<HTMLElement>('#locator-marker')!
const jumpRecord = document.querySelector<HTMLButtonElement>('#jump-record')!
const result = document.querySelector<HTMLElement>('#result')!
const resultTarget = document.querySelector<HTMLElement>('#result-target')!
const resultTitle = document.querySelector<HTMLElement>('#result-title')!
const resultNote = document.querySelector<HTMLElement>('#result-note')!
const planSummary = document.querySelector<HTMLElement>('#plan-summary')!
const otherRackState = document.querySelector<HTMLElement>('#other-rack-state')!
const recordsNote = document.querySelector<HTMLElement>('#records-note')!
const rackButtons = document.querySelectorAll<HTMLButtonElement>('[data-rack-choice]')
const viewButtons = [...document.querySelectorAll<HTMLButtonElement>('[data-view-choice]')]
const locateButtons = document.querySelectorAll<HTMLButtonElement>('[data-locate]')
const planColumns = document.querySelectorAll<HTMLElement>('[data-plan-column]')
const planButtons = [...document.querySelectorAll<HTMLButtonElement>('[data-plan-flow]')]
const cameraButtons = document.querySelectorAll<HTMLButtonElement>('[data-camera]')
const observedInputs = document.querySelectorAll<HTMLInputElement>('input[name^="observed-"]')
const valveTags = {
  supply: document.querySelector<HTMLElement>('#supply-tag')!,
  return: document.querySelector<HTMLElement>('#return-tag')!,
}
const records = {
  supply: document.querySelector<HTMLElement>('#record-supply')!,
  return: document.querySelector<HTMLElement>('#record-return')!,
}

const state: ValveSceneState = {
  rack: 'b',
  view: 'row',
  positions: { a: { supply: 'open', return: 'open' }, b: { supply: 'unknown', return: 'unknown' } },
}
let targetRack: Rack = 'b'
let scene: Scene | undefined

function tag(rack: Rack, flow: Flow) {
  return rack.toUpperCase() + (flow === 'supply' ? '-S' : '-R')
}

function resultFor(positions: ValveSceneState['positions'][Rack]): Result {
  const open = flows.filter(flow => positions[flow] === 'open')
  const pending = flows.filter(flow => positions[flow] === 'unknown')
  if (open.length) {
    const names = open.map(flow => flowNames[flow]).join('、')
    const stillPending = pending.map(flow => flowNames[flow]).join('、')
    return {
      status: 'open',
      label: '有阀门记录为开位',
      detail: names + '侧与预案关位不符。' + (stillPending ? stillPending + '侧待核对。' : ''),
    }
  }
  if (pending.length) {
    return {
      status: 'pending',
      label: '阀位待核对',
      detail: pending.length === 2 ? '供液、回液阀均待核对。' : flowNames[pending[0]] + '侧待核对。',
    }
  }
  return { status: 'closed', label: '两只阀均记录为关位', detail: '供回阀位与预案一致，支路压力待核对。' }
}

function otherSummary(rack: Rack, positions: ValveSceneState['positions'][Rack]) {
  const name = rackNames[rack]
  const { supply, return: outlet } = positions
  if (supply === 'open' && outlet === 'open') return '按记录，' + name + '两侧仍与主管连通。'
  if (supply === 'closed' && outlet === 'closed') return name + '两只阀均记录为关位。'
  if (supply === 'unknown' || outlet === 'unknown') return name + '有阀位待核对，连通状态待确认。'
  return '按记录，' + name + (supply === 'open' ? '供液' : '回液') + '侧仍与主管连通。'
}

function sync() {
  const { rack, view, positions } = state
  const unavailable = stage.dataset.scene === 'error' || stage.dataset.scene === 'recovering'
  const other = targetRack === 'a' ? 'b' : 'a'
  const current = positions[rack]
  const check = resultFor(positions[targetRack])
  const inspectingNeighbor = rack !== targetRack
  const showExample = view === 'row'
    ? flows.some(flow => current[flow] === 'unknown' || positions[other][flow] === 'unknown')
    : current[view] === 'unknown'
  stage.dataset.rack = rack
  stage.dataset.view = view
  result.dataset.status = check.status
  resultTarget.hidden = !inspectingNeighbor
  resultTarget.textContent = rackNames[targetRack] + ' · 检修目标'
  resultTitle.textContent = check.label
  resultNote.textContent = check.detail
  recordsNote.textContent = inspectingNeighbor
    ? '当前查看 ' + rackNames[rack] + '，可记录阀位并核对邻柜连通性。'
    : '按现场观察记录阀位。预案目标为两侧关位。'
  planSummary.textContent = '计划隔离 · ' + rackNames[targetRack] + '供回支路'
  otherRackState.textContent = otherSummary(other, positions[other])
  const viewName = view === 'row' ? '当前预案 · ' + rackNames[rack] : tag(rack, view) + ' · ' + flowNames[view] + '隔离阀'
  viewerContext.textContent = viewName + (showExample ? ' · 手柄方向示意' : '')
  viewerContext.hidden = view !== 'row' || unavailable
  viewFooter.hidden = unavailable && view === 'row'
  viewControls.hidden = cameraControls.hidden = unavailable
  locator.hidden = view === 'row' || stage.dataset.scene !== 'ready'
  jumpRecord.hidden = view === 'row'
  if (view !== 'row') {
    locatorLabel.textContent = rackNames[rack] + ' · ' + flowNames[view] + '支路'
    locatorNote.hidden = !showExample
    jumpRecord.textContent = '记录 ' + tag(rack, view) + ' 阀位'
    jumpRecord.setAttribute('aria-controls', records[view].id)
  }
  for (const button of rackButtons) button.setAttribute('aria-pressed', String(button.dataset.rackChoice === targetRack))
  for (const button of viewButtons) button.setAttribute('aria-pressed', String(button.dataset.viewChoice === view))
  for (const button of locateButtons) {
    const flow = button.dataset.locate as Flow
    const name = flowNames[flow] + '阀 ' + tag(rack, flow)
    button.querySelector('span')!.textContent = unavailable ? '在预案定位' : '定位'
    button.setAttribute('aria-label', (unavailable ? '在预案中定位' : '定位') + name)
    button.setAttribute('aria-controls', unavailable ? 'plan' : 'stage')
    button.setAttribute('aria-pressed', String(flow === view))
  }
  for (const column of planColumns) column.dataset.selected = String(column.dataset.planColumn === targetRack)
  for (const button of planButtons) {
    const buttonRack = button.dataset.planRack as Rack
    const flow = button.dataset.planFlow as Flow
    const name = rackNames[buttonRack] + flowNames[flow] + '阀 ' + tag(buttonRack, flow)
    const selected = buttonRack === rack && flow === view
    button.setAttribute('aria-label', unavailable ? '查看 ' + name + ' 的记录' : '定位 ' + name)
    button.setAttribute('aria-controls', unavailable ? records[flow].id : 'stage')
    button.setAttribute('aria-pressed', String(selected))
  }
  for (const flow of flows) valveTags[flow].textContent = tag(rack, flow)
  for (const input of observedInputs) {
    const flow = input.name === 'observed-supply' ? 'supply' : 'return'
    input.checked = input.value === current[flow]
  }
  scene?.update(state)
}

function select(rack: Rack, view: View) {
  state.rack = rack
  state.view = view
  sync()
}

function reveal(element: HTMLElement, block: ScrollLogicalPosition) {
  const bounds = element.getBoundingClientRect()
  if (bounds.top < 0 || bounds.top + Math.min(bounds.height, window.innerHeight) > window.innerHeight) {
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
    element.scrollIntoView({ behavior: reduce ? 'instant' : 'smooth', block })
  }
}

function focusRecord(flow: Flow) {
  const record = records[flow]
  reveal(record, 'center')
  record.querySelector<HTMLInputElement>('input:checked')?.focus({ preventScroll: true })
}

function locate(rack: Rack, flow: Flow, origin: 'plan' | 'record', event: MouseEvent) {
  select(rack, flow)
  if (stage.dataset.scene === 'error' || stage.dataset.scene === 'recovering') {
    if (origin === 'plan') focusRecord(flow)
    else {
      const port = planButtons.find(button => button.dataset.planRack === rack && button.dataset.planFlow === flow)
      if (port) {
        reveal(port, 'center')
        port.focus({ preventScroll: true })
      }
    }
    return
  }
  reveal(viewer, 'start')
  if (event.detail === 0) {
    viewButtons.find(button => button.dataset.viewChoice === flow)?.focus({ preventScroll: true })
  }
}

for (const button of rackButtons) {
  button.addEventListener('click', () => {
    const rack = button.dataset.rackChoice as Rack
    if (rack === targetRack) return
    targetRack = rack
    select(rack, 'row')
  })
}
for (const button of viewButtons) {
  button.addEventListener('click', () => {
    const view = button.dataset.viewChoice as View
    select(view === 'row' ? targetRack : state.rack, view)
  })
}
for (const button of locateButtons) {
  button.addEventListener('click', event => locate(state.rack, button.dataset.locate as Flow, 'record', event))
}
for (const button of planButtons) {
  button.addEventListener('click', event => locate(
    button.dataset.planRack as Rack, button.dataset.planFlow as Flow, 'plan', event,
  ))
}
jumpRecord.addEventListener('click', () => {
  const { view } = state
  if (view !== 'row') focusRecord(view)
})
for (const input of observedInputs) {
  input.addEventListener('change', () => {
    const flow = input.name === 'observed-supply' ? 'supply' : 'return'
    state.positions[state.rack][flow] = input.value as Position
    sync()
  })
}
for (const button of cameraButtons) {
  button.addEventListener('click', () => {
    const action = button.dataset.camera
    if (action === 'reset') scene?.reset()
    else scene?.zoom(action === 'in' ? 'in' : 'out')
  })
}

function updateStage(status: StageStatus) {
  const active = document.activeElement
  const ready = status === 'ready'
  const moveFocus = !ready && (stage.contains(active) || viewControls.contains(active) || cameraControls.contains(active))
  stage.dataset.scene = status
  stage.setAttribute('aria-busy', 'false')
  stageMessage.hidden = ready
  if (!ready) {
    stageMessage.textContent = status === 'recovering'
      ? '三维画面暂时中断，正在等待恢复。隔离预案与现场记录仍可使用。'
      : '三维模型无法加载。可在隔离预案与现场记录中继续核对阀号和边界。'
  }
  for (const button of cameraButtons) button.disabled = !ready
  sync()
  if (!moveFocus) return
  const destination = state.view === 'row'
    ? planButtons.find(button => button.dataset.planRack === targetRack && button.dataset.planFlow === 'supply')
    : jumpRecord
  if (destination) {
    reveal(destination, 'center')
    destination.focus({ preventScroll: true })
  }
}

sync()
void import('./scene').then(({ createValveScene }) => createValveScene(
  stage, { cduUrl, rackUrl }, select, { canvas: locatorCanvas, marker: locatorMarker },
  status => updateStage(status === 'lost' ? 'recovering' : 'ready'),
)).then(result => {
  scene = result
  updateStage('ready')
}).catch(() => updateStage('error'))

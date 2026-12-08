import {
  cabinetIds, cabinetImpact, cabinets, computeIds, links, linkState, padPort, sectionIds, sections,
  stateLabels, unknownLink, type Cabinet, type Compute, type End, type Endpoint, type Link, type Section,
} from './data.ts'
import { createScene, modelUrl, type Graphics, type MarkId, type RenderState, type Target, type View } from './scene.ts'

const byId = <T extends HTMLElement = HTMLElement>(id:string) => document.getElementById(id) as T
const stage = byId('stage')
const sectionButtons = [...document.querySelectorAll<HTMLButtonElement>('[data-section]')]
const viewButtons = [...document.querySelectorAll<HTMLButtonElement>('[data-view]')]
const endButtons = [...document.querySelectorAll<HTMLButtonElement>('[data-end]')]
const missingButton = byId<HTMLButtonElement>('missing')
const showAll = byId<HTMLButtonElement>('show-all')
const state: RenderState = {section:'T-01',selected:null,filter:null,missing:false,end:null}
let view: View = 'iso'
let scene: Awaited<ReturnType<typeof createScene>> | undefined
byId<HTMLAnchorElement>('download').href = modelUrl

function activeLink() { return links.find(link => link.id===state.selected) }
const shortEnd = ({cabinet,port}:Endpoint) => `${cabinet}/${padPort(port)}`
const fullEnd = (endpoint:Endpoint) => `${endpoint.cabinet} · ${cabinets[endpoint.cabinet].name} / ${padPort(endpoint.port)}`
const linkTouches = (link:Link,id:Cabinet) => link.source.cabinet===id || link.target.cabinet===id

const markers = new Map<MarkId,HTMLButtonElement>()
for (const id of [...cabinetIds,...sectionIds,'source','target'] as const) {
  const marker = document.createElement('button')
  marker.type = 'button'
  marker.className = 'marker'
  marker.hidden = true
  marker.dataset.kind = id==='source'||id==='target' ? 'endpoint' : id.startsWith('T-') ? 'tray' : 'rack'
  marker.addEventListener('click',()=>selectTarget(id))
  byId('markers').append(marker)
  markers.set(id,marker)
}

const impacts = new Map<Compute,HTMLButtonElement>()
for (const id of computeIds) {
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'impact-row'
  button.addEventListener('click',event => {
    setFilter(state.filter===id ? null : id)
    revealScene(event)
  })
  impacts.set(id,button)
  byId('impact').append(button)
}

const rows = new Map<Link['id'],{row:HTMLElement;select:HTMLButtonElement;note:HTMLElement}>()
for (const link of links) {
  const row = document.createElement('article')
  row.className = 'link'
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'link-select'
  button.addEventListener('click',event => chooseLink(link,event))
  const detail = document.createElement('div')
  detail.className = 'link-detail'
  detail.id = 'detail-'+link.id
  button.setAttribute('aria-controls',detail.id)
  detail.hidden = true
  const note = document.createElement('p')
  note.className = 'route-note'
  note.dataset.link = link.id
  const controls = document.createElement('div')
  controls.className = 'endpoint-actions'
  for (const [end,title] of [['source','源端'],['target','对端']] as const) {
    const item = document.createElement('button')
    item.type = 'button'
    item.dataset.inspectEnd = end
    item.innerHTML = `<span>定位${title}</span><strong>${fullEnd(link[end])}</strong>`
    item.addEventListener('click',event => setEnd(end,event))
    controls.append(item)
  }
  detail.append(note,controls)
  row.append(button,detail)
  byId('links').append(row)
  rows.set(link.id,{row,select:button,note})
}

function revealScene(event?:MouseEvent) {
  if (event?.detail && stage.dataset.status==='ready' && matchMedia('(max-width: 880px)').matches)
    byId('viewer-bar').scrollIntoView({block:'start'})
}
function clearFocus() {
  state.selected = null
  state.end = null
}
function chooseSection(section:Section|null) {
  state.section = section
  state.filter = null
  clearFocus()
  render(true)
  scene?.reset()
}
function setFilter(id:Cabinet|null) {
  state.filter = id
  clearFocus()
  render(true)
}
function chooseLink(link:Link,event?:MouseEvent) {
  if (state.filter && !linkTouches(link,state.filter)) state.filter = null
  state.selected = link.id
  state.end = null
  render(true)
  scene?.reset()
  revealScene(event)
}
function setEnd(end:End|null,event?:MouseEvent) {
  if (!state.selected) return
  state.end = end
  render(true)
  if (event) revealScene(event)
}
function selectTarget(target:Target) {
  if (target==='source'||target==='target') {
    setEnd(target)
    return
  }
  if (sectionIds.includes(target as Section)) {
    chooseSection(target as Section)
    return
  }
  const link = links.find(link=>link.id===target)
  if (link) chooseLink(link)
  else if (cabinetIds.includes(target as Cabinet)) setFilter(state.filter===target ? null : target as Cabinet)
}

function render(announce = false) {
  const link = activeLink()
  const end = link && state.end ? link[state.end] : null
  const unknown = link && state.missing && link.id===unknownLink
  for (const button of sectionButtons)
    button.setAttribute('aria-pressed',String(button.dataset.section===(state.section??'none')))
  for (const button of viewButtons)
    button.setAttribute('aria-pressed',String(!state.end&&button.dataset.view===view))
  for (const button of endButtons)
    button.setAttribute('aria-pressed',String(button.dataset.end===(state.end??'both')))
  for (const [id,button] of impacts) {
    const impact = cabinetImpact(id,state.section,state.missing)
    button.setAttribute('aria-pressed',String(state.filter===id))
    button.dataset.state = impact.state
    button.innerHTML = `<strong>${id}</strong><span><b>${impact.label}</b>${impact.description ? `<small>${impact.description}</small>` : ''}</span><span class="impact-arrow" aria-hidden="true">›</span>`
  }
  let visible = 0
  for (const record of links) {
    const {row,select,note} = rows.get(record.id)!
    const selected = record.id===state.selected
    const status = linkState(record,state.section,state.missing)
    row.hidden = !!state.filter&&!linkTouches(record,state.filter)
    if (!row.hidden) visible++
    row.dataset.selected = String(selected)
    select.setAttribute('aria-expanded',String(selected))
    select.innerHTML = `<strong>${record.id}</strong><span class="path-name">${shortEnd(record.source)} <span aria-hidden="true">→</span><span class="sr-only">到</span> ${shortEnd(record.target)}</span><span class="link-status" data-state="${status}">${stateLabels[status]}</span>`
    const panel = note.parentElement!
    panel.hidden = !selected
    note.textContent = status==='unknown' ? '两端端口已登记，所经桥架段待核实。'
      : `${record.section} · ${sections[record.section].label}`
    for (const item of panel.querySelectorAll<HTMLButtonElement>('[data-inspect-end]'))
      item.setAttribute('aria-pressed',String(selected&&item.dataset.inspectEnd===state.end))
  }
  const filter = byId('filters')
  filter.hidden = !state.filter
  filter.textContent = state.filter ? `${state.filter} · ${visible} 条上联` : ''
  showAll.hidden = !state.selected&&!state.filter
  missingButton.setAttribute('aria-pressed',String(state.missing))
  missingButton.textContent = state.missing ? '恢复 F04 走线登记' : '模拟 F04 走线未登记'
  byId('focusbar').hidden = !link
  byId('focus-id').textContent = link ? `${link.id} · ${shortEnd(link.source)} → ${shortEnd(link.target)}` : ''

  const near = state.end && end && link
  byId('stage-title').textContent = near ? `${link.id} · ${state.end==='source'?'源端':'对端'}`
    : link ? `${link.id} · ${shortEnd(link.source)} → ${shortEnd(link.target)}`
    : state.filter ? `${state.filter} · ${visible} 条上联`
    : state.section ? `${state.section} · ${sections[state.section].label}` : '上联走线总览'
  byId('stage-summary').textContent = near ? fullEnd(end)
    : link ? unknown ? '仅标两端 · 走线待核实' : `${link.section} · ${stateLabels[linkState(link,state.section,state.missing)]}`
    : state.section ? `${links.filter(record=>linkState(record,state.section,state.missing)==='affected').length} 条光纤经过检修段`
    : '按布线台账预览'
  const legend = byId('legend')
  const states = link ? [linkState(link,state.section,state.missing)] : [...new Set(
    links.filter(record=>!state.filter||linkTouches(record,state.filter)).map(record=>linkState(record,state.section,state.missing)),
  )]
  legend.hidden = !!near
  legend.innerHTML = states.map(status=>`<span data-state="${status}"><i></i>${stateLabels[status]}</span>`).join('')
  for (const [id,marker] of markers) {
    const endpoint = id==='source'||id==='target'
    const label = endpoint && link ? link[id] : null
    marker.dataset.chosen = String(endpoint ? id===state.end : id===state.section||id===state.filter)
    marker.textContent = label ? (near ? `QSFP ${padPort(label.port)}` : `${label.cabinet}/${padPort(label.port)}`) : id
    marker.setAttribute('aria-label',label ? `定位${id==='source'?'源端':'对端'} ${fullEnd(label)}` : id)
  }
  if (announce) byId('announcement').textContent = link
    ? `${byId('stage-title').textContent}，${byId('stage-summary').textContent}`
    : computeIds.map(id=>`${id}，${cabinetImpact(id,state.section,state.missing).label}`).join('。')
  scene?.update(state,view)
}

for (const button of sectionButtons) button.addEventListener('click',() => {
  const id = button.dataset.section!
  chooseSection(id==='none' ? null : id as Section)
})
for (const button of viewButtons) button.addEventListener('click',() => {
  view = button.dataset.view as View
  state.end = null
  render()
  scene?.reset()
})
for (const button of endButtons) button.addEventListener('click',() => {
  const end = button.dataset.end!
  setEnd(end==='both' ? null : end as End)
})
for (const button of document.querySelectorAll<HTMLButtonElement>('[data-zoom]'))
  button.addEventListener('click',()=>scene?.zoom(Number(button.dataset.zoom)))
byId('reset').addEventListener('click',()=>scene?.reset())
showAll.addEventListener('click',() => {
  const active = state.selected
  setFilter(null)
  rows.get(active??links[0].id)?.select.focus({preventScroll:true})
})
missingButton.addEventListener('click',() => {
  state.missing = !state.missing
  render(true)
})

function setGraphics(status: Graphics) {
  stage.dataset.status = status
  const notice = byId('notice')
  notice.hidden = status==='ready'
  notice.textContent = status==='recovering' ? '正在恢复三维走线' : '三维视图不可用，仍可核对检修影响和台账。'
  for (const button of document.querySelectorAll<HTMLButtonElement>('.view-tools button,[data-end],[data-inspect-end]'))
    button.disabled = status!=='ready'
}
for (const button of document.querySelectorAll<HTMLButtonElement>('.view-tools button,[data-end],[data-inspect-end]'))
  button.disabled = true
render()
createScene(stage,markers,selectTarget,setGraphics).then(instance=>{
  scene = instance
  render()
}).catch(error=>{
  console.warn('上联三维模型加载失败',error)
  setGraphics('unavailable')
})

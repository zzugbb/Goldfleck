import {
  branchIds, branchRacks, branches, displayRuns, outcome, rackIds, rackInputs, racks,
  type BranchId, type Focus, type RackId, type View,
} from './data'
import { createScene, modelUrl, type GraphicsState } from './scene'

const stage=document.querySelector<HTMLElement>('#distribution-stage')!
const notice=document.querySelector<HTMLElement>('#stage-notice')!
const stageMarkers=document.querySelector<HTMLElement>('#scene-markers')!
const legend={
  a:document.querySelector<HTMLElement>('.legend .route-a')!,
  b:document.querySelector<HTMLElement>('.legend .route-b')!,
  failed:document.querySelector<HTMLElement>('.legend .route-failed')!,
}
const caption=document.querySelector<HTMLElement>('#model-focus')!
const subtitle=document.querySelector<HTMLElement>('#model-subtitle')!
const branchList=document.querySelector<HTMLElement>('#branch-list')!
const rackList=document.querySelector<HTMLElement>('#rack-list')!
const details=document.querySelector<HTMLParagraphElement>('#details')!
const operation=document.querySelector<HTMLButtonElement>('#operation')!
const clear=document.querySelector<HTMLButtonElement>('#clear-focus')!
const viewButtons=[...document.querySelectorAll<HTMLButtonElement>('.viewer-bar [data-view]')]
const rearButton=document.querySelector<HTMLButtonElement>('button[data-view=rear]')!
const zoomButtons=[...document.querySelectorAll<HTMLButtonElement>('[data-zoom]')]
const reset=document.querySelector<HTMLButtonElement>('#reset-view')!
const hint=document.querySelector<HTMLElement>('#view-hint')!
const scenario=document.querySelector<HTMLElement>('#scenario-label')!
const announce=document.querySelector<HTMLElement>('#case-announcement')!
const stat={
  normal:document.querySelector<HTMLElement>('#count-normal')!,
  degraded:document.querySelector<HTMLElement>('#count-degraded')!,
  offline:document.querySelector<HTMLElement>('#count-offline')!,
}
document.querySelector<HTMLAnchorElement>('.download')!.href=modelUrl

const markers={rack:new Map<RackId,HTMLButtonElement>(),branch:new Map<BranchId,HTMLButtonElement>()}
const circuitRows=new Map<BranchId,{element:HTMLButtonElement; state:HTMLElement}>()
const rackRows=new Map<RackId,{element:HTMLButtonElement; state:HTMLElement; feeds:HTMLElement[]}>()

let scene:Awaited<ReturnType<typeof createScene>>|null=null
let failed:BranchId|null='a01'
let target:BranchId='a01'
let focus:Focus|null=null
let view:View='iso'

function span(name:string,text='') {
  const node=document.createElement('span')
  node.className=name
  node.textContent=text
  return node
}

function button(className:string) {
  const node=document.createElement('button')
  node.className=className
  node.type='button'
  return node
}

function same(a:Focus|null,b:Focus) {
  return a?.kind===b.kind&&a.id===b.id
}

function select(item:Focus, reveal=false) {
  if(item.kind==='branch')target=item.id
  focus=same(focus,item)?null:item
  render()
  if(reveal&&scene){
    const bounds=stage.getBoundingClientRect()
    if(bounds.top<0||bounds.top>innerHeight*.48||bounds.bottom>innerHeight)
      stage.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
  }
}

function marker(item:Focus,code:string) {
  const node=button('marker')
  node.dataset.marker=item.id
  node.hidden=true
  node.textContent=code
  node.addEventListener('click',()=>select(item))
  stageMarkers.append(node)
  return node
}

for(const id of branchIds){
  const circuit=branches[id]
  const row=button('branch')
  row.dataset.branch=id
  row.dataset.side=circuit.board
  row.setAttribute('aria-controls','distribution-stage')
  const state=span('branch-state')
  row.append(span('branch-code',circuit.code),span('branch-name',circuit.kind==='busway'?'插接母线':'独立馈线'),state)
  row.addEventListener('click',event=>select({kind:'branch',id},event.detail>0))
  branchList.append(row)
  circuitRows.set(id,{element:row,state})

  const pin=marker({kind:'branch',id},circuit.code)
  pin.classList.add('circuit-marker')
  pin.dataset.side=circuit.board
  markers.branch.set(id,pin)
}

for(const id of rackIds){
  const data=racks[id]
  const row=button('rack')
  const state=span('rack-state')
  row.dataset.rack=id
  row.setAttribute('aria-controls','distribution-stage')
  const info=span('rack-info')
  info.append(span('rack-code',data.code),span('rack-name',data.name))
  const feedGroup=span('feeds')
  const feeds=rackInputs(id).map(input=>span('feed',branches[input].code))
  feedGroup.append(...feeds)
  row.append(info,state,feedGroup)
  row.addEventListener('click',event=>select({kind:'rack',id},event.detail>0))
  rackList.append(row)
  rackRows.set(id,{element:row,state,feeds})

  const pin=marker({kind:'rack',id},data.code)
  markers.rack.set(id,pin)
}

function describe() {
  details.hidden=!focus
  if(!focus)return
  if(focus.kind==='branch'){
    const branch=branches[focus.id]
    const loads=branchRacks(focus.id)
    const names=loads.map(id=>racks[id].code).join('、')
    details.textContent=`配电 ${branch.board.toUpperCase()} 经 ${branch.code} 接入 ${names} 的机柜 PDU。`
    return
  }
  const result=outcome(focus.id,failed)
  const connected=rackInputs(focus.id)
  const alive=result.live.map(id=>branches[id].code).join('、')
  const down=connected.filter(id=>id===failed).map(id=>branches[id].code).join('、')
  details.textContent=down
    ? alive?`${down} 失电，${alive} 仍接通该柜 PDU。`:`${down} 失电，该柜唯一供电输入已中断。`
    : `${alive} 接通该柜 PDU。`
}

function render() {
  if(view==='rear'&&focus?.kind!=='rack')viewTo('iso',true)
  rearButton.disabled=focus?.kind!=='rack'||stage.dataset.status==='unavailable'
  stage.dataset.failure=failed??''
  stage.dataset.focus=focus?.id??''
  clear.hidden=!focus
  scenario.textContent=failed?`${branches[failed].code} 支路失电`:'所有支路正常'
  scenario.dataset.failed=String(!!failed)
  const count={normal:0,degraded:0,offline:0}
  for(const id of rackIds){
    const result=outcome(id,failed)
    const row=rackRows.get(id)!
    const pin=markers.rack.get(id)!
    const active=String(same(focus,{kind:'rack',id}))
    count[result.status]++
    row.state.textContent=result.title
    row.element.dataset.status=result.status
    row.element.setAttribute('aria-pressed',active)
    for(const [index,feed] of row.feeds.entries()){
      const input=rackInputs(id)[index]
      feed.dataset.side=branches[input].board
      feed.dataset.failed=String(input===failed)
      feed.setAttribute('aria-label',`${branches[input].code} ${input===failed?'失电':'带电'}`)
    }
    pin.dataset.status=result.status
    pin.setAttribute('aria-label',`${racks[id].code} ${racks[id].name}，${result.title}`)
    pin.setAttribute('aria-pressed',active)
  }
  for(const id of branchIds){
    const row=circuitRows.get(id)!
    const pin=markers.branch.get(id)!
    const selected=String(same(focus,{kind:'branch',id}))
    row.state.textContent=id===failed?'失电':'带电'
    row.element.dataset.failed=String(id===failed)
    row.element.setAttribute('aria-pressed',selected)
    pin.dataset.failed=String(id===failed)
    pin.setAttribute('aria-label',`${branches[id].code} ${id===failed?'失电':'带电'}`)
    pin.setAttribute('aria-pressed',selected)
  }
  for(const key of Object.keys(count) as (keyof typeof count)[])stat[key].textContent=String(count[key])
  const message=`${scenario.textContent}。供电如常 ${count.normal} 柜，降为单路 ${count.degraded} 柜，失电 ${count.offline} 柜。`
  if(announce.textContent!==message)announce.textContent=message
  operation.textContent=failed===target?`恢复 ${branches[target].code}`:`模拟 ${branches[target].code} 失电`
  operation.dataset.recover=String(failed===target)
  caption.textContent=focus
    ? focus.kind==='rack'?`${racks[focus.id].code} · ${outcome(focus.id,failed).title}`:`${branches[focus.id].code} · ${focus.id===failed?'支路失电':'支路带电'}`
    :'整排供电'
  describe()
  const runs=displayRuns(focus)
  legend.a.hidden=!runs.some(run=>run.branch!==failed&&branches[run.branch].board==='a')
  legend.b.hidden=!runs.some(run=>run.branch!==failed&&branches[run.branch].board==='b')
  legend.failed.hidden=!runs.some(run=>run.branch===failed)
  scene?.update(failed,focus,runs)
}

function viewTo(next:View,force=false) {
  if(!force&&next===view)return
  if(next==='rear'&&focus?.kind!=='rack')return
  view=next
  stage.dataset.view=next
  subtitle.textContent=view==='iso'?'三维剖视':view==='rear'?'柜后接线':'俯视平面'
  const coarse=matchMedia('(pointer:coarse)').matches
  hint.textContent=view==='iso'?(coarse?'横拖旋转 · 点选追踪':'拖动旋转 · 点选追踪')
    :view==='rear'?'两侧 PDU · 设备电源接口':'上方为机房后墙'
  for(const node of viewButtons)node.setAttribute('aria-pressed',String(node.dataset.view===next))
  scene?.setView(next,force)
}

function graphics(state:GraphicsState) {
  stage.dataset.status=state
  notice.hidden=state==='ready'
  notice.textContent=state==='recovering'?'正在恢复三维画面…':state==='unavailable'
    ?'暂时无法显示三维画面，可查看右侧支路和机柜状态。':'正在加载模型…'
  for(const node of [...viewButtons,...zoomButtons,reset])node.disabled=state==='unavailable'
  rearButton.disabled=state==='unavailable'||focus?.kind!=='rack'
}

operation.addEventListener('click',()=>{
  failed=failed===target?null:target
  render()
})
clear.addEventListener('click',()=>{
  const previous=focus
  focus=null
  render()
  if(previous?.kind==='rack')rackRows.get(previous.id)?.element.focus({preventScroll:true})
  if(previous?.kind==='branch')circuitRows.get(previous.id)?.element.focus({preventScroll:true})
})
for(const node of viewButtons)node.addEventListener('click',()=>viewTo(node.dataset.view as View))
for(const node of zoomButtons)node.addEventListener('click',()=>scene?.zoomBy(Number(node.dataset.zoom)))
reset.addEventListener('click',()=>viewTo('iso',true))

render()
viewTo(view,true)
try {
  scene=await createScene(stage,markers,item=>select(item),graphics)
  render()
  scene.setView(view,true)
  graphics('ready')
} catch {
  graphics('unavailable')
}

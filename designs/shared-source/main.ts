import {
  evaluate, feedIds, feeds, label, modelUrl, rackIds, racks, sourceIds, sources, statusLabels,
  type Feed, type Focus, type Rack, type Source, type View,
} from './data.ts'
import type { createScene, Graphics } from './scene.ts'

const stage=document.querySelector<HTMLElement>('#stage')!
const model=document.querySelector<HTMLElement>('#model')!
const notice=document.querySelector<HTMLElement>('#notice')!
const reading=document.querySelector<HTMLElement>('#reading')!
const summary=document.querySelector<HTMLElement>('#summary')!
const selected=document.querySelector<HTMLElement>('#selected')!
const clear=document.querySelector<HTMLButtonElement>('#clear')!
const reset=document.querySelector<HTMLButtonElement>('#reset')!
const scenario=[...document.querySelectorAll<HTMLButtonElement>('[data-case]')]
const views=[...document.querySelectorAll<HTMLButtonElement>('button[data-view]')]
const zoom=[...document.querySelectorAll<HTMLButtonElement>('button[data-zoom]')]
const sourceList=document.querySelector<HTMLElement>('#endpoints')!
const comparison=document.querySelector<HTMLElement>('#comparison')!
const markerHost=document.querySelector<HTMLElement>('#markers')!
document.querySelector<HTMLAnchorElement>('#download')!.href=modelUrl
const viewNames={room:'全景',plan:'桥架俯视',rear:'柜后 PDU'}
let state=evaluate(null), view:View='room', focus:Focus=null
let scene:Awaited<ReturnType<typeof createScene>>|undefined

function text(tag:string,content:string,className?:string) {
  const node=document.createElement(tag)
  node.textContent=content
  if(className)node.className=className
  return node
}
function button(className:string) {
  const node=document.createElement('button')
  node.type='button'
  node.className=className
  return node
}

const sourceButtons=new Map<Source,{node:HTMLButtonElement;state:HTMLElement}>()
const rackRows=new Map<Rack,{node:HTMLButtonElement;result:HTMLElement;live:HTMLElement}>()
const feedButtons=new Map<Feed,{node:HTMLButtonElement;state:HTMLElement}>()
const references:{source:Source;node:HTMLButtonElement}[]=[]
const markers=new Map<Exclude<Focus,null>,HTMLButtonElement>()

for(const id of sourceIds){
  const node=button('source-button')
  const status=text('span','有电')
  node.append(text('b',sources[id].code),status)
  node.addEventListener('click',event=>locate(id,event))
  sourceList.append(node)
  sourceButtons.set(id,{node,state:status})
}

for(const id of rackIds){
  const rack=racks[id]
  const row=document.createElement('section')
  row.className='rack-case'
  row.setAttribute('aria-label',rack.code+' '+rack.name)
  const head=text('div','','rack-head')
  const name=button('rack-button')
  name.append(text('b',rack.code),text('span',rack.name))
  name.addEventListener('click',event=>locate(id,event))
  const result=text('span','','rack-status'), live=text('span','','rack-live')
  const outcome=text('div','','rack-outcome')
  outcome.append(result,live)
  head.append(name,outcome)
  row.append(head)
  rackRows.set(id,{node:name,result,live})
  const paths=text('div','','feed-list')
  const shared=feeds[rack.feeds[0]].source===feeds[rack.feeds[1]].source
  for(const [i,id] of rack.feeds.entries()){
    const f=feeds[id]
    const node=button('feed-button')
    node.dataset.side=f.side
    node.style.gridRow=String(i+1)
    node.style.gridColumn='1'
    const signal=text('span','有电')
    node.append(text('b',f.side),text('span','柜后 PDU'),signal)
    node.addEventListener('click',event=>locate(id,event))
    paths.append(node)
    feedButtons.set(id,{node,state:signal})
    if(!shared||i===0){
      const source=button('source-ref')
      source.dataset.shared=String(shared)
      if(!shared){source.style.gridRow=String(i+1);source.style.gridColumn='2'}
      source.append(text('span',sources[f.source].code))
      if(shared)source.append(text('small','共用上游'))
      source.setAttribute('aria-label',rack.code+(shared?' 共用上游 ':' '+f.side+' 路上游 ')+sources[f.source].code)
      source.addEventListener('click',event=>locate(f.source,event))
      paths.append(source)
      references.push({source:f.source,node:source})
    }
  }
  row.append(paths)
  comparison.append(row)
}

for(const id of [...sourceIds,...rackIds,...feedIds]){
  const node=button('marker')
  node.hidden=true
  node.textContent=id in sources?sources[id as Source].code:id in racks?racks[id as Rack].code:feeds[id as Feed].side
  const description=id in sources?sources[id as Source].label:id in racks?racks[id as Rack].code:label(id as Feed)+' PDU'
  node.setAttribute('aria-label','定位 '+description)
  node.addEventListener('click',()=>{
    locate(id)
    model.querySelector('canvas')?.focus({preventScroll:true})
  })
  markerHost.append(node)
  markers.set(id,node)
}

function describe() {
  if(state.outage==='s1')return 'S1 失电后，R01 由 S2 维持 B 路供电。R02 的 A/B 都接 S1，因此整柜失电。'
  if(state.outage==='s2')return 'S2 失电后，R01 只剩 S1 的 A 路。R02 的两路仍由 S1 供电。'
  return '两台机柜目前都有两路带电。R02 的 A/B 接到同一台 S1，选 S1 失电可核对共用上游的影响。'
}

function update() {
  stage.dataset.view=view
  stage.dataset.focus=focus??'all'
  stage.dataset.outage=state.outage??'none'
  const name=focus&&(focus in sources?sources[focus as Source].code:focus in racks?racks[focus as Rack].code:label(focus as Feed))
  reading.textContent=viewNames[view]+(name?' · '+name:'')
  clear.hidden=focus===null
  for(const node of scenario)node.setAttribute('aria-pressed',String(node.dataset.case===(state.outage??'none')))
  for(const node of views)node.setAttribute('aria-pressed',String(node.dataset.view===view))
  for(const status of ['dual','single','off'] as const)
    document.querySelector<HTMLElement>('#count-'+status)!.textContent=String(state.counts[status])
  for(const [id,{node,state:status}] of sourceButtons){
    node.setAttribute('aria-pressed',String(focus===id))
    node.dataset.state=state.outage===id?'off':'live'
    status.textContent=state.outage===id?'失电':'有电'
  }
  for(const {source,node} of references){
    node.dataset.state=state.outage===source?'off':'live'
    node.setAttribute('aria-pressed',String(focus===source))
  }
  for(const r of state.results){
    const {node,result,live}=rackRows.get(r.id)!
    node.setAttribute('aria-pressed',String(focus===r.id))
    result.dataset.state=r.status
    result.textContent=statusLabels[r.status]
    live.textContent=r.status==='single'?'仅 '+feeds[r.live[0]].side+' 路':''
  }
  for(const [id,{node,state:status}] of feedButtons){
    node.setAttribute('aria-pressed',String(focus===id))
    node.dataset.state=state.powered[id]?'live':'off'
    status.textContent=state.powered[id]?'有电':'失电'
  }
  for(const [id,node] of markers){
    node.setAttribute('aria-pressed',String(focus===id))
    node.dataset.state=id in feeds?(state.powered[id as Feed]?'live':'off')
      :id in sources?(state.outage===id?'off':'live')
      :state.results.find(item=>item.id===id)!.status
  }
  summary.textContent=describe()
  selected.hidden=focus===null
  if(focus&&focus in feeds){
    const f=feeds[focus as Feed]
    selected.textContent=sources[f.source].code+' → '+label(focus as Feed)+' PDU · '+(state.powered[focus as Feed]?'有电':'失电')
  }else if(focus&&focus in sources){
    const feedsOut=feedIds.filter(id=>feeds[id].source===focus).map(label)
    selected.textContent=sources[focus as Source].code+' 馈出 '+feedsOut.join('、')+'。'
  }else if(focus&&focus in racks){
    const paths=racks[focus as Rack].feeds.map(id=>feeds[id].side+' 路来自 '+sources[feeds[id].source].code)
    selected.textContent=paths.join('，')+'。'
  }
  scene?.setState(state,focus)
}

function locate(id:Exclude<Focus,null>,event?:MouseEvent) {
  const oldRack=focus==='r2'||focus==='r2a'||focus==='r2b'?'r2':'r1'
  const rack=id==='r2'||id==='r2a'||id==='r2b'?'r2':'r1'
  const oldView=view
  focus=id
  if(id in sources&&view==='rear')view='room'
  if(oldView!==view||(view==='rear'&&oldRack!==rack))scene?.setFrame(view,focus)
  update()
  if(event&&stage.getBoundingClientRect().bottom<165){
    document.querySelector('.view-tools')?.scrollIntoView({block:'start'})
    if(event.detail===0)model.querySelector('canvas')?.focus({preventScroll:true})
  }
}

for(const node of scenario)node.addEventListener('click',()=>{
  const mode=node.dataset.case
  state=evaluate(mode==='s1'||mode==='s2'?mode:null)
  update()
})
for(const node of views)node.addEventListener('click',()=>{
  view=node.dataset.view as View
  if(view==='rear'&&(focus===null||focus in sources))focus='r1'
  scene?.setFrame(view,focus)
  update()
})
for(const node of zoom)node.addEventListener('click',()=>scene?.magnify(node.dataset.zoom==='in'?1.22:1/1.22))
reset.addEventListener('click',()=>scene?.setFrame(view,focus))
clear.addEventListener('click',()=>{
  focus=null
  if(view==='rear')view='room'
  scene?.setFrame(view,focus)
  update()
  document.querySelector<HTMLButtonElement>('button[data-view="'+view+'"]')?.focus({preventScroll:true})
})

function graphics(status:Graphics) {
  stage.dataset.graphics=status
  notice.hidden=status==='ready'
  notice.textContent=status==='unavailable'?'三维预览不可用。上游关系、演练结果和模型下载仍可使用。':'正在加载三维模型…'
  for(const node of [reset,...zoom,...views])node.disabled=status!=='ready'
}
graphics('loading')
update()
void import('./scene.ts').then(async({createScene})=>{
  scene=await createScene(model,markers,graphics)
  scene.setFrame(view,focus,false)
  update()
}).catch(error=>{
  console.error(error)
  graphics('unavailable')
})

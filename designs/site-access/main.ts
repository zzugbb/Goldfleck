import {
  bottleneck,distance,loadIds,loads,metrics,routeIds,routes,routeStatus,status,stopNotes,stops,stopTitle,vehicle,
  type LoadId,type RouteId,type Stop,type View,
} from './data.ts'
import type {createScene,Graphics,State} from './scene.ts'

const stage=document.querySelector<HTMLElement>('#stage')!
const model=document.querySelector<HTMLElement>('#model')!
const notice=document.querySelector<HTMLElement>('#notice')!
const measurement=document.querySelector<HTMLElement>('#measurement')!
const list=document.querySelector<HTMLElement>('#checks')!
const marks=document.querySelector<HTMLElement>('#markers')!
const result=document.querySelector<HTMLElement>('#result')!
const summary=document.querySelector<HTMLElement>('#summary')!
const stageLabel=document.querySelector<HTMLElement>('#stage-label')!
const detail=document.querySelector<HTMLElement>('#detail')!
const detailTitle=document.querySelector<HTMLElement>('#detail-title')!
const detailNote=document.querySelector<HTMLElement>('#detail-note')!
const overviewNote=document.querySelector<HTMLElement>('#overview-note')!
const tbody=document.querySelector<HTMLElement>('#metrics')!
const hint=document.querySelector<HTMLElement>('#hint')!
const conflict=document.querySelector<HTMLElement>('#conflict')!
const loadSelect=document.querySelector<HTMLSelectElement>('#load')!
const reset=document.querySelector<HTMLButtonElement>('#reset')!
const angle=document.querySelector<HTMLInputElement>('#angle')!
const angleValue=document.querySelector<HTMLOutputElement>('#angle-value')!
const scrubber=document.querySelector<HTMLElement>('#scrubber')!
const routeButtons=[...document.querySelectorAll<HTMLButtonElement>('[data-route]')]
const viewButtons=[...document.querySelectorAll<HTMLButtonElement>('[data-view]:is(button)')]
const zoomButtons=[...document.querySelectorAll<HTMLButtonElement>('[data-zoom]')]
const labels={gate:'门岗',turn:'转弯',dock:'卸货位'}
document.querySelector<HTMLAnchorElement>('#download')!.href=new URL('./site-access.glb',import.meta.url).href
let state:State={route:'west',load:'tall',view:'overview',angle:48}
let scene:Awaited<ReturnType<typeof createScene>>|undefined
let graphics:Graphics='loading'

function element(tag:string,value=''){
  const node=document.createElement(tag)
  node.textContent=value
  return node
}
const rows=new Map<Stop,{button:HTMLButtonElement;title:HTMLElement;value:HTMLElement;description:HTMLElement;icon:HTMLElement}>()
const markers=new Map<Stop,HTMLButtonElement>()
for(const id of stops){
  const button=document.createElement('button')
  button.type='button'
  button.className='check'
  button.dataset.stop=id
  const icon=element('span')
  icon.className='check-icon';icon.setAttribute('aria-hidden','true')
  const title=element('strong'),value=element('b'),description=element('small')
  value.className='check-value'
  button.append(icon,title,value,description);list.append(button)
  rows.set(id,{button,title,value,description,icon})
  button.addEventListener('click',event=>{selectView(id);showViewer(event)})
  const marker=document.createElement('button')
  marker.type='button'
  marker.dataset.marker=id
  marker.textContent=labels[id]
  marker.hidden=true
  marker.addEventListener('click',()=>{
    selectView(id)
    model.querySelector('canvas')?.focus({preventScroll:true})
  })
  markers.set(id,marker)
  marks.append(marker)
}

function currentStop(view:View):Stop|null{
  return view==='overview'||view==='plan'?null:view
}
function reflect(){
  const {route,load,view}=state,stop=currentStop(view)
  const overall=routeStatus(route,load)
  const gateBlocked=status(route,load,'gate')==='blocked'
  const all=stops.map(id=>({id,metric:bottleneck(route,load,id)}))
  const tight=all.reduce((lowest,item)=>item.metric.margin<lowest.metric.margin?item:lowest)
  stage.dataset.route=route
  stage.dataset.load=load
  stage.dataset.view=view
  stage.dataset.status=overall
  result.textContent=overall==='blocked'?'净空不足':'三处尺寸满足'
  result.parentElement!.dataset.tone=overall
  summary.textContent=(overall==='blocked'?stopTitle(route,tight.id)+' · ':'最紧处 · '+labels[tight.id]+' · ')+tight.metric.label+' '+distance(tight.metric.margin,true)
  for(const button of routeButtons)button.setAttribute('aria-pressed',String(button.dataset.route===route))
  for(const button of viewButtons)button.setAttribute('aria-pressed',String(button.dataset.view===view))
  for(const {id,metric} of all){
    const row=rows.get(id)!
    const tone=status(route,load,id)
    row.title.textContent=stopTitle(route,id)
    row.value.textContent=distance(metric.margin,true,metric.unit)
    row.description.textContent=metric.label
    row.icon.textContent=tone==='blocked'?'!':'✓'
    row.button.dataset.tone=tone
    row.button.setAttribute('aria-pressed',String(stop===id))
    const marker=markers.get(id)!
    marker.dataset.tone=tone
    marker.setAttribute('aria-pressed',String(stop===id))
    marker.setAttribute('aria-label','定位 '+stopTitle(route,id))
  }
  if(stop){
    detailTitle.textContent=stopTitle(route,stop)+' · 余量'
    tbody.replaceChildren(...metrics(route,load,stop).map(item=>{
      const tr=element('tr')
      const label=element('th',item.label)
      label.setAttribute('scope','row')
      const digits=item.unit==='m'?3:2
      const margin=element('td',distance(item.margin,true,item.unit,digits))
      if(item.margin<0)margin.dataset.tone='blocked'
      tr.append(label,element('td',distance(item.available,false,item.unit,digits)),element('td',distance(item.required,false,item.unit,digits)),margin)
      return tr
    }))
    detailNote.textContent=stopNotes[stop]
  }
  detail.hidden=stop===null
  overviewNote.hidden=stop!==null
  conflict.hidden=!gateBlocked||!['overview','plan','gate'].includes(view)
  stageLabel.textContent=stop?stopTitle(route,stop)+' · 近景':(view==='plan'?'俯视':'总览')+' · '+routes[route].name
  hint.textContent=graphics==='unavailable'?'可继续查阅右侧尺寸':view==='plan'?'点标记定位 · 可缩放':view==='turn'?'移动滑块看车身扫掠':'拖动旋转 · 点标记定位'
  scrubber.hidden=view!=='turn'||graphics!=='ready'
  reflectAngle()
  document.querySelector('#height')!.textContent=distance(loads[load].height)
}
function reflectAngle(){
  angle.value=String(state.angle)
  angleValue.value=state.angle+'°'
  angle.setAttribute('aria-valuetext',state.angle+' 度')
  stage.dataset.angle=String(state.angle)
}

function change(next:State,refit=true){
  state=next
  scene?.change(state,true,refit)
  reflect()
}
function selectView(view:View){
  change({...state,view})
}
function showViewer(event:MouseEvent){
  const box=stage.getBoundingClientRect()
  if((innerWidth<=845&&(box.top<43||box.bottom>innerHeight-29))||box.bottom<160||box.top>innerHeight){
    document.querySelector('.viewbar')?.scrollIntoView({block:'start'})
    if(event.detail===0)model.querySelector('canvas')?.focus({preventScroll:true})
  }
}
for(const button of routeButtons)button.addEventListener('click',()=>{
  const route=button.dataset.route as RouteId
  if(routeIds.includes(route))change({...state,route})
})
for(const button of viewButtons)button.addEventListener('click',()=>selectView(button.dataset.view as View))
for(const button of zoomButtons)button.addEventListener('click',()=>scene?.zoom(button.dataset.zoom==='in'?1.20:1/1.20))
loadSelect.addEventListener('change',()=>{
  const load=loadSelect.value as LoadId
  if(loadIds.includes(load))change({...state,load},false)
})
reset.addEventListener('click',()=>scene?.change(state))
angle.addEventListener('input',()=>{
  state={...state,angle:angle.valueAsNumber}
  scene?.change(state,false,false)
  reflectAngle()
})
stage.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&currentStop(state.view)){
    event.preventDefault()
    selectView('overview')
  }
})
document.querySelector('#size')!.textContent=distance(vehicle.front+vehicle.rear).replace(' m','')+' × '+distance(vehicle.width)
document.querySelector('#wheelbase')!.textContent=distance(vehicle.wheelbase)

function showGraphics(value:Graphics){
  graphics=value
  stage.dataset.graphics=value
  notice.hidden=value==='ready'
  notice.textContent=value==='unavailable'?'三维模型暂不可用，仍可核对尺寸或下载 GLB。':'正在加载三维模型…'
  for(const control of [...zoomButtons,reset,angle])control.disabled=value!=='ready'
  reflect()
}
showGraphics('loading')
void import('./scene.ts').then(async module=>{
  scene=await module.createScene(model,markers,measurement,showGraphics,zoom=>{
    const value=zoom+'%'
    if(reset.textContent!==value)reset.textContent=value
  })
  scene.change(state,false)
}).catch(error=>{
  console.error(error)
  showGraphics('unavailable')
})

import {
  areas, buildings, depthText, inspectionBays, roadResult, routeIds, routes, wellIds, wells,
  type Area, type Focus, type RouteId, type View, type WellId,
} from './data.ts'
import type { createScene, Graphics, Marker, State } from './scene.ts'

const stage=document.querySelector<HTMLElement>('#stage')!
const viewer=document.querySelector<HTMLElement>('#model')!
const notice=document.querySelector<HTMLElement>('#notice')!
const reading=document.querySelector<HTMLElement>('#reading')!
const viewerHint=document.querySelector<HTMLElement>('#viewer-hint')!
const detailTitle=document.querySelector<HTMLElement>('#detail-title')!
const details=document.querySelector<HTMLElement>('#detail')!
const total=document.querySelector<HTMLElement>('#total')!
const uncertain=document.querySelector<HTMLElement>('#uncertain')!
const routeList=document.querySelector<HTMLElement>('#routes')!
const wellList=document.querySelector<HTMLElement>('#well-list')!
const markers=document.querySelector<HTMLElement>('#marks')!
const close=document.querySelector<HTMLButtonElement>('#close-up')!
const clear=document.querySelector<HTMLButtonElement>('#clear')!
const reset=document.querySelector<HTMLButtonElement>('#reset')!
const viewButtons=[...document.querySelectorAll<HTMLButtonElement>('button[data-view]')]
const areaButtons=[...document.querySelectorAll<HTMLButtonElement>('button[data-area]')]
const zooms=[...document.querySelectorAll<HTMLButtonElement>('button[data-zoom]')]
document.querySelector<HTMLAnchorElement>('#download')!.href=new URL('./campus-utilities.glb',import.meta.url).href
let state:State={area:'east',view:'cut',focus:null,close:false}
let graphicsStatus:Graphics='loading'
let scene:Awaited<ReturnType<typeof createScene>>|undefined
const routeButtons=new Map<RouteId,HTMLButtonElement>()
const wellButtons=new Map<WellId,HTMLButtonElement>()
const modelButtons=new Map<Marker,HTMLButtonElement>()
const viewText={surface:'地表',cut:'剖面',plan:'平面台账'}

function text(tag:string,value:string) {
  const element=document.createElement(tag)
  element.textContent=value
  return element
}
function button(className:string) {
  const element=document.createElement('button')
  element.type='button'
  element.className=className
  return element
}

for(const id of routeIds){
  const route=routes[id]
  const element=button('route')
  element.dataset.kind=route.pipes?route.kind:'unknown'
  element.dataset.route=id
  const identity=text('span','')
  identity.append(text('strong',route.name),text('small',route.code+' · '+route.from+' → '+route.to))
  const reading=text('span','')
  const outside=text('small','范围外')
  outside.className='out-of-scope'
  outside.hidden=true
  reading.className='route-reading'
  reading.append(text('b',depthText(id)),outside)
  element.append(identity,reading)
  element.addEventListener('click',event=>locate({type:'route',id},event))
  routeButtons.set(id,element)
  routeList.append(element)
}
for(const id of wellIds){
  const w=wells[id]
  const element=button('well')
  element.dataset.kind=w.kind
  element.dataset.well=id
  element.textContent=w.label
  element.setAttribute('aria-label',w.label+' '+w.name)
  element.addEventListener('click',event=>locate({type:'well',id},event))
  wellButtons.set(id,element)
  wellList.append(element)
}
for(const id of [...wellIds,'a','b'] as const){
  const element=button('mark')
  const building=id==='a'||id==='b'
  element.textContent=building?buildings[id].name:wells[id].label
  element.dataset.marker=id
  element.hidden=true
  element.setAttribute('aria-label','定位 '+element.textContent)
  element.addEventListener('click',()=>{
    if(id==='a'&&state.view==='cut'&&state.focus?.id==='entryA'){
      change({...state,close:!state.close})
    }else locate(building?{type:'route',id:id==='a'?'entryA':'entryB'}:{type:'well',id})
    viewer.querySelector('canvas')?.focus({preventScroll:true})
  })
  modelButtons.set(id,element)
  markers.append(element)
}

function describe() {
  const {focus}=state
  if(!focus){
    const pending=roadResult(state.area).filter(id=>!routes[id].pipes)
    detailTitle.textContent=areas[state.area].label+'预查'
    details.textContent=pending.length
      ?pending.map(id=>routes[id].code).join('、')+' 只有平面位置。点该管段查看路线，埋深仍待核实。'
      :'可逐条定位涉及管段，再点井号查看管口。'
    return
  }
  if(focus.type==='well'){
    const w=wells[focus.id]
    const connected=routeIds.filter(id=>routes[id].ends.some(node=>node===focus.id)).map(id=>routes[id].code)
    detailTitle.textContent=w.label+' · '+w.name
    details.textContent='井底标高 '+w.bottom.toFixed(2)+' m。关联管段 '+connected.join('、')+'。'+
      (state.close?'近景剖开井室前壁，便于看清'+(w.kind==='fiber'?'穿墙管口和支架。':'柔性接头、踏步和井底流槽。'):'')
    return
  }
  const route=routes[focus.id]
  detailTitle.textContent=route.code+' · '+route.name
  const outside=!roadResult(state.area).includes(focus.id)
  details.textContent=route.from+' → '+route.to+'。'+route.record+'。'+
    (route.pipes?'本段管顶埋深 '+depthText(focus.id)+'。':'虚线对应平面位置，埋深待核实。')+
    (outside?' 此段在当前施工范围外。':'')+
    (focus.id==='entryA'&&state.close?' 两根通信保护管穿过基础内的预埋钢套管，外侧是压紧密封。':'')
}

function sync() {
  const {focus,area,view}=state
  const hits=roadResult(area)
  stage.dataset.view=view
  stage.dataset.area=area
  stage.dataset.focus=focus?.id??'all'
  stage.dataset.bay=inspectionBays(focus,area).join(' ')
  stage.dataset.close=String(state.close)
  total.textContent=String(hits.length)
  uncertain.textContent=String(hits.filter(id=>!routes[id].pipes).length)
  const key=focus?.type==='well'?wells[focus.id].label:focus?.type==='route'?routes[focus.id].code:''
  const viewLabel=state.close
    ?(focus?.type==='route'?'入楼套管近景':'井室剖切近景')
    :(view==='cut'&&focus?.type==='route'?'管段剖面':view==='cut'?'局部剖面':viewText[view])
  reading.textContent=viewLabel+' · '+(key||areas[area].label)
  viewerHint.textContent=view==='plan'?'俯视台账 · 点标记定位':'拖动旋转 · 点标记定位'
  for(const element of areaButtons)element.setAttribute('aria-pressed',String(element.dataset.area===area))
  for(const element of viewButtons)element.setAttribute('aria-pressed',String(element.dataset.view===view))
  for(const [id,element] of routeButtons){
    const selected=focus?.type==='route'&&focus.id===id
    const outside=!hits.includes(id)
    element.hidden=outside&&!selected
    element.querySelector<HTMLElement>('.out-of-scope')!.hidden=!outside
    element.setAttribute('aria-pressed',String(selected))
  }
  const relatedEnds=focus?.type==='route'?routes[focus.id].ends:[]
  for(const [id,element] of wellButtons){
    element.toggleAttribute('data-related',relatedEnds.some(end=>end===id))
    element.setAttribute('aria-pressed',String(focus?.type==='well'&&focus.id===id))
  }
  for(const [id,element] of modelButtons){
    const active=focus?.type==='well'?focus.id===id
      :focus?.type==='route'?((id==='a'&&focus.id==='entryA')||(id==='b'&&focus.id==='entryB')):false
    if(id==='a'){
      const entry=focus?.id==='entryA'&&view==='cut'
      element.textContent=entry?'A 栋入楼':'A 栋'
      element.setAttribute('aria-label',entry?(state.close?'返回入楼管段剖面':'查看 A 栋入楼近景'):'定位 A 栋')
    }
    const related=relatedEnds.some(end=>end===id)
    element.toggleAttribute('data-related',related)
    element.setAttribute('aria-pressed',String(active))
  }
  close.hidden=graphicsStatus!=='ready'||(focus?.type!=='well'&&focus?.id!=='entryA')
  close.textContent=state.close?'返回剖面':focus?.id==='entryA'?'查看入楼近景':'查看井室近景'
  clear.hidden=focus===null
  describe()
}

function change(next:State,animate=true) {
  state=next
  scene?.change(state,animate)
  sync()
}

function bringViewer(event:MouseEvent) {
  const frame=stage.getBoundingClientRect()
  const stacked=matchMedia('(max-width: 830px)').matches
  const visible=stacked
    ?frame.top>=52&&frame.bottom<=innerHeight-43
    :frame.bottom>=175&&frame.top<innerHeight
  if(visible)return
  document.querySelector('.viewbar')?.scrollIntoView({block:'start'})
  if(event.detail===0)viewer.querySelector('canvas')?.focus({preventScroll:true})
}

function locate(focus:NonNullable<Focus>,event?:MouseEvent) {
  const view=focus.type==='route'&&!routes[focus.id].pipes?'plan':'cut'
  const keepClose=focus.type==='well'&&state.focus?.type==='well'&&state.close
  change({...state,focus,view,close:keepClose})
  if(event)bringViewer(event)
}

for(const element of areaButtons)element.addEventListener('click',()=>{
  change({area:element.dataset.area as Area,view:state.view,close:false,focus:null})
})
for(const element of viewButtons)element.addEventListener('click',()=>{
  change({...state,view:element.dataset.view as View,close:false})
})
for(const element of zooms)element.addEventListener('click',()=>scene?.zoom(element.dataset.zoom==='in'?1.22:1/1.22))
close.addEventListener('click',event=>{
  change({...state,view:'cut',close:!state.close})
  bringViewer(event)
})
clear.addEventListener('click',()=>{
  change({...state,close:false,focus:null})
  document.querySelector<HTMLButtonElement>('button[data-view="'+state.view+'"]')?.focus({preventScroll:true})
})
reset.addEventListener('click',()=>scene?.change(state))
viewer.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&state.close){
    event.preventDefault()
    change({...state,close:false})
  }
})

function graphics(status:Graphics) {
  graphicsStatus=status
  stage.dataset.graphics=status
  notice.hidden=status==='ready'
  notice.textContent=status==='unavailable'?'三维模型暂不可用。仍可按路段查台账及下载 GLB。':'正在加载园区模型…'
  for(const element of [reset,...zooms])element.disabled=status!=='ready'
  sync()
}
graphics('loading')
void import('./scene.ts').then(async({createScene})=>{
  scene=await createScene(viewer,modelButtons,graphics)
  change(state,false)
}).catch(error=>{
  console.error(error)
  graphics('unavailable')
})

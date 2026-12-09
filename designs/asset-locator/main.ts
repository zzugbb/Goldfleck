import {
  addressLabels,levelLabel,markersFor,nodeId,parentPlace,selectAlerts,stateLabel,walk,
  type Alert,type Filter,type Place,
} from './data.ts'
import type {CameraState,Graphics,createScene} from './scene.ts'

function element<T extends HTMLElement=HTMLElement>(id:string){return document.getElementById(id) as T}
const breadcrumb=element('breadcrumb')
const viewer=document.querySelector<HTMLElement>('.viewer')!
const stage=element('stage')
const model=element('model')
const markerHost=element('markers')
const notice=element('notice')
const query=element<HTMLInputElement>('query')
const filterButtons=[...document.querySelectorAll<HTMLButtonElement>('[data-filter]')]
const list=element<HTMLUListElement>('alerts')
const detail=element('detail')
const detailTitle=element('detail-title')
const returnCampus=element('return-campus')
const rackViews=element('rack-views')
const rackViewButtons=[...rackViews.querySelectorAll('button')]
const rackDoors=element<HTMLButtonElement>('rack-doors')
const canvasControls=[
  element<HTMLButtonElement>('zoom-out'),element<HTMLButtonElement>('reset'),element<HTMLButtonElement>('zoom-in'),
  ...rackViewButtons,rackDoors,
]
element<HTMLAnchorElement>('download').href=new URL('./asset-locator.glb',import.meta.url).href

let place:Place={level:'campus'}
let filter:Filter='all'
let selected:Alert|undefined
let lastViewed:string|undefined
let scene:Awaited<ReturnType<typeof createScene>>|undefined
let graphics:Graphics='loading'
let departure:{query:string;filter:Filter;camera?:CameraState;scroll:number;listScroll:number;origin?:string;marker?:string}|undefined

const matches=()=>selectAlerts(query.value,filter,place)
const tone=(alert:Alert)=>alert.state==='resolved'?'resolved':alert.severity
const targetPlace=(alert:Alert):Place=>({level:'rack',...alert.location})
const button=(label:string)=>{
  const control=document.createElement('button')
  control.type='button'
  control.textContent=label
  return control
}
function focusViewer(){
  if(window.matchMedia('(max-width: 800px)').matches){
    breadcrumb.scrollIntoView({block:'start'})
  }
  breadcrumb.querySelector<HTMLElement>('[aria-current]')?.focus({preventScroll:true})
}

function navigate(next:Place,origin?:HTMLElement,alert?:Alert){
  if(next.level==='campus'){
    const saved=departure
    place=next
    lastViewed=selected?.id??lastViewed
    selected=undefined
    departure=undefined
    if(saved){
      query.value=saved.query
      filter=saved.filter
    }
    render(saved?.camera)
    if(saved){
      requestAnimationFrame(()=>{
        list.scrollTop=saved.listScroll
        window.scrollTo(0,saved.scroll)
        const previous=saved.origin?document.getElementById(saved.origin)
          :saved.marker?markerHost.querySelector<HTMLElement>('[data-marker="'+saved.marker+'"]'):undefined
        ;(previous??query).focus({preventScroll:true})
      })
    }
    return
  }
  const fromCampus=place.level==='campus'
  if(fromCampus){
    departure={
      query:query.value,filter,camera:scene?.getCamera(),scroll:window.scrollY,listScroll:list.scrollTop,
      origin:origin?.id,marker:origin?.dataset.marker,
    }
  }
  place=next
  if(alert){
    selected=alert
    lastViewed=alert.id
  }
  if(selected&&!selectAlerts('','all',place).includes(selected))selected=undefined
  render()
  focusViewer()
}

function renderPath(){
  const trail=walk(place)
  breadcrumb.replaceChildren()
  for(const [index,stop] of trail.entries()){
    const current=index===trail.length-1
    if(index){
      const sep=document.createElement('span')
      sep.className='separator'
      sep.textContent='›'
      sep.setAttribute('aria-hidden','true')
      breadcrumb.append(sep)
    }
    if(current){
      const label=document.createElement('span')
      label.className='crumb current'
      label.textContent=stop.label
      label.setAttribute('aria-current','location')
      label.tabIndex=-1
      breadcrumb.append(label)
    }else{
      const control=button(stop.label)
      control.className='crumb'
      control.addEventListener('click',()=>navigate(stop.place))
      breadcrumb.append(control)
    }
  }
}

function renderMarkers(){
  markerHost.replaceChildren()
  const mobileRacks=element('mobile-racks')
  mobileRacks.replaceChildren()
  mobileRacks.hidden=place.level!=='room'
  for(const mark of markersFor(place)){
    const control=button(mark.title)
    control.dataset.marker=mark.key
    control.hidden=true
    if(place.level==='campus'){
      const current=selectAlerts(query.value,filter,mark.place)
      const count=document.createElement('span')
      count.className='marker-count'
      count.textContent=current.length+' 条'
      if(current.some(alert=>alert.state==='open'))count.dataset.tone='warning'
      control.append(count)
      control.setAttribute('aria-label',mark.title+' '+current.length+' 条匹配告警')
    }
    const current=selected&&mark.key===nodeId(selected.location)
    if(current)control.classList.add('located')
    if(place.level==='room'){
      const rackButton=button(mark.title)
      rackButton.addEventListener('click',()=>navigate(mark.place))
      control.dataset.roomMarker='true'
      if(current){
        rackButton.className='located'
        rackButton.setAttribute('aria-label',mark.title+' 当前告警柜')
      }
      mobileRacks.append(rackButton)
    }
    if(place.level==='rack'){
      control.setAttribute('aria-disabled','true')
      control.tabIndex=-1
      control.classList.add('located','static-marker')
    }else{
      control.addEventListener('click',()=>navigate(mark.place,control))
    }
    const leader=document.createElement('span')
    leader.className='leader'
    leader.setAttribute('aria-hidden','true')
    control.append(leader)
    markerHost.append(control)
  }
}

function renderAlerts(){
  const current=matches()
  filterButtons.forEach(control=>control.setAttribute('aria-pressed',String(control.dataset.filter===filter)))
  const showDetail=selected!==undefined
  element('alert-controls').hidden=showDetail
  list.hidden=showDetail
  element('count').hidden=showDetail
  element('inspector-title').textContent=showDetail?'告警详情':'告警清单'
  element('count').textContent=current.length?current.length+' 条匹配告警':'当前范围没有匹配的告警'
  const rows=current.map(alert=>{
    const row=document.createElement('li')
    const control=button('')
    control.id=alert.id
    control.className='alert-row'
    control.dataset.tone=tone(alert)
    const heading=document.createElement('span')
    heading.className='row-heading'
    const title=document.createElement('strong')
    title.textContent=alert.title
    const time=document.createElement('span')
    time.className='row-time'
    time.textContent=alert.time
    heading.append(title,time)
    const path=document.createElement('span')
    path.className='row-path'
    path.textContent=addressLabels(alert.location).join(' › ')
    const status=document.createElement('span')
    status.className='row-status'
    status.textContent=alert.id+' · '+stateLabel[alert.state]+(alert.id===lastViewed?' · 刚查看':'')
    if(alert.id===lastViewed)control.dataset.viewed='true'
    control.append(heading,path,status)
    control.addEventListener('click',()=>navigate(targetPlace(alert),control,alert))
    row.append(control)
    return row
  })
  list.replaceChildren(...rows)
}

function renderDetail(){
  detail.hidden=!selected
  returnCampus.hidden=place.level==='campus'
  if(!selected)return
  detail.dataset.tone=tone(selected)
  detailTitle.textContent=selected.title
  element('detail-id').textContent=selected.id
  element('detail-state').textContent=stateLabel[selected.state]
  element('detail-address').textContent=addressLabels(selected.location).join(' › ')
  element('detail-reading').textContent=selected.reading
  element('detail-time').textContent=selected.time
  element('locate').hidden=place.level==='rack'
}

function render(saved?:CameraState){
  renderPath()
  renderAlerts()
  renderDetail()
  renderMarkers()
  stage.dataset.place=place.level
  stage.dataset.address=place.level==='rack'?nodeId(place):''
  rackViews.hidden=place.level!=='rack'
  rackDoors.hidden=place.level!=='rack'
  rackDoors.setAttribute('aria-pressed','false')
  element('view-label').textContent=levelLabel[place.level]
  element('stage-location').textContent=place.level==='campus'?'园区样板':walk(place).slice(1).map(item=>item.label).join(' › ')
  const hint=element('stage-hint')
  hint.textContent=place.level==='rack'
    ?place.building==='a'?'计算柜 · 8 台服务器':'网络柜 · 2 台交换机'
    :place.level==='campus'?'点楼栋进入分层':'点标记继续定位'
  scene?.set(place,selected?.location,selected?.state,saved,selected?.inspectBack)
}
function setGraphics(status:Graphics){
  graphics=status
  stage.dataset.graphics=graphics
  notice.hidden=graphics==='ready'
  notice.textContent=graphics==='loading'?'正在加载三维模型…':'三维模型暂不可用，可继续通过告警清单查找位置。'
  canvasControls.forEach(control=>control.disabled=graphics!=='ready')
}

query.addEventListener('input',()=>{
  renderAlerts()
  renderMarkers()
  scene?.setMarkers()
})
filterButtons.forEach(control=>control.addEventListener('click',()=>{
  filter=control.dataset.filter as Filter
  renderAlerts()
  renderMarkers()
  scene?.setMarkers()
}))
element('locate').addEventListener('click',()=>{if(selected)navigate(targetPlace(selected))})
returnCampus.addEventListener('click',()=>navigate({level:'campus'}))
element('zoom-out').addEventListener('click',()=>scene?.zoom(1/1.22))
element('zoom-in').addEventListener('click',()=>scene?.zoom(1.22))
element('reset').addEventListener('click',()=>scene?.reset())
rackViewButtons.forEach(control=>control.addEventListener('click',()=>scene?.setRackView(control.dataset.rackView==='back')))
rackDoors.addEventListener('click',()=>{
  const visible=rackDoors.getAttribute('aria-pressed')!=='true'
  rackDoors.setAttribute('aria-pressed',String(visible))
  scene?.setDoors(visible)
})
viewer.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&place.level!=='campus')navigate(parentPlace(place))
})
breadcrumb.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&place.level!=='campus')navigate(parentPlace(place))
})
setGraphics('loading')
render()
void import('./scene.ts').then(async ({createScene})=>{
  scene=await createScene(model,markerHost,place,setGraphics)
  scene.set(place,selected?.location,selected?.state,undefined,selected?.inspectBack)
  setGraphics('ready')
}).catch(()=>setGraphics('unavailable'))

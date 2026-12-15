import { offerRetry } from '../../src/model-loading'
import { canInspectCabinet, deviceIds, deviceSummary, devices, layers, showsTrace, traces, type CabinetSide, type Device, type Layer, type View } from './data'
import { assetUrl, createRoomScene } from './scene'

const stage=document.querySelector<HTMLElement>('#room-stage')!
const markerHost=document.querySelector<HTMLElement>('#room-markers')!
const sceneName=document.querySelector<HTMLElement>('#scene-name')!
const sceneSelection=document.querySelector<HTMLElement>('#scene-selection')!
const sceneView=document.querySelector<HTMLElement>('#scene-view')!
const sceneKey=document.querySelector<HTMLElement>('#scene-key')!
const notice=document.querySelector<HTMLElement>('#room-notice')!
const layerHost=document.querySelector<HTMLElement>('#layer-controls')!
const summary=document.querySelector<HTMLElement>('#layer-summary')!
const unitList=document.querySelector<HTMLElement>('#unit-list')!
const selectionDetail=document.querySelector<HTMLElement>('#selection-detail')!
const clear=document.querySelector<HTMLButtonElement>('#clear-selection')!
const dragHint=document.querySelector<HTMLElement>('#drag-hint')!
const viewButtons=[...document.querySelectorAll<HTMLButtonElement>('[data-view]')]
const zoomButtons=[...document.querySelectorAll<HTMLButtonElement>('[data-zoom]')]
const reset=document.querySelector<HTMLButtonElement>('#reset-view')!
const cabinetViews=document.querySelector<HTMLElement>('#cabinet-views')!
const cabinetButtons=[...cabinetViews.querySelectorAll<HTMLButtonElement>('button')]
document.querySelector<HTMLAnchorElement>('.download')!.href=assetUrl

const markers=new Map<Device,HTMLButtonElement>()
const inventory=new Map<Device,HTMLButtonElement>()
const layerButtons=new Map<Layer,HTMLButtonElement>()
let viewer:Awaited<ReturnType<typeof createRoomScene>>|null=null
let selection:Device|null=null
let layer:Layer='room'
let view:View='iso'
let cabinetSide:CabinetSide|null=null

function updateViewLabel() {
  cabinetViews.hidden=view!=='iso'||!canInspectCabinet(selection,layer)
  if(cabinetViews.hidden)cabinetSide=null
  for(const button of cabinetButtons)button.setAttribute('aria-pressed',String(button.dataset.cabinetSide===cabinetSide))
  sceneView.textContent=cabinetSide==='front'?'柜前近景':cabinetSide==='rear'?'柜后近景':view==='iso'?'三维剖视':'俯视平面'
  stage.classList.toggle('is-inspecting-cabinet',!!cabinetSide)
  const rotateHint=matchMedia('(pointer: coarse)').matches?'横向拖动旋转':'拖动旋转'
  dragHint.textContent=cabinetSide?'放大查看端口和接线':view==='iso'?rotateHint+' · 点选定位':'上方为机房后墙'
}

function update() {
  stage.dataset.layer=layer
  stage.dataset.selection=selection??''
  for(const [key,button] of layerButtons)button.setAttribute('aria-pressed',String(key===layer))
  for(const [id,button] of inventory)button.setAttribute('aria-pressed',String(id===selection))
  for(const [id,button] of markers)button.setAttribute('aria-pressed',String(id===selection))
  const info=layers[layer]
  sceneName.textContent=info.name
  sceneSelection.hidden=!selection
  sceneSelection.textContent=selection?devices[selection].name:''
  summary.textContent=info.summary
  const visibleColors=new Set(traces.filter(line=>showsTrace(line,layer,selection)).map(line=>line.color))
  const legend=info.legend.filter(({color})=>visibleColors.has(color))
  sceneKey.hidden=!legend.length
  sceneKey.replaceChildren(...legend.map(({name,color})=>{
    const item=document.createElement('span')
    item.style.setProperty('--route-color',color)
    item.textContent=name
    return item
  }))
  clear.hidden=!selection
  selectionDetail.hidden=!selection
  if(selection){
    const title=document.createElement('strong')
    title.textContent=devices[selection].name
    selectionDetail.replaceChildren(title,document.createTextNode(deviceSummary(selection,layer)))
  }
  viewer?.update(layer,selection)
  updateViewLabel()
}

function revealStage() {
  const rect=stage.getBoundingClientRect()
  const clippedBottom=rect.height<=innerHeight-56 && rect.bottom>innerHeight
  if(viewer && (rect.top<-20||rect.top>innerHeight*.42||clippedBottom))
    stage.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
}

function setSelection(id:Device) {
  selection=selection===id?null:id
  update()
}

function setView(next:View) {
  view=next
  stage.dataset.view=next
  cabinetSide=null
  updateViewLabel()
  for(const button of viewButtons)button.setAttribute('aria-pressed',String(button.dataset.view===view))
  viewer?.setView(next)
}

for(const key of Object.keys(layers) as Layer[]){
  const button=document.createElement('button')
  button.type='button'
  button.textContent=layers[key].name
  button.dataset.layer=key
  button.setAttribute('aria-controls','room-stage')
  button.addEventListener('click',event=>{
    layer=key
    update()
    if(event.detail)revealStage()
  })
  layerHost.append(button)
  layerButtons.set(key,button)
}

for(const id of deviceIds){
  const device=devices[id]
  const item=document.createElement('button')
  item.type='button'
  item.className='unit'
  item.dataset.device=id
  item.setAttribute('aria-controls','room-stage')
  const code=document.createElement('span')
  code.className='unit-code'
  code.textContent=device.code
  const title=document.createElement('span')
  title.textContent=device.name.replace(' '+device.code,'')
  const arrow=document.createElement('span')
  arrow.className='unit-arrow'
  arrow.textContent='↗'
  arrow.setAttribute('aria-hidden','true')
  item.append(code,title,arrow)
  item.addEventListener('click',event=>{
    setSelection(id)
    if(event.detail)revealStage()
  })
  unitList.append(item)
  inventory.set(id,item)

  const marker=document.createElement('button')
  marker.type='button'
  marker.className='marker'
  marker.hidden=true
  marker.dataset.marker=id
  marker.textContent=device.code
  marker.title=device.name
  marker.setAttribute('aria-label','定位'+device.name)
  marker.setAttribute('aria-controls','selection-detail')
  marker.addEventListener('click',()=>setSelection(id))
  markerHost.append(marker)
  markers.set(id,marker)
}

clear.addEventListener('click',()=>{
  const previous=selection
  selection=null
  update()
  if(previous)inventory.get(previous)?.focus({preventScroll:true})
})
for(const button of viewButtons)
  button.addEventListener('click',()=>{
    const next=button.dataset.view as View
    if(next!==view)setView(next)
  })
for(const button of zoomButtons)
  button.addEventListener('click',()=>viewer?.zoomBy(button.dataset.zoom==='1'?1.22:1/1.22))
for(const button of cabinetButtons)button.addEventListener('click',()=>{
  const side=button.dataset.cabinetSide==='front'?'front':'rear'
  cabinetSide=side===cabinetSide?null:side
  viewer?.setCabinetSide(cabinetSide)
  updateViewLabel()
})
reset.addEventListener('click',()=>setView('iso'))

function setGraphicsStatus(status:'recovering'|'ready'|'unavailable') {
  stage.dataset.status=status
  notice.hidden=status==='ready'
  if(status==='recovering')notice.textContent='正在恢复三维画面…'
  if(status==='unavailable'){
    notice.textContent='当前无法显示三维视图。可下载 GLB 查看模型。'
    offerRetry(notice,()=>location.reload())
  }
  for(const button of [...viewButtons,...zoomButtons,...cabinetButtons,reset])button.disabled=status==='unavailable'
  dragHint.hidden=status==='unavailable'
}

update()
setView('iso')
try{
  viewer=await createRoomScene(stage,markers,setSelection,setGraphicsStatus)
  setGraphicsStatus('ready')
  viewer.setView(view)
  update()
} catch(error) {
  console.error(error)
  stage.querySelector('canvas')?.remove()
  setGraphicsStatus('unavailable')
}

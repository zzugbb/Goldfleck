import { components, initialState, isWet, levels, readings, routes, showFlowMarks, source, type Component, type Level, type Reading, type Route, type Selection, type State } from './data'

const host=document.querySelector<HTMLElement>('#scene')!, viewport=document.querySelector<HTMLElement>('#viewport')!
const viewTitle=document.querySelector<HTMLElement>('#view-title')!, inspect=document.querySelector<HTMLElement>('#inspect-title')!
const notice=document.querySelector<HTMLElement>('#scene-status')!
const findingTitle=document.querySelector<HTMLElement>('#finding-title')!, findingNote=document.querySelector<HTMLElement>('#finding-note')!
const pathStop=document.querySelector<HTMLElement>('#path-stop')!
const detailNote=document.querySelector<HTMLElement>('#detail-note')!, detailSource=document.querySelector<HTMLAnchorElement>('#detail-source')!
const reset=document.querySelector<HTMLButtonElement>('#reset')!, arrows=document.querySelector<HTMLButtonElement>('#arrows')!
const overview=document.querySelector<HTMLButtonElement>('#overview')!, bay=document.querySelector<HTMLButtonElement>('#bay')!
const closeup=document.querySelector<HTMLButtonElement>('#closeup')!
const back=document.querySelector<HTMLButtonElement>('#back-check')!
const partList=document.querySelector<HTMLUListElement>('#parts')!, readingList=document.querySelector<HTMLElement>('#readings')!
const routeButtons=[...document.querySelectorAll<HTMLButtonElement>('[data-route]')]
const levelButtons=[...document.querySelectorAll<HTMLButtonElement>('[data-level]')]
const partButtons=new Map<Component,HTMLButtonElement>(), readingButtons=new Map<Reading,HTMLButtonElement>()
const mobile=matchMedia('(max-width: 800px)'), reduced=matchMedia('(prefers-reduced-motion: reduce)')
const state:State={...initialState}
let lastDetail=state.selection
let scene:ReturnType<typeof import('./scene').mountScene>
let origin:HTMLElement|undefined
let listedRoute:Route|undefined

function scrollToModel(event:MouseEvent){
  if(!mobile.matches||host.dataset.renderState!=='ready')return
  if(event.detail===0)viewTitle.focus({preventScroll:true})
  viewport.scrollIntoView({block:'start',behavior:reduced.matches?'instant':'smooth'})
}

function choose(selection:Selection, event?:MouseEvent){
  if(selection.part==='level'&&!selection.reading){
    selection=lastDetail?.part==='level'?lastDetail:{part:'level',reading:levels[state.level].reading}
  }
  const ids:readonly Component[]=routes[state.route].points
  if(!ids.includes(selection.part))state.route=state.route==='intake'?'makeup':'intake'
  state.scope='bay'
  state.selection=selection
  lastDetail=selection
  origin=event?.currentTarget as HTMLElement|undefined
  update(true)
  if(event)scrollToModel(event)
}

for(const [id,part] of Object.entries(components) as [Component,typeof components[Component]][]){
  const item=document.createElement('li'), button=document.createElement('button')
  button.type='button';button.dataset.part=id
  button.innerHTML=`<span class="part-name">${part.name}</span><span class="part-tag">${part.tag}</span><span class="part-edge" aria-hidden="true">↗</span>`
  button.addEventListener('click',event=>choose({part:id},event))
  partButtons.set(id,button);item.append(button);partList.append(item)
}
for(const [id,reading] of Object.entries(readings) as [Reading,typeof readings[Reading]][]){
  const button=document.createElement('button')
  button.type='button';button.dataset.reading=id
  button.innerHTML=`<span>${reading.name}</span><b></b>`
  button.addEventListener('click',event=>choose({part:'level',reading:id},event))
  readingButtons.set(id,button);readingList.append(button)
}

function render(){
  const route=routes[state.route], level=levels[state.level], selected=state.selection
  const ready=host.dataset.renderState==='ready', failed=host.dataset.renderState==='failed'
  const whole=state.scope==='overview'
  const inhibited=level.inhibited===state.route
  document.documentElement.dataset.route=state.route
  document.documentElement.dataset.level=state.level
  host.setAttribute('aria-busy',String(!ready&&!failed))
  const frameFailed=host.dataset.frame==='failed'
  const loadingWhole=whole&&!host.dataset.frame
  notice.hidden=ready&&!frameFailed&&!loadingWhole
  notice.textContent=failed?'三维画面暂不可用，仍可查看液位与管路。':
    frameFailed?(whole?'柜体载入失败，可打开「补液舱」查看部件。':'柜体载入失败，当前仍可核对补液组件。'):
    whole?'正在加载整柜模型…':'正在加载补液组件…'
  reset.disabled=bay.disabled=overview.disabled=!ready
  closeup.disabled=!ready||!lastDetail
  arrows.disabled=!ready||whole||inhibited
  if(inhibited)arrows.setAttribute('aria-describedby',pathStop.id)
  else arrows.removeAttribute('aria-describedby')
  overview.setAttribute('aria-pressed',String(whole))
  bay.setAttribute('aria-pressed',String(!whole&&!selected))
  closeup.setAttribute('aria-pressed',String(Boolean(selected)))
  arrows.setAttribute('aria-pressed',String(showFlowMarks(state)))
  findingTitle.textContent=level.headline
  findingNote.textContent=level.note
  document.querySelector('#p5-status')!.textContent=level.p5
  document.querySelector('#p4-status')!.textContent=level.p4
  document.querySelector('#path-pump')!.textContent=route.id
  document.querySelector('#path-start')!.textContent=route.start
  document.querySelector('#path-end')!.textContent=route.end
  pathStop.hidden=!inhibited
  pathStop.textContent=inhibited?(state.route==='intake'?level.p5:level.p4):''
  for(const button of routeButtons)button.setAttribute('aria-pressed',String(button.dataset.route===state.route))
  for(const button of levelButtons)button.setAttribute('aria-pressed',String(button.dataset.level===state.level))
  const ids:readonly Component[]=route.points
  for(const [id,button] of partButtons){
    button.parentElement!.hidden=!ids.includes(id)
    button.setAttribute('aria-pressed',String(id===selected?.part))
  }
  if(listedRoute!==state.route){
    for(const id of route.points)partList.append(partButtons.get(id)!.parentElement!)
    listedRoute=state.route
  }
  readingList.hidden=selected?.part!=='level'
  for(const [id,button] of readingButtons){
    button.setAttribute('aria-pressed',String(id===selected?.reading))
    const wet=isWet(state.level,id)
    button.dataset.wet=String(wet)
    button.querySelector('b')!.textContent=wet?'浸没':'干露'
  }
  viewTitle.textContent=selected?.part==='level'?'储液罐 · 液位剖看':
    selected?components[selected.part].name:whole?'整柜总览':'柜右下层 · 补液舱'
  detailSource.hidden=!selected
  if(selected){
    const part=components[selected.part]
    detailSource.href=`${source}#page=${part.page}`
    const sensor=selected.reading
    detailNote.textContent=sensor?`${readings[sensor].name}当前${isWet(state.level,sensor)?'浸没':'干露'}。剖看显示样板相对液位。`:part.note
  }else{
    detailNote.textContent=whole?'打开「补液舱」查看柜右下部管路，或从右栏直接定位部件。':
      '点模型部件或右栏清单，核对这条路径的接头、泵和储液罐。'
  }
}

function update(focus=false){
  scene?.setState(state,focus)
  render()
}

for(const button of routeButtons)button.addEventListener('click',event=>{
  state.route=button.dataset.route as Route
  state.scope='bay'
  state.selection=null
  origin=button
  update(true);scrollToModel(event)
})
for(const button of levelButtons)button.addEventListener('click',event=>{
  state.level=button.dataset.level as Level
  choose({part:'level',reading:levels[state.level].reading},event)
})
overview.addEventListener('click',()=>{state.scope='overview';state.selection=null;update(true)})
bay.addEventListener('click',()=>{state.scope='bay';state.selection=null;update(true)})
closeup.addEventListener('click',()=>{if(lastDetail)choose(lastDetail)})
arrows.addEventListener('click',()=>{state.arrows=!state.arrows;update()})
reset.addEventListener('click',()=>scene?.reset())
back.addEventListener('click',()=>{
  const selected=state.selection
  const selectedButton=selected?.reading?readingButtons.get(selected.reading):selected&&partButtons.get(selected.part)
  const target=origin?.getClientRects().length?origin:selectedButton??inspect
  target.focus({preventScroll:true})
  target.scrollIntoView({block:'center',behavior:reduced.matches?'instant':'smooth'})
})
new MutationObserver(render).observe(host,{attributes:true,attributeFilter:['data-render-state','data-frame']})
render()
void import('./scene').then(({mountScene})=>{
  scene=mountScene(host,selection=>choose(selection),()=>inspect.focus())
  scene?.setState(state,true)
}).catch(()=>{host.dataset.renderState='failed'})

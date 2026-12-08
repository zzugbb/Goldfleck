import { aisleDepth, cases, firstConflict, metrics, phases, type Case } from './data'
import type { SceneState } from './scene'

const host=document.querySelector<HTMLElement>('#scene')!, viewport=document.querySelector<HTMLElement>('#viewport')!
const placeholder=document.querySelector<HTMLElement>('#scene-status')!, title=document.querySelector<HTMLElement>('#view-title')!
const inspect=document.querySelector<HTMLElement>('#inspect-title')!, result=document.querySelector<HTMLElement>('#result-title')!
const resultNote=document.querySelector<HTMLElement>('#result-note')!, stageNote=document.querySelector<HTMLElement>('#stage-note')!
const play=document.querySelector<HTMLButtonElement>('#play')!, reset=document.querySelector<HTMLButtonElement>('#reset')!
const home=document.querySelector<HTMLButtonElement>('#home')!, slider=document.querySelector<HTMLInputElement>('#position')!
const envelope=document.querySelector<HTMLButtonElement>('#envelope')!, back=document.querySelector<HTMLButtonElement>('#back-check')!
const controls=[...document.querySelectorAll<HTMLButtonElement>('[data-view]')], modes=[...document.querySelectorAll<HTMLButtonElement>('[data-case]')]
const list=document.querySelector<HTMLOListElement>('#phases')!, stepButtons:HTMLButtonElement[]=[]
const mobile=matchMedia('(max-width: 800px)'), reduced=matchMedia('(prefers-reduced-motion: reduce)')
let state:SceneState={condition:'clear',progress:0,near:false,envelope:true}
let scene:ReturnType<typeof import('./scene').mountScene>
let conflict=firstConflict(state.condition)
let animation=0
let reachedLimit=false

function scrollToView(event:MouseEvent){
  if(!mobile.matches||host.dataset.renderState!=='ready')return
  if(event.detail===0)title.focus({preventScroll:true})
  viewport.scrollIntoView({block:'start',behavior:reduced.matches?'instant':'smooth'})
}

for(const [i,phase] of phases.entries()){
  const item=document.createElement('li'),button=document.createElement('button')
  button.type='button';button.dataset.step=String(i)
  const values=['滤网与滤筒同轴',`轴向 ${metrics.withdrawal} mm`,`竖向 ${metrics.lift} mm`, '核对前方障碍']
  button.innerHTML=`<span class="step-n" aria-hidden="true">${String(i+1).padStart(2,'0')}</span><span><b>${phase.name}</b><small>${values[i]}</small></span><span class="phase-mark" aria-hidden="true"></span>`
  button.addEventListener('click',event=>{stop();setProgress(i);scrollToView(event)})
  item.append(button);list.append(item);stepButtons.push(button)
}

document.querySelector<HTMLElement>('#aisle')!.textContent=`${Math.round(aisleDepth*1000)} mm`
document.querySelector<HTMLElement>('#reach')!.textContent=`${metrics.reach} mm`

function phaseIndex(){return Math.min(3,Math.ceil(state.progress-.000001))}
function limit(){return conflict?Math.max(0,Math.floor((conflict.progress-.006)*1000)/1000):3}
function setProgress(progress:number){
  state.progress=Math.min(limit(),Math.max(0,progress))
  reachedLimit=Boolean(conflict&&progress>=limit()&&progress>0)
  scene?.setState(state);renderProgress()
}
function renderProgress(){
  const step=phaseIndex()
  slider.value=String(state.progress)
  slider.style.setProperty('--travel',`${state.progress/3*100}%`)
  slider.setAttribute('aria-valuetext',reachedLimit?`${phases[step].name}受限`:phases[step].name)
  for(const [index,button] of stepButtons.entries()){
    button.setAttribute('aria-pressed',String(index===step))
    button.toggleAttribute('data-limited',conflict?.step===index)
  }
  stageNote.textContent=reachedLimit?`已停在${cases[state.condition].name}前 · ${phases[step].name}受限`:phases[step].detail
  play.textContent=animation?'暂停预览':'预览抽出'
}
function render(){
  const ready=host.dataset.renderState==='ready',failed=host.dataset.renderState==='failed'
  host.setAttribute('aria-busy',String(!ready&&!failed))
  placeholder.hidden=ready&&host.dataset.frame!=='failed'
  placeholder.textContent=failed?'三维画面暂不可用，可继续查看行程和空间核对结果。':host.dataset.frame==='failed'?'柜体框架载入失败，仍可核对滤网与障碍。':'正在加载检修模型…'
  reset.disabled=!ready;envelope.disabled=!ready
  for(const button of controls){button.disabled=!ready;button.setAttribute('aria-pressed',String((button.dataset.view==='near')===state.near))}
  for(const button of modes)button.setAttribute('aria-pressed',String(button.dataset.case===state.condition))
  title.textContent=state.near?'二次侧滤网近景':'柜前检修总览'
  envelope.setAttribute('aria-pressed',String(state.envelope))
  document.documentElement.dataset.condition=state.condition
  result.textContent=conflict?`${phases[conflict.step].name}受限`:'样板行程可通过'
  resultNote.textContent=conflict?.obstacle==='overhead'?'滤网已离开筒口，抬升时包络碰到横管下缘。':conflict?.obstacle==='cart'?'滤网可以离筒并抬升，向柜前移出时包络碰到推车上的工具箱。':'设定的 1100 mm 检修带内容得下这组滤网的抽出包络。'
  renderProgress()
}
function stop(){if(animation)cancelAnimationFrame(animation);animation=0;renderProgress()}
function preview(){
  if(animation){stop();return}
  if(state.progress>=limit()-.006)setProgress(0)
  if(reduced.matches){setProgress(3);return}
  const start=state.progress, started=performance.now()
  function tick(now:number){
    const requested=start+(now-started)/930
    if(requested>=limit())animation=0
    else animation=requestAnimationFrame(tick)
    setProgress(requested)
  }
  animation=requestAnimationFrame(tick);renderProgress()
}
play.addEventListener('click',preview)
home.addEventListener('click',()=>{stop();setProgress(0)})
slider.addEventListener('input',()=>{const requested=slider.valueAsNumber;stop();setProgress(requested)})
reset.addEventListener('click',()=>scene?.reset())
envelope.addEventListener('click',()=>{state.envelope=!state.envelope;scene?.setState(state);render()})
for(const button of controls)button.addEventListener('click',()=>{state.near=button.dataset.view==='near';scene?.setState(state);render()})
for(const button of modes)button.addEventListener('click',event=>{
  stop();state.condition=button.dataset.case as Case;conflict=firstConflict(state.condition);setProgress(0);render();scrollToView(event)
})
back.addEventListener('click',()=>{
  const target=stepButtons[phaseIndex()]
  target.focus({preventScroll:true});target.scrollIntoView({block:'center',behavior:reduced.matches?'instant':'smooth'})
})
new MutationObserver(render).observe(host,{attributes:true,attributeFilter:['data-render-state','data-frame']})
render()
void import('./scene').then(({mountScene})=>{scene=mountScene(host,()=>inspect.focus());scene?.setState(state)})
  .catch(()=>{host.dataset.renderState='failed'})

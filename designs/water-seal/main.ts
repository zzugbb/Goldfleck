import { dropMM, elevation, gapMM, points, profile, runMM, states, type Condition, type Point, type State } from './data'

const host = document.querySelector<HTMLElement>('#scene')!
const viewport = document.querySelector<HTMLElement>('#viewport')!
const title = document.querySelector<HTMLElement>('#view-title')!
const inspect = document.querySelector<HTMLElement>('#inspect-title')!
const placeholder = document.querySelector<HTMLElement>('#scene-status')!
const note = document.querySelector<HTMLElement>('#selection')!
const reset = document.querySelector<HTMLButtonElement>('#reset')!
const overview = document.querySelector<HTMLButtonElement>('#overview')!
const section = document.querySelector<HTMLButtonElement>('#section')!
const mobile = matchMedia('(max-width: 800px)'), reduced = matchMedia('(prefers-reduced-motion: reduce)')
const list = document.querySelector<HTMLOListElement>('#checkpoints')!
const conditions = [...document.querySelectorAll<HTMLButtonElement>('[data-condition]')]
const finding = document.querySelector<HTMLElement>('#finding-title')!
const findingDetail = document.querySelector<HTMLElement>('#finding-detail')!
const chart = document.querySelector<HTMLCanvasElement>('#profile')!
const dims = document.querySelector<HTMLElement>('#grade-dims')!
let state: State = { point:'trap', condition:'grade', section:true, close:false }
let scene: ReturnType<typeof import('./scene').mountScene>
const rows = new Map<Point, HTMLButtonElement>()

function reveal(event: MouseEvent) {
  if (!mobile.matches || host.dataset.renderState !== 'ready') return
  if (event.detail === 0) title.focus({preventScroll:true})
  viewport.scrollIntoView({block:'start',behavior:reduced.matches?'instant':'smooth'})
}

for (const [id, {label,hint}] of Object.entries(points) as [Point, typeof points[Point]][]) {
  const item = document.createElement('li'), button = document.createElement('button')
  button.type = 'button'; button.dataset.point = id
  button.innerHTML = `<span class="route-index" aria-hidden="true">${String(rows.size+1).padStart(2,'0')}</span><span><b>${label}</b><small>${hint}</small></span><span class="locate" aria-hidden="true">↗</span>`
  button.addEventListener('click', event => { select({ ...state, point:id, close:true },true); reveal(event) })
  item.append(button); list.append(item); rows.set(id,button)
}

function drawProfile() {
  const context = chart.getContext('2d')
  if (!context) return
  const width = chart.clientWidth, height = chart.clientHeight, dpr = Math.min(devicePixelRatio,2)
  chart.width = Math.round(width*dpr); chart.height = Math.round(height*dpr)
  context.scale(dpr,dpr)
  const x = (t: number) => 10+(width-20)*t
  const y = (value: number) => 11 + (profile.startY-value)/.091*(height-25)
  for (const yy of [height*.25,height*.5,height*.75]) {
    context.strokeStyle = '#c7cbc2'; context.setLineDash([2,4]); context.lineWidth = 1
    context.beginPath(); context.moveTo(10,yy); context.lineTo(width-10,yy); context.stroke()
  }
  const other = state.condition === 'grade' ? 'sag' : 'grade'
  function route(condition: Condition, active: boolean) {
    if (!context) return
    context.strokeStyle = active ? (condition === 'grade' ? '#23646d' : '#9d4e2d') : '#82928d'
    context.setLineDash(active ? [] : [4,4]); context.lineWidth = active ? 2.8 : 1
    context.beginPath()
    for (let i=0;i<=80;i++) {
      const t = i/80, xx = x(t), yy = y(elevation(t,condition))
      if (i===0) context.moveTo(xx,yy)
      else context.lineTo(xx,yy)
    }
    context.stroke()
  }
  route(other,false); route(state.condition,true)
  context.fillStyle = '#34474a'
  for (const t of [0,1]) { context.beginPath(); context.arc(x(t),y(elevation(t,state.condition)),3.2,0,Math.PI*2); context.fill() }
}

function render() {
  const current = states[state.condition], point = points[state.point]
  const ready = host.dataset.renderState === 'ready', failed = host.dataset.renderState === 'failed'
  host.setAttribute('aria-busy',String(!ready&&!failed))
  placeholder.hidden = ready
  placeholder.textContent = failed ? '三维画面暂不可用，可继续查看排水路径与剖线。' : '正在加载排水剖面…'
  reset.disabled = !ready
  title.textContent = state.close ? `${point.label}近景` : '排水总览'
  note.textContent = state.point === 'run' && state.condition === 'sag' ? '中段低点 · 两侧接头保持原标高' : point.detail
  overview.setAttribute('aria-pressed',String(!state.close))
  section.setAttribute('aria-pressed',String(state.section))
  for (const [id,button] of rows) button.setAttribute('aria-pressed',String(id===state.point))
  for (const button of conditions) button.setAttribute('aria-pressed',String(button.dataset.condition===state.condition))
  document.documentElement.dataset.condition = state.condition
  finding.textContent = current.finding; findingDetail.textContent = current.detail
  dims.textContent = `${runMM} mm 水平距 · 两端落差 ${dropMM.toFixed(1)} mm`
  chart.setAttribute('aria-label',`外接排水管纵向剖线。当前${current.label}，两端落差 ${dropMM.toFixed(1)} 毫米。虚线为另一种状态。`)
  drawProfile()
}

function select(next: State, resetCamera = false) { state = next; scene?.setState(next,resetCamera); render() }
section.addEventListener('click',()=>select({...state,section:!state.section}))
overview.addEventListener('click',()=>select({...state,close:false},true))
reset.addEventListener('click',()=>scene?.reset())
for (const button of conditions) button.addEventListener('click',event=>{
  select({...state, condition:button.dataset.condition as Condition, point:'run', close:false},true)
  reveal(event)
})
document.querySelector<HTMLButtonElement>('#back-list')!.addEventListener('click',()=>{
  const active = rows.get(state.point) ?? inspect
  active.focus({preventScroll:true}); active.scrollIntoView({block:'center',behavior:reduced.matches?'instant':'smooth'})
})
const drainHint = rows.get('drain')!.querySelector('small')!
drainHint.textContent = `${gapMM} mm 样板空气间隙`
new MutationObserver(render).observe(host,{attributes:true,attributeFilter:['data-render-state']})
new ResizeObserver(drawProfile).observe(chart)
render()
void import('./scene').then(({mountScene})=>{
  scene = mountScene(host,(point,close)=>select({...state,point,close},close),()=>inspect.focus())
  scene?.setState(state,true)
}).catch(()=>{host.dataset.renderState='failed'})

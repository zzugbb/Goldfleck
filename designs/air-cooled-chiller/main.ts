import type { View, createScene } from './scene.ts'

const stage=document.querySelector<HTMLElement>('#stage')!
const host=document.querySelector<HTMLElement>('#model')!
const name=document.querySelector<HTMLElement>('#view-name')!
const notice=document.querySelector<HTMLElement>('#notice')!
const note=document.querySelector<HTMLElement>('#view-note')!
const views=[...document.querySelectorAll<HTMLButtonElement>('[data-view]')]
const portLabels = {
  outlet: document.querySelector<HTMLElement>('#outlet-label')!,
  inlet: document.querySelector<HTMLElement>('#inlet-label')!,
}
const zoomOut=document.querySelector<HTMLButtonElement>('#zoom-out')!
const zoomIn=document.querySelector<HTMLButtonElement>('#zoom-in')!
const reset=document.querySelector<HTMLButtonElement>('#reset')!
const buttons=[zoomOut,zoomIn,reset,...views]
const hints: Record<View, string> = {
  overview: '机组从两条长边进风，向上排风。接管端朝 +X，控制柜端朝 −X。',
  ports: '面对水室，左口出水接供水，右口进水接回水。两口均为 DN150 沟槽连接，水室上方放气、下方排水。',
  fan: '近景查看护网、叶轮和导流圈。切回整机可核对两排共 12 台风机。',
  coil: '两侧空气穿过 V 形布置的微通道冷凝器，再由顶部风机排出。可放大查看扁管排和边框。',
  compressor: '近景可沿螺杆压缩机的排气管找到油分离器。分离后的气体进入冷凝器，底部油管接回压缩机。',
  control: '控制柜位于接管端的对侧。柜门有独立铰链和锁扣，上方是控制器面板。',
}
const download=document.querySelector<HTMLAnchorElement>('#download')!
download.href=new URL('./trane-rtaf-245.glb',import.meta.url).href
let active:View='overview'
let scene:Awaited<ReturnType<typeof createScene>>|undefined

function setStatus(status:'ready'|'unavailable'){
  stage.dataset.state=status
  if (status !== 'ready') {
    Object.values(portLabels).forEach(label => { label.hidden = true })
  }
  notice.hidden=status==='ready'
  notice.textContent=status==='unavailable'?'三维预览暂不可用。可下载 GLB 查看模型。':''
  buttons.forEach(button=>button.disabled=status!=='ready')
}

function show(view:View){
  active=view
  stage.dataset.focus=view
  name.textContent=views.find(button=>button.dataset.view===view)?.firstChild?.textContent?.trim()??''
  note.textContent=hints[view]
  views.forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.view===view)))
  scene?.frame(view)
}

views.forEach(button=>button.addEventListener('click',()=>{
  show(button.dataset.view as View)
  if(window.matchMedia('(max-width:800px)').matches){
    stage.scrollIntoView({block:'start'})
    name.focus({preventScroll:true})
  }
}))
zoomOut.addEventListener('click',()=>scene?.zoom(1/1.24))
zoomIn.addEventListener('click',()=>scene?.zoom(1.24))
reset.addEventListener('click',()=>show(active))

void import('./scene.ts').then(async ({createScene})=>{
  scene=await createScene(host,portLabels,setStatus)
  show(active)
}).catch(()=>setStatus('unavailable'))

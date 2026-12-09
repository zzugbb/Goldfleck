import type { View, createScene } from './scene.ts'

const stage=document.querySelector<HTMLElement>('#stage')!
const host=document.querySelector<HTMLElement>('#model')!
const name=document.querySelector<HTMLElement>('#view-name')!
const notice=document.querySelector<HTMLElement>('#notice')!
const note=document.querySelector<HTMLElement>('#view-note')!
const views=[...document.querySelectorAll<HTMLButtonElement>('[data-view]')]
const zoomOut=document.querySelector<HTMLButtonElement>('#zoom-out')!
const zoomIn=document.querySelector<HTMLButtonElement>('#zoom-in')!
const reset=document.querySelector<HTMLButtonElement>('#reset')!
const buttons=[zoomOut,zoomIn,reset,...views]
const hints={
  overview:'拖动查看各面。园区布置时请确认检修门和通风侧的朝向。',
  door:'端面双扇门沿外侧铰接。靠门缝可见操作把手和挂锁座。',
  vent:'百叶叶片向外下倾。正视能辨认两组格栅，斜看可见后方留出的空间。',
  roof:'低坡折板屋盖向两侧排水。折边超出箱身，与钢板墙面留出滴水边。',
  base:'涂装钢板在下缘折入底框，混凝土底座单独保留，可随地面布置使用。',
}
const download=document.querySelector<HTMLAnchorElement>('#download')!
download.href=new URL('./terra-6c.glb',import.meta.url).href
let active:View='overview'
let scene:Awaited<ReturnType<typeof createScene>>|undefined

function setStatus(status:'ready'|'unavailable'){
  stage.dataset.state=status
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
  scene=await createScene(host,setStatus)
  show('overview')
}).catch(()=>setStatus('unavailable'))

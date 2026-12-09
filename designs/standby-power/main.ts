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
const hints: Record<View, string> = {
  overview: '控制侧朝 +Z。布置时先对齐检修面、进风侧和向上的排热方向。',
  service: '门扇在外侧铰接。扳动中间的把手可带动锁杆，锁杆两端落入门框锁座。',
  end: '电气端位于箱体 +X。每扇门外侧有四组铰链，内侧锁杆与上下锁座相接。',
  intake: '百叶向外下倾，叶片之间保持进风空隙，叶片后的深色区域是进风腔。',
  cooling: '六组风机从箱顶向上排出散热空气，防护网以下可见扇叶和导风圈。',
  exhaust: '烟筒从顶板格栅中的方形安装板穿出。两个防雨盖各有铰轴和配重，图中为停机闭合状态。',
}
const download=document.querySelector<HTMLAnchorElement>('#download')!
download.href=new URL('./centum-force.glb',import.meta.url).href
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
  show(active)
}).catch(()=>setStatus('unavailable'))

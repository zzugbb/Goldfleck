import { inspectSwing } from './clearance.ts'
import type { Layout } from './clearance.ts'
import type { View, createScene } from './scene.ts'

const stage = document.querySelector<HTMLElement>('#stage')!
const el = <T extends HTMLElement = HTMLElement>(id: string) => document.querySelector<T>(id)!
const angle = el<HTMLInputElement>('#angle')
const name = el('#view-name')
const notice = el('#notice')
const views = [...document.querySelectorAll<HTMLButtonElement>('button[data-view]')]
const layouts = [...document.querySelectorAll<HTMLButtonElement>('[data-layout]')]
const presets = [...document.querySelectorAll<HTMLButtonElement>('[data-angle]')]
const zoomOut = el<HTMLButtonElement>('#zoom-out')
const zoomIn = el<HTMLButtonElement>('#zoom-in')
const reset = el<HTMLButtonElement>('#reset')
const controls = [angle, ...views, ...layouts, ...presets, zoomOut, zoomIn, reset]
const result = el('#check-result')
const summary = el('#summary')
const impact = el('#impact')
const value = el('#angle-value')
const net = el('#clearance')
const assets = {
  straight: new URL('./nylofor-straight.glb',import.meta.url).href,
  corner: new URL('./nylofor-corner.glb',import.meta.url).href,
  gate: new URL('./robusta-gate.glb',import.meta.url).href,
}
for (const link of document.querySelectorAll<HTMLAnchorElement>('[data-asset]')) {
  link.href = assets[link.dataset.asset as keyof typeof assets]
}
const hints: Record<View, string> = {
  overview: '拖动模型旋转，切到俯视核对开门占地。',
  plan: '虚线是目标门扇位置，尺寸线表示停驻后的直行净宽。',
  hinge: '门扇以 42° 展示铰链，固定托架、竖销和可调螺杆各自可见。',
  latch: '门扇在闭合位置展示锁舌、把手和柱上的独立扣板。',
  corner: '一根立柱沿转角平分线布置，两侧钢扣分别固定网片。',
  foot: '钢底板焊接在立柱下方，四角的锚栓和垫片压住底板。',
}

let scene: Awaited<ReturnType<typeof createScene>> | undefined
let view: View = 'overview'
let layout: Layout = 'near'

function refresh() {
  if (!scene) return
  const {goal,contact,aisle,stoppedAt,clearance} = inspectSwing(scene.footprint,layout,angle.valueAsNumber)
  scene.setCheck(layout, {goal,contact,aisle,stoppedAt,clearance})
  value.textContent = `${goal}°`
  angle.setAttribute('aria-valuetext',`${goal} 度`)
  net.textContent = String(Math.floor(clearance*1000+1e-8))
  presets.forEach(button => button.setAttribute('aria-pressed',String(goal===Number(button.dataset.angle))))
  result.dataset.status = contact === null && aisle === null ? 'clear' : 'blocked'
  if (contact !== null) {
    summary.textContent = `约 ${Math.round(contact)}° 碰到工具箱`
    impact.textContent = aisle === null ? '门扇停在接触前，目标扫掠未侵入通道。'
      : '门扇停在接触前，目标扫掠还会侵入通道。'
  } else if (aisle !== null) {
    summary.textContent = '目标扫掠侵入通道'
    impact.textContent = `约 ${Math.round(aisle)}° 进入通道边界，门扇未碰到工具箱。`
  } else {
    summary.textContent = goal === 0 ? '门扇关闭' : `可开到 ${goal}°`
    impact.textContent = goal === 0 ? '调大开角可检查门前占地。' : '目标扫掠避开工具箱与保留通道。'
  }
}

function setView(next: View) {
  view = next
  stage.dataset.view = next
  name.textContent = views.find(button => button.dataset.view===view)?.firstChild?.textContent?.trim() ?? ''
  el('#view-note').textContent = hints[view]
  el('#legend').hidden = view !== 'overview' && view !== 'plan'
  views.forEach(button => button.setAttribute('aria-pressed',String(button.dataset.view===view)))
  scene?.setView(view)
}

function setStatus(status: 'ready' | 'unavailable') {
  stage.dataset.state = status
  controls.forEach(control => {control.disabled = status!=='ready'})
  notice.hidden = status==='ready'
  if(status==='ready') {
    refresh()
  } else {
    notice.textContent = '三维预览暂不可用。可以从下方下载独立 GLB。'
    result.dataset.status = 'pending'
    summary.textContent = '三维预览不可用'
    impact.textContent = ''
  }
}

function changeAngle() {
  if (view==='latch' || view==='hinge') setView('plan')
  refresh()
}

angle.addEventListener('input',changeAngle)
for(const button of presets) {
  button.addEventListener('click',()=>{
    angle.value = button.dataset.angle!
    changeAngle()
  })
}
for(const button of layouts) {
  button.addEventListener('click',()=>{
    layout = button.dataset.layout as Layout
    layouts.forEach(choice => choice.setAttribute('aria-pressed',String(choice===button)))
    if (view!=='overview' && view!=='plan') setView('plan')
    refresh()
  })
}
for(const button of views) {
  button.addEventListener('click',()=>{
    setView(button.dataset.view as View)
    if(window.matchMedia('(max-width:800px)').matches) {
      stage.scrollIntoView({block:'start'})
      name.focus({preventScroll:true})
    }
  })
}
zoomOut.addEventListener('click',()=>scene?.zoom(1/1.23))
zoomIn.addEventListener('click',()=>scene?.zoom(1.23))
reset.addEventListener('click',()=>scene?.setView(view))

void import('./scene.ts').then(async module=>{
  scene = await module.createScene(el('#model'),setStatus,assets)
  setView(view)
  setStatus('ready')
}).catch(error=>{
  console.error(error)
  setStatus('unavailable')
})

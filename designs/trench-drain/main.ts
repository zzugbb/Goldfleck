import { createScene } from './scene.ts'
import type { ModelState, View } from './scene.ts'
import { comparisonPosition, opening, radius, rollerAt, travel } from './rolling.ts'
import type { Direction, Pattern } from './rolling.ts'
import d from './dimensions.json' with { type: 'json' }

const el = <T extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<T>(selector)!
const stage = el('#stage')
const buttons = [...document.querySelectorAll<HTMLButtonElement>('button[disabled]')]
const position = el<HTMLInputElement>('#position')
const assets = {
  transverse: new URL('./drain-transverse.glb',import.meta.url).href,
  longitudinal: new URL('./drain-longitudinal.glb',import.meta.url).href,
}
for (const link of document.querySelectorAll<HTMLAnchorElement>('[data-asset]')) {
  link.href = assets[link.dataset.asset as Pattern]
}

const labels: Record<View,[string,string]> = {
  installed: ['安装总览','拖动观察铺面、护边与沟盖的接合。'],
  grate: ['沟盖与锁扣','近侧两处凹口内是弹簧锁扣，远侧缺口卡入护边凸耳。'],
  body: ['沟体剖视','移开沟盖和两侧铺面后可查看槽壁、圆弧沟底和外壁锚固键。'],
  outlet: ['端排出水口','4 英寸短管插进端盖承口，内孔下沿与沟底齐平。'],
  wheel: ['小轮过沟','拖动滚轮位置，琥珀色承载轮沿标记的中心线行进。'],
}
let state: ModelState = { view:'installed',pattern:'transverse',direction:'across',step:0,position:50 }
let scene: Awaited<ReturnType<typeof createScene>> | undefined
const mm = (meters: number) => Math.round(meters*1000)
const millimeters = (meters: number) => +(meters*1000).toFixed(1)

function update() {
  const { view, pattern, direction, step } = state
  stage.dataset.view = view
  stage.dataset.pattern = pattern
  el('#view-name').textContent = labels[view][0]
  el('#caption').textContent = labels[view][1]
  el('#model-code').textContent = `S200K · ${d.patterns[pattern].part}`
  for (const button of buttons) {
    const { view: viewKey, pattern: patternKey, direction: directionKey, step: stepKey } = button.dataset
    if (viewKey) button.setAttribute('aria-pressed',String(viewKey===view))
    if (patternKey) button.setAttribute('aria-pressed',String(patternKey===pattern))
    if (directionKey) button.setAttribute('aria-pressed',String(directionKey===direction))
    if (stepKey) button.setAttribute('aria-pressed',String(Number(stepKey)===mm(step)))
  }
  position.value = String(state.position)
  el('#range-row').hidden = view !== 'wheel'
  el('#roller-reading').hidden = view !== 'wheel'
  const point = rollerAt(pattern,direction,step,state.position)
  const datum = radius+(direction === 'across' ? step : 0)
  el('#roller-drop').textContent = `${(Math.max(0,datum-point.y)*1000).toFixed(1)} mm`
  const progress = `${mm(point.s-travel[direction][0])} mm`
  el('#position-offset').textContent = progress
  position.setAttribute('aria-valuetext',`距起点 ${progress}`)
  const { length,width,seat,sink } = opening(pattern,direction)
  el('#slot').textContent = `${mm(length)} × ${mm(width)} mm`
  el('#seat').textContent = seat > 0 ? `各 ${millimeters(seat)} mm` : '两侧无承托'
  el('#sink').textContent = `${(sink*1000).toFixed(1)} mm`
  const label = seat > 0 ? '轮面跨住槽口，两侧仍有金属承托。' : '轮宽落在槽口内，由前后两缘承托。'
  const terrain = step === 0 ? '' : direction === 'across' ? ' 进出沟盖另有 6 mm 铺面高差。' : ' 沿沟路线位于沟盖内。'
  const note = el('#result')
  if (note.textContent !== label+terrain) note.textContent = label+terrain
  scene?.renderState(state)
}

function reveal() {
  if (matchMedia('(max-width: 850px)').matches && stage.getBoundingClientRect().bottom < 140) {
    stage.scrollIntoView({ block:'nearest' })
  }
}

for (const button of buttons) {
  button.addEventListener('click',() => {
    const { view,pattern,direction,step } = button.dataset
    if (view) {
      state = { ...state,view:view as View }
      if (view === 'wheel') state.position = comparisonPosition(state.pattern,state.direction)
    } else if (pattern) {
      state = { ...state,pattern:pattern as Pattern }
      if (state.view === 'wheel') state.position = comparisonPosition(state.pattern,state.direction)
    } else if (direction) {
      state = { ...state,view:'wheel',direction:direction as Direction }
      state.position = comparisonPosition(state.pattern,state.direction)
    } else if (step) {
      state = { ...state,view:'wheel',step:Number(step)/1000 }
      state.position = comparisonPosition(state.pattern,state.direction)
    }
    update()
    if (view || pattern || direction || step) reveal()
  })
}
el('#zoom-in').addEventListener('click',() => scene?.zoom(1.23))
el('#zoom-out').addEventListener('click',() => scene?.zoom(1/1.23))
el('#reset').addEventListener('click',() => scene?.reset())
position.addEventListener('input',() => {
  state = { ...state,position:Number(position.value) }
  update()
})
update()
createScene(el('#model'),assets,state).then(viewer => {
  scene = viewer
  stage.dataset.state = 'ready'
  el('#notice').hidden = true
  for (const button of buttons) button.disabled = false
  position.disabled = false
}).catch(error => {
  console.warn('截水沟模型加载失败',error)
  stage.dataset.state = 'unavailable'
  el('#notice').textContent = '三维预览暂不可用，仍可下载模型。'
})

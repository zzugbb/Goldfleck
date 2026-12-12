import layout from './layout.json' with { type: 'json' }
import { mount, type View } from './scene'

const host = document.querySelector<HTMLElement>('#scene')!
const stage = document.querySelector<HTMLElement>('#stage')!
const visual = document.querySelector<HTMLElement>('#visual')!
const notice = document.querySelector<HTMLElement>('#status')!
const label = document.querySelector<HTMLElement>('#view-label')!
const levelNote = document.querySelector<HTMLElement>('#level-note')!
const readout = document.querySelector<HTMLElement>('#feature-readout')!
const featureSize = document.querySelector<HTMLElement>('#feature-size')!
const featureNote = document.querySelector<HTMLElement>('#feature-note')!
const zoomIn = document.querySelector<HTMLButtonElement>('#zoom-in')!
const zoomOut = document.querySelector<HTMLButtonElement>('#zoom-out')!
const back = document.querySelector<HTMLButtonElement>('#back-inspection')!
const buttons = [...document.querySelectorAll<HTMLButtonElement>('button[data-view]')]
const compact = matchMedia('(max-width: 760px)')

const titles: Record<View,string> = {
  whole: '整栋 · 园区落位',
  upper: '二层 · 隐藏屋面',
  ground: '首层 · 隐藏二层与屋面',
  walk: '人行入口 · 南立面',
  service: '设备入口 · 东立面',
  roof: '屋面 · 北侧汇水',
}
const metres = (value: number) => value.toFixed(2)
const storeyText = {
  whole: `外墙主体 ${metres(layout.size[0])} × ${metres(layout.size[2])} m，女儿墙压顶高 ${metres(layout.size[1])} m。`,
  upper: `二层完成面 +${metres(layout.levels[1])} m，可查看楼梯井和上层轮廓。`,
  ground: `首层完成面 +${metres(layout.levels[0])} m，可查看门厅和设备接收带。`,
}
let view: View = 'whole'
let origin: HTMLButtonElement | undefined
let viewer: Awaited<ReturnType<typeof mount>> | undefined

function paint() {
  stage.dataset.view = view
  label.textContent = titles[view]
  for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.view===view))
  const level = view === 'ground' || view === 'upper' ? view : 'whole'
  levelNote.textContent = storeyText[level]
  const entry = view === 'walk' || view === 'service' ? layout.entries[view] : undefined
  readout.hidden = !entry && view !== 'roof'
  if (entry) {
    featureSize.textContent = `门洞 ${entry.opening.map(metres).join(' × ')} m`
    featureNote.textContent = entry.note
  } else if (view === 'roof') {
    featureSize.textContent = '两处后侧汇水口'
    featureNote.textContent = '卷材搭接沿坡向展开，汇水口接北立面的矩形落水管。'
  }
  back.hidden = !viewer || !compact.matches || !origin
}

function select(next: View, triggered?: HTMLButtonElement) {
  view = next
  origin = triggered ?? buttons.find(button => button.dataset.view === next)
  back.textContent = triggered ? '返回当前条目 ↓' : '查看入口条目 ↓'
  paint()
  viewer?.show(view)
  if (!triggered || !viewer || !compact.matches) return
  if (visual.getBoundingClientRect().top < 0 || label.getBoundingClientRect().bottom > innerHeight) {
    visual.scrollIntoView({ block: 'start' })
  }
  label.focus({ preventScroll: true })
}

for (const button of buttons) button.addEventListener('click', () => select(button.dataset.view as View,button))
zoomIn.addEventListener('click', () => viewer?.zoom(1.22))
zoomOut.addEventListener('click', () => viewer?.zoom(1/1.22))
back.addEventListener('click', () => {
  origin?.focus({ preventScroll: true })
  origin?.scrollIntoView({ block: 'center' })
})
compact.addEventListener('change',paint)
paint()

mount(host, next => select(next)).then(scene => {
  viewer = scene
  stage.dataset.state = 'ready'
  host.removeAttribute('aria-busy')
  notice.hidden=true
  zoomIn.disabled=zoomOut.disabled=false
  viewer.show(view)
  paint()
}).catch(error => {
  if (import.meta.env.DEV) console.warn(error)
  stage.dataset.state='unavailable'
  host.removeAttribute('aria-busy')
  notice.textContent='三维模型暂时无法打开，可以查看楼层、入口说明与下载。'
})

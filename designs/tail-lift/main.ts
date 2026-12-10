import { createScene } from './scene.ts'
import type { Limit, Metrics, Pose, View } from './scene.ts'

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.querySelector<T>(`#${id}`)!
const stage = el('stage')
const note = el('caption')
const overviewTitle = el('view-name')
const chip = el('measure-label')
const notice = el('notice')
const result = el('clearance-result')
const poses = [...document.querySelectorAll<HTMLButtonElement>('button[data-pose]')]
const views = [...document.querySelectorAll<HTMLButtonElement>('button[data-view]')]
const limits = [...document.querySelectorAll<HTMLButtonElement>('button[data-limit]')]
const zoomIn = el<HTMLButtonElement>('zoom-in')
const zoomOut = el<HTMLButtonElement>('zoom-out')
const reset = el<HTMLButtonElement>('reset')
const files = {
  van: new URL('./van-with-tail-lift.glb', import.meta.url).href,
  lift: new URL('./tail-lift.glb', import.meta.url).href,
}
for (const link of document.querySelectorAll<HTMLAnchorElement>('[data-asset]')) {
  link.href = files[link.dataset.asset as keyof typeof files]
}
const compact = matchMedia('(max-width: 840px)')
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
const descriptions: Record<View, string> = {
  overview: '拖动查看尾门、平台与车身的位置。地面虚线是车后作业边界。',
  front: '欧宝 Vivaro A 左舵驾驶室。拖动查看前挡、雨刷和灯组。',
  platform: '铝合金挤压板带防滑加工，贴地一侧收成薄楔形。',
  hydraulics: '查看安装横梁、左右举升油缸和控制平台倾角的中间油缸。',
  bridge: '搭接板铰接在车厢门槛，外缘落在升到接驳高度的平台上。',
  plan: '量线从尾板最外缘到车后边界。红色标示越出可用范围的部分。',
}
const names: Record<View, string> = {
  overview: '整车',
  front: '车头与驾驶室',
  platform: '防滑平台',
  hydraulics: '举升臂与油缸',
  bridge: '车厢搭接板',
  plan: '车后俯视',
}
let view: View = 'overview'
let pose: Pose = 'ground'
let scene: Awaited<ReturnType<typeof createScene>> | undefined

function mark(buttons: HTMLButtonElement[], active: HTMLButtonElement | undefined) {
  for (const button of buttons) button.setAttribute('aria-pressed', String(button === active))
}

function reveal() {
  if (compact.matches && stage.getBoundingClientRect().bottom < 175) {
    stage.scrollIntoView({ block: 'nearest' })
  }
}

function setView(next: View) {
  view = next
  stage.dataset.view = next
  overviewTitle.textContent = names[next]
  note.textContent = descriptions[next]
  chip.hidden = next !== 'plan'
  mark(views, views.find(button => button.dataset.view === next))
  scene?.setView(next)
}

function setPose(next: Pose, animate = true) {
  pose = next
  mark(poses, poses.find(button => button.dataset.pose === next))
  el('height-name').textContent = next === 'dock' ? '平台与车厢高差' : '板尖离地'
  scene?.setPose(next, animate && !reducedMotion.matches)
}

function showMetrics(values: Metrics) {
  const reserve = Math.floor(values.reserve * 1000 + 1e-6)
  const blocked = reserve < 0
  const height = pose === 'dock' ? values.joint : values.toe
  const roundedHeight = Math.round(height * 1000)
  el('reach').textContent = `${Math.ceil(values.reach * 1000 - 1e-6)} mm`
  el('height').textContent = `${roundedHeight < 0 ? '−' : ''}${Math.abs(roundedHeight)} mm`
  el('reserve-label').textContent = blocked ? '超出边界' : '剩余长度'
  el('reserve').textContent = `${Math.abs(reserve)} mm`
  result.dataset.status = chip.dataset.status = blocked ? 'blocked' : 'clear'
  chip.textContent = `${blocked ? '超出' : '余量'} ${Math.abs(reserve)} mm`
  const minimum = Math.floor(values.minimumReserve * 1000 + 1e-6)
  const summary = minimum < 0
    ? `完整卸货动作最多越界 ${-minimum} mm。`
    : `完整卸货动作最少余量 ${minimum} mm。`
  const resultNote = el('result-note')
  if (resultNote.textContent !== summary) resultNote.textContent = summary
}

for (const button of poses) {
  button.addEventListener('click', () => {
    const next = button.dataset.pose as Pose
    if (view === 'bridge' && next === 'stowed') setView('overview')
    if (view === 'hydraulics' && next === 'stowed') setView('overview')
    setPose(next)
    reveal()
  })
}
for (const button of views) {
  button.addEventListener('click', () => {
    const next = button.dataset.view as View
    setView(next)
    if (next === 'bridge') setPose('dock', false)
    if (next === 'hydraulics' || (next === 'platform' && pose === 'stowed')) setPose('ground', false)
    reveal()
  })
}
for (const button of limits) {
  button.addEventListener('click', () => {
    mark(limits, button)
    if (view !== 'plan') setView('plan')
    scene?.setLimit(button.dataset.limit as Limit)
    reveal()
  })
}
zoomIn.addEventListener('click', () => scene?.zoom(1.24))
zoomOut.addEventListener('click', () => scene?.zoom(1 / 1.24))
reset.addEventListener('click', () => setView(view))

createScene(el('model'), chip, files.van, showMetrics).then(next => {
  scene = next
  stage.dataset.state = 'ready'
  notice.hidden = true
  for (const button of [...poses, ...views, ...limits, zoomIn, zoomOut, reset]) button.disabled = false
}).catch(error => {
  console.warn('尾板三维预览加载失败', error)
  stage.dataset.state = 'unavailable'
  notice.textContent = '三维预览暂不可用，仍可下载模型。'
})

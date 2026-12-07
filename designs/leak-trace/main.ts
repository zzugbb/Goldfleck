import cduUrl from '../cdu-loop/cdu.glb?url'

export type View = 'overview' | 'zone' | 'module' | 'clip' | 'end'
type CameraAction = 'out' | 'in' | 'reset'

const views: Record<View, { title: string; note: string }> = {
  overview: {
    title: '设备全景',
    note: 'LT460 按检测区报警。收到这条告警后，到 CDU 下方沿感应线排查，具体沾液位置需现场确认。',
  },
  zone: {
    title: '地板下 · 告警区',
    note: '橙色标出感应线围绕的检测区，虚线是 CDU 机位投影。LT460 按区报警，具体沾液位置需现场确认。',
  },
  module: {
    title: '近景 · 检测模块',
    note: '黄黑感应线旋接在 LT460 侧面的四针接口上。同侧另一个穿线口用于供电与告警继电器接线。',
  },
  clip: {
    title: '近景 · 感应线与固定夹',
    note: '两只固定夹交错压住 LT500Y 感应线，让线贴紧底层地面。',
  },
  end: {
    title: '近景 · 终端接头',
    note: '灰色 LT500-ET 端帽旋接在感应线末端。沿黄黑线往回，可追到这一检测区的 LT460。',
  },
}

const host = document.querySelector<HTMLElement>('#scene')!
const status = document.querySelector<HTMLElement>('#scene-status')!
const pin = document.querySelector<HTMLElement>('#pin')!
const alarm = document.querySelector<HTMLButtonElement>('#alarm')!
const floor = document.querySelector<HTMLButtonElement>('#floor-toggle')!
const note = document.querySelector<HTMLElement>('#view-note')!
const heading = document.querySelector<HTMLElement>('#view-title')!
const legend = document.querySelector<HTMLElement>('#legend')!
const zoneLegend = document.querySelector<HTMLElement>('#zone-legend')!
const footprintLegend = document.querySelector<HTMLElement>('#footprint-legend')!
const viewButtons = [...document.querySelectorAll<HTMLButtonElement>('button[data-view]')]
const cameraButtons = [...document.querySelectorAll<HTMLButtonElement>('button[data-camera]')]

let view: View = 'overview'
let scene: Awaited<ReturnType<typeof import('./scene').createScene>> | undefined

function select(next: View) {
  view = next
  host.dataset.view = next
  heading.textContent = views[next].title
  note.textContent = views[next].note
  legend.hidden = next === 'overview'
  zoneLegend.hidden = next !== 'zone'
  footprintLegend.hidden = next !== 'zone' || host.dataset.cdu !== 'ready'
  floor.setAttribute('aria-pressed', String(next !== 'overview'))
  floor.textContent = next === 'overview' ? '查看地板下' : '合上地板'
  alarm.setAttribute('aria-pressed', String(next === 'zone'))
  for (const button of viewButtons) button.setAttribute('aria-pressed', String(button.dataset.view === next))
  scene?.show(next)
}

function revealStage() {
  if (!matchMedia('(max-width: 680px)').matches) return
  const bounds = host.getBoundingClientRect()
  if (bounds.top < 0 || bounds.bottom > window.innerHeight - 44) {
    heading.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })
  }
}

function updateModel(state: 'loading' | 'ready' | 'error') {
  host.dataset.cdu = state
  footprintLegend.hidden = view !== 'zone' || state !== 'ready'
  host.setAttribute('aria-busy', String(state === 'loading'))
  status.hidden = state === 'ready'
  status.textContent = state === 'error' ? 'CDU 模型未加载，仍可查看检测回路。' : '正在加载 CDU 模型…'
}

for (const button of cameraButtons) {
  button.disabled = true
  button.addEventListener('click', () => scene?.cameraAction(button.dataset.camera as CameraAction))
}
for (const button of viewButtons) {
  button.addEventListener('click', () => {
    select(button.dataset.view as View)
    revealStage()
  })
}
alarm.addEventListener('click', () => {
  select('zone')
  revealStage()
})
floor.addEventListener('click', () => select(view === 'overview' ? 'zone' : 'overview'))

select(view)
void import('./scene').then(({ createScene }) => {
  scene = createScene(host, pin, cduUrl, updateModel)
  for (const button of cameraButtons) button.disabled = false
  scene.show(view, false)
}).catch(() => {
  status.textContent = '三维场景无法加载。可在右侧查看检测回路说明。'
  host.setAttribute('aria-busy', 'false')
  host.dataset.cdu = 'error'
})

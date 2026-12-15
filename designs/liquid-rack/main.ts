import { modelProgress, offerRetry } from '../../src/model-loading'
import type { RackComponent, RackView, createRackViewer } from './viewer'

const asset = new URL('./rack.glb', import.meta.url).href
const viewport = document.querySelector<HTMLElement>('#viewport')!
const status = document.querySelector<HTMLElement>('#model-status')!
const note = document.querySelector<HTMLElement>('#view-note')!
const bezelOption = document.querySelector<HTMLElement>('#bezel-option')!
const bezel = document.querySelector<HTMLInputElement>('#rear-bezel')!
const detailButton = document.querySelector<HTMLButtonElement>('#component-detail')!
const componentButtons = document.querySelectorAll<HTMLButtonElement>('button[data-component]')
const scenes = {
  front: '从柜顶到柜底依次为 A–F。选择一行可定位对应的机位。',
  rear: '横向格栅是后护罩，侧边的理线架用于收纳电源线。隐藏后罩可查看内部部件。',
  cooling: '按原模型的连接点标出柜顶供液和回液。可切换后罩查看接口与护罩的相对位置。',
} satisfies Record<RackView, string>
const components = {
  management: {
    overview: 'A 管理交换机位于柜顶 U44–45，共 2 台。',
    detail: 'A 管理交换机近景显示柜顶的两台带外管理交换机。',
  },
  'power-upper': {
    overview: 'B 为上部 4 台电源层架，位于管理交换机与上部计算托盘之间。',
    detail: 'B 上部电源层架近景显示 U39–42 的 4 台设备。',
  },
  'compute-upper': {
    overview: 'C 为上部 10 台计算托盘，位于 NVLink 互联托盘上方。',
    detail: 'C 上部计算托盘近景显示 U28–37 的 10 台设备。',
  },
  nvlink: {
    overview: 'D 为中段 9 台 NVLink 互联托盘，上下均为计算托盘。',
    detail: 'D NVLink 互联托盘近景显示 U19–27 的 9 台设备。',
  },
  'compute-lower': {
    overview: 'E 为下部 8 台计算托盘，位于 NVLink 互联托盘下方。',
    detail: 'E 下部计算托盘近景显示 U11–18 的 8 台设备。',
  },
  'power-lower': {
    overview: 'F 为下部 4 台电源层架，位于下部计算托盘下方。',
    detail: 'F 下部电源层架近景显示 U6–9 的 4 台设备。',
  },
} satisfies Record<RackComponent, { overview: string; detail: string }>
const views = Object.keys(scenes) as RackView[]
const viewButtons = views.map(view => document.querySelector<HTMLButtonElement>('#' + view + '-view')!)
const cameraButtons = [
  ['rotate-left', (viewer: Viewer) => viewer.rotate(-1)],
  ['rotate-right', (viewer: Viewer) => viewer.rotate(1)],
  ['zoom-out', (viewer: Viewer) => viewer.zoom(-1)],
  ['zoom-in', (viewer: Viewer) => viewer.zoom(1)],
  ['reset-camera', (viewer: Viewer) => viewer.reset()],
] as const
type Viewer = Awaited<ReturnType<typeof createRackViewer>>
document.querySelector<HTMLAnchorElement>('#model-download')!.href = asset

async function start() {
  viewport.setAttribute('aria-busy', 'true')
  viewport.dataset.state = 'loading'
  status.textContent = '正在加载 NVIDIA 机柜模型…'
  try {
    const { createRackViewer } = await import('./viewer')
    const viewer = await createRackViewer(viewport, asset, modelProgress(status))
    let activeView: RackView = 'front'
    let component: RackComponent | null = null
    let detail = false
    const showBezel = { rear: true, cooling: false }

    function updatePanel() {
      viewport.dataset.view = activeView
      viewport.dataset.detail = String(detail)
      if (component) viewport.dataset.component = component
      else delete viewport.dataset.component
      note.textContent = component ? components[component][detail ? 'detail' : 'overview'] : scenes[activeView]
      if (activeView === 'rear' && !showBezel.rear) {
        note.textContent = '四组 NVLink 线缆盒并排在中段，两侧是液冷歧管，中央的供电母排向托盘配电。'
      }
      detailButton.disabled = !component
      detailButton.textContent = detail ? '返回整柜' : '查看近景'
      bezelOption.hidden = activeView === 'front' || !viewer.hasRearBezel
      bezel.checked = activeView === 'front' || showBezel[activeView]
      for (const [index, button] of viewButtons.entries()) {
        button.setAttribute('aria-pressed', String(views[index] === activeView))
      }
      for (const button of componentButtons) {
        button.setAttribute('aria-pressed', String(button.dataset.component === component))
      }
    }

    function changeView(next: RackView) {
      activeView = next
      detail = false
      if (next !== 'front') component = null
      viewer.select(next)
      if (component) viewer.setComponent(component, false)
      viewer.showRearBezel(next === 'front' || showBezel[next])
    }

    function revealModelOnTouch(event: MouseEvent) {
      if (!event.detail || !matchMedia('(max-width: 820px)').matches) return
      const rect = viewport.getBoundingClientRect()
      const visibleHeight = Math.min(innerHeight, rect.bottom) - Math.max(0, rect.top)
      if (visibleHeight >= rect.height * .7) return
      // Keep both the model and the close-up action on screen when height allows.
      const top = Math.max(rect.top - 8, detailButton.getBoundingClientRect().bottom + 12 - innerHeight)
      window.scrollBy({ top, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })
    }
    for (const [id, action] of cameraButtons) {
      const button = document.querySelector<HTMLButtonElement>('#' + id)!
      button.disabled = false
      button.addEventListener('click', () => action(viewer))
    }
    viewButtons.forEach((button, index) => {
      button.disabled = false
      button.addEventListener('click', event => {
        changeView(views[index])
        updatePanel()
        revealModelOnTouch(event)
      })
    })
    for (const button of componentButtons) {
      const id = button.dataset.component as RackComponent
      button.disabled = false
      button.addEventListener('click', event => {
        component = component === id ? null : id
        if (detail && component) viewer.setComponent(component, true)
        else changeView('front')
        updatePanel()
        if (component) revealModelOnTouch(event)
      })
    }
    detailButton.addEventListener('click', event => {
      if (!component) return
      detail = !detail
      viewer.setComponent(component, detail)
      updatePanel()
      revealModelOnTouch(event)
    })
    bezel.addEventListener('click', revealModelOnTouch)
    bezel.addEventListener('change', () => {
      if (activeView === 'front') return
      showBezel[activeView] = bezel.checked
      viewer.showRearBezel(bezel.checked)
      updatePanel()
    })
    updatePanel()
    status.remove()
    viewport.dataset.state = 'ready'
  } catch {
    viewport.dataset.state = 'error'
    status.textContent = '三维预览未能加载。可以下载 GLB，在支持三维模型的工具中打开。'
    offerRetry(status, start)
  } finally {
    viewport.setAttribute('aria-busy', 'false')
  }
}

void start()

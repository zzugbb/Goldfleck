import type { RackView, createRackViewer } from './viewer'

const asset = new URL('./rack.glb', import.meta.url).href
const viewport = document.querySelector<HTMLElement>('#viewport')!
const status = document.querySelector<HTMLElement>('#model-status')!
const note = document.querySelector<HTMLElement>('#view-note')!
const bezelOption = document.querySelector<HTMLElement>('#bezel-option')!
const bezel = document.querySelector<HTMLInputElement>('#rear-bezel')!
const scenes = {
  front: '两组计算托盘夹着中间的 NVLink 互联托盘，电源层架位于上下两端。',
  rear: '背面保留原有后护罩，关掉显示可查看护罩后方的可见组件。',
  cooling: '标签按原模型的设施连接点定位，可核对柜顶附近的供液与回液位置。',
} satisfies Record<RackView, string>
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
  try {
    const { createRackViewer } = await import('./viewer')
    const viewer = await createRackViewer(viewport, asset)
    for (const [id, action] of cameraButtons) {
      const button = document.querySelector<HTMLButtonElement>('#' + id)!
      button.disabled = false
      button.addEventListener('click', () => action(viewer))
    }
    viewButtons.forEach((button, index) => {
      const view = views[index]
      button.disabled = false
      button.addEventListener('click', () => {
        viewer.select(view)
        bezelOption.hidden = view === 'front' || !viewer.hasRearBezel
        viewer.showRearBezel(view === 'front' || bezel.checked)
        viewport.dataset.view = view
        note.textContent = scenes[view]
        for (const item of viewButtons) item.setAttribute('aria-pressed', String(item === button))
      })
    })
    bezel.addEventListener('change', () => viewer.showRearBezel(bezel.checked))
    status.remove()
    viewport.dataset.state = 'ready'
  } catch {
    viewport.dataset.state = 'error'
    status.textContent = '三维预览未能加载。可以下载 GLB，在支持三维模型的工具中打开。'
  } finally {
    viewport.setAttribute('aria-busy', 'false')
  }
}

void start()

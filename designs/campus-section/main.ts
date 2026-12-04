import type { Level, createViewer } from './viewer'

type Selection = Level | 'all'
const levels: { id: Selection; name: string; elevation?: string }[] = [
  { id: 'all', name: '园区办公楼' },
  { id: '05', name: '办公层', elevation: '14.9 m' },
  { id: '04', name: '办公层', elevation: '11.3 m' },
  { id: '03', name: '办公层', elevation: '7.7 m' },
  { id: '02', name: '办公层', elevation: '4.1 m' },
  { id: '01', name: '首层大堂', elevation: '0.0 m' },
]
const asset = new URL('./campus.glb', import.meta.url).href
const viewport = document.querySelector<HTMLElement>('#viewport')!
const status = document.querySelector('#model-status')!
const list = document.querySelector('#level-list')!
const context = document.querySelector<HTMLInputElement>('#context-toggle')!
const contextOption = document.querySelector<HTMLElement>('#context-option')!
const reading = document.querySelector('#level-reading')!
const left = document.querySelector<HTMLButtonElement>('#rotate-left')!
const right = document.querySelector<HTMLButtonElement>('#rotate-right')!
const reset = document.querySelector<HTMLButtonElement>('#reset-camera')!
document.querySelector<HTMLAnchorElement>('#model-download')!.href = asset
let viewer: Awaited<ReturnType<typeof createViewer>>
let current = levels[0]

const buttons = levels.map(level => {
  const button = document.createElement('button')
  const id = document.createElement('b')
  const name = document.createElement('span')
  const elevation = document.createElement('span')
  button.type = 'button'
  button.id = 'level-' + level.id
  button.disabled = true
  button.setAttribute('aria-pressed', String(level.id === 'all'))
  id.textContent = level.id === 'all' ? '整栋' : level.id
  name.className = 'level-name'
  name.textContent = level.name
  elevation.className = 'elevation'
  elevation.textContent = level.elevation ?? '—'
  button.setAttribute('aria-label', id.textContent + ' · ' + level.name + (level.elevation ? '，标高 ' + level.elevation : ''))
  button.append(id, name, elevation)
  button.addEventListener('click', () => {
    current = level
    renderSelection()
  })
  list.append(button)
  return button
})

function renderSelection() {
  const whole = current.id === 'all'
  const keepContext = whole || context.checked
  viewport.dataset.level = current.id
  viewer.select(current.id, keepContext)
  contextOption.hidden = whole
  context.disabled = whole
  reading.textContent = whole
    ? '整栋 · ' + current.name
    : current.id + ' 层 · ' + current.name + ' · ' + current.elevation
  for (const button of buttons) {
    button.setAttribute('aria-pressed', String(button.id === 'level-' + current.id))
  }
}

context.addEventListener('change', renderSelection)
left.addEventListener('click', () => viewer.rotate(-1))
right.addEventListener('click', () => viewer.rotate(1))
reset.addEventListener('click', () => viewer.reset())

async function start() {
  try {
    const { createViewer } = await import('./viewer')
    viewer = await createViewer(viewport, asset)
    viewport.dataset.state = 'ready'
    status.remove()
    for (const button of [...buttons, left, right, reset]) button.disabled = false
    renderSelection()
  } catch {
    viewport.dataset.state = 'error'
    status.textContent = '三维预览未能加载。可以下载 GLB，在支持三维模型的工具中打开。'
  } finally {
    viewport.setAttribute('aria-busy', 'false')
  }
}

void start()

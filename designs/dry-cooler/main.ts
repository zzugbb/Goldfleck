import { parts, type PartId } from './data'

const sceneHost = document.querySelector<HTMLElement>('#scene')!
const viewport = sceneHost.parentElement!
const sceneStatus = document.querySelector<HTMLElement>('#scene-status')!
const viewTitle = document.querySelector<HTMLElement>('#view-title')!
const viewNote = document.querySelector<HTMLElement>('#view-note')!
const inspection = document.querySelector<HTMLElement>('.inspection')!
const backParts = document.querySelector<HTMLButtonElement>('#back-parts')!
const zoomIn = document.querySelector<HTMLButtonElement>('#zoom-in')!
const zoomOut = document.querySelector<HTMLButtonElement>('#zoom-out')!
const reset = document.querySelector<HTMLButtonElement>('#reset-camera')!
const compact = matchMedia('(max-width: 780px)')
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
const rows = new Map<PartId, HTMLButtonElement>()
const scrollBehavior = (): ScrollBehavior => reducedMotion.matches ? 'instant' : 'smooth'

let selected: PartId | null = null
let scene: ReturnType<typeof import('./scene').mountScene> | undefined

for (const id of Object.keys(parts) as PartId[]) {
  const { code, label, kind, note, position } = parts[id]
  const row = document.createElement('button')
  row.type = 'button'
  row.className = 'part-row'
  row.dataset.part = id
  row.setAttribute('aria-controls', 'scene')
  row.setAttribute('aria-pressed', 'false')
  row.innerHTML = `<span class="part-code">${code}</span>
    <span class="part-description"><b>${label}</b><small>${position}</small><small class="part-note">${note}</small></span>
    <span class="part-action" aria-hidden="true">↗</span>`
  row.addEventListener('click', event => {
    selectPart(id)
    if (!compact.matches || sceneHost.dataset.renderState !== 'ready') return
    if (event.detail === 0) viewTitle.focus({ preventScroll: true })
    viewport.scrollIntoView({ block: 'start', behavior: scrollBehavior() })
  })
  document.querySelector(`#${kind}-parts`)!.append(row)
  rows.set(id, row)
}

function updateView() {
  const state = sceneHost.dataset.renderState
  const ready = state === 'ready'
  inspection.dataset.modelAvailable = String(ready)
  sceneHost.setAttribute('aria-busy', String(state === 'loading'))
  sceneStatus.hidden = ready
  sceneStatus.textContent = state === 'failed' ? '三维画面暂不可用，仍可查看部件位置。' : '正在加载干冷器…'
  zoomIn.disabled = zoomOut.disabled = !ready
  reset.disabled = !ready && !selected
  const part = selected && parts[selected]
  viewTitle.textContent = part ? `${part.code} · ${part.label}` : '整机视图'
  viewNote.textContent = part ? part.note : ready ? '点部件编号定位，拖动查看设备各面。' : '接管端上部是回水入口，下部是供水出口。'
  backParts.hidden = !part || !ready
}

function selectPart(id: PartId | null) {
  selected = id
  scene?.focus(id)
  for (const [key, row] of rows) {
    const active = key === id
    row.setAttribute('aria-pressed', String(active))
    row.querySelector('.part-action')!.textContent = active ? '◎' : '↗'
  }
  updateView()
}

zoomIn.addEventListener('click', () => scene?.zoom(1.22))
zoomOut.addEventListener('click', () => scene?.zoom(1 / 1.22))
reset.addEventListener('click', () => selectPart(null))
backParts.addEventListener('click', () => {
  const row = selected && rows.get(selected)
  if (!row) return
  row.focus({ preventScroll: true })
  row.scrollIntoView({ block: 'center', behavior: scrollBehavior() })
})

new MutationObserver(updateView).observe(sceneHost, { attributes: true, attributeFilter: ['data-render-state'] })
void import('./scene').then(({ mountScene }) => {
  scene = mountScene(sceneHost, selectPart)
  if (selected) scene.focus(selected)
}).catch(() => {
  sceneHost.dataset.renderState = 'failed'
})

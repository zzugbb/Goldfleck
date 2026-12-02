import { catalog, type Design } from '../catalog'
import './styles.css'

const works = document.querySelector<HTMLUListElement>('#works')!
const filters = document.querySelector<HTMLDivElement>('#filters')!
const picker = document.querySelector<HTMLSelectElement>('#scene')!
const count = document.querySelector<HTMLElement>('#count')!

function workLink(work: Design) {
  const item = document.createElement('li')
  const link = document.createElement('a')
  link.href = `./designs/${encodeURIComponent(work.id)}/`

  if (work.cover) {
    const image = document.createElement('img')
    image.alt = ''
    image.className = 'cover'
    image.src = work.cover
    link.append(image)
  }

  const title = document.createElement('h2')
  title.textContent = work.title
  const arrow = document.createElement('span')
  arrow.className = 'arrow'
  arrow.setAttribute('aria-hidden', 'true')
  arrow.textContent = '↗'
  title.append(arrow)

  const caption = document.createElement('p')
  caption.textContent = work.caption ?? work.scene
  link.append(title, caption)
  item.append(link)
  return item
}

function showScene(scene: string | null) {
  picker.value = scene ?? ''
  for (const button of filters.querySelectorAll('button')) {
    button.setAttribute('aria-pressed', String(button.value === picker.value))
  }
  const entries = scene === null ? catalog : catalog.filter((item) => item.scene === scene)
  works.replaceChildren(...entries.map(workLink))
  count.textContent = `${entries.length} 件作品`
}

const scenes = [...new Set(catalog.map((item) => item.scene))]
if (scenes.length > 1) {
  filters.hidden = false
  for (const scene of [null, ...scenes]) {
    const button = document.createElement('button')
    button.type = 'button'
    button.textContent = scene ?? '全部场景'
    button.value = scene ?? ''
    picker.add(new Option(button.textContent, button.value))
    button.addEventListener('click', () => showScene(scene))
    filters.append(button)
  }
  picker.addEventListener('change', () => showScene(picker.value || null))
}

if (catalog.length) {
  showScene(null)
} else {
  document.querySelector<HTMLElement>('#empty')!.hidden = false
}

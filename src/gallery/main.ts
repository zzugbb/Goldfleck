import { catalog, type Design } from '../catalog'
import { categories, type Category } from '../../designs/types'
import './styles.css'

const works = document.querySelector<HTMLUListElement>('#works')!
const categoryList = document.querySelector<HTMLElement>('#category-list')!
const toggle = document.querySelector<HTMLButtonElement>('#index-toggle')!
const mobileCategory = document.querySelector<HTMLElement>('#mobile-category')!
const heading = document.querySelector<HTMLElement>('#heading')!
const count = document.querySelector<HTMLElement>('#count')!
const query = document.querySelector<HTMLInputElement>('#query')!
const clearQuery = document.querySelector<HTMLButtonElement>('#clear-query')!
const empty = document.querySelector<HTMLElement>('#empty')!
const kindButtons = [...document.querySelectorAll<HTMLButtonElement>('#kinds button')]
const populated = new Set(catalog.map(work => work.category))
const categoryKeys = (Object.keys(categories) as Category[]).filter(key => populated.has(key))
type Group = Category | ''
type Kind = Design['kind'] | ''
let group: Group = ''
let kind: Kind = ''

// Open the collection with a cross-section of the archive, then list other entries by title.
const opening = ['frame-room', 'margin-notes', 'image-weight', 'rain-index', 'shift-slip', 'cron-calendar', 'punch-tune', 'rack-gauge']
const rank = (id: string) => opening.includes(id) ? opening.indexOf(id) : opening.length
const ordered = [...catalog].sort((a, b) => rank(a.id) - rank(b.id) || a.title.localeCompare(b.title, 'zh-CN'))

function normalize(text: string) {
  return text.normalize('NFKC').toLowerCase().trim()
}

const searchable = new Map(ordered.map(work => [work.id, normalize([
  work.title, work.scene, work.caption, work.id, categories[work.category].label,
  work.kind === 'component' ? '组件' : '页面', ...(work.styles ?? []), ...(work.keywords ?? []),
].join(' '))]))

function workCard(work: Design) {
  const item = document.createElement('li')
  const link = document.createElement('a')
  link.href = './designs/' + encodeURIComponent(work.id) + '/'
  if (work.cover) {
    const image = document.createElement('img')
    image.className = 'cover'
    image.alt = ''
    image.src = work.cover
    image.width = 480
    image.height = 270
    link.append(image)
  }
  const line = document.createElement('div')
  line.className = 'card-head'
  const title = document.createElement('h3')
  title.textContent = work.title
  const scene = document.createElement('span')
  scene.textContent = work.scene
  line.append(title, scene)
  link.append(line)
  if (work.caption) {
    const caption = document.createElement('p')
    caption.textContent = work.caption
    link.append(caption)
  }
  item.append(link)
  return item
}

function storeFilters(method: 'pushState' | 'replaceState') {
  const url = new URL(location.href)
  for (const [key, value] of [['category', group], ['kind', kind], ['q', query.value.trim()]]) {
    if (value) url.searchParams.set(key, value)
    else url.searchParams.delete(key)
  }
  if (url.href !== location.href) history[method](null, '', url)
}

function closeIndex() {
  toggle.setAttribute('aria-expanded', 'false')
}

function categoryButton(key: Group) {
  const button = document.createElement('button')
  button.type = 'button'
  const label = document.createElement('strong')
  label.textContent = key ? categories[key].label : '全部作品'
  const number = document.createElement('span')
  number.className = 'number'
  button.append(label, number)
  if (key) {
    const description = document.createElement('small')
    description.textContent = categories[key].description
    button.append(description)
  }
  button.addEventListener('click', () => {
    group = key
    closeIndex()
    if (toggle.offsetWidth) toggle.focus()
    storeFilters('pushState')
    render()
  })
  categoryList.append(button)
  return { key, button, number }
}
const groups = (['', ...categoryKeys] as Group[]).map(categoryButton)

function render() {
  const words = normalize(query.value).split(/\s+/).filter(Boolean)
  const matched = ordered.filter(work =>
    (!kind || work.kind === kind) && words.every(word => searchable.get(work.id)!.includes(word)),
  )
  const entries = group ? matched.filter(work => work.category === group) : matched
  const title = group ? categories[group].label : '全部作品'
  heading.textContent = words.length ? '搜索结果' : title
  mobileCategory.textContent = title
  count.textContent = entries.length + ' 件'
  count.setAttribute('aria-label', title + '，' + entries.length + ' 件作品')
  for (const { key, button, number } of groups) {
    button.setAttribute('aria-pressed', String(key === group))
    number.textContent = String(key ? matched.filter(work => work.category === key).length : matched.length)
  }
  for (const button of kindButtons) button.setAttribute('aria-pressed', String(button.value === kind))
  clearQuery.hidden = !query.value
  works.replaceChildren(...entries.map(workCard))
  empty.hidden = entries.length !== 0
}

function readLocation() {
  const params = new URLSearchParams(location.search)
  group = categoryKeys.find(key => key === params.get('category')) ?? ''
  const type = params.get('kind')
  kind = type === 'page' || type === 'component' ? type : ''
  query.value = params.get('q') ?? ''
  closeIndex()
  render()
}

toggle.addEventListener('click', () => {
  toggle.setAttribute('aria-expanded', String(toggle.getAttribute('aria-expanded') !== 'true'))
})
categoryList.addEventListener('keydown', event => {
  if (event.key === 'Escape' && toggle.offsetWidth) { closeIndex(); toggle.focus() }
})
for (const button of kindButtons) {
  button.addEventListener('click', () => {
    kind = button.value as Kind
    storeFilters('pushState')
    render()
  })
}
query.addEventListener('input', () => { storeFilters('replaceState'); render() })
clearQuery.addEventListener('click', () => {
  query.value = ''
  query.focus()
  storeFilters('replaceState')
  render()
})
document.querySelector('#reset')!.addEventListener('click', () => {
  query.value = ''
  group = ''
  kind = ''
  storeFilters('pushState')
  render()
  query.focus()
})
window.addEventListener('popstate', readLocation)
readLocation()

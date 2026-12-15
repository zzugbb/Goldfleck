import { catalog, type Design } from '../catalog'
import {
  categories, interactionPatterns, kindLabels, modelAssetLabel, styleFamilies, topologyScenes,
  type Category, type StyleFamily, type TopologyScene,
} from '../../designs/types'
import { availableSorts, byDate, bySize, directoryUrl, legacyScene, sortOptions, type DirectoryFilters } from './directory-params'
import { directoryView, orderWorks } from './directory-view'
import { buildSearch, filenameQuery } from './search'
import { defaultModels, fileSize, matchingFiles, modelFilters, modelKeys, modelOptions, totalBytes } from './models'
import './styles.css'

const element = <T extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<T>(selector)!
const collection = element('#collection')
const works = element<HTMLUListElement>('#works')
const categoryList = element('#category-list')
const toggle = element<HTMLButtonElement>('#index-toggle')
const mobileCategory = element('#mobile-category')
const sceneList = element('#topology-scenes')
const heading = element('#heading')
const count = element('#count')
const clearFilters = element('#clear-filters')
const order = element<HTMLSelectElement>('#order')
const orderLabel = element('#order-label')
const hasDates = catalog.some(work => work.added)
const resultStatus = element('#result-status')
const query = element<HTMLInputElement>('#query')
const clearQuery = element<HTMLButtonElement>('#clear-query')
const empty = element('#empty')
const emptyMessage = empty.querySelector('p')!
const reset = element<HTMLButtonElement>('#reset')
const kindInputs = [...document.querySelectorAll<HTMLInputElement>('#kinds input')]
const assetToggle = element<HTMLInputElement>('#asset-toggle')
element('#asset-label').textContent = modelAssetLabel
const stylePicker = element<HTMLDetailsElement>('#style-picker')
const styleTrigger = stylePicker.querySelector('summary')!
const styleLabel = element('#style-label')
const styleOptions = element('#style-options')
const allStyles = element<HTMLButtonElement>('#all-styles')
const searchBox = query.closest<HTMLElement>('.search')!
const patternToggle = element<HTMLButtonElement>('#pattern-toggle')
const patternPanel = element('#pattern-panel')
const patternOptions = element('#pattern-options')

const topology = 'topology-digital-twins'
const populated = new Set(catalog.map(work => work.category))
const categoryKeys = (Object.keys(categories) as Category[]).filter(key => populated.has(key))
const sceneKeys = (Object.keys(topologyScenes) as TopologyScene[])
  .filter(key => catalog.some(work => work.topologyScene === key))
const gallery = new URL('./', location.href)
const filters: Omit<DirectoryFilters, 'q'> = { ...defaultModels, category: '', scene: '', sort: '', kind: '', style: '', method: '', asset: '' }

// Open the collection with a cross-section of the archive, then list other entries by title.
const opening = [
  'frame-room', 'margin-notes', 'precision-ac', 'rain-index',
  'shift-slip', 'campus-entrance', 'image-weight', 'rack-gauge',
  'modular-ups', 'cron-calendar', 'punch-tune', 'workbench',
]
const rank = (id: string) => opening.includes(id) ? opening.indexOf(id) : opening.length
const ordered = [...catalog].sort((a, b) => rank(a.id) - rank(b.id) || a.title.localeCompare(b.title, 'zh-CN'))
const searchWorks = buildSearch(ordered)

function directoryLink(values: Partial<DirectoryFilters>, label: string, name: string) {
  const link = document.createElement('a')
  const current = { ...filters, q: query.value.trim() }
  const destination = directoryUrl(gallery, { ...current, ...values })
  link.href = destination.href
  link.textContent = label
  link.setAttribute('aria-label', name + ' · ' + label)
  link.addEventListener('click', event => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    if (destination.href === directoryUrl(gallery, current).href) return
    applyFilters(values)
    collection.focus()
  })
  return link
}

const modelPanel = element('#model-options')
const modelToggle = element('#model-toggle')
const clearModels = element<HTMLButtonElement>('#clear-models')
const modelLabels = { form: '模型形态', motion: '动画状态', scale: '网格规模' }

function showModels(open: boolean) {
  modelPanel.hidden = !open
  modelToggle.setAttribute('aria-expanded', String(open))
}
function closeModels() {
  showModels(false)
  modelToggle.focus()
}
modelToggle.addEventListener('click', () => showModels(modelPanel.hidden))
element('#done-models').addEventListener('click', closeModels)
modelPanel.addEventListener('keydown', event => {
  if (event.key === 'Escape') closeModels()
})
clearModels.addEventListener('click', () => {
  applyFilters(defaultModels)
  modelToggle.focus()
})
clearFilters.addEventListener('click', () => {
  applyFilters({ scene: '', kind: '', asset: '', style: '', method: '' })
  collection.focus()
})
const choices = modelKeys.map(key => {
  const group = document.createElement('fieldset')
  const legend = document.createElement('legend')
  legend.textContent = modelLabels[key]
  group.append(legend)
  const inputs = Object.entries({ '': '全部', ...modelOptions[key] }).map(([value, name]) => {
    const label = document.createElement('label')
    const input = document.createElement('input')
    input.type = 'radio'
    input.className = 'sr'
    input.name = key
    input.value = value
    input.addEventListener('change', () => applyFilters({ [key]: value }))
    label.append(input, name)
    group.append(label)
    return input
  })
  element('#model-choices').append(group)
  return { key, inputs }
})

let sorts: ReturnType<typeof availableSorts> = []
order.addEventListener('change', () => applyFilters({ sort: sorts.find(key => key === order.value) ?? '' }))

const dateFormat = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', month: '2-digit', day: '2-digit', year: 'numeric' })

function workCard(work: Design, filename: string, matches: Design['files']) {
  const item = document.createElement('li')
  item.className = 'work-card'
  if (work.cover) {
    const image = document.createElement('img')
    image.className = 'cover'
    image.alt = ''
    image.src = work.cover
    image.width = 480
    image.height = 270
    image.loading = 'lazy'
    item.append(image)
  }
  if (byDate(filters.sort)) {
    const updated = filters.sort === 'updated'
    const stamp = updated ? work.updated : work.added
    if (stamp) {
      const date = document.createElement('time')
      date.dateTime = new Date(stamp).toISOString()
      date.textContent = (updated ? '更新 ' : '收录 ') + dateFormat.format(stamp)
      item.append(date)
    }
  }
  const cardHeading = document.createElement('div')
  cardHeading.className = 'card-heading'
  const title = document.createElement('h3')
  const link = document.createElement('a')
  link.className = 'work-link'
  link.id = 'work-' + work.id
  link.href = './designs/' + encodeURIComponent(work.id) + '/'
  link.textContent = work.title
  title.append(link)
  const badges = document.createElement('div')
  badges.id = link.id + '-badges'
  badges.className = 'card-badges'
  const kind = document.createElement('span')
  kind.className = 'card-kind'
  kind.textContent = kindLabels[work.kind]
  badges.append(kind)
  if (work.modelAsset && !filters.asset && !filename) {
    const asset = document.createElement('span')
    asset.className = 'card-asset'
    const label = document.createElement('span')
    label.className = 'sr'
    label.textContent = modelAssetLabel
    const mark = document.createElement('span')
    mark.textContent = 'GLB'
    mark.setAttribute('aria-hidden', 'true')
    asset.append(label, mark)
    badges.append(asset)
  }
  cardHeading.append(title, badges)
  item.append(cardHeading)

  const description = [badges.id]
  if (work.caption) {
    const caption = document.createElement('p')
    caption.className = 'card-caption'
    caption.textContent = work.caption
    caption.id = link.id + '-caption'
    description.unshift(caption.id)
    item.append(caption)
  }
  if ((filters.asset || filename) && work.modelAsset) {
    const contents = document.createElement('a')
    contents.className = 'card-download'
    const file = matches.length === 1 && (filename || work.files.length > 1) ? matches[0] : undefined
    contents.href = link.href + (file ? '#' + file.anchor : work.modelAsset.anchor)
    const label = file ? (filename ? file.name : file.label || file.name) : matches.length === work.files.length
      ? work.files.length + ' 个模型' : '匹配 ' + matches.length + '/' + work.files.length + ' 个'
    const size = fileSize(file ? file.bytes : totalBytes(work))
    const motion = matches.some(model => model.animated) ? '含动画' : '静态'
    const summary = label + ' · ' + (matches.length < work.files.length && !file ? '共 ' : '') + size + ' · ' + motion
    contents.textContent = summary
    contents.title = '查看下载 · ' + summary
    contents.setAttribute('aria-label', '前往《' + work.title + '》模型下载 · ' + summary)
    item.append(contents)
  }
  link.setAttribute('aria-describedby', description.join(' '))

  const meta = document.createElement('div')
  meta.className = 'card-meta'
  const category = directoryLink(
    { category: work.category, scene: work.topologyScene ?? '' },
    work.topologyScene ? topologyScenes[work.topologyScene] : categories[work.category].label,
    '浏览场景',
  )
  category.className = 'card-category'
  if (work.topologyScene) category.title = categories[work.category].label + ' / ' + category.textContent
  meta.append(category)
  if (work.styleFamilies?.length) {
    const styles = document.createElement('div')
    styles.className = 'card-styles'
    for (const key of work.styleFamilies) {
      styles.append(directoryLink({ style: key }, styleFamilies[key].label, '视觉风格'))
    }
    meta.append(styles)
  }
  item.append(meta)
  return item
}

function storeFilters(method: 'pushState' | 'replaceState', keepHash = false) {
  const url = directoryUrl(location.href, { ...filters, q: query.value.trim() })
  if (!keepHash && url.hash.startsWith('#work-')) url.hash = ''
  if (url.href !== location.href) history[method](null, '', url)
}

function applyFilters({ q, ...changes }: Partial<DirectoryFilters>) {
  if (q !== undefined) query.value = q
  if (changes.asset === '') {
    Object.assign(filters, defaultModels)
    if (bySize(filters.sort)) filters.sort = ''
  }
  Object.assign(filters, changes)
  storeFilters('pushState')
  render()
}

function closeIndex() {
  toggle.setAttribute('aria-expanded', 'false')
}

function countButton(container: HTMLElement, label: string, description?: string) {
  const button = document.createElement('button')
  button.type = 'button'
  const text = document.createElement('strong')
  text.textContent = label
  const number = document.createElement('span')
  number.className = 'number'
  button.append(text, number)
  if (description) {
    const detail = document.createElement('small')
    detail.textContent = description
    button.append(detail)
  }
  container.append(button)
  return { button, number }
}

const groups = (['', ...categoryKeys] as DirectoryFilters['category'][]).map(key => {
  const { button, number } = countButton(categoryList, key ? categories[key].label : '全部作品', key ? categories[key].description : undefined)
  button.addEventListener('click', () => {
    closeIndex()
    if (toggle.offsetWidth) toggle.focus()
    if (key !== filters.category) applyFilters({ category: key, scene: '' })
  })
  return { key, button, number }
})

const scenes = (['', ...sceneKeys] as (TopologyScene | '')[]).map(key => {
  const { button, number } = countButton(sceneList, key ? topologyScenes[key] : '全部场景')
  button.addEventListener('click', () => {
    if (key !== filters.scene) applyFilters({ category: key ? topology : filters.category, scene: key })
  })
  return { key, button, number }
})

function chooseStyle(key: DirectoryFilters['style']) {
  stylePicker.open = false
  styleTrigger.focus()
  applyFilters({ style: key })
}

const visualOptions = (Object.keys(styleFamilies) as StyleFamily[])
  .filter(key => ordered.some(work => work.styleFamilies?.includes(key)))
  .map(key => {
    const { button, number } = countButton(styleOptions, styleFamilies[key].label, styleFamilies[key].description)
    const preview = document.createElement('span')
    preview.className = 'style-preview'
    const text = document.createElement('span')
    text.className = 'style-option-text'
    text.append(button.querySelector('strong')!, button.querySelector('small')!)
    button.replaceChildren(preview, text, number)
    button.addEventListener('click', () => chooseStyle(key))
    return { key, button, number, preview }
  })

const styleExamples: Partial<Record<StyleFamily, string[]>> = {
  industrial: ['liquid-rack', 'precision-ac', 'standby-power'],
  diagram: ['rack-gauge', 'low-flow', 'fabric-matrix'],
}

stylePicker.hidden = !visualOptions.length
allStyles.addEventListener('click', () => chooseStyle(''))
stylePicker.addEventListener('keydown', event => {
  if (event.key === 'Escape' && stylePicker.open) {
    stylePicker.open = false
    styleTrigger.focus()
  }
})
document.addEventListener('pointerdown', event => {
  if (!stylePicker.contains(event.target as Node)) stylePicker.open = false
})
stylePicker.addEventListener('focusout', event => {
  if (event.relatedTarget && !stylePicker.contains(event.relatedTarget as Node)) stylePicker.open = false
})

function setPatterns(open: boolean) {
  patternPanel.hidden = !open
  patternToggle.setAttribute('aria-expanded', String(open))
}

const methods = (['', ...Object.keys(interactionPatterns)] as DirectoryFilters['method'][]).map(key => {
  const { button, number } = countButton(patternOptions, key ? interactionPatterns[key] : '全部手法')
  button.addEventListener('click', () => {
    setPatterns(false)
    patternToggle.focus()
    applyFilters({ method: key })
  })
  return { key, button, number }
})

function suggestPatterns() {
  if (!query.value.trim() && methods.some(({ key, button }) => key && !button.hidden)) setPatterns(true)
}
patternToggle.addEventListener('click', () => setPatterns(patternPanel.hidden))
query.addEventListener('focus', suggestPatterns)
query.addEventListener('click', suggestPatterns)
searchBox.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !patternPanel.hidden) {
    event.preventDefault()
    const anchor = document.activeElement === query ? query : patternToggle
    anchor.focus()
    setPatterns(false)
  } else if (event.key === 'ArrowDown' && !event.isComposing && (event.target === query || event.target === patternToggle)) {
    if (event.target === query) suggestPatterns()
    else setPatterns(true)
    if (!patternPanel.hidden) {
      event.preventDefault()
      methods.find(({ button }) => !button.hidden)?.button.focus()
    }
  }
})
searchBox.addEventListener('focusout', event => {
  if (event.relatedTarget && !searchBox.contains(event.relatedTarget as Node)) setPatterns(false)
})
document.addEventListener('pointerdown', event => {
  if (!searchBox.contains(event.target as Node)) setPatterns(false)
})

function render(legacy?: URL) {
  const term = query.value.trim()
  const asksMotion = /(?:^|\s)(?:含?动画|静态(?:模型)?)(?:\s|$)/.test(term)
  const allMatches = searchWorks(term).filter(work =>
    !asksMotion || !work.modelAsset || matchingFiles(work, defaultModels, term).length)
  const filename = filenameQuery(term)
  const files = new Map<Design, Design['files']>()
  const candidates = allMatches.filter(work => {
    if (filters.kind && work.kind !== filters.kind) return false
    if (!filters.asset && !filename) return true
    const matches = matchingFiles(work, filters, term)
    files.set(work, matches)
    return matches.length > 0
  })
  const inCategory = (work: Design) => !filters.category || work.category === filters.category
  const inScene = (work: Design) => inCategory(work)
    && (!filters.scene || work.topologyScene === filters.scene)
  const hasStyle = (work: Design) => !filters.style || work.styleFamilies?.includes(filters.style)
  const hasMethod = (work: Design) => !filters.method || work.interactionPatterns?.includes(filters.method)
  const matched = candidates.filter(work => hasStyle(work) && hasMethod(work))
  if (legacy && filters.scene) {
    filters.scene = legacyScene(legacy, filters.scene, matched)
    storeFilters('replaceState', true)
  }
  const withinScene = candidates.filter(inScene)
  const entries = matched.filter(inScene)
  orderWorks(entries, filters.sort)
  const view = directoryView({ ...filters, q: term })
  heading.textContent = view.title
  mobileCategory.textContent = filters.category ? categories[filters.category].label : '全部作品'
  count.textContent = entries.length + ' 件'
  resultStatus.textContent = view.status + '，' + entries.length + ' 件作品'
  const options = availableSorts(Boolean(filters.asset), hasDates)
  if (sorts.length !== options.length) {
    sorts = options
    order.replaceChildren(new Option(), ...sorts.map(key => new Option(sortOptions[key], key)))
    order.options[0].value = ''
  }
  order.options[0].textContent = term ? '相关性优先' : '默认推荐'
  order.value = filters.sort
  orderLabel.textContent = view.sort
  clearFilters.hidden = !view.canReset
  modelToggle.hidden = !filters.asset
  if (!filters.asset) showModels(false)
  modelToggle.textContent = view.modelCount ? '模型筛选 (' + view.modelCount + ')' : '模型筛选'
  modelToggle.classList.toggle('active', Boolean(view.modelCount))
  clearModels.disabled = !view.modelCount
  for (const { key, inputs } of choices) {
    for (const input of inputs) input.checked = filters[key] === input.value
  }

  for (const { key, button, number } of groups) {
    button.setAttribute('aria-pressed', String(key === filters.category))
    number.textContent = String(key ? matched.filter(work => work.category === key).length : matched.length)
  }
  // Surface scene filters when browsing downloadable works directly from the home page.
  sceneList.hidden = filters.category ? filters.category !== topology : !filters.asset
  const inParent = matched.filter(work => work.category === topology)
  for (const { key, button, number } of scenes) {
    const selected = key === filters.scene
    const available = key ? inParent.filter(work => work.topologyScene === key).length : inParent.length
    button.setAttribute('aria-pressed', String(selected))
    button.hidden = Boolean(key) && !selected && available === 0
    number.textContent = String(available)
  }

  styleLabel.textContent = filters.style ? styleFamilies[filters.style].label : '找风格'
  styleTrigger.setAttribute('aria-label', filters.style ? '视觉风格 · ' + styleFamilies[filters.style].label : '找风格')
  allStyles.setAttribute('aria-pressed', String(!filters.style))
  const styleScope = withinScene.filter(hasMethod)
  for (const { key, button, number, preview } of visualOptions) {
    const members = styleScope.filter(work => work.styleFamilies?.includes(key))
    button.setAttribute('aria-pressed', String(key === filters.style))
    button.hidden = members.length === 0 && key !== filters.style
    number.textContent = String(members.length)
    const examples = styleExamples[key] ?? []
    const preferred = examples.flatMap(id => members.filter(work => work.id === id))
    const samples = [...new Set([...preferred, ...members])].filter(work => work.cover).slice(0, 2)
    preview.replaceChildren(...samples.map(work => {
      const image = document.createElement('img')
      image.alt = ''
      image.src = work.cover!
      return image
    }))
  }

  const methodScope = withinScene.filter(hasStyle)
  for (const { key, button, number } of methods) {
    const available = key ? methodScope.filter(work => work.interactionPatterns?.includes(key)).length : methodScope.length
    button.setAttribute('aria-pressed', String(key === filters.method))
    button.hidden = available === 0 && key !== filters.method && Boolean(key)
    number.textContent = String(available)
  }
  patternToggle.textContent = filters.method ? interactionPatterns[filters.method] : '交互'
  patternToggle.dataset.active = String(Boolean(filters.method))
  patternToggle.setAttribute('aria-label', filters.method ? '交互手法 · ' + interactionPatterns[filters.method] : '按交互手法筛选')
  setPatterns(false)
  for (const input of kindInputs) input.checked = input.value === filters.kind
  assetToggle.checked = Boolean(filters.asset)
  clearQuery.hidden = !query.value
  works.classList.toggle('show-downloads', Boolean(filters.asset || filename))
  works.replaceChildren(...entries.map(work => workCard(work, filename, files.get(work) ?? [])))
  empty.hidden = entries.length !== 0
  if (!empty.hidden) {
    if (filters.motion && allMatches.some(work => inScene(work) && hasStyle(work) && hasMethod(work)
      && (!filters.kind || filters.kind === work.kind)
      && matchingFiles(work, { ...filters, motion: '' }, term).length)) {
      emptyMessage.textContent = filters.motion === 'animated'
        ? '符合其余条件的模型只有静态版本。' : '符合其余条件的模型都含动画。'
      reset.textContent = '清除动画条件'
      reset.value = 'motion'
      return
    }
    const canBroaden = Boolean(term && allMatches.length && !filename)
    emptyMessage.textContent = canBroaden
      ? '当前筛选范围内没有匹配项，整个目录里有 ' + allMatches.length + ' 件作品符合这个关键词。'
      : term
        ? '试试设备名称、型号或更短的关键词，也可以查看全部作品。'
        : '所选条件下暂无作品。可以清除部分筛选，也可以查看全部作品。'
    reset.textContent = canBroaden ? '保留关键词，搜索全部作品' : '查看全部作品'
    reset.value = canBroaden ? 'broaden' : 'reset'
  }
}

function readLocation() {
  const url = new URL(location.href)
  const params = url.searchParams
  if (params.get('topic') === topology) {
    if (!params.has('category')) params.set('category', topology)
    params.delete('topic')
    history.replaceState(history.state, '', url)
  }
  const selected = params.getAll('scene').filter((key): key is TopologyScene => Object.hasOwn(topologyScenes, key))
  filters.category = categoryKeys.find(key => key === params.get('category')) ?? (selected.length ? topology : '')
  filters.scene = filters.category === topology ? selected[0] ?? '' : ''
  filters.style = visualOptions.find(option => option.key === params.get('style'))?.key ?? ''
  filters.method = methods.find(option => option.key === params.get('method'))?.key ?? ''
  const kind = params.get('kind')
  filters.kind = kind === 'page' || kind === 'component' ? kind : ''
  filters.asset = params.get('asset') === 'glb' ? 'glb' : ''
  filters.sort = availableSorts(Boolean(filters.asset), hasDates).find(key => key === params.get('sort')) ?? ''
  Object.assign(filters, modelFilters(params))
  showModels(false)
  query.value = params.get('q') ?? ''
  closeIndex()
  stylePicker.open = false
  render(selected.length > 1 || (filters.scene === 'campus' && !params.has('scenes')) ? url : undefined)
}

toggle.addEventListener('click', () => {
  toggle.setAttribute('aria-expanded', String(toggle.getAttribute('aria-expanded') !== 'true'))
})
categoryList.addEventListener('keydown', event => {
  if (event.key === 'Escape' && toggle.offsetWidth) { closeIndex(); toggle.focus() }
})
for (const input of kindInputs) {
  input.addEventListener('change', () => applyFilters({ kind: input.value as DirectoryFilters['kind'] }))
}
assetToggle.addEventListener('change', () => applyFilters({ asset: assetToggle.checked ? 'glb' : '' }))
function updateSearch() {
  storeFilters('replaceState')
  render()
}
query.addEventListener('input', event => {
  if (!(event as InputEvent).isComposing) updateSearch()
})
query.addEventListener('compositionend', updateSearch)
clearQuery.addEventListener('click', () => {
  query.value = ''
  query.focus()
  updateSearch()
})
reset.addEventListener('click', () => {
  if (reset.value === 'motion') {
    applyFilters({ motion: '' })
    collection.focus()
    return
  }
  if (reset.value !== 'broaden') query.value = ''
  applyFilters({ category: '', scene: '', sort: '', kind: '', style: '', method: '', asset: '' })
  collection.focus()
})
window.addEventListener('popstate', readLocation)
readLocation()

if (location.hash.startsWith('#work-')) {
  const card = document.getElementById(location.hash.slice(1))
  if (card && works.contains(card)) {
    card.focus({ preventScroll: true })
    card.closest('li')?.scrollIntoView({ block: 'nearest' })
  }
}

// Offer a shortcut only on the return scroll, leaving the cards unobstructed while browsing.
const jump = element<HTMLButtonElement>('#jump')
let previousY = scrollY
window.addEventListener('scroll', () => {
  if (scrollY < innerHeight || scrollY > previousY + 8) jump.hidden = true
  else if (scrollY < previousY - 8) jump.hidden = false
  if (Math.abs(scrollY - previousY) > 8) previousY = scrollY
}, { passive: true })
jump.addEventListener('click', () => {
  window.scrollTo(0, 0)
  jump.hidden = true
  query.focus({ preventScroll: true })
  setPatterns(false)
})

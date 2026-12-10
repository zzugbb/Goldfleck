import { catalog, type Design } from '../catalog'
import {
  categories, interactionPatterns, kindLabels, modelAssetLabel, styleFamilies, topologyScenes,
  type Category, type StyleFamily, type TopologyScene,
} from '../../designs/types'
import { directoryUrl, type DirectoryFilters } from './directory-params'
import { buildSearch } from './search'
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
const scope = element('#scope')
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
const filters: Omit<DirectoryFilters, 'q'> = { category: '', scene: [], kind: '', style: '', method: '', asset: '' }

// Open the collection with a cross-section of the archive, then list other entries by title.
const opening = ['frame-room', 'margin-notes', 'image-weight', 'rain-index', 'shift-slip', 'cron-calendar', 'punch-tune', 'rack-gauge']
const rank = (id: string) => opening.includes(id) ? opening.indexOf(id) : opening.length
const ordered = [...catalog].sort((a, b) => rank(a.id) - rank(b.id) || a.title.localeCompare(b.title, 'zh-CN'))
const searchWorks = buildSearch(ordered)

function directoryLink(values: Partial<DirectoryFilters>, label: string, name: string) {
  const link = document.createElement('a')
  link.href = directoryUrl(gallery, values).href
  link.textContent = label
  link.setAttribute('aria-label', name + ' · ' + label)
  return link
}

function workCard(work: Design) {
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
  if (work.modelAsset) {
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
  link.setAttribute('aria-describedby', description.join(' '))

  const meta = document.createElement('div')
  meta.className = 'card-meta'
  const category = directoryLink(
    { category: work.category, scene: work.topologyScene ? [work.topologyScene] : [] },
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

function storeFilters(method: 'pushState' | 'replaceState') {
  const url = directoryUrl(location.href, { ...filters, q: query.value.trim() })
  if (url.hash.startsWith('#work-')) url.hash = ''
  if (url.href !== location.href) history[method](null, '', url)
}

function applyFilters(changes: Partial<Omit<DirectoryFilters, 'q'>>) {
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
    if (key !== filters.category) applyFilters({ category: key, scene: [] })
  })
  return { key, button, number }
})

const scenes = (['', ...sceneKeys] as (TopologyScene | '')[]).map(key => {
  const { button, number } = countButton(sceneList, key ? topologyScenes[key] : '全部场景')
  button.addEventListener('click', () => {
    const enabled = key && !filters.scene.includes(key)
    applyFilters({
      scene: key ? sceneKeys.filter(scene => scene === key ? enabled : filters.scene.includes(scene)) : [],
    })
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
  industrial: ['liquid-rack', 'trench-drain', 'standby-power'],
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

function updateScope({ kind, asset }: { kind: boolean; asset: boolean }) {
  const chips: HTMLButtonElement[] = []
  function chip(label: string, changes: Partial<Omit<DirectoryFilters, 'q'>>) {
    const button = document.createElement('button')
    button.type = 'button'
    button.textContent = label + ' ×'
    button.setAttribute('aria-label', '清除筛选 · ' + label)
    button.addEventListener('click', () => {
      const adjacent = button.nextElementSibling ?? button.previousElementSibling
      const adjacentLabel = adjacent?.getAttribute('aria-label')
      applyFilters(changes)
      const next = [...scope.querySelectorAll('button')].find(item => item.getAttribute('aria-label') === adjacentLabel)
      const focus = next ?? collection
      focus.focus({ preventScroll: true })
    })
    chips.push(button)
  }
  for (const key of filters.scene) {
    chip(topologyScenes[key], { scene: filters.scene.filter(scene => scene !== key) })
  }
  if (kind && filters.kind) chip(kindLabels[filters.kind], { kind: '' })
  if (filters.style) chip(styleFamilies[filters.style].label, { style: '' })
  if (filters.method) chip(interactionPatterns[filters.method], { method: '' })
  if (asset && filters.asset) chip(modelAssetLabel, { asset: '' })
  scope.replaceChildren(...chips)
  scope.hidden = chips.length === 0
}

function render() {
  const term = query.value.trim()
  const allMatches = searchWorks(term)
  const candidates = allMatches.filter(work => (!filters.kind || work.kind === filters.kind) && (!filters.asset || work.modelAsset))
  const inCategory = (work: Design) => !filters.category || work.category === filters.category
  const inScene = (work: Design) => inCategory(work)
    && (!filters.scene.length || Boolean(work.topologyScene && filters.scene.includes(work.topologyScene)))
  const hasStyle = (work: Design) => !filters.style || work.styleFamilies?.includes(filters.style)
  const hasMethod = (work: Design) => !filters.method || work.interactionPatterns?.includes(filters.method)
  const matched = candidates.filter(work => hasStyle(work) && hasMethod(work))
  const withinScene = candidates.filter(inScene)
  const entries = matched.filter(inScene)
  const category = filters.category ? categories[filters.category].label : ''
  const kind = filters.kind ? kindLabels[filters.kind] : ''
  const title = category || (term ? '“' + term + '”的搜索结果' : kind ? kind + '作品' : filters.asset ? modelAssetLabel : '全部作品')
  const scopeKind = Boolean(category || term)
  const scopeAsset = title !== modelAssetLabel
  heading.textContent = title
  mobileCategory.textContent = category || '全部作品'
  count.textContent = entries.length + ' 件'
  resultStatus.textContent = [
    title,
    term && category ? '搜索“' + term + '”' : '',
    ...filters.scene.map(key => topologyScenes[key]),
    scopeKind ? kind : '',
    filters.style ? styleFamilies[filters.style].label : '',
    filters.method ? interactionPatterns[filters.method] : '',
    scopeAsset && filters.asset ? modelAssetLabel : '',
    entries.length + ' 件作品',
  ].filter(Boolean).join('，')
  updateScope({ kind: scopeKind, asset: scopeAsset })

  for (const { key, button, number } of groups) {
    button.setAttribute('aria-pressed', String(key === filters.category))
    number.textContent = String(key ? matched.filter(work => work.category === key).length : matched.length)
  }
  sceneList.hidden = filters.category !== topology
  const inParent = matched.filter(inCategory)
  for (const { key, button, number } of scenes) {
    button.setAttribute('aria-pressed', String(key ? filters.scene.includes(key) : !filters.scene.length))
    number.textContent = String(key ? inParent.filter(work => work.topologyScene === key).length : inParent.length)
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
  patternToggle.dataset.active = String(Boolean(filters.method))
  patternToggle.setAttribute('aria-label', filters.method ? '交互手法 · ' + interactionPatterns[filters.method] : '按交互手法筛选')
  setPatterns(false)
  for (const input of kindInputs) input.checked = input.value === filters.kind
  assetToggle.checked = Boolean(filters.asset)
  clearQuery.hidden = !query.value
  works.replaceChildren(...entries.map(workCard))
  empty.hidden = entries.length !== 0
  if (!empty.hidden) {
    const canBroaden = Boolean(term && allMatches.length)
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
  const selected = new Set(params.getAll('scene'))
  filters.category = categoryKeys.find(key => key === params.get('category')) ?? (sceneKeys.some(key => selected.has(key)) ? topology : '')
  filters.scene = filters.category === topology ? sceneKeys.filter(key => selected.has(key)) : []
  filters.style = visualOptions.find(option => option.key === params.get('style'))?.key ?? ''
  filters.method = methods.find(option => option.key === params.get('method'))?.key ?? ''
  const kind = params.get('kind')
  filters.kind = kind === 'page' || kind === 'component' ? kind : ''
  filters.asset = params.get('asset') === 'glb' ? 'glb' : ''
  query.value = params.get('q') ?? ''
  closeIndex()
  stylePicker.open = false
  render()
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
  if (reset.value !== 'broaden') query.value = ''
  applyFilters({ category: '', scene: [], kind: '', style: '', method: '', asset: '' })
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

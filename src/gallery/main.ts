import { catalog, type Design } from '../catalog'
import { categories, interactionPatterns, kindLabels, styleFamilies, type Category, type StyleFamily } from '../../designs/types'
import './styles.css'

const collection = document.querySelector<HTMLElement>('#collection')!
const works = document.querySelector<HTMLUListElement>('#works')!
const categoryList = document.querySelector<HTMLElement>('#category-list')!
const toggle = document.querySelector<HTMLButtonElement>('#index-toggle')!
const mobileCategory = document.querySelector<HTMLElement>('#mobile-category')!
const heading = document.querySelector<HTMLElement>('#heading')!
const count = document.querySelector<HTMLElement>('#count')!
const scope = document.querySelector<HTMLElement>('#scope')!
const resultStatus = document.querySelector<HTMLElement>('#result-status')!
const query = document.querySelector<HTMLInputElement>('#query')!
const clearQuery = document.querySelector<HTMLButtonElement>('#clear-query')!
const empty = document.querySelector<HTMLElement>('#empty')!
const emptyMessage = empty.querySelector('p')!
const reset = document.querySelector<HTMLButtonElement>('#reset')!
const kindButtons = [...document.querySelectorAll<HTMLButtonElement>('#kinds button')]
const stylePicker = document.querySelector<HTMLDetailsElement>('#style-picker')!
const styleTrigger = stylePicker.querySelector('summary')!
const styleLabel = document.querySelector<HTMLElement>('#style-label')!
const styleOptions = document.querySelector<HTMLElement>('#style-options')!
const allStyles = document.querySelector<HTMLButtonElement>('#all-styles')!
const populated = new Set(catalog.map(work => work.category))
const categoryKeys = (Object.keys(categories) as Category[]).filter(key => populated.has(key))
type Group = Category | ''
type Kind = Design['kind'] | ''
let group: Group = ''
let kind: Kind = ''
let style: StyleFamily | '' = ''

// Open the collection with a cross-section of the archive, then list other entries by title.
const opening = ['frame-room', 'margin-notes', 'image-weight', 'rain-index', 'shift-slip', 'cron-calendar', 'punch-tune', 'rack-gauge']
const rank = (id: string) => opening.includes(id) ? opening.indexOf(id) : opening.length
const ordered = [...catalog].sort((a, b) => rank(a.id) - rank(b.id) || a.title.localeCompare(b.title, 'zh-CN'))

function normalize(text: string) {
  return text.normalize('NFKC').toLowerCase().trim()
}

function designLabels(work: Design) {
  return [
    ...(work.styles ?? []),
    ...(work.styleFamilies ?? []).map(key => styleFamilies[key].label),
    ...(work.interactionPatterns ?? []).map(key => interactionPatterns[key]),
  ]
}

const searchIndex = ordered.map(work => {
  const primary = [work.title, work.scene].map(normalize)
  const tags = normalize([
    work.id, kindLabels[work.kind], ...designLabels(work), ...(work.keywords ?? []),
  ].join(' '))
  const category = categories[work.category]
  const categoryTerms = [category.label, ...('keywords' in category ? category.keywords : [])]
  const fullText = [...primary, tags, normalize(categoryTerms.join(' ')), normalize(work.caption ?? '')].join(' ')
  return { work, primary, tags, fullText }
})

function searchWorks(term: string) {
  if (!term) return ordered
  const words = term.split(/\s+/)
  const matches = []
  for (const { work, primary, tags, fullText } of searchIndex) {
    if (!words.every(word => fullText.includes(word))) continue
    const primaryHits = words.filter(word => primary.some(field => field.includes(word))).length
    const tagHits = words.filter(word => tags.includes(word)).length
    matches.push({ work, exact: primary.includes(term), primaryHits, tagHits })
  }
  // Stable sort preserves editorial order among equally relevant works.
  matches.sort((a, b) => Number(b.exact) - Number(a.exact)
    || b.primaryHits - a.primaryHits || b.tagHits - a.tagHits)
  return matches.map(match => match.work)
}

function workCard(work: Design) {
  const item = document.createElement('li')
  const link = document.createElement('a')
  link.id = 'work-' + work.id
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
  const heading = document.createElement('div')
  heading.className = 'card-heading'
  const title = document.createElement('h3')
  title.textContent = work.title
  const kind = document.createElement('span')
  kind.className = 'card-kind'
  kind.textContent = kindLabels[work.kind]
  heading.append(title, kind)
  link.append(heading)
  if (work.caption) {
    const caption = document.createElement('p')
    caption.textContent = work.caption
    link.append(caption)
  }

  const meta = document.createElement('div')
  meta.className = 'card-meta'
  const category = document.createElement('span')
  category.className = 'card-category'
  const categoryLabel = document.createElement('span')
  categoryLabel.className = 'sr'
  categoryLabel.textContent = '场景分类：'
  const [firstPart, ...otherParts] = categories[work.category].label.split('与')
  category.append(categoryLabel, firstPart)
  for (const part of otherParts) category.append('与', document.createElement('wbr'), part)
  meta.append(category)
  if (work.styleFamilies?.length) {
    const styles = document.createElement('dl')
    styles.className = 'card-styles'
    const label = document.createElement('dt')
    label.className = 'sr'
    label.textContent = '视觉风格'
    styles.append(label)
    for (const key of work.styleFamilies) {
      const name = document.createElement('dd')
      name.textContent = styleFamilies[key].label
      styles.append(name)
    }
    meta.append(styles)
  }
  link.append(meta)
  item.append(link)
  return item
}

function storeFilters(method: 'pushState' | 'replaceState') {
  const url = new URL(location.href)
  if (url.hash.startsWith('#work-')) url.hash = ''
  for (const [key, value] of [['category', group], ['kind', kind], ['style', style], ['q', query.value.trim()]]) {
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

function chooseStyle(key: StyleFamily | '') {
  style = key
  stylePicker.open = false
  styleTrigger.focus()
  storeFilters('pushState')
  render()
}

function buildStyleOptions() {
  const options = []
  for (const key of Object.keys(styleFamilies) as StyleFamily[]) {
    const members = ordered.filter(work => work.styleFamilies?.includes(key))
    if (!members.length) continue
    const button = document.createElement('button')
    button.type = 'button'
    const preview = document.createElement('span')
    preview.className = 'style-preview'
    for (const work of members.filter(work => work.cover).slice(0, 2)) {
      const img = document.createElement('img')
      img.alt = ''
      img.src = work.cover!
      preview.append(img)
    }
    const text = document.createElement('span')
    const label = document.createElement('strong')
    label.textContent = styleFamilies[key].label
    const description = document.createElement('small')
    description.textContent = styleFamilies[key].description
    text.append(label, description)
    const number = document.createElement('span')
    number.className = 'number'
    button.append(preview, text, number)
    button.addEventListener('click', () => chooseStyle(key))
    styleOptions.append(button)
    options.push({ key, button, number })
  }
  return options
}
const visualOptions = buildStyleOptions()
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

const searchBox = query.closest<HTMLElement>('.search')!
const patternPanel = document.querySelector<HTMLElement>('#pattern-panel')!
const patternOptions = document.querySelector<HTMLElement>('#pattern-options')!
for (const label of Object.values(interactionPatterns)) {
  const button = document.createElement('button')
  button.type = 'button'
  button.textContent = label
  button.value = label
  button.addEventListener('click', () => {
    query.value = label
    storeFilters('pushState')
    render()
    document.querySelector<HTMLElement>('#collection')!.focus({ preventScroll: true })
  })
  patternOptions.append(button)
}

function showPatterns() {
  patternPanel.hidden = Boolean(query.value.trim()) || !patternOptions.querySelector('button:not([hidden])')
}
query.addEventListener('focus', showPatterns)
query.addEventListener('click', showPatterns)
query.addEventListener('keydown', event => {
  if (event.key !== 'ArrowDown' || event.isComposing) return
  showPatterns()
  if (!patternPanel.hidden) {
    event.preventDefault()
    patternOptions.querySelector<HTMLButtonElement>('button:not([hidden])')?.focus()
  }
})
searchBox.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !patternPanel.hidden) {
    event.preventDefault()
    query.focus()
    patternPanel.hidden = true
  }
})
searchBox.addEventListener('focusout', event => {
  if (event.relatedTarget && !searchBox.contains(event.relatedTarget as Node)) patternPanel.hidden = true
})
document.addEventListener('pointerdown', event => {
  if (!searchBox.contains(event.target as Node)) patternPanel.hidden = true
})

function render() {
  const term = normalize(query.value)
  const allMatches = searchWorks(term)
  const candidates = kind ? allMatches.filter(work => work.kind === kind) : allMatches
  const withinGroup = group ? candidates.filter(work => work.category === group) : candidates
  const selectedStyle = style
  const matched = selectedStyle ? candidates.filter(work => work.styleFamilies?.includes(selectedStyle)) : candidates
  const entries = group ? matched.filter(work => work.category === group) : matched
  const facets = [
    group ? categories[group].label : '',
    style ? styleFamilies[style].label : '',
    kind ? kindLabels[kind] : '',
  ].filter(Boolean)
  const title = term ? '“' + query.value.trim() + '”的搜索结果' : facets[0] ?? '全部作品'
  const additional = term ? facets : facets.slice(1)
  heading.textContent = title
  scope.textContent = additional.join(' · ')
  scope.hidden = !additional.length
  styleLabel.textContent = style ? styleFamilies[style].label : '找风格'
  styleTrigger.setAttribute('aria-label', style ? '视觉风格：' + styleFamilies[style].label : '找风格')
  allStyles.setAttribute('aria-pressed', String(!style))
  for (const { key, button, number } of visualOptions) {
    const available = withinGroup.filter(work => work.styleFamilies?.includes(key)).length
    button.setAttribute('aria-pressed', String(key === style))
    button.disabled = available === 0 && key !== style
    number.textContent = String(available)
  }
  mobileCategory.textContent = group ? categories[group].label : '全部作品'
  count.textContent = entries.length + ' 件'
  resultStatus.textContent = [title, ...additional, entries.length + ' 件作品'].join('，')
  for (const { key, button, number } of groups) {
    button.setAttribute('aria-pressed', String(key === group))
    number.textContent = String(key ? matched.filter(work => work.category === key).length : matched.length)
  }
  for (const button of kindButtons) button.setAttribute('aria-pressed', String(button.value === kind))
  for (const button of patternOptions.querySelectorAll('button')) {
    button.hidden = !entries.some(work => work.interactionPatterns?.some(key => interactionPatterns[key] === button.value))
  }
  patternPanel.hidden = true
  clearQuery.hidden = !query.value
  works.replaceChildren(...entries.map(workCard))
  empty.hidden = entries.length !== 0
  if (!empty.hidden) {
    const canBroaden = Boolean(term && allMatches.length)
    emptyMessage.textContent = canBroaden
      ? '当前筛选范围内没有匹配项，整个目录里有 ' + allMatches.length + ' 件作品符合这个关键词。'
      : '试试其他关键词，或查看全部作品。'
    reset.textContent = canBroaden ? '保留关键词，搜索全部作品' : '查看全部作品'
    reset.value = canBroaden ? 'broaden' : 'reset'
  }
}

function readLocation() {
  const url = new URL(location.href)
  const params = url.searchParams
  const formerTopic = params.get('topic')
  if (formerTopic === 'topology-digital-twins') {
    params.set('category', formerTopic)
    params.delete('topic')
    history.replaceState(history.state, '', url)
  }
  group = categoryKeys.find(key => key === params.get('category')) ?? ''
  style = visualOptions.find(option => option.key === params.get('style'))?.key ?? ''
  const type = params.get('kind')
  kind = type === 'page' || type === 'component' ? type : ''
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
reset.addEventListener('click', () => {
  if (reset.value !== 'broaden') query.value = ''
  group = ''
  kind = ''
  style = ''
  storeFilters('pushState')
  render()
  collection.focus()
})
window.addEventListener('popstate', readLocation)
readLocation()

// Works link back to their own card within the original set of results.
if (location.hash.startsWith('#work-')) {
  const card = document.getElementById(location.hash.slice(1))
  if (card && works.contains(card)) {
    card.focus({ preventScroll: true })
    card.scrollIntoView({ block: 'nearest' })
  }
}

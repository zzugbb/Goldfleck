import { categories, interactionPatterns, kindLabels, styleFamilies, type DesignMeta } from '../../designs/types'
import styles from './work-tags.css?inline'

function directoryLink(param: 'category' | 'kind' | 'style' | 'q', value: string, label = value) {
  const link = document.createElement('a')
  const target = new URL('../../', location.href)
  target.searchParams.set(param, value)
  link.href = target.href
  link.textContent = label
  link.title = param === 'q' ? '搜索「' + label + '」' : '浏览「' + label + '」作品'
  return link
}

function appendField(list: HTMLDListElement, label: string, ...links: HTMLAnchorElement[]) {
  if (!links.length) return
  const field = document.createElement('div')
  const term = document.createElement('dt')
  term.textContent = label
  const values = document.createElement('dd')
  values.append(...links)
  field.append(term, values)
  list.append(field)
}

export function showWorkTags(work: DesignMeta) {
  // Each work supplies its own colors. Isolate the directory typography and layout.
  const host = document.createElement('section')
  host.id = 'work-tags'
  host.setAttribute('aria-label', '作品标签')
  const root = host.attachShadow({ mode: 'open' })
  const css = document.createElement('style')
  css.textContent = styles
  const block = document.createElement('div')
  block.className = 'tags'
  const heading = document.createElement('h2')
  heading.textContent = '作品标签'

  const facets = document.createElement('dl')
  facets.className = 'facets'
  appendField(facets, '作品类型', directoryLink('kind', work.kind, kindLabels[work.kind]))
  appendField(facets, '任务分类', directoryLink('category', work.category, categories[work.category].label))
  appendField(facets, '视觉风格', ...(work.styleFamilies ?? []).map(key => directoryLink('style', key, styleFamilies[key].label)))
  appendField(facets, '交互手法', ...(work.interactionPatterns ?? []).map(key => directoryLink('q', interactionPatterns[key])))

  const details = document.createElement('dl')
  details.className = 'details'
  appendField(details, '使用场景', directoryLink('q', work.scene))
  appendField(details, '风格细节', ...(work.styles ?? []).map(label => directoryLink('q', label)))

  block.append(heading, facets, details)
  root.append(css, block)
  document.body.append(host)
}

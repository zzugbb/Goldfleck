import { categories, interactionPatterns, styleFamilies, type DesignMeta } from '../../designs/types'
import styles from './work-tags.css?inline'

function directoryLink(param: 'category' | 'kind' | 'style' | 'q', value: string, label = value) {
  const link = document.createElement('a')
  const target = new URL('../../', location.href)
  target.searchParams.set(param, value)
  link.href = target.href
  link.textContent = label
  link.title = param === 'q' ? '搜索「' + label + '」' : '浏览「' + label + '」作品'
  if (param === 'q') link.className = 'keyword'
  return link
}

export function showWorkTags(work: DesignMeta) {
  // Keep work-specific typography and element styles outside the gallery footer.
  const host = document.createElement('section')
  host.setAttribute('aria-label', '作品标签')
  const root = host.attachShadow({ mode: 'open' })
  const css = document.createElement('style')
  css.textContent = styles
  const block = document.createElement('div')
  block.className = 'tags'

  const header = document.createElement('header')
  const heading = document.createElement('h2')
  heading.textContent = '作品标签'
  header.append(heading, directoryLink('kind', work.kind, work.kind === 'page' ? '页面' : '组件'))

  const list = document.createElement('dl')
  function addGroup(label: string, ...lines: Node[][]) {
    const group = document.createElement('div')
    const term = document.createElement('dt')
    term.textContent = label
    group.append(term)
    for (const nodes of lines) {
      if (!nodes.length) continue
      const values = document.createElement('dd')
      values.append(...nodes)
      group.append(values)
    }
    if (group.childElementCount > 1) list.append(group)
  }

  const separator = document.createElement('span')
  separator.textContent = '›'
  separator.setAttribute('aria-hidden', 'true')
  addGroup('用在哪里', [
    directoryLink('category', work.category, categories[work.category].label),
    separator,
    directoryLink('q', work.scene),
  ])
  addGroup('视觉风格',
    (work.styleFamilies ?? []).map(key => directoryLink('style', key, styleFamilies[key].label)),
    (work.styles ?? []).map(label => directoryLink('q', label)),
  )
  addGroup('交互手法', (work.interactionPatterns ?? []).map(key => directoryLink('q', interactionPatterns[key])))
  block.append(header, list)
  root.append(css, block)
  document.body.append(host)
}

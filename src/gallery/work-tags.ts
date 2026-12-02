import { categories, interactionPatterns, styleFamilies, type DesignMeta } from '../../designs/types'
import styles from './work-tags.css?inline'

export function showWorkTags(work: DesignMeta) {
  // Works provide their own typography and styles for links, lists and headers.
  const host = document.createElement('section')
  host.setAttribute('aria-label', '作品标签')
  const root = host.attachShadow({ mode: 'open' })
  const css = document.createElement('style')
  css.textContent = styles
  const heading = document.createElement('h2')
  heading.textContent = '作品标签'
  const list = document.createElement('dl')

  function addGroup(label: string, param: string, tags: readonly (readonly [string, string])[]) {
    if (!tags.length) return
    const group = document.createElement('div')
    const term = document.createElement('dt')
    term.textContent = label
    const values = document.createElement('dd')
    for (const [key, text] of tags) {
      const link = document.createElement('a')
      const target = new URL('../../', location.href)
      target.searchParams.set(param, key)
      link.href = target.href
      link.textContent = text
      values.append(link)
    }
    group.append(term, values)
    list.append(group)
  }

  addGroup('场景分类', 'category', [[work.category, categories[work.category].label]])
  addGroup('作品类型', 'kind', [[work.kind, work.kind === 'page' ? '页面' : '组件']])
  addGroup('使用场景', 'q', [[work.scene, work.scene]])
  addGroup('视觉方向', 'style', (work.styleFamilies ?? []).map(key => [key, styleFamilies[key].label]))
  addGroup('风格细节', 'q', (work.styles ?? []).map(style => [style, style]))
  addGroup('交互手法', 'q', (work.interactionPatterns ?? []).map(key => [interactionPatterns[key], interactionPatterns[key]]))
  const block = document.createElement('div')
  block.className = 'tags'
  block.append(heading, list)
  root.append(css, block)
  document.body.append(host)
}

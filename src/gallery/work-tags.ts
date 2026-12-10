import { categories, interactionPatterns, kindLabels, modelAssetLabel, styleFamilies, topologyScenes, type DesignMeta } from '../../designs/types'
import { workRecords } from '../work-records'
import { directoryUrl, type DirectoryFilters } from './directory-params'
import styles from './work-tags.css?inline'

function directoryLink(filters: Partial<DirectoryFilters>, label: string) {
  const link = document.createElement('a')
  link.href = directoryUrl(new URL('../../', location.href), filters).href
  link.textContent = label
  link.title = filters.q ? '搜索「' + label + '」' : '浏览「' + label + '」作品'
  return link
}

function appendField(
  list: HTMLDListElement,
  label: string,
  links: HTMLAnchorElement[],
  detail?: { label: string; links: HTMLAnchorElement[] },
) {
  if (!links.length && !detail?.links.length) return
  const field = document.createElement('div')
  const term = document.createElement('dt')
  term.textContent = label
  field.append(term)

  if (links.length) {
    const values = document.createElement('dd')
    values.className = 'values'
    values.append(...links)
    field.append(values)
  }
  if (detail?.links.length) {
    const secondary = document.createElement('dd')
    secondary.className = 'detail'
    const name = document.createElement('span')
    name.textContent = detail.label
    const items = document.createElement('span')
    items.className = 'detail-links'
    items.append(...detail.links)
    secondary.append(name, items)
    field.append(secondary)
  }
  list.append(field)
}

export function showWorkTags(work: DesignMeta) {
  // Each work supplies its own colors. Isolate the directory typography and layout.
  const host = document.createElement('section')
  host.id = 'work-tags'
  host.setAttribute('aria-label', '作品标签与相关作品')
  const root = host.attachShadow({ mode: 'open' })
  const css = document.createElement('style')
  css.textContent = styles
  const block = document.createElement('div')
  block.className = 'tags'
  const heading = document.createElement('h2')
  heading.textContent = '作品标签'

  const facets = document.createElement('dl')
  facets.className = 'facets'
  appendField(facets, '作品类型', [directoryLink({ kind: work.kind }, kindLabels[work.kind])])
  const sceneLinks = [directoryLink({ category: work.category }, categories[work.category].label)]
  if (work.topologyScene) {
    sceneLinks.push(directoryLink({ category: work.category, scene: [work.topologyScene] }, topologyScenes[work.topologyScene]))
  }
  appendField(facets, '场景分类', sceneLinks, {
    label: '使用场景',
    links: [directoryLink({ q: work.scene }, work.scene)],
  })
  appendField(facets, '视觉风格',
    (work.styleFamilies ?? []).map(key => directoryLink({ style: key }, styleFamilies[key].label)), {
      label: '风格细节',
      links: (work.styles ?? []).map(label => directoryLink({ q: label }, label)),
    })
  appendField(facets, '交互手法', (work.interactionPatterns ?? []).map(key => directoryLink({ method: key }, interactionPatterns[key])))
  if (work.modelAsset) {
    const asset = document.createElement('a')
    asset.href = work.modelAsset.anchor
    asset.textContent = work.modelAsset.contents
    asset.setAttribute('aria-label', '前往模型下载 · ' + work.modelAsset.contents)
    appendField(facets, '模型资源', [directoryLink({ asset: 'glb' }, modelAssetLabel)], {
      label: '下载内容',
      links: [asset],
    })
  }

  block.append(heading, facets)
  if (work.caption) {
    const description = document.createElement('p')
    description.className = 'work-caption'
    description.textContent = work.caption
    block.insertBefore(description, facets)
  }
  const related = document.createElement('ul')
  related.className = 'related-works'
  for (const entry of work.related ?? []) {
    const target = workRecords.get(entry.id)
    if (!target || target === work) continue
    const item = document.createElement('li')
    const link = document.createElement('a')
    link.href = new URL('../' + encodeURIComponent(entry.id) + '/', location.href).href
    link.textContent = target.title
    const reason = document.createElement('p')
    reason.textContent = entry.reason
    item.append(link, reason)
    related.append(item)
  }
  if (related.childElementCount) {
    const relatedHeading = document.createElement('h2')
    relatedHeading.className = 'related-heading'
    relatedHeading.textContent = '相关作品'
    block.append(relatedHeading, related)
  }
  root.append(css, block)
  document.body.append(host)
}

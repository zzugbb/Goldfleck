import { categories, interactionPatterns, kindLabels, styleFamilies, topologyScenes, type DesignMeta } from '../../designs/types'
import titles from 'virtual:work-titles'
import { relatedUrl } from './return-link'
import { directoryUrl, type DirectoryFilters } from './directory-params'
import styles from './work-tags.css?inline'

const previews = import.meta.glob<string>('/designs/*/cover-small.webp', { eager: true, query: '?url', import: 'default' })
const repo = 'https://github.com/zzugbb/Goldfleck'

function link(href: string, text: string) {
  const anchor = document.createElement('a')
  anchor.href = href
  anchor.textContent = text
  return anchor
}

function directory(filters: Partial<DirectoryFilters>, label: string) {
  return link(directoryUrl(new URL('../../', location.href), filters).href, label)
}

export function showWorkTags(work: DesignMeta, id: string) {
  // Keep the work's palette while isolating the shared navigation from its CSS.
  const host = document.createElement('section')
  host.id = 'work-tags'
  host.setAttribute('aria-label', '作品说明与相关作品')
  const root = host.attachShadow({ mode: 'open' })
  const css = document.createElement('style')
  css.textContent = styles
  const block = document.createElement('div')
  block.className = 'tags'
  const info = document.createElement('div')
  const heading = document.createElement('h2')
  heading.textContent = '作品说明'
  const caption = document.createElement('p')
  caption.textContent = work.caption || work.scene
  const resources = document.createElement('nav')
  resources.setAttribute('aria-label', '作品资料')
  resources.append(
    link(repo + '/tree/main/designs/' + id, '查看源码'),
    link(repo + '/blob/main/designs/' + id + '/README.md', '复用说明'),
    link(repo + '/blob/main/ASSETS.md', '素材与授权'),
  )
  info.append(heading, caption, resources)

  const facets = document.createElement('dl')
  function row(label: string, links: HTMLAnchorElement[]) {
    if (!links.length) return
    const dt = document.createElement('dt')
    dt.textContent = label
    const dd = document.createElement('dd')
    dd.append(...links)
    facets.append(dt, dd)
  }
  const type = [directory({ kind: work.kind }, kindLabels[work.kind])]
  if (work.modelAsset) type.push(directory({ asset: 'glb' }, '可下载 GLB'))
  row('类型', type)
  const category = [directory({ category: work.category }, categories[work.category].label)]
  if (work.topologyScene) category.push(directory({ category: work.category, scene: work.topologyScene }, topologyScenes[work.topologyScene]))
  category.push(directory({ q: work.scene }, work.scene))
  row('场景', category)
  const visual = (work.styleFamilies ?? []).map(key => directory({ style: key }, styleFamilies[key].label))
  for (const style of work.styles ?? []) visual.push(directory({ q: style }, style))
  row('风格', visual)
  row('交互', (work.interactionPatterns ?? []).map(key => directory({ method: key }, interactionPatterns[key])))
  block.append(info, facets)

  const related = document.createElement('ul')
  for (const entry of work.related ?? []) {
    if (!titles[entry.id]) continue
    const item = document.createElement('li')
    const anchor = link(relatedUrl(entry.id).href, titles[entry.id])
    const preview = previews['/designs/' + entry.id + '/cover-small.webp']
    if (preview) {
      const image = document.createElement('img')
      image.alt = ''
      image.loading = 'lazy'
      image.src = preview
      image.width = 128
      image.height = 72
      anchor.prepend(image)
    }
    const reason = document.createElement('p')
    reason.textContent = entry.reason
    item.append(anchor, reason)
    related.append(item)
  }
  if (related.childElementCount) {
    const title = document.createElement('h2')
    title.textContent = '相关作品'
    block.append(title, related)
  }
  root.append(css, block)
  document.body.append(host)
}

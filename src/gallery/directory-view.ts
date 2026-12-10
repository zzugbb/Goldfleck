import { categories, interactionPatterns, kindLabels, modelAssetLabel, styleFamilies, topologyScenes } from '../../designs/types.ts'
import type { DirectoryFilters } from './directory-params.ts'

export function directoryView(filters: DirectoryFilters) {
  const term = filters.q.trim()
  const category = filters.category ? categories[filters.category].label : ''
  const kind = filters.kind ? kindLabels[filters.kind] : ''
  const title = category || (term ? '“' + term + '”的搜索结果' : kind ? kind + '作品' : '全部作品')
  const chips: { label: string; changes: Partial<DirectoryFilters> }[] = []
  if (term && category) chips.push({ label: '关键词「' + term + '」', changes: { q: '' } })
  for (const key of filters.scene) {
    chips.push({ label: topologyScenes[key], changes: { scene: filters.scene.filter(scene => scene !== key) } })
  }
  if (kind && (category || term)) chips.push({ label: kind, changes: { kind: '' } })
  if (filters.style) chips.push({ label: styleFamilies[filters.style].label, changes: { style: '' } })
  if (filters.method) chips.push({ label: interactionPatterns[filters.method], changes: { method: '' } })
  if (filters.asset) chips.push({ label: modelAssetLabel, changes: { asset: '' } })
  return { title, chips }
}

import { categories, interactionPatterns, kindLabels, modelAssetLabel, styleFamilies, topologyScenes } from '../../designs/types.ts'
import { bySize, sortOptions, type DirectoryFilters, type SortKey } from './directory-params.ts'
import { modelKeys, modelOptions, totalBytes, type ModelWork } from './models.ts'

export function directoryView(filters: DirectoryFilters) {
  const term = filters.q.trim()
  const category = filters.category ? categories[filters.category].label : ''
  const kind = filters.kind ? kindLabels[filters.kind] : ''
  const title = category || (term ? '“' + term + '”的搜索结果' : kind ? kind + '作品' : '全部作品')
  const activeModels = modelKeys.filter(key => filters[key])
  const sort = filters.sort ? sortOptions[filters.sort] : term ? '相关性优先' : '默认推荐'
  const status = [
    title, category && term, (category || term) && kind,
    filters.scene && topologyScenes[filters.scene], filters.style && styleFamilies[filters.style].label,
    filters.method && interactionPatterns[filters.method], filters.asset && modelAssetLabel,
    ...activeModels.map(key => (modelOptions[key] as Record<string, string>)[filters[key]]), sort,
  ].filter(Boolean).join('，')
  const count = [filters.scene, filters.kind, filters.asset, filters.style, filters.method].filter(Boolean).length
  return { title, status, sort, modelCount: activeModels.length, canReset: count > 1 || activeModels.length > 0 }
}

type Entry = ModelWork & { title: string; added?: number; updated?: number }
export function orderWorks(works: Entry[], sort: SortKey) {
  if (!sort) return
  if (bySize(sort)) works.sort((a, b) => (totalBytes(a) - totalBytes(b)) * (sort === 'small' ? 1 : -1))
  else if (sort === 'name') works.sort((a, b) => a.title.localeCompare(b.title, 'zh-CN', { numeric: true }))
  else {
    const key = sort === 'updated' ? 'updated' : 'added'
    const direction = sort === 'oldest' ? 1 : -1
    works.sort((a, b) => {
      const left = a[key], right = b[key]
      if (!left || !right) return Number(Boolean(right)) - Number(Boolean(left))
      return (left - right) * direction
    })
  }
}

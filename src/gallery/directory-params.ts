import type { Category, DesignMeta, InteractionPattern, StyleFamily, TopologyScene } from '../../designs/types'

export type DirectoryFilters = {
  category: Category | ''
  scene: readonly TopologyScene[]
  kind: DesignMeta['kind'] | ''
  style: StyleFamily | ''
  method: InteractionPattern | ''
  asset: 'glb' | ''
  q: string
}

export const filterKeys = ['category', 'scene', 'kind', 'style', 'method', 'asset', 'q'] as const

export function directoryUrl(base: string | URL, filters: Partial<DirectoryFilters>) {
  const url = new URL(base)
  for (const key of filterKeys) {
    url.searchParams.delete(key)
    if (key === 'scene') {
      for (const scene of filters.scene ?? []) url.searchParams.append(key, scene)
      continue
    }
    const value = filters[key]
    if (value) url.searchParams.set(key, value)
  }
  return url
}

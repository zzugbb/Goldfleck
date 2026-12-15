import type { Category, DesignMeta, InteractionPattern, StyleFamily, TopologyScene } from '../../designs/types'
import { modelKeys, type ModelFilters } from './models.ts'

export const sortOptions = {
  recent: '最近新增', updated: '最近更新', oldest: '最早收录', name: '名称排序',
  small: '体积升序', large: '体积降序',
} as const
export type SortKey = keyof typeof sortOptions | ''

export type DirectoryFilters = ModelFilters & {
  category: Category | ''
  scene: TopologyScene | ''
  kind: DesignMeta['kind'] | ''
  style: StyleFamily | ''
  method: InteractionPattern | ''
  asset: 'glb' | ''
  sort: SortKey
  q: string
}

export function bySize(sort: SortKey) {
  return sort === 'small' || sort === 'large'
}

export function byDate(sort: SortKey) {
  return sort === 'recent' || sort === 'oldest' || sort === 'updated'
}

export function availableSorts(glb: boolean, dates: boolean) {
  return (Object.keys(sortOptions) as (keyof typeof sortOptions)[])
    .filter(key => (glb || !bySize(key)) && (dates || !byDate(key)))
}

export const filterKeys = ['category', 'scene', 'kind', 'style', 'method', 'asset', ...modelKeys, 'sort', 'q'] as const

export function directoryUrl(base: string | URL, filters: Partial<DirectoryFilters>) {
  const url = new URL(base)
  for (const key of filterKeys) {
    url.searchParams.delete(key)
    const value = filters[key]
    if (value) url.searchParams.set(key, value)
  }
  if (filters.scene === 'campus') url.searchParams.set('scenes', '2')
  else url.searchParams.delete('scenes')
  return url
}

// For old multi-scene links, prefer the original card, then the first scene with results.
export function legacyScene(url: URL, first: TopologyScene, matches: { id: string; topologyScene?: TopologyScene }[]) {
  const allowed = new Set(url.searchParams.getAll('scene'))
  if (allowed.has('campus') && !url.searchParams.has('scenes')) {
    allowed.add('hvac')
    allowed.add('maintenance')
  }
  const target = matches.find(work => url.hash === '#work-' + work.id)?.topologyScene
  if (target && allowed.has(target)) return target
  for (const key of allowed) {
    const scene = matches.find(work => work.topologyScene === key)?.topologyScene
    if (scene) return scene
  }
  return first
}

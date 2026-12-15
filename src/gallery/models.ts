import type { DesignMeta, ModelForm } from '../../designs/types.ts'
import { filenameQuery, normalize } from './search.ts'

export type ModelFile = {
  label: string
  terms: string[]
  anchor: string
  source: string
  name: string
  bytes: number
  triangles: number
  animated: boolean
}

export const modelOptions = {
  form: { unit: '独立设备', part: '零部件', scene: '组合场景' } satisfies Record<ModelForm, string>,
  motion: { animated: '含动画', static: '静态模型' },
  scale: { light: '轻量', standard: '常规', detailed: '精细' },
} as const
export type ModelFilters = { [K in keyof typeof modelOptions]: keyof typeof modelOptions[K] | '' }
export const defaultModels: ModelFilters = { form: '', motion: '', scale: '' }
export const modelKeys = Object.keys(modelOptions) as (keyof ModelFilters)[]
export type ModelWork = Pick<DesignMeta, 'modelAsset'> & { files: ModelFile[] }

export function modelFilters(params: URLSearchParams): ModelFilters {
  const filters = { ...defaultModels }
  if (params.get('asset') === 'glb') {
    for (const key of modelKeys) {
      const value = params.get(key)
      if (value && Object.hasOwn(modelOptions[key], value)) Object.assign(filters, { [key]: value })
    }
  }
  return filters
}

export function modelScale(file: ModelFile, files: ModelFile[]) {
  // Prefer explicitly paired levels of detail over a generic triangle budget.
  if (file.source.endsWith('-lite.glb')) return 'light'
  if (files.some(other => other.source === file.source.replace(/\.glb$/, '-lite.glb'))) return 'detailed'
  return file.triangles <= 50000 ? 'light' : file.triangles > 250000 ? 'detailed' : 'standard'
}

// Recognize file-specific terms before applying facets. A work title or a scene
// can provide context, but must not let another file satisfy a part constraint.
export function matchingFiles(work: ModelWork, filters: ModelFilters, query = '') {
  const form = work.modelAsset?.form
  const filename = filenameQuery(query)
  let matches = work.files
  if (filename) matches = matches.filter(f => [f.name, f.source].some(value => value.toLowerCase() === filename))
  for (const token of normalize(query).split(' ')) {
    if (!token || token.endsWith('.glb')) continue
    if (token === '动画' || token === '含动画') {
      matches = matches.filter(f => f.animated)
      continue
    }
    if (token === '静态' || token === '静态模型') {
      matches = matches.filter(f => !f.animated)
      continue
    }
    const score = (file: ModelFile) => {
      const names = [file.label, ...file.terms, file.source.slice(0, -4), file.name.slice(0, -4)].map(normalize)
      if (names.includes(token)) return 2
      if (token.length >= 2 && [file.label, ...file.terms].some(name =>
        normalize(name).includes(token) || (name.length >= 2 && token.endsWith(normalize(name))))) return 1
      return 0
    }
    const scores = work.files.map(score)
    const best = Math.max(0, ...scores)
    if (best) {
      const selected = work.files.filter((_, index) => scores[index] === best)
      matches = matches.filter(file => selected.includes(file))
    }
  }
  return matches.filter(file =>
    (!filters.form || filters.form === (typeof form === 'string' ? form : form?.[file.source])) &&
    (!filters.motion || file.animated === (filters.motion === 'animated')) &&
    (!filters.scale || filters.scale === modelScale(file, work.files)))
}

export function totalBytes({ files }: ModelWork) {
  return files.reduce((sum, file) => sum + file.bytes, 0)
}

export function fileSize(bytes: number) {
  return bytes < 1e6 ? Math.ceil(bytes / 1000) + ' KB' : (bytes / 1e6).toFixed(2) + ' MB'
}

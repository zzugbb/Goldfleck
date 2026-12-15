import type { DesignMeta, ModelForm } from '../../designs/types.ts'

export type ModelFile = {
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

export function matchingFiles(work: ModelWork, filters: ModelFilters, filename = '') {
  const form = work.modelAsset?.form
  return work.files.filter(file =>
    (!filename || file.name.toLowerCase() === filename || file.source.toLowerCase() === filename) &&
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

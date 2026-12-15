import dates from 'virtual:work-dates'
import files from 'virtual:model-files'
import type { ModelWork } from './gallery/models'
import type { DesignMeta } from '../designs/types'
import { workRecords } from './work-records'

export type Design = DesignMeta & ModelWork & { id: string; added?: number; updated?: number; cover?: string }

const covers = import.meta.glob<string>('/designs/*/cover.jpg', {
  eager: true,
  query: '?url',
  import: 'default',
})

const previews = import.meta.glob<string>('/designs/*/cover-small.webp', {
  eager: true,
  query: '?url',
  import: 'default',
})

export const catalog: Design[] = [...workRecords].map(([id, meta]) => {
  const directory = '/designs/' + id + '/'
  return {
    ...meta,
    id, ...dates[id], files: files[id] ?? [],
    cover: previews[directory + 'cover-small.webp'] ?? covers[directory + 'cover.jpg'],
  }
})

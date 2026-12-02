import type { DesignMeta } from '../designs/types'

export type Design = DesignMeta & { id: string; cover?: string }

const metadata = import.meta.glob<DesignMeta>('/designs/*/design.ts', {
  eager: true,
  import: 'default',
})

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

export const catalog: Design[] = Object.entries(metadata).map(([path, meta]) => {
  const directory = path.slice(0, path.lastIndexOf('/') + 1)
  return {
    ...meta,
    id: path.split('/')[2],
    cover: previews[directory + 'cover-small.webp'] ?? covers[directory + 'cover.jpg'],
  }
})

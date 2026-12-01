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

export const catalog: Design[] = Object.entries(metadata).map(([path, meta]) => ({
  ...meta,
  id: path.split('/')[2],
  cover: covers[path.replace(/design\.ts$/, 'cover.jpg')],
}))

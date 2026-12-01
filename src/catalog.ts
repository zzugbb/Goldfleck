import type { DesignMeta } from '../designs/types'

export type Design = DesignMeta & { id: string }

const metadata = import.meta.glob<DesignMeta>('/designs/*/design.ts', {
  eager: true,
  import: 'default',
})

export const catalog: Design[] = Object.entries(metadata).map(([path, meta]) => ({
  ...meta,
  id: path.split('/')[2],
}))

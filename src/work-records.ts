import type { DesignMeta } from '../designs/types'

const metadata = import.meta.glob<DesignMeta>('/designs/*/design.ts', {
  eager: true,
  import: 'default',
})

export const workRecords = new Map(
  Object.entries(metadata).map(([path, work]) => [path.split('/')[2], work]),
)

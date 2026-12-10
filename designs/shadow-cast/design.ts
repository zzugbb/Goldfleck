import type { DesignMeta } from '../types'

export default {
  title: '影铸',
  englishTitle: 'Shadow Cast',
  category: 'create',
  scene: 'CSS 阴影调校',
  caption: '逐层调节投影，在纸样上看深浅',
  kind: 'component',
  styleFamilies: ['graphic', 'print'],
  interactionPatterns: ['live-preview'],
  styles: ['意式拼贴', '丝网版画'],
  keywords: ['阴影', '光影', '叠层', 'CSS', 'box-shadow'],
  related: [
    { id: 'chroma-still', reason: '把配色和层叠阴影放在两种实时预览里参照' },
  ],
} satisfies DesignMeta

import type { DesignMeta } from '../types'

export default {
  title: '候场',
  englishTitle: 'Cue Room',
  category: 'create',
  scene: '对白排演',
  caption: '从台本选一句对白，回到舞台排演',
  kind: 'page',
  styleFamilies: ['stage', 'image'],
  styles: ['剧场舞美', '台本排印'],
  keywords: ['对话', '剧本', '字幕', '剧情', 'dialogue'],
  interactionPatterns: ['part-locate'],
  related: [
    { id: 'fold-stage', reason: '对照纸片层次和舞台构图在可操作场景里的用法' },
  ],
} satisfies DesignMeta

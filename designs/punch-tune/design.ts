import type { DesignMeta } from '../types'

export default {
  title: '孔乐',
  englishTitle: 'Paper Chime',
  category: 'create',
  scene: '游戏提示音编排',
  caption: '点一下纸带打孔，试听整段提示音',
  kind: 'component',
  styleFamilies: ['object', 'print'],
  styles: ['机械音乐盒', '纸带交互'],
  keywords: ['音序器', '作曲', '节拍', '打孔', 'WAV', 'sequencer'],
  interactionPatterns: ['live-preview'],
  related: [
    { id: 'rain-index', reason: '对照音序编排和环境声切换的试听方式' },
  ],
} satisfies DesignMeta

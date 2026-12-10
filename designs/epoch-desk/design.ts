import type { DesignMeta } from '../types'

export default {
  title: '对时',
  englishTitle: 'Epoch Desk',
  category: 'inspect',
  scene: '日志时间换算',
  caption: '把一个时间戳放到三个时区里对读',
  kind: 'component',
  styleFamilies: ['object'],
  styles: ['机械翻牌', '交通信息设计'],
  keywords: ['时间戳', '翻页钟', 'UTC', 'Unix', 'ISO 8601', 'timestamp'],
  interactionPatterns: ['compare', 'live-preview'],
  related: [
    { id: 'cron-calendar', reason: '用月历视角核对时间配置在实际日期上的落点' },
  ],
} satisfies DesignMeta

import type { DesignMeta } from '../types'

export default {
  title: '寻漏',
  category: 'topology-digital-twins',
  scene: 'CDU 地板下漏液告警定位',
  caption: '从告警定位地板下的检测区，沿感应线回查检测模块',
  kind: 'page',
  styleFamilies: ['diagram'],
  interactionPatterns: ['source-locate', 'live-preview'],
  styles: ['检测分区', '回路标注'],
  keywords: ['Leak Trace', 'CDU', 'LT460', '漏液', '漏水', '检漏绳', '感应线', '地板下', '告警定位'],
} satisfies DesignMeta

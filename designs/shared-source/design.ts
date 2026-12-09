import type { DesignMeta } from '../types'

export default {
  title: '同源',
  category: 'topology-digital-twins',
  scene: '机柜双路供电的上游同源核对',
  caption: '模拟一个上游失电，对照两台双电源机柜，沿各自的 A/B 路找到剩余输入或共用上游',
  kind: 'page',
  styleFamilies: ['diagram', 'object'],
  styles: ['上游关系图', '三维配电剖视', '供电状态对照'],
  interactionPatterns: ['source-locate', 'compare', 'live-preview'],
  keywords: ['A/B', '供电冗余', '同源', 'PDU', '配电柜', '数字孪生', 'GLB'],
} satisfies DesignMeta

import type { DesignMeta } from '../types'

export default {
  title: '旁路',
  category: 'topology-digital-twins',
  scene: 'UPS 检修旁路供电影响预览',
  caption: '切换检修工况，沿三维配电与单线图核对哪些负载仍有电、哪些还保有电池后备',
  kind: 'page',
  styleFamilies: ['diagram', 'object'],
  styles: ['配电单线图', '机房剖视', '线缆与柜体装配'],
  interactionPatterns: ['source-locate', 'compare', 'live-preview'],
  keywords: ['UPS', '检修旁路', '配电', '单线图', '电池柜', '低压', '断电', '数字孪生', '机房', 'GLB'],
} satisfies DesignMeta

import type { DesignMeta } from '../types'

export default {
  title: '旁路',
  englishTitle: 'Maintenance Bypass',
  category: 'topology-digital-twins',
  topologyScene: 'power',
  scene: 'UPS 检修旁路供电核对',
  caption: '切换旁路工况，沿配电模型和单线图核对供电与电池后备',
  kind: 'page',
  styleFamilies: ['diagram'],
  styles: ['配电单线图', '机房剖视', '线缆与柜体装配'],
  interactionPatterns: ['compare', 'route-trace', 'live-preview'],
  keywords: ['UPS', '检修旁路', '配电', '单线图', '电池柜', '低压', '断电', '数字孪生', '机房', 'GLB'],
  modelAsset: {
    form: 'scene',
    anchor: '#download',
    contents: 'UPS 与检修旁路配电区',
  },
  related: [
    { id: 'dual-feed', reason: '对照旁路切换与 A/B 支路失电时的柜级反馈' },
    { id: 'shared-source', reason: '核查两路电源是否依赖同一个上游' },
  ],
} satisfies DesignMeta

import type { DesignMeta } from '../types'

export default {
  title: '同源',
  englishTitle: 'Common Upstream',
  category: 'topology-digital-twins',
  topologyScene: 'power',
  scene: '机柜双路供电同源核对',
  caption: '模拟同一上游失电，沿两台机柜的 A/B 路核对剩余输入',
  kind: 'page',
  styleFamilies: ['diagram'],
  styles: ['上游关系图', '三维配电剖视', '供电状态对照'],
  interactionPatterns: ['compare', 'route-trace'],
  keywords: ['A/B', '供电冗余', '同源', 'PDU', '配电柜', '数字孪生', 'GLB'],
  modelAsset: {
    form: 'scene',
    anchor: '#download',
    contents: '两台机柜与供电分支样板',
  },
  related: [
    { id: 'dual-feed', reason: '先看单支路失电如何映射到整排机柜' },
    { id: 'ups-bypass', reason: '继续核对检修旁路对负载与电池后备的影响' },
  ],
} satisfies DesignMeta

import type { DesignMeta } from '../types'

export default {
  title:'双路',
  englishTitle: 'Dual-feed Distribution',
  category:'topology-digital-twins',
  topologyScene: 'power',
  scene:'机房双路供电失电演练',
  caption:'模拟一条支路失电，沿柜列查看失电、单路和双路状态',
  kind:'page',
  styleFamilies:['diagram'],
  styles:['三维机房','配电母线','双路状态'],
  interactionPatterns:['route-trace', 'live-preview'],
  keywords:['数据中心','供电冗余','A/B 供电','配电柜','插接母线','PDU','断电演练','三维机房','GLB'],
  modelAsset: {
    form: 'scene',
    anchor: '#download',
    contents: '机房双路配电样板',
  },
  related: [
    { id: 'shared-source', reason: '检查两路电源是否来自同一个上游' },
    { id: 'ups-bypass', reason: '继续看检修切换时，哪些负载保留电池后备' },
  ],
} satisfies DesignMeta

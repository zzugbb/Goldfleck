import type { DesignMeta } from '../types'

export default {
  title:'上联',
  englishTitle: 'Ethernet Uplink',
  category:'topology-digital-twins',
  topologyScene: 'racks-network',
  scene:'光纤桥架检修影响预览',
  caption:'点待检修的桥架区段，追到受影响机柜和各自保留的上联',
  kind:'page',
  styleFamilies:['diagram'],
  styles:['三维桥架','光纤路由','端口近景'],
  interactionPatterns:['route-trace', 'part-locate', 'live-preview'],
  keywords: ['机房','上联','光纤','QSFP28','MPO-12','机柜','叶脊网络','布线台账','检修','GLB', '网络拓扑', '机房走线'],
  modelAsset: {
    form: 'scene',
    anchor: '#download',
    contents: '机柜、桥架与光纤样板',
  },
  related: [
    { id: 'rack-wiring', reason: '把桥架上的一条上联追到具体的柜内端口' },
    { id: 'fabric-matrix', reason: '从物理链路切换到节点对之间的带宽核对' },
  ],
} satisfies DesignMeta

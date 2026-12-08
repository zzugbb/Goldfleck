import type { DesignMeta } from '../types'

export default {
  title:'上联',
  category:'topology-digital-twins',
  scene:'光纤桥架检修影响预览',
  caption:'点一段待检修桥架，在三维机房核对哪些上联经过它、每台柜还剩哪条路',
  kind:'page',
  styleFamilies:['diagram','object'],
  styles:['三维桥架','光纤路由','端口近景'],
  interactionPatterns:['live-preview'],
  keywords:['机房','上联','光纤','QSFP28','MPO-12','机柜','叶脊网络','布线台账','检修','GLB'],
} satisfies DesignMeta

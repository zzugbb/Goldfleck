import type { DesignMeta } from '../types'

export default {
  title:'双路',
  category:'topology-digital-twins',
  scene:'机房 A/B 支路失电影响核对',
  caption:'点一条失电支路，在整排机柜里区分失电、仅余一路与仍有双路',
  kind:'page',
  styleFamilies:['diagram','object'],
  styles:['三维机房','配电母线','双路状态'],
  interactionPatterns:['live-preview'],
  keywords:['数据中心','供电冗余','A/B 供电','配电柜','插接母线','PDU','断电演练','三维机房','GLB'],
} satisfies DesignMeta

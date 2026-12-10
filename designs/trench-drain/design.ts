import type { DesignMeta } from '../types'

export default {
  title: '截水',
  category: 'topology-digital-twins',
  scene: '园区设备门前布置线性排水沟并核对搬运车小轮通行',
  caption: '换两种铸铁沟盖，跟着同一只承载轮过沟，核对开口方向与铺面高差',
  kind: 'page',
  styleFamilies: ['object', 'diagram'],
  styles: ['球墨铸铁', '沟体剖视', '滚轮几何'],
  interactionPatterns: ['compare', 'source-locate', 'live-preview'],
  keywords: ['园区资产', '截水沟', '排水沟', '雨水', '格栅', '雨水箅', '设备入口', '承载轮', 'ACO', 'GLB'],
} satisfies DesignMeta

import type { DesignMeta } from '../types'

export default {
  title: '冷廊',
  category: 'topology-digital-twins',
  scene: '液冷机房冷通道封闭巡检',
  caption: '点选端门、空柜位和柜顶缺口，在同一镜头核对整改前后',
  kind: 'page',
  styleFamilies: ['diagram', 'object'],
  styles: ['三维机房剖视', '金属装配', '整改状态对照'],
  interactionPatterns: ['source-locate', 'compare', 'live-preview'],
  keywords: ['机房', '冷通道', '气流', '冷通道封闭', '封板', '盲板', '双滑门', '巡检', '液冷', 'GLB'],
} satisfies DesignMeta

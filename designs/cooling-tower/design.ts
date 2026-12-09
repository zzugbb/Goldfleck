import type { DesignMeta } from '../types'

export default {
  title: '冷塔',
  category: 'topology-digital-twins',
  scene: '园区闭式冷却塔摆位与设施水接管核对',
  caption: '从整机判断进风与检修朝向，放大找到工艺水的上出口和下入口',
  kind: 'page',
  styleFamilies: ['object'],
  interactionPatterns: ['live-preview', 'source-locate'],
  styles: ['工业设备', '局部近景'],
  keywords: ['冷却塔', '闭式冷却', 'BAC FXV', 'FXV-0806A-16D-H', '冷却水', '喷淋泵', '园区资产', 'GLB'],
} satisfies DesignMeta

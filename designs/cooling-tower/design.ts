import type { DesignMeta } from '../types'

export default {
  title: '冷塔',
  category: 'topology-digital-twins',
  topologyScene: 'hvac',
  scene: '闭式冷却塔摆位与接管',
  caption: '从整机判断进风和检修朝向，放大分辨工艺水进出口',
  kind: 'page',
  styleFamilies: ['industrial'],
  interactionPatterns: ['part-locate'],
  styles: ['工业设备', '局部近景'],
  keywords: ['冷却塔', '闭式冷却', 'BAC FXV', 'FXV-0806A-16D-H', '冷却水', '喷淋泵', '园区资产', 'GLB'],
  modelAsset: {
    form: 'unit',
    anchor: '#download',
    contents: '闭式冷却塔',
  },
  related: [
    { id: 'air-cooled-chiller', reason: '对照两种室外设备的进风、接管和摆位' },
    { id: 'heat-rejection', reason: '参考设备接到机房时的排热管路检查方式' },
  ],
} satisfies DesignMeta

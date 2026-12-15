import type { DesignMeta } from '../types'

export default {
  title: '冷机',
  category: 'topology-digital-twins',
  topologyScene: 'hvac',
  scene: '园区冷水机组摆位与接管',
  caption: '转到接管侧，核对冷水机组的水口、进风和检修朝向',
  kind: 'page',
  styleFamilies: ['industrial'],
  interactionPatterns: ['part-locate'],
  styles: ['工业设备', '局部近景'],
  keywords: ['冷机', '风冷冷水机', 'Trane', 'Sintesis', 'RTAF 245', '螺杆压缩机', '微通道冷凝器', '冷冻水', '园区资产', 'GLB'],
  modelAsset: {
    form: 'unit',
    anchor: '#download',
    contents: '风冷冷水机组',
  },
  related: [
    { id: 'cooling-tower', reason: '对照冷却塔的进出水与检修面' },
    { id: 'heat-rejection', reason: '从单机摆位延伸到设备和机房之间的排热管路' },
  ],
} satisfies DesignMeta

import type { DesignMeta } from '../types'

export default {
  title: '箱变',
  category: 'topology-digital-twins',
  topologyScene: 'power',
  scene: '园区箱式变电站摆位',
  caption: '转动箱变核对占位、检修门和散热面，下载米制模型',
  kind: 'page',
  styleFamilies: ['industrial'],
  interactionPatterns: ['part-locate'],
  styles: ['折边柜壳', '门锁与铰链', '散热百叶'],
  keywords: ['园区资产', '户外配电', '箱式变电站', '箱变', 'Terra 6C', 'ABB', 'GLB', 'Blender'],
  modelAsset: {
    form: 'unit',
    anchor: '#download',
    contents: '户外箱式变电站',
  },
  related: [
    { id: 'standby-power', reason: '对照两种园区供电设备的外廓与检修面' },
    { id: 'ups-bypass', reason: '从园区配电设备延伸到室内后备与检修旁路' },
  ],
} satisfies DesignMeta

import type { DesignMeta } from '../types'

export default {
  title: '备电',
  category: 'topology-digital-twins',
  topologyScene: 'power',
  scene: '园区备用发电机组摆位',
  caption: '从整机切到检修门、进风和排烟，核对柴发摆位与维护朝向',
  kind: 'page',
  styleFamilies: ['industrial'],
  interactionPatterns: ['part-locate'],
  styles: ['钣金外壳', '进风百叶', '顶部排烟筒'],
  keywords: ['园区资产', '柴油发电机', '集装箱式柴发', '备用电源', '康明斯', 'Cummins', 'Centum Force', 'C2500D5A-PB', 'GLB', '发电机组', '排烟筒'],
  modelAsset: {
    form: 'unit',
    anchor: '#download',
    contents: '备用柴油发电机组',
  },
  related: [
    { id: 'compact-substation', reason: '对照柴发和箱变的摆位、开门与散热面' },
    { id: 'cable-entry', reason: '从柴发出线端沿地下电缆追到机房楼外墙' },
  ],
} satisfies DesignMeta

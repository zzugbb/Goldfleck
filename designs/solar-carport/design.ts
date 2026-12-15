import type { DesignMeta } from '../types'

export default {
  title: '光伏车棚',
  englishTitle: 'Solar Carport',
  category: 'topology-digital-twins',
  topologyScene: 'campus',
  scene: '给园区停车区加棚，核对梁下净高和柱脚位置',
  caption: '隐去光伏棚顶看三车位的柱脚与充电桩，沿悬挑梁移动量线核对净高。',
  kind: 'page',
  styleFamilies: ['industrial', 'diagram'],
  styles: ['单坡悬挑', '光伏阵列', '梁下量线'],
  interactionPatterns: ['part-locate', 'clearance', 'live-preview'],
  keywords: ['光伏板', '太阳能', '停车棚', '停车场', '园区沙盘', '钢结构', '天沟', '落水管', 'PV', 'GLB'],
  modelAsset: {
    form: {
      'solar-carport.glb': 'scene',
      'single-bay.glb': 'unit',
      'pv-module.glb': 'part',
    },
    anchor: '#model-download',
    contents: '三车位整棚、单车位棚跨与单片光伏组件',
  },
  related: [
    { id: 'ev-charger', reason: '核对棚下充电桩与车辆之间的枪线走向' },
    { id: 'wheel-stop', reason: '调整车挡退距，检查车头伸入步道的距离' },
  ],
} satisfies DesignMeta

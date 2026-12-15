import type { DesignMeta } from '../types'

export default {
  title: '充电桩',
  englishTitle: 'AC Charger',
  category: 'topology-digital-twins',
  topologyScene: 'campus',
  scene: '布置园区充电车位，核对枪线与通行带的距离',
  caption: '把五米枪线从挂架接到车尾，横移车辆，看线缆会不会伸进旁边的通行带。',
  kind: 'page',
  styleFamilies: ['industrial', 'diagram'],
  styles: ['单枪立柱', '线缆垂弧', '车位俯视'],
  interactionPatterns: ['part-locate', 'clearance', 'live-preview'],
  keywords: [
    '交流充电桩',
    '充电枪',
    '充电站',
    '电动汽车',
    '新能源',
    '停车场',
    '挂枪座',
    'Type 2',
    'EVSE',
    '充电口',
    '园区摆件',
    'GLB',
  ],
  modelAsset: {
    form: 'unit',
    anchor: '#model-download',
    contents: '立式交流充电桩、Type 2 充电枪与五米盘线',
  },
  related: [
    { id: 'wheel-stop', reason: '调整车挡退距，核对前保险杠伸入步道的距离' },
    { id: 'solar-carport', reason: '在充电车位上方加装光伏棚，核对柱脚和梁下净高' },
  ],
} satisfies DesignMeta

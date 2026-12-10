import type { DesignMeta } from '../types'

export default {
  title: '补液',
  englishTitle: 'Coolant Makeup',
  kind: 'page',
  category: 'topology-digital-twins',
  topologyScene: 'room-cooling',
  scene: 'CDU 储液罐低液位巡检',
  caption: '从低液位找到罐侧测点，沿两台补液泵核对管路去向',
  styleFamilies: ['industrial', 'diagram'],
  styles: ['设备近景', '液位剖看', '状态点位'],
  interactionPatterns: ['part-locate', 'route-trace', 'compare'],
  keywords: ['CDU', 'XDU2300', '液冷机房', '补液泵', '储液罐', '快速接头', 'P4', 'P5', '二次侧', '低液位'],
  related: [
    { id: 'cdu-air-vent', reason: '对照储液和排气位置如何分布在同一柜体' },
    { id: 'low-flow', reason: '从低液位的部件定位对照到低流量的时点回放' },
  ],
} satisfies DesignMeta

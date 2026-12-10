import type { DesignMeta } from '../types'

export default {
  title: '低流量',
  englishTitle: 'Low Flow',
  category: 'topology-digital-twins',
  topologyScene: 'room-cooling',
  scene: 'CDU 柜侧低流量排查',
  caption: '选中流量下降的那一分钟，对照循环泵和供回液阀的当时反馈',
  kind: 'page',
  styleFamilies: ['diagram'],
  styles: ['流量趋势', '断采留白'],
  interactionPatterns: ['live-preview', 'part-locate'],
  keywords: ['Low Flow', 'CDU', '冷却液分配单元', '液冷机房', '柜侧总流量', '循环泵', '隔离阀', '阀位', '时序数据', '采样缺失', '读数过期'],
  related: [
    { id: 'heat-exchange', reason: '对照另一种做法，让板换两侧的读数停在同一时刻' },
    { id: 'valve-boundary', reason: '从阀反馈继续核对实际的检修隔离位置' },
  ],
} satisfies DesignMeta

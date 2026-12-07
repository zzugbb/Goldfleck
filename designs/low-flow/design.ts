import type { DesignMeta } from '../types'

export default {
  title: '低流量',
  category: 'topology-digital-twins',
  scene: 'CDU 柜侧总管低流量排查',
  caption: '选中流量下降的那一分钟，对照当时的循环泵与供回液阀反馈',
  kind: 'page',
  styleFamilies: ['diagram'],
  styles: ['流量趋势', '断采留白'],
  interactionPatterns: ['live-preview', 'source-locate'],
  keywords: ['Low Flow', 'CDU', '冷却液分配单元', '液冷机房', '柜侧总流量', '循环泵', '隔离阀', '阀位', '时序数据', '采样缺失', '读数过期'],
} satisfies DesignMeta

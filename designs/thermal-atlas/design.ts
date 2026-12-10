import type { DesignMeta } from '../types'

export default {
  title: '风过机列',
  englishTitle: 'Thermal Atlas',
  category: 'topology-digital-twins',
  topologyScene: 'room-cooling',
  scene: '机房温度巡检',
  caption: '沿机柜升降温度切片，查看局部热点',
  kind: 'component',
  styleFamilies: ['diagram'],
  styles: ['工程图册', '空间数据'],
  keywords: ['机房', '温度', '热力图', '切片', '监控', 'heatmap'],
  interactionPatterns: ['section-view', 'live-preview'],
  related: [
    { id: 'cold-aisle', reason: '从热点切片追查冷通道可能存在的封闭缺口' },
    { id: 'hybrid-room', reason: '把温度分布放回整房的送回风关系' },
  ],
} satisfies DesignMeta

import type { DesignMeta } from '../types'

export default {
  title: '柜尺',
  englishTitle: 'Rack Gauge',
  category: 'topology-digital-twins',
  topologyScene: 'racks-network',
  scene: '机柜上架规划',
  caption: '试放设备，先看它会占用哪些机位',
  kind: 'component',
  styleFamilies: ['diagram'],
  styles: ['氰版工程图', '空间编排'],
  keywords: ['服务器', '机架', '资源规划', '冲突', '上架', 'rack', '机柜拓扑', '机柜规划', 'U位'],
  interactionPatterns: ['live-preview'],
  related: [
    { id: 'rack-headroom', reason: '核对完机位，再看供电和液冷容量是否可用' },
    { id: 'liquid-rack', reason: '对照机位示意和真实机柜的层位结构' },
  ],
} satisfies DesignMeta

import type { DesignMeta } from '../types'

export default {
  title: '余量',
  englishTitle: 'Rack Headroom',
  category: 'topology-digital-twins',
  topologyScene: 'racks-network',
  scene: '服务器上架容量预审',
  caption: '把同一台服务器试放进三台机柜，从缺额追到支路和共享 CDU',
  kind: 'page',
  styleFamilies: ['diagram'],
  styles: ['三维机房', '设备容量刻度', '连续 U 位'],
  interactionPatterns: ['compare', 'live-preview', 'route-trace'],
  keywords: ['数据中心', '算力机房', '上架', 'A/B 供电', 'CDU', '液冷', 'GLB', '容量规划', '数字孪生', '机柜拓扑', '算力上架'],
  modelAsset: {
    form: 'scene',
    anchor: '#model-download',
    contents: '服务器上架预审机房样板',
  },
  related: [
    { id: 'rack-gauge', reason: '单独核对上架需要的连续机位' },
    { id: 'shared-source', reason: '从容量缺额继续追踪双路电源是否同源' },
  ],
} satisfies DesignMeta

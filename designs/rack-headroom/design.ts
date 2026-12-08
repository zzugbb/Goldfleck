import type { DesignMeta } from '../types'

export default {
  title: '余量',
  category: 'topology-digital-twins',
  scene: '液冷服务器上架前容量预审',
  caption: '把同一台服务器试放进三台机柜，从缺额读数追到供电路径和共享 CDU',
  kind: 'page',
  styleFamilies: ['diagram', 'object'],
  styles: ['三维机房', '设备容量刻度', '连续 U 位'],
  interactionPatterns: ['live-preview'],
  keywords: ['数据中心', '算力机房', '上架', 'A/B 供电', 'CDU', '液冷', 'GLB', '容量规划', '数字孪生'],
} satisfies DesignMeta

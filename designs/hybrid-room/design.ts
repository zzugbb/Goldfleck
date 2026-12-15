import type { DesignMeta } from '../types'

export default {
  title: '风液机房',
  englishTitle: 'Hybrid Cooling Room',
  category: 'topology-digital-twins',
  topologyScene: 'room-cooling',
  scene: '风液混合机房管线核对',
  caption: '在整房视角切换液路、送回风和桥架，沿各条路线核对连接',
  kind: 'page',
  styleFamilies: ['diagram'],
  styles: ['机房剖视', '高位管线', '设备点位'],
  interactionPatterns: ['route-trace', 'part-locate'],
  keywords: ['数据中心','液冷机房','风液混合','三维机房','CDU','精密空调','风管','桥架','整房模型','GLB', '3D机房', '机房布线'],
  modelAsset: {
    form: 'scene',
    anchor: '#download',
    contents: '含柜列、制冷和桥架的整房样板',
  },
  related: [
    { id: 'cdu-loop', reason: '把整房中的液路放大到供回支路' },
    { id: 'uplink', reason: '继续检查整房视角里的高位光纤桥架' },
  ],
} satisfies DesignMeta

import type { DesignMeta } from '../types'

export default {
  title: '冷廊',
  englishTitle: 'Cold Aisle',
  category: 'topology-digital-twins',
  topologyScene: 'room-cooling',
  scene: '冷通道封闭巡检',
  caption: '在同一视角对照整改前后，定位端门、空柜位和柜顶缺口',
  kind: 'page',
  styleFamilies: ['diagram', 'industrial'],
  styles: ['三维机房剖视', '金属装配', '整改状态对照'],
  interactionPatterns: ['part-locate', 'compare'],
  keywords: ['机房', '冷通道', '气流', '冷通道封闭', '封板', '盲板', '双滑门', '巡检', '液冷', 'GLB', '三维机房', '3D机房'],
  modelAsset: {
    form: 'part',
    anchor: '#download',
    contents: '冷通道围护构件',
  },
  related: [
    { id: 'thermal-atlas', reason: '从冷通道封闭构造继续查看柜列热点' },
    { id: 'hybrid-room', reason: '回到整房视角查看柜列与制冷设备的关系' },
  ],
} satisfies DesignMeta

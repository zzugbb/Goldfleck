import type { DesignMeta } from '../types'

export default {
  title: '纤路',
  englishTitle: 'Patch Field',
  category: 'topology-digital-twins',
  topologyScene: 'racks-network',
  scene: '端口寻线',
  caption: '点亮一个端口，沿跳线找到对端',
  kind: 'component',
  styleFamilies: ['object'],
  styles: ['工业产品', '实体交互'],
  keywords: ['布线', '拓扑', '网络', '链路', '端口', 'patch panel'],
  interactionPatterns: ['route-trace'],
  related: [
    { id: 'rack-wiring', reason: '从单条跳线延伸到整柜端口台账与供电' },
    { id: 'uplink', reason: '从端口两端继续追查跨柜光纤' },
  ],
} satisfies DesignMeta

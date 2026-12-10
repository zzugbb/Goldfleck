import type { DesignMeta } from '../types'

export default {
  title: '织阵',
  englishTitle: 'Fabric Matrix',
  category: 'topology-digital-twins',
  topologyScene: 'racks-network',
  scene: '超节点双向带宽核对',
  caption: '点一格，同时读出镜像位置的去程和回程带宽',
  kind: 'component',
  styleFamilies: ['diagram', 'graphic'],
  interactionPatterns: ['compare', 'live-preview'],
  styles: ['斜纹矩阵', '双色仪表'],
  keywords: ['超节点互联', '带宽矩阵', '节点对', '吞吐量', '链路不对称', 'fabric', 'bandwidth', 'matrix'],
  related: [
    { id: 'uplink', reason: '从双向带宽读数切换到具体上联链路' },
    { id: 'patch-field', reason: '把节点之间的关系落到可见的端口和跳线上' },
  ],
} satisfies DesignMeta

import type { DesignMeta } from '../types'

export default {
  title: '织阵',
  category: 'topology-digital-twins',
  scene: '超节点双向带宽核对',
  caption: '点一格，同时对读镜像位置的去程与回程带宽',
  kind: 'component',
  styleFamilies: ['diagram', 'graphic'],
  interactionPatterns: ['live-preview'],
  styles: ['斜纹矩阵', '双色仪表'],
  keywords: ['超节点互联', '带宽矩阵', '节点对', '吞吐量', '链路不对称', 'fabric', 'bandwidth', 'matrix'],
} satisfies DesignMeta

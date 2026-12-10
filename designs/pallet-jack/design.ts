import type { DesignMeta } from '../types'

export default {
  title: '托运',
  category: 'topology-digital-twins',
  scene: '园区卸货点的短叉搬运车与转角校核',
  caption: '沿同一条弯道叠看托盘和含车扫掠，再放大查看货叉、轮组与液压泵',
  kind: 'page',
  styleFamilies: ['object', 'diagram'],
  styles: ['搬运车模型', '构造近景', '转角扫掠'],
  interactionPatterns: ['compare', 'source-locate'],
  keywords: ['园区资产', '托盘车', '地牛', '短叉', '货叉', '液压泵', '轮组', '转向', '净空', 'AM 22', 'GLB'],
} satisfies DesignMeta

import type { DesignMeta } from '../types'

export default {
  title: '托运',
  englishTitle: 'Pallet Jack',
  category: 'topology-digital-twins',
  topologyScene: 'handling',
  scene: '托盘搬运车转角校核',
  caption: '沿同一弯道对照纯托盘与带车扫掠，核对货叉、轮组和转角余量',
  kind: 'page',
  styleFamilies: ['industrial', 'diagram'],
  styles: ['搬运车模型', '构造近景', '转角扫掠'],
  interactionPatterns: ['compare', 'clearance', 'part-locate'],
  keywords: ['园区资产', '托盘车', '地牛', '短叉', '货叉', '液压泵', '轮组', '转向', '净空', 'AM 22', 'GLB', '液压搬运车', '手动叉车'],
  modelAsset: {
    form: 'unit',
    anchor: '#download',
    contents: '短叉托盘搬运车',
  },
  related: [
    { id: 'trench-drain', reason: '用同款承载轮继续核对格栅通行' },
    { id: 'pallet-collar', reason: '转看围板箱底托四面的进叉口和叠放方式' },
  ],
} satisfies DesignMeta

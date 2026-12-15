import type { DesignMeta } from '../types'

export default {
  title: '液架',
  englishTitle: 'Liquid Rack',
  category: 'topology-digital-twins',
  topologyScene: 'racks-network',
  scene: '液冷算力机柜结构对照',
  caption: '转看 GB300 机柜正反面，对照托盘、液冷接头和柜身层位',
  kind: 'component',
  styleFamilies: ['industrial'],
  styles: ['机柜金属面板', '层位标注', '接头近景'],
  keywords: ['液冷机柜', 'AI 算力机房', 'GB300', 'NVL72', '48U', '管汇', '快接', '盲插', '算力机柜', 'GLB', 'SimReady', '服务器机柜'],
  interactionPatterns: ['part-locate'],
  modelAsset: {
    form: 'unit',
    anchor: '#model-download',
    contents: 'GB300 液冷整柜',
  },
  related: [
    { id: 'rack-wiring', reason: '看完裸柜再追踪网线两端和背面供电' },
    { id: 'rack-gauge', reason: '用机位工具核对设备上架占位' },
  ],
} satisfies DesignMeta

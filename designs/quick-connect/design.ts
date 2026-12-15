import type { DesignMeta } from '../types'

export default {
  title: '快接',
  englishTitle: 'Quick Disconnect',
  category: 'topology-digital-twins',
  topologyScene: 'room-cooling',
  scene: '液冷机柜快接核对',
  caption: '点一根软管找到对应歧管，近看同一组液冷快接如何插合',
  kind: 'page',
  styleFamilies: ['industrial'],
  interactionPatterns: ['route-trace', 'part-locate', 'live-preview'],
  styles: ['设备模型', '软管走线', '部件近景'],
  keywords: ['液冷', '快接', '柜后', '歧管', '供回液', '插头', '插座', 'UQD04', 'CPC Everis'],
  modelAsset: {
    form: 'part',
    anchor: '#download',
    contents: '柜后供回液快接',
  },
  related: [
    { id: 'cdu-loop', reason: '把柜后快接放回供回液的整条线路' },
    { id: 'liquid-rack', reason: '对照液冷机柜整体和接口所在位置' },
  ],
} satisfies DesignMeta

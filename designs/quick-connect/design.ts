import type { DesignMeta } from '../types'

export default {
  title: '快接',
  category: 'topology-digital-twins',
  scene: '液冷机柜背面供回液接头核对',
  caption: '点一根软管核对节点与歧管，近看同一组快接如何插合',
  kind: 'page',
  styleFamilies: ['object', 'diagram'],
  interactionPatterns: ['source-locate', 'live-preview', 'compare'],
  styles: ['设备模型', '软管走线', '部件近景'],
  keywords: ['液冷', '快接', '柜后', '歧管', '供回液', '插头', '插座', 'UQD04', 'CPC Everis'],
} satisfies DesignMeta

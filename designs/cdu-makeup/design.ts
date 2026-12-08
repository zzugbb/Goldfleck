import type { DesignMeta } from '../types'

export default {
  title: '补液',
  kind: 'page',
  category: 'topology-digital-twins',
  scene: '液冷 CDU 储液罐低液位巡检',
  caption: '从低液位找到罐侧测点，再沿两台补液泵核对管路去向',
  styleFamilies: ['object', 'diagram'],
  styles: ['设备近景', '液位剖看', '状态点位'],
  interactionPatterns: ['live-preview', 'source-locate', 'compare'],
  keywords: ['CDU', 'XDU2300', '液冷机房', '补液泵', '储液罐', '快速接头', 'P4', 'P5', '二次侧', '低液位'],
} satisfies DesignMeta

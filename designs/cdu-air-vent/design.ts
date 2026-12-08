import type { DesignMeta } from '../types'

export default {
  title: '排气',
  kind: 'page',
  category: 'topology-digital-twins',
  scene: '液冷 CDU 换滤芯后定位排气阀',
  caption: '从排气阀的接管近景，回到柜前与柜后核对所在层',
  styleFamilies: ['object', 'diagram'],
  styles: ['金属部件近景', '设备定位', '检修标注'],
  interactionPatterns: ['live-preview', 'source-locate'],
  keywords: ['CDU', 'XDU2300', '液冷机房', '排气阀', '自动排气阀', '滤筒', '泵入口集管', '检修', '充液'],
} satisfies DesignMeta

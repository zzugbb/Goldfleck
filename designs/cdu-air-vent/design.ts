import type { DesignMeta } from '../types'

export default {
  title: '排气',
  englishTitle: 'Air Vent',
  kind: 'page',
  category: 'topology-digital-twins',
  topologyScene: 'room-cooling',
  scene: 'CDU 换滤芯后的排气位置',
  caption: '从排气阀接管切回柜体正反面，核对阀门所在层',
  styleFamilies: ['industrial', 'diagram'],
  styles: ['金属部件近景', '设备定位', '检修标注'],
  interactionPatterns: ['part-locate'],
  keywords: ['CDU', 'XDU2300', '液冷机房', '排气阀', '自动排气阀', '滤筒', '泵入口集管', '检修', '充液'],
  related: [
    { id: 'filter-access', reason: '先看滤芯的抽出方向与净空，再核对排气位置' },
    { id: 'cdu-makeup', reason: '从排气接管继续看补液泵和储液罐' },
  ],
} satisfies DesignMeta

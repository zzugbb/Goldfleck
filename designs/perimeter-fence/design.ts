import type { DesignMeta } from '../types'

export default {
  title: '围界',
  englishTitle: 'Perimeter',
  category: 'topology-digital-twins',
  topologyScene: 'campus',
  scene: '围栏检修门净空核对',
  caption: '拖动门扇，核对柱间净宽和开门会扫过的空间',
  kind: 'page',
  styleFamilies: ['industrial', 'diagram'],
  styles: ['工业围栏', '五金近景', '扫掠范围'],
  interactionPatterns: ['clearance', 'live-preview'],
  keywords: ['园区资产', '围栏', '围界', '检修门', '开门净宽', '扫掠', 'Nylofor', 'Robusta', 'GLB'],
  modelAsset: {
    form: 'part',
    anchor: '#assets',
    contents: '围栏直段、转角与检修门',
  },
  related: [
    { id: 'site-access', reason: '把设备区检修门净空放回园区进场路线' },
    { id: 'filter-access', reason: '对照门扇扫掠和抽芯包络的呈现方式' },
  ],
} satisfies DesignMeta

import type { DesignMeta } from '../types'

export default {
  title: '围界',
  category: 'topology-digital-twins',
  scene: '园区设备区围栏拼装与开门净空核对',
  caption: '拖动检修门，核对柱间净宽、门扇会碰到的设备和扫过的通道',
  kind: 'page',
  styleFamilies: ['object', 'diagram'],
  styles: ['工业围栏', '五金近景', '扫掠范围'],
  interactionPatterns: ['live-preview', 'source-locate'],
  keywords: ['园区资产', '围栏', '围界', '检修门', '开门净宽', '扫掠', 'Nylofor', 'Robusta', 'GLB'],
} satisfies DesignMeta

import type { DesignMeta } from '../types'

export default {
  title: '供回',
  category: 'topology-digital-twins',
  scene: '机房供回液追踪',
  caption: '选中一条支路，同时追踪供液去向和回液来路',
  kind: 'page',
  styleFamilies: ['diagram', 'object'],
  interactionPatterns: ['live-preview', 'source-locate'],
  styles: ['流向标注', '工业设备'],
  keywords: ['冷板液冷', '冷却液分配单元', '换热器', '供液', '回液', '水路', '管路', '机柜', 'CDU', 'FWS', 'TCS', 'Vertiv', 'XDU2300', 'GB300', 'CDU 接线', '电源进线', 'ETH A', 'SK11', 'RS-485', 'Modbus'],
} satisfies DesignMeta

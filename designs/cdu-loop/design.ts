import type { DesignMeta } from '../types'

export default {
  title: '供回',
  category: 'topology-digital-twins',
  topologyScene: 'room-cooling',
  scene: '机房供液与回液追踪',
  caption: '点选液冷支路，同时追踪供液去向和回液来路',
  kind: 'page',
  styleFamilies: ['diagram', 'industrial'],
  interactionPatterns: ['route-trace', 'part-locate'],
  styles: ['流向标注', '工业设备'],
  keywords: ['冷板液冷', '冷却液分配单元', '换热器', '供液', '回液', '水路', '管路', '机柜', 'CDU', 'FWS', 'TCS', 'Vertiv', 'XDU2300', 'GB300', 'CDU 接线', '电源进线', 'ETH A', 'SK11', 'RS-485', 'Modbus', '液冷管路', '机柜接管'],
  related: [
    { id: 'quick-connect', reason: '放大看供回液软管如何在柜后插接' },
    { id: 'heat-exchange', reason: '核对设施侧和柜侧在板换上的读数对应' },
  ],
} satisfies DesignMeta

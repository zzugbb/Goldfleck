import type { DesignMeta } from '../types'

export default {
  title: '风液机房',
  category: 'topology-digital-twins',
  scene: '风液混合机房制冷与高位管线核对',
  caption: '在同一整房视角下，从柜列追踪液路、送回风与桥架',
  kind: 'page',
  styleFamilies: ['diagram', 'object'],
  styles: ['机房剖视', '高位管线', '设备点位'],
  interactionPatterns: ['live-preview'],
  keywords: ['数据中心','液冷机房','风液混合','三维机房','CDU','精密空调','风管','桥架','整房模型','GLB'],
} satisfies DesignMeta

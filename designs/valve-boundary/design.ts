import type { DesignMeta } from '../types'

export default {
  title: '阀位',
  category: 'topology-digital-twins',
  scene: '液冷机柜检修隔离核对',
  caption: '从检修机柜找到两只隔离阀，对照预案边界和现场阀位',
  kind: 'page',
  styleFamilies: ['diagram'],
  styles: ['管路拓扑', '阀位对照'],
  interactionPatterns: ['source-locate', 'live-preview'],
  keywords: ['Valve Check', '隔离阀', '供回液', '球阀', 'CDU', '断水', '检修', '阀号', '影响范围'],
} satisfies DesignMeta

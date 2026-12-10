import type { DesignMeta } from '../types'

export default {
  title: '阀位',
  englishTitle: 'Valve Check',
  category: 'topology-digital-twins',
  topologyScene: 'room-cooling',
  scene: '液冷机柜隔离阀核对',
  caption: '从检修机柜找到两只隔离阀，对照预案边界和现场阀位',
  kind: 'page',
  styleFamilies: ['diagram'],
  styles: ['管路拓扑', '阀位对照'],
  interactionPatterns: ['part-locate', 'route-trace'],
  keywords: ['Valve Check', '隔离阀', '供回液', '球阀', 'CDU', '断水', '检修', '阀号', '影响范围'],
  related: [
    { id: 'cdu-loop', reason: '把现场隔离阀放回整条供回液路径' },
    { id: 'low-flow', reason: '对照异常时刻的阀反馈与循环泵读数' },
  ],
} satisfies DesignMeta

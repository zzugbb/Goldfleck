import type { DesignMeta } from '../types'

export default {
  title: '排热',
  englishTitle: 'Heat Rejection',
  category: 'topology-digital-twins',
  topologyScene: 'campus',
  scene: '室外设备排热管路核对',
  caption: '点室外设备或管线，追踪水路和制冷剂管穿墙后分别接哪间机房',
  kind: 'page',
  styleFamilies: ['diagram', 'industrial'],
  interactionPatterns: ['route-trace', 'part-locate'],
  styles: ['管线标注', '设备模型'],
  keywords: ['排热', '风冷冷凝器', '干式冷却器', '制冷剂', '热气管', '设施水', '穿墙', 'Liebert MC', 'MCM080', 'DSO225A', 'CDU'],
  related: [
    { id: 'dry-cooler', reason: '放大查看干冷器的风机和设施水接口' },
    { id: 'hybrid-room', reason: '继续看室外排热管线进入机房后的连接' },
  ],
} satisfies DesignMeta

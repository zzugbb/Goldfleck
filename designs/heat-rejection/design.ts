import type { DesignMeta } from '../types'

export default {
  title: '排热',
  category: 'topology-digital-twins',
  scene: '室外排热设备与机房归属核对',
  caption: '点相邻设备或一根管线，查穿墙后接哪间机房',
  kind: 'page',
  styleFamilies: ['object', 'diagram'],
  interactionPatterns: ['source-locate', 'live-preview'],
  styles: ['管线标注', '设备模型'],
  keywords: ['排热', '风冷冷凝器', '干式冷却器', '制冷剂', '热气管', '设施水', '穿墙', 'Liebert MC', 'MCM080', 'DSO225A', 'CDU'],
} satisfies DesignMeta

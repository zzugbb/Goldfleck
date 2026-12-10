import type { DesignMeta } from '../types'

export default {
  title: '水封',
  englishTitle: 'Water Seal',
  category: 'topology-digital-twins',
  topologyScene: 'room-cooling',
  scene: '精密空调冷凝水排水巡检',
  caption: '从接水盘追到地漏，剖开管段查看水封和额外积水点',
  kind: 'page',
  styleFamilies: ['industrial', 'diagram'],
  interactionPatterns: ['route-trace', 'section-view', 'compare'],
  styles: ['设施剖面','管道走向','状态对照'],
  keywords: ['水封','冷凝水','积水','地漏','重力排水','精密空调','冷冻水','排水坡度','Vertiv','Liebert CRV'],
  related: [
    { id: 'leak-trace', reason: '从正常排水继续看地板下如何定位漏液' },
    { id: 'heat-rejection', reason: '对照精密空调的排水管与排热管如何分别追踪' },
  ],
} satisfies DesignMeta

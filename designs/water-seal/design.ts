import type { DesignMeta } from '../types'

export default {
  title: '水封',
  category: 'topology-digital-twins',
  scene: '精密空调冷凝水排水巡检',
  caption: '沿接水盘核对到地漏，切开管段辨认水封和额外积水的低点',
  kind: 'page',
  styleFamilies: ['object','diagram'],
  interactionPatterns: ['source-locate','live-preview','compare'],
  styles: ['设施剖面','管道走向','状态对照'],
  keywords: ['水封','冷凝水','积水','地漏','重力排水','精密空调','冷冻水','排水坡度','Vertiv','Liebert CRV'],
} satisfies DesignMeta

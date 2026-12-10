import type { DesignMeta } from '../types'

export default {
  title: '寻漏',
  englishTitle: 'Leak Trace',
  category: 'topology-digital-twins',
  topologyScene: 'room-cooling',
  scene: '地板下漏液告警定位',
  caption: '从告警定位地板下的检测区，再沿感应线回查检测模块',
  kind: 'page',
  styleFamilies: ['diagram'],
  interactionPatterns: ['part-locate', 'route-trace'],
  styles: ['检测分区', '回路标注'],
  keywords: ['Leak Trace', 'CDU', 'LT460', '漏液', '漏水', '检漏绳', '感应线', '地板下', '告警定位'],
  related: [
    { id: 'cdu-loop', reason: '用整柜供回液路线核对漏液告警周边的设备' },
    { id: 'water-seal', reason: '从漏液定位转到精密空调的正常排水路径' },
  ],
} satisfies DesignMeta

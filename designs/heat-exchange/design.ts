import type { DesignMeta } from '../types'

export default {
  title: '换热',
  englishTitle: 'Heat Exchange',
  category: 'topology-digital-twins',
  topologyScene: 'room-cooling',
  scene: 'CDU 板换两侧温差核对',
  caption: '停在供液升温的那一分钟，对读板换两侧同一时刻的温度与流量',
  kind: 'page',
  styleFamilies: ['diagram'],
  interactionPatterns: ['compare', 'part-locate', 'live-preview'],
  styles: ['双侧对照', '测点标注'],
  keywords: ['Heat Exchange', 'CDU', '板换', '板式换热器', '设施侧', '柜侧', 'FWS', 'TCS', '温差', '供液升温', '流量', '同时采样', '缺采'],
  related: [
    { id: 'cdu-loop', reason: '从板换两侧读数回到整条供回液路径' },
    { id: 'low-flow', reason: '对照同一时点的曲线与部件状态' },
  ],
} satisfies DesignMeta

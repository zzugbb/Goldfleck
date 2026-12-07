import type { DesignMeta } from '../types'

export default {
  title: '换热',
  category: 'topology-digital-twins',
  scene: 'CDU 板式换热器两侧温差核对',
  caption: '停在供液升温的那一分钟，对读板换两侧的供回温度与流量',
  kind: 'page',
  styleFamilies: ['diagram'],
  interactionPatterns: ['live-preview', 'source-locate'],
  styles: ['双侧对照', '测点标注'],
  keywords: ['Heat Exchange', 'CDU', '板换', '板式换热器', '设施侧', '柜侧', 'FWS', 'TCS', '温差', '供液升温', '流量', '同时采样', '缺采'],
} satisfies DesignMeta

import type { DesignMeta } from '../types'

export default {
  title: '截水',
  englishTitle: 'Trench Drain',
  category: 'topology-digital-twins',
  topologyScene: 'handling',
  scene: '设备入口排水与小轮通行',
  caption: '切换两种铸铁格栅，让同一只搬运车滚轮过沟，核对承托和铺面高差',
  kind: 'page',
  styleFamilies: ['industrial', 'diagram'],
  styles: ['球墨铸铁', '承口近景', '轴测剖视'],
  interactionPatterns: ['compare', 'live-preview', 'section-view'],
  keywords: ['园区资产', '截水沟', '排水沟', '雨水', '格栅', '雨水箅', '设备入口', '承载轮', 'ACO', 'GLB', '园区排水', '线性排水', '过沟', '地牛', 'S200K'],
  modelAsset: {
    form: 'part',
    anchor: '#assets',
    contents: '两种格栅与沟体',
  },
  related: [
    { id: 'pallet-jack', reason: '用同一只承载轮对照过沟和转角扫掠' },
    { id: 'site-access', reason: '把设备入口的小轮通行放回园区进场路线' },
  ],
} satisfies DesignMeta

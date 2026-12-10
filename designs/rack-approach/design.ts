import type { DesignMeta } from '../types'

export default {
  title: '到柜',
  category: 'topology-digital-twins',
  topologyScene: 'racks-network',
  scene: '机柜告警现场定位',
  caption: '从告警定位机柜，切到指定柜门确认该从哪条通道接近',
  kind: 'component',
  styleFamilies: ['diagram'],
  interactionPatterns: ['part-locate'],
  styles: ['轴测机房', '设施导视'],
  keywords: ['三维机房', '告警定位', '机柜巡检', '前后门', '走哪条通道', '动线', '机房导航', 'wayfinding', '设备定位', '机柜拓扑', '3D机房'],
  related: [
    { id: 'asset-locator', reason: '从单柜接近路线扩展到跨楼告警定位' },
    { id: 'rack-gauge', reason: '到柜之后继续核对机位占用' },
  ],
} satisfies DesignMeta

import type { DesignMeta } from '../types'

export default {
  title: '到柜',
  category: 'topology-digital-twins',
  scene: '机柜告警现场定位',
  caption: '从告警定位机柜，切换前后门查看该走哪条通道',
  kind: 'component',
  styleFamilies: ['diagram'],
  interactionPatterns: ['source-locate', 'live-preview'],
  styles: ['轴测机房', '设施导视'],
  keywords: ['三维机房', '告警定位', '机柜巡检', '前后门', '走哪条通道', '动线', '机房导航', 'wayfinding'],
} satisfies DesignMeta

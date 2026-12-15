import type {DesignMeta} from '../types'

export default {
  title:'寻址',
  englishTitle: 'Locate Asset',
  category:'topology-digital-twins',
  topologyScene: 'campus',
  scene:'园区告警跨楼定位',
  caption:'从同名柜位的告警直达现场，回到清单接着处理原告警',
  kind:'page',
  styleFamilies:['diagram'],
  styles:['园区轴测','位置面包屑','引线标注'],
  interactionPatterns:['part-locate', 'live-preview'],
  keywords: ['园区','数字孪生','告警','跨楼定位','机房定位','同名机柜','R03','上下文恢复','GLB', '设备定位', '园区巡检'],
  modelAsset: {
    form: 'scene',
    anchor: '#download',
    contents: '园区与机柜定位样板',
  },
  related: [
    { id: 'rack-approach', reason: '定位到楼栋后，接着看怎样抵达一台具体机柜' },
    { id: 'campus-section', reason: '对照按楼层展开的园区空间' },
  ],
} satisfies DesignMeta

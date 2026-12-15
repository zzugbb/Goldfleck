import type { DesignMeta } from '../types'

export default {
  title:'井下',
  englishTitle: 'Below Grade',
  category:'topology-digital-twins',
  topologyScene: 'campus',
  scene:'园区地下管线施工核对',
  caption:'选施工路段定位井口和入楼点，在平面台账查看缺埋深的管段',
  kind:'page',
  styleFamilies:['diagram'],
  styles:['三维剖视','引线标注','灰绿配色'],
  interactionPatterns:['part-locate', 'section-view', 'route-trace'],
  keywords:['园区','数字孪生','地下管线','地下管网','管口','井室','通信','雨水','井盖','入楼','埋深','GLB'],
  modelAsset: {
    form: 'scene',
    anchor: '#download',
    contents: '井室、地下管线与入楼点',
  },
  related: [
    { id: 'campus-section', reason: '从道路下方的入楼管口回到楼层和机房空间' },
    { id: 'service-barrier', reason: '从检修井转到地面，核对围挡展开后的通行净宽' },
  ],
} satisfies DesignMeta

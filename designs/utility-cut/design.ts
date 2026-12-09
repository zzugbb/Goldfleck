import type { DesignMeta } from '../types'

export default {
  title:'井下',
  category:'topology-digital-twins',
  scene:'园区道路施工前的地下管线定位',
  caption:'选施工路段定位井口和入楼点，缺埋深的管段留在平面台账',
  kind:'page',
  styleFamilies:['diagram','object'],
  styles:['三维剖视','引线标注','灰绿配色'],
  interactionPatterns:['source-locate','live-preview'],
  keywords:['园区','数字孪生','地下管线','地下管网','管口','井室','通信','雨水','井盖','入楼','埋深','GLB'],
} satisfies DesignMeta

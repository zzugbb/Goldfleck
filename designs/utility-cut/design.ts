import type { DesignMeta } from '../types'

export default {
  title:'井下',
  category:'topology-digital-twins',
  scene:'园区道路施工前的地下管线定位',
  caption:'选一段道路，剖开地面查看井室、管口和入楼点，区分有埋深记录与只知平面的管段',
  kind:'page',
  styleFamilies:['diagram','object'],
  styles:['三维园区剖视','地下管线','管口与井室'],
  interactionPatterns:['source-locate','live-preview'],
  keywords:['园区','数字孪生','地下管网','通信','雨水','井盖','埋深','GLB'],
} satisfies DesignMeta

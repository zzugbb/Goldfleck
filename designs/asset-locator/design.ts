import type {DesignMeta} from '../types'

export default {
  title:'寻址',
  category:'topology-digital-twins',
  scene:'园区告警跨楼定位',
  caption:'从同名柜位的告警直达现场，返回时接着处理原清单',
  kind:'page',
  styleFamilies:['diagram','object'],
  styles:['园区轴测','位置面包屑','引线标注'],
  interactionPatterns:['source-locate','live-preview'],
  keywords:['园区','数字孪生','告警','跨楼定位','机房定位','同名机柜','R03','上下文恢复','GLB'],
} satisfies DesignMeta

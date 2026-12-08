import type { DesignMeta } from '../types'

export default {
  title:'抽芯',
  category:'topology-digital-twins',
  scene:'液冷 CDU 二次侧滤网抽出净空核对',
  caption:'沿实际取出方向查看滤网包络，找出检修行程在哪一步被挡住',
  kind:'page',
  styleFamilies:['object','diagram'],
  interactionPatterns:['live-preview','compare','source-locate'],
  styles:['设备近景','检修空间','包络核对'],
  keywords:['CDU','XDU2300','滤网','过滤器','检修','空气间距','设备行程','维护空间','Vertiv'],
} satisfies DesignMeta

import type { DesignMeta } from '../types'

export default {
  title:'抽芯',
  englishTitle: 'Filter Withdrawal',
  category:'topology-digital-twins',
  topologyScene: 'room-cooling',
  scene:'CDU 滤芯抽出净空核对',
  caption:'沿取出方向移动滤芯，找出包络在哪一步碰到障碍',
  kind:'page',
  styleFamilies:['industrial', 'diagram'],
  interactionPatterns:['clearance', 'compare', 'part-locate'],
  styles:['设备近景','检修空间','包络核对'],
  keywords:['CDU','XDU2300','滤网','过滤器','检修','空气间距','设备行程','维护空间','Vertiv'],
  related: [
    { id: 'cdu-air-vent', reason: '看滤芯复装后如何定位柜内排气接管' },
    { id: 'perimeter-fence', reason: '对照抽出包络和开门扫掠的净空呈现' },
  ],
} satisfies DesignMeta

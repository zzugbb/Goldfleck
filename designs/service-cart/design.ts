import type { DesignMeta } from '../types'

export default {
  title: '检修推车',
  englishTitle: 'Service Cart',
  category: 'topology-digital-twins',
  topologyScene: 'campus',
  scene: '安排园区检修推车的停放位置',
  caption: '近看双层钢盘和带刹脚轮，把车从墙边推到柜前，核对柜门开角与车后净宽。',
  kind: 'page',
  styleFamilies: ['industrial', 'diagram'],
  interactionPatterns: ['part-locate', 'clearance', 'compare'],
  styles: ['折边钢盘', '脚轮装配', '工位俯视'],
  keywords: ['维护推车', '检修工具车', '手推车', '周转推车', '双层推车', '刹车踏片', '万向脚轮', '柜门开角', '车后通道', '场坪', '园区摆件', 'GLB'],
  modelAsset: { anchor: '#model-download', contents: '双层钢盘检修推车单件' },
  related: [
    { id: 'data-center-building', reason: '把推车放进机房楼首层的设备接收区，对齐工作面和通道' },
    { id: 'perimeter-fence', reason: '接着核对室外检修门的开启范围与门侧通道' },
  ],
} satisfies DesignMeta

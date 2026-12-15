import type { DesignMeta } from '../types'

export default {
  title: '检修推车',
  englishTitle: 'Service Cart',
  category: 'topology-digital-twins',
  topologyScene: 'maintenance',
  scene: '安排园区检修推车的停放位置',
  caption: '近看双层钢盘和带刹脚轮，把车从墙边推到柜前，核对柜门开角与车后净宽。',
  kind: 'page',
  styleFamilies: ['industrial', 'diagram'],
  interactionPatterns: ['part-locate', 'clearance', 'compare'],
  styles: ['折边钢盘', '脚轮装配', '工位俯视'],
  keywords: ['维护推车', '检修工具车', '手推车', '周转推车', '双层推车', '刹车踏片', '万向脚轮', '柜门开角', '车后通道', '场坪', '园区摆件', 'GLB'],
  modelAsset: {
    form: 'unit',
    anchor: '#model-download',
    contents: '双层钢盘检修推车单件',
  },
  related: [
    { id: 'flight-case', reason: '对照推车上盘净口，试放整箱和缓冲内托' },
    { id: 'workbench', reason: '将推车停靠到工作台旁，给抽屉和机箱留出空间' },
  ],
} satisfies DesignMeta

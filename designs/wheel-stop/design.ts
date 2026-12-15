import type { DesignMeta } from '../types'

export default {
  title: '车挡',
  englishTitle: 'Wheel Stop',
  category: 'topology-digital-twins',
  topologyScene: 'campus',
  scene: '核对园区停车位末端与步道的净宽',
  caption: '移动车挡，看轮胎抵住挡轮器时，前保险杠投影到哪里、步道还剩多宽。',
  kind: 'page',
  styleFamilies: ['industrial', 'diagram'],
  styles: ['橡胶成型', '反光嵌片', '停车侧视'],
  interactionPatterns: ['part-locate', 'clearance', 'live-preview'],
  keywords: ['挡轮器', '停车挡', '车轮定位器', '限位器', '停车场', '车位', '车挡退距', '轮胎', '前悬', '步道', '园区摆件', 'GLB'],
  modelAsset: {
    form: 'unit',
    anchor: '#model-download',
    contents: '四孔固定式橡胶挡轮器单件',
  },
  related: [
    { id: 'roadside', reason: '把车挡放在《路侧》的停车位末端，对齐路缘和步道' },
    { id: 'wayfinding', reason: '从停车位接上步行路线，核对导视和楼栋入口的位置' },
  ],
} satisfies DesignMeta

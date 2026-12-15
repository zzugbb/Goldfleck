import type { DesignMeta } from '../types'

export default {
  title: '尾板',
  englishTitle: 'Van Lift',
  category: 'topology-digital-twins',
  topologyScene: 'handling',
  scene: '厢式车尾板卸货',
  caption: '切换尾板的收起、接驳与落地姿态，核对车厢搭接和车后余量',
  kind: 'page',
  styleFamilies: ['industrial', 'diagram'],
  styles: ['车身钣金', '液压铰链', '防滑台面'],
  interactionPatterns: ['live-preview', 'clearance'],
  keywords: ['园区资产', '维护场坪', '厢式车', '升降尾板', '液压举升', '搭接板', '卸货', 'Dhollandia', 'GLB', '液压尾板'],
  modelAsset: {
    form: {
      'van-with-tail-lift.glb': 'scene',
      'tail-lift.glb': 'unit',
    },
    anchor: '#assets',
    contents: '独立尾板与带尾板整车，均含升降动画',
  },
  related: [
    { id: 'pallet-jack', reason: '从尾板落地过渡到搬运车的转角通行' },
    { id: 'site-access', reason: '把车尾装卸余量放回整个园区的进场路线' },
  ],
} satisfies DesignMeta

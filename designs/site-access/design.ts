import type {DesignMeta} from '../types'

export default {
  title:'进场',
  englishTitle: 'Site Access',
  category:'topology-digital-twins',
  topologyScene: 'handling',
  scene:'大件设备进场预审',
  caption:'对比两条进场路线，把净空读数对应到门岗、弯道和卸货位',
  kind:'page',
  styleFamilies:['diagram'],
  styles:['园区轴测','引线标注','车身扫掠带'],
  interactionPatterns:['clearance', 'compare', 'part-locate'],
  keywords:['园区','数字孪生','设备进场','门岗','限高','转弯半径','卸货月台','港湾式装卸','通行净空','GLB'],
  modelAsset: {
    form: 'scene',
    anchor: '#download',
    contents: '门岗、弯道与卸货位样板',
  },
  related: [
    { id: 'tail-lift', reason: '抵达卸货位后，继续核对车尾板的展开空间' },
    { id: 'pallet-jack', reason: '卸货后用短叉搬运车核对场坪转角' },
  ],
} satisfies DesignMeta

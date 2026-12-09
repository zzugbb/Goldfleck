import type {DesignMeta} from '../types'

export default {
  title:'进场',
  category:'topology-digital-twins',
  scene:'园区大件设备进场路线预审',
  caption:'对比两条进场路线，点净空余量追到门岗、弯道和卸货位',
  kind:'page',
  styleFamilies:['diagram','object'],
  styles:['园区轴测','引线标注','车身扫掠带'],
  interactionPatterns:['source-locate','live-preview'],
  keywords:['园区','数字孪生','设备进场','门岗','限高','转弯半径','卸货月台','港湾式装卸','通行净空','GLB'],
} satisfies DesignMeta

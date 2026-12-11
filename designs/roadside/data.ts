export const parts = {
  sidewalk: {
    name: '人行道',
    node: 'Sidewalk-main',
    size: '铺装模块 2.40 × 1.80 m',
    note: '混凝土板错缝铺设，近看能分辨倒角和板缝。独立模块以完成面为零点。',
    offset: [2.7, 2.1, 4.7],
  },
  straight: {
    name: '直线路缘',
    node: 'Parking curb block 05',
    size: '单块 780 × 125 × 255 mm',
    note: '车道侧收斜边，露出地面 150 mm。安装原点在块体起端的道路完成面。',
    offset: [2.5, 1.45, 2.8],
  },
  corner: {
    name: '转角路缘',
    node: 'Corner curb',
    size: '外缘半径 1.20 m · 90°',
    note: '三块预制弧段顺接，和直段共用剖面。样板把花池围边抬到人行道标高。',
    offset: [2.3, 2.1, 1.85],
  },
  tree: {
    name: '乔木',
    node: 'Tree-main',
    size: '落地原点 · 精细与轻量版',
    note: '树干从根颈向上收细，树冠由分枝和单片叶构成。轻量版沿用同一树形，适合全景重复摆放。',
    offset: [3.7, 2.1, 6],
  },
  shrub: {
    name: '低灌木',
    node: 'Shrub-main',
    size: '落地原点 · 可并排组合',
    note: '枝条从基部发出，外缘能看到互相遮叠的叶片。并排布置时可转动和错开放置。',
    offset: [1.3, 1.0, 1.8],
  },
  lamp: {
    name: '路灯',
    node: 'Lamp-main',
    size: '整体高 4.10 m',
    note: '锥形灯杆接弯臂和下照灯头。近看可核对灯头光学组件、检修盖、法兰和锚栓。',
    offset: [2.0, 1.5, 5],
  },
  bollard: {
    name: '护柱',
    node: 'Bollard-main',
    size: '高 1.00 m · 柱径 114 mm',
    note: '两道反光带位于柱身上部，底板四角的孔与紧固件一一对应。',
    offset: [1.05, .64, 1.67],
  },
} as const

export type Part = keyof typeof parts
export type View = Part | 'overview' | 'plan' | 'ramp' | 'lamp-base' | 'lamp-head'

export const isPart = (view: View): view is Part => Object.hasOwn(parts, view)

export function selectedPart(view: View): Part | undefined {
  if (view === 'lamp-base' || view === 'lamp-head') return 'lamp'
  if (view === 'ramp') return 'sidewalk'
  return isPart(view) ? view : undefined
}

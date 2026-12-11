import signs from './signs.json'

export { signs }
export type Part = keyof typeof signs
export type Route = 'walk' | 'service'
export type View = 'overview' | 'plan' | 'mounted' | 'front' | 'rear' | 'clamp' | 'base-plate'
export const isIsolated = (view: View) => view !== 'overview' && view !== 'plan' && view !== 'mounted'
export type Point = readonly [x: number, y: number, height: number]

export const routes = {
  walk: {
    name: '人行入口',
    detail: '沿岔口牌的右箭头过路，在 A 栋正面找到带步行图标的门牌。',
    color: '#176a65',
    points: [[-2.45, -2.47, .019], [-.61, -2.47, .018], [-.48, -2.47, .023],
      [.45, -2.47, .133], [2.50, -2.47, .133], [2.50, -.49, .133]],
  },
  service: {
    name: '设备入口',
    detail: '沿岔口牌直行，在缓坡处转入设备前坪，到达 A 栋侧面的卷帘门。',
    color: '#914815',
    points: [[-2.45, -2.47, .012], [-2.45, 1.50, .012], [-1.915, 1.50, .012],
      [-1.226, 1.50, .068], [.15, 1.50, .068]],
  },
} as const satisfies Record<Route, { name: string; detail: string; color: string; points: readonly Point[] }>

export const partNotes: Record<Part, string> = {
  building: 'A 栋的识别牌在正立面上方。铝制托板和四个安装孔留在背面，牌面可换楼号。',
  junction: '上片指向人行入口，下片指向设备入口。每张牌面嵌在独立卡槽中，背轨通过挂座接到牌盒，抱箍内的胶垫贴合方立柱。',
  walk: '带步行图标的门牌在玻璃门旁。牌面和背板分开，安装时以贴墙安装面的中心落位。',
  service: '带箱体图标的门牌贴在设备卷帘门旁，色带与指向牌的设备入口一栏对应。',
}

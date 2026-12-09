export const issueIds = ['door', 'bay', 'roof'] as const
export type Issue = typeof issueIds[number]
export type Focus = 'overview' | Issue
export type Condition = 'survey' | 'repaired'
export type Point = readonly [number, number, number]

export const pitch = .68
export const bays = [-1.02, -.34, .34, 1.02]
export const missingBay = bays[2]
export const aisleWidth = 1.8
export const aisleEdge = aisleWidth / 2
export const roofY = 2.53
export const endX = 1.39
export const openTravel = .32
export const roofGap = .10

export const issues = {
  door: {
    number: '01', short: '端门', title: '入口双滑门', position: '通道入口',
    survey: '门缝 640 mm', repaired: '门扇已闭合',
    note: '两扇门各退开 320 mm。切换整改后，门扇沿原导轨合拢，端部旁通路径收起。',
    target: [-endX - .08, 1.09, .03], eye: [-4.0, 2.12, 1.15], span: 2.94, height: 2.70,
  },
  bay: {
    number: '02', short: '空柜位', title: 'A03 空柜位', position: 'A 列 · 第 3 柜位',
    survey: '680 mm 柜位未封闭', repaired: '落地封板已装',
    note: '空柜位贯通冷通道和柜后。整改时装入落地封板，板框贴合两侧封边和地面。',
    target: [missingBay, 1.17, -aisleEdge], eye: [.58, 2.20, 4.42], span: 3.18, height: 2.76,
  },
  roof: {
    number: '03', short: '柜顶', title: '柜顶封边', position: 'B 列 · 第 2 柜上方',
    survey: '100 mm 高度未封', repaired: '顶梁补板已装',
    note: '有顶板时也要查柜顶与横梁之间的缝。整改后补板抵到上下密封条，封住这段旁通开口。',
    target: [bays[1], roofY - .13, aisleEdge], eye: [-1.6, 3.85, 3.5], span: 1.76, height: 1.09,
  },
} as const satisfies Record<Issue, {
  number: string
  short: string
  title: string
  position: string
  survey: string
  repaired: string
  note: string
  target: Point
  eye: Point
  span: number
  height: number
}>

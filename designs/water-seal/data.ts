export const points = {
  pan: { label: '接水盘', hint: '机内排水起点', detail: '接水盘口接机内排水软管，软管经 90° 倒钩和底板护套进入机组水封。' },
  trap: { label: '机组水封', hint: '底板下方的原厂水封', detail: 'U 形弯留水成封。切到剖面可辨认入口、留水低点和向下的出水接头。' },
  run: { label: '外接排水管', hint: '核对中段有没有回升', detail: '看同一对端点之间的管底标高。连续找坡时外接管段沿排水方向下降。' },
  drain: { label: '地漏与管口', hint: '核对空气间隙', detail: '立管在格栅上方敞口。模型按样板保留 79 mm 垂直空气间隙。' },
} as const
export type Point = keyof typeof points
export type Condition = 'grade' | 'sag'
export type State = { point: Point; condition: Condition; section: boolean; close: boolean }

export const profile = { start: -.35, end: .51, startY: .220, slope: .02, sag: .069 } as const
export const grateY = 0
export const outletY = .079
export const gapMM = Math.round((outletY - grateY) * 1000)
export const runMM = Math.round((profile.end - profile.start) * 1000)
export const dropMM = runMM * profile.slope
export function elevation(t: number, condition: Condition) {
  return profile.startY - (profile.end - profile.start) * profile.slope * t
    - (condition === 'sag' ? profile.sag * Math.sin(Math.PI * t) ** 2 : 0)
}
export function slopeAt(t: number, condition: Condition) {
  return -profile.slope - (condition === 'sag'
    ? profile.sag * Math.PI * Math.sin(2 * Math.PI * t) / (profile.end - profile.start)
    : 0)
}
export const states = {
  grade: { label: '连续找坡', finding: '外接管沿程下降', detail: '两个端点之间持续下降，剖面仅在机组水封内显示留水。' },
  sag: { label: '中段下垂', finding: '外接管出现第二低点', detail: '两端标高沿用找坡样板，柔性管中段先下降后回升。剖面标出外接管内的积水区。' },
} as const

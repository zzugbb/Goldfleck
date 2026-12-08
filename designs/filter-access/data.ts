export type Position = readonly [x: number, y: number, z: number]
type Bounds = { min: Position; max: Position }

export const cabinetFront = .624
export const aisleDepth = 1.10
export const axis = [.245, 1.495, .500] as const
export const filterShellRadius = .108
export const rearIsolationFace = -.214
export const pumpHeaderRadius = .090
export const pumpHeaderVentBase = [.045, .458, -.436] as const satisfies Position
export const filterVentBase = (side: -1 | 1): Position => [side*axis[0], axis[1]+filterShellRadius, .033]
export const shellMouth = .477
export const screenLength = .452
export const basketEnvelope: Bounds = { min:[-.112,-.112,-screenLength], max:[.112,.112,.086] }
export const phases = [
  { name:'在位', detail:'滤网与滤筒同轴，圆盖位于筒口。' },
  { name:'沿轴出筒', detail:'端盖和滤网一起向柜前退出，网篮尾端离开筒口后才能抬移。' },
  { name:'抬升让位', detail:'滤网离筒后，小幅抬升再移向柜前。核对上方横管与滤网包络。' },
  { name:'移出柜前', detail:'沿柜前通道移出整个滤网，核对临时物件是否占用这段行程。' },
] as const
const waypoints: readonly Position[] = [axis, [.245,1.495,.975], [.245,1.605,.975], [.245,1.605,1.40]]
export const cases = {
  clear: { name:'通道空闲', obstacle:null },
  overhead: { name:'上方横管', obstacle:{ min:[-.29,1.647,.933], max:[.57,1.731,1.017] } as Bounds },
  cart: { name:'柜前推车', obstacle:{ min:[-.018,1.405,1.222], max:[.492,1.675,1.631] } as Bounds },
} as const
export type Case = keyof typeof cases
export type Limit = { step: number; progress: number; obstacle: Exclude<Case,'clear'> }

export function pointsAt(progress: number): Position {
  const step = Math.min(Math.floor(progress),waypoints.length-2)
  const t = Math.max(0,Math.min(progress-step,1))
  const a = waypoints[step], b = waypoints[step+1]
  return [a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t, a[2]+(b[2]-a[2])*t]
}

export function firstConflict(condition: Case): Limit | undefined {
  if (condition==='clear') return
  const box = cases[condition].obstacle
  for (let step=0;step<waypoints.length-1;step++) {
    const from = waypoints[step], to = waypoints[step+1]
    let enter=0, exit=1
    for (const i of [0,1,2] as const) {
      const min=box.min[i]-basketEnvelope.max[i], max=box.max[i]-basketEnvelope.min[i]
      const delta=to[i]-from[i]
      if (!delta) {
        if (from[i]<min || from[i]>max) exit=-1
        continue
      }
      const a=(min-from[i])/delta, b=(max-from[i])/delta
      enter=Math.max(enter,Math.min(a,b)); exit=Math.min(exit,Math.max(a,b))
    }
    if (enter<=exit) return {step:step+1,progress:step+enter,obstacle:condition}
  }
}

export const metrics = {
  withdrawal: Math.round((waypoints[1][2]-axis[2])*1000),
  lift: Math.round((waypoints[2][1]-axis[1])*1000),
  reach: Math.round((waypoints[3][2]+basketEnvelope.max[2]-cabinetFront)*1000),
}

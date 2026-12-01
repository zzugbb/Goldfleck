export type Size = 1 | 2 | 4
export type Unit = {
  name: string
  start: number
  size: Size
  face: 'network' | 'compute' | 'disk'
}
export const capacity = 12
export const devices: Record<Size, Pick<Unit, 'name' | 'face'>> = {
  1: { name: '交换机', face: 'network' },
  2: { name: '计算节点', face: 'compute' },
  4: { name: '存储阵列', face: 'disk' },
}
export const installed: Unit[] = [
  { name: '汇聚交换机', start: 12, size: 1, face: 'network' },
  { name: '控制节点', start: 5, size: 2, face: 'compute' },
  { name: '备份阵列', start: 1, size: 2, face: 'disk' },
]
export const u = (value: number) => 'U' + String(value).padStart(2, '0')
export function interval(first: number, last: number) {
  return first === last ? u(first) : u(first) + '–' + u(last)
}
export const endOf = (unit: Pick<Unit, 'start' | 'size'>) =>
  unit.start + unit.size - 1
export function contains(unit: Unit, slot: number) {
  return slot >= unit.start && slot <= endOf(unit)
}

export function conflicts(start: number, size: Size, occupied: Unit[]) {
  const end = endOf({ start, size })
  const reasons: string[] = []
  if (end > capacity)
    reasons.push(interval(capacity + 1, end) + ' 超出机柜顶部 U12')
  for (const device of occupied) {
    const first = Math.max(start, device.start)
    const last = Math.min(end, endOf(device))
    if (first <= last)
      reasons.push(interval(first, last) + ' 已由' + device.name + '占用')
  }
  return reasons
}

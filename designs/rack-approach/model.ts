export type Point = { x: number; z: number }
export type Side = 'front' | 'rear'
export type Rack = { id: string; row: 'A' | 'B' | 'C'; x: number; z: number; front: 1 | -1 }

export const roomSize = { width: 9.4, depth: 10.2 }
export const rackSize = { width: .9, depth: 1.04, height: 2.05 }
export const entrance: Point = { x: .92, z: 9.55 }

const rows = [
  { row: 'A', z: 2.55, front: 1 },
  { row: 'B', z: 5.15, front: -1 },
  { row: 'C', z: 7.75, front: 1 },
] as const

export const racks: Rack[] = rows.flatMap(row => [2.05, 3.25, 4.45, 5.65, 6.85].map((x, index) => ({
  ...row,
  id: row.row + '0' + (index + 1),
  x,
})))

export const sides = { front: '前门', rear: '后门' }

export const incidents: ReadonlyArray<{ id: string; title: string; side: Side }> = [
  { id: 'B04', title: '电源模块告警', side: 'rear' },
  { id: 'A02', title: '进风温度偏高', side: 'front' },
  { id: 'C05', title: '前面板状态异常', side: 'front' },
]

const aisles = {
  A: { front: 'A/B 排间通道', rear: 'A 排后侧通道' },
  B: { front: 'A/B 排间通道', rear: 'B/C 排间通道' },
  C: { front: 'C 排前侧通道', rear: 'B/C 排间通道' },
}

export function aisleFor(rack: Rack, side: Side) {
  return aisles[rack.row][side]
}

export function routeFor(rack: Rack, side: Side): Point[] {
  // All four aisles meet the unobstructed spine on the entrance side.
  const aisleZ = rack.z + rack.front * (side === 'front' ? 1.3 : -1.3)
  return [entrance, { x: entrance.x, z: aisleZ }, { x: rack.x, z: aisleZ }]
}

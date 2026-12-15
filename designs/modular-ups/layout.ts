// Millimetres. +Z faces the aisle, +Y is up. The bottom plane of a module sits on base(i).
export const levels = 8,
  pitch = 142,
  travel = 320,
  pivot = [-365, 548] as const
export const base = (i: number) => 252 + pitch * i
export const num = (i: number) => String(i + 1).padStart(2, '0')
export const angle = (a: number) => (-a * Math.PI) / 180
export const fans = [-112, 0, 112]
export const plugs = [-138, -46, 46, 138]
export const pins = [-23, 0, 23]
export const signals = Array.from({ length: 16 }, (_, i) => [(i % 8) * 8 - 28, i < 8 ? -8 : 8])
export const ports = [
  { label: 'AC IN', load: '低压来线', x: -1600, z: -160 },
  { label: 'QF-26', load: '液冷计算柜 03', x: -800, z: -160 },
  { label: 'QF-23', load: '风冷网络柜', x: 0, z: -160 },
  { label: 'QF-22', load: '液冷计算柜 02', x: 800, z: -160 },
  { label: 'QF-21', load: '液冷计算柜 01', x: 1600, z: -160 },
  { label: 'BAT DC', load: '电池柜列', x: 1370, z: 220 },
]
export const max = 90 + travel
export const pose = (v: number) => ({ turn: Math.min(90, v), slide: Math.max(0, v - 90) })
export type Motion = { current: number; wanted: number; value: number; goal: number }
export function advance(m: Motion, dt: number, instant: boolean) {
  if (instant) {
    m.value = m.goal
    m.current = m.wanted
    return
  }
  // A new module can move only after the previous one is seated.
  if (m.value <= 90) m.current = m.wanted
  let to = m.current !== m.wanted ? 90 : m.goal
  if ((m.value - 90) * (to - 90) < 0) to = 90
  const step = Math.max(1, Math.round(Math.min(50, dt) * (m.value < 90 || to < 90 ? 0.15 : 0.49)))
  m.value += Math.sign(to - m.value) * Math.min(step, Math.abs(to - m.value))
  if (m.value <= 90) m.current = m.wanted
}

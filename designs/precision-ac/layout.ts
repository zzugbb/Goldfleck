// Millimetres. Origin at the base centre, positive Z towards the service aisle.
export const width = 1080,
  depth = 850,
  height = 1840
export const supply = [580, 420] as const
export const pivot = [-509, 408] as const
export const bladeEnd = 811,
  back = -31,
  travel = 230,
  end = 90 + travel
export const drain = [522, 405, 110] as const
export const rows = Array.from({ length: 10 }, (_, i) => 490 + 58 * i)
export const pipes = [rows[0], rows.at(-1)!]
export const angle = (deg: number) => (-deg * Math.PI) / 180
export function pose(value: number) {
  const turn = Math.min(90, Math.max(0, value)),
    slide = Math.min(travel, Math.max(0, value - 90))
  const t = -angle(turn)
  // The trailing edge can only exceed the front skin when it is ahead of the hinge.
  const reach = (x: number, z: number) => x * Math.sin(t) + z * Math.cos(t)
  const leading = pivot[1] + Math.max(reach(bladeEnd, 8), reach(784, 12), reach(777, 14), reach(766.5, 15))
  return { turn, slide, projection: Math.ceil(Math.max(0, leading - depth / 2, 361 + slide - depth / 2)) }
}
export const sweep = Math.ceil(pivot[1] + Math.hypot(bladeEnd, 8) - depth / 2)
export const parts = [
  ['Filter', 'filter', '过滤组件', '四道 V 形滤袋沿前导轨抽出，橙色提手朝向检修侧。'],
  ['Coil', 'coil', '冷冻水盘管', '沿铜管回弯查看双排翅片，右端上下两组汇管接入阀组。'],
  ['Fan', 'ec-fan', '离心风机', '从下方集流口进风，后弯叶片将气流甩向四周，汇入上部静压箱。'],
  ['Tray', 'drain-pan', '接水盘', '盘底向右侧找坡，翻看出水短管与盘壁的连接。'],
  ['Water', 'water-set', '水路组件', '蓝色供水在下，红色回水在上。下方独立短管排冷凝水。'],
  ['Cuff', 'duct-cuff', '送风软接', '矩形织物夹在两道压框之间，法兰与机顶开口同轴。'],
] as const

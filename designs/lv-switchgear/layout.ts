// Local coordinates in millimetres. +Z is the working face.
export const cabinets = [
  { id: 'LV01', title: '总进线', width: 800, code: 'IN', load: '低压母线', port: -1650 },
  { id: 'LV02', title: 'UPS 馈线', width: 800, code: 'UPS', load: 'UPS 输入', port: -940 },
  { id: 'LV03', title: '冷却液分配', width: 1000, code: 'CDU', load: 'CDU', port: 360 },
  { id: 'LV04', title: '精密空调', width: 900, code: 'AC', load: '精密空调', port: 1280 },
  { id: 'LV05', title: '备用柜', width: 600, code: 'RES', load: '未分配', port: 1750 },
]
export const width = cabinets.reduce((sum, c) => sum + c.width, 0)
export const center = (i: number) =>
  cabinets.slice(0, i).reduce((s, c) => s + c.width, -width / 2) + cabinets[i].width / 2
export const hasDrawers = (i: number) => i === 2 || i === 3
export const bay = (i: number) => (hasDrawers(i) ? 300 - cabinets[i].width / 2 : 0)
export const tiers = [450, 850, 1250]
export const circuits = [
  ['SP1', 'QF24', 'SP2'],
  ['SP3', 'QF25', 'SP4'],
]
export const circuit = (i: number, j: number) => (hasDrawers(i) ? circuits[i - 2][j] : cabinets[i].code)
export const stroke = 310,
  swing = 82,
  front = 420,
  portZ = -160,
  meterY = 1710
export const leaf = (i: number) => {
  const sign = hasDrawers(i) ? 1 : -1,
    w = cabinets[i].width
  return {
    sign,
    pivot: sign * (w / 2 - 14),
    length: w - (hasDrawers(i) ? 600 : 0) - 28,
    bottom: 250,
    top: hasDrawers(i) ? 1970 : 850,
  }
}
export const radians = (i: number, deg: number) => (leaf(i).sign * deg * Math.PI) / 180

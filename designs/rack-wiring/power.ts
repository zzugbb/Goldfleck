export const powerLinks = [
  {
    id: 'ac-upper', source: '柜外 · 远端配电盘', target: 'U39–42 · 上组电源层架',
    medium: '交流进线 · 4 根电源尾线', scope: '柜外至柜内', color: '#ef9365',
  },
  {
    id: 'ac-lower', source: '柜外 · 远端配电盘', target: 'U6–9 · 下组电源层架',
    medium: '交流进线 · 4 根电源尾线', scope: '柜外至柜内', color: '#e4be77',
  },
  {
    id: 'dc-busbar', source: '电源层架 · 直流输出', target: '供电母排 · 柜内设备',
    medium: '标称 50–51 V DC · 母排配电', scope: '柜内', color: '#c1d2dd',
  },
] as const

// NVIDIA GB300_ConnectionPoints.usd, transformed to the GLB meter axes.
// Anchor 01 is U42; 08 is U6. The plug faces toward negative Z.
export const acInputs = [
  { slot: 42, y: 1.98536038 },
  { slot: 41, y: 1.94091038 },
  { slot: 40, y: 1.89646038 },
  { slot: 39, y: 1.85201038 },
  { slot: 9, y: .51851038 },
  { slot: 8, y: .47406038 },
  { slot: 7, y: .42961038 },
  { slot: 6, y: .38516038 },
] as const

export const acFace = { x: .137960, z: -.32435175 }
export const acLeadRadius = .0075

// Route both banks through the original side guide, then clear the rear roof edge.
export function acLeadPoints(index: number) {
  const bank = Math.floor(index / 4), lane = index % 4
  const { y } = acInputs[index]
  const x = .2645 + lane * .0163, z = -.534 - bank * .026
  return [
    [acFace.x, y, acFace.z + .0015],
    [acFace.x, y, -.417 - lane * .011],
    [x, y - .012, z],
    [x, y + .10, z],
    [x, 2.237, z],
    [x, 2.426 + bank * .018, -.643 + lane * .006],
    [x, 2.492 + lane * .006, -.739 - bank * .027],
    [x, 2.552 + lane * .006, -.851 - bank * .027],
  ] as const
}

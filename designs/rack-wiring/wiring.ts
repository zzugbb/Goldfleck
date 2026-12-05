export const families = {
  compute: { name: '计算互联', color: '#e9b84e', description: 'computenet · InfiniBand XDR' },
  storage: { name: '存储', color: '#54cbd9', description: 'storagenet · 400 GbE' },
  inband: { name: '带内管理', color: '#b69af3', description: 'dgxnet · 400 GbE' },
  oob: { name: '带外管理', color: '#7ac49a', description: 'ipminet · 1 GbE 与汇聚上联' },
}

export type Family = keyof typeof families
export type Position = readonly [number, number, number]
export type Plug = 'osfp' | 'qsfp' | 'rj45'

export interface Wire {
  id: string
  family: Family
  source: string
  target: string
  medium: string
  scope: '柜内' | '出柜'
  start: Position
  plug: Plug
  side: -1 | 1
  lane: number
  end?: Position
}

const computePorts = [
  { port: '左 P3', point: [-.1630, 1.7543, .5403], side: -1 },
  { port: '左 P4', point: [-.1176, 1.7543, .5403], side: -1 },
  { port: '右 P3', point: [.1382, 1.7543, .5403], side: 1 },
  { port: '右 P4', point: [.1836, 1.7543, .5403], side: 1 },
] as const

// Port centers measured in meters on the NVIDIA SimReady geometry, with +Z at the rack front.
// Each rail represents one possible leaf assignment for this sample tray.
export const links: readonly Wire[] = [
  ...computePorts.map(({ port, point, side }, index): Wire => ({
    id: 'C0' + (index + 1),
    family: 'compute',
    source: 'U37 · CX-8 ' + port,
    target: 'Q3400-RD · Rail ' + (index + 1) + ' 叶交换机',
    medium: '800G XDR · OSFP 光模块 + 单模光纤',
    scope: '出柜',
    start: point,
    plug: 'osfp',
    side,
    lane: index,
  })),
  {
    id: 'S01', family: 'storage', source: 'U37 · BF3 S1', target: 'SN5600D · 存储接入叶',
    medium: '400 GbE · QSFP112 光模块 + 单模光纤', scope: '出柜',
    start: [.2024, 1.7753, .5400], plug: 'qsfp', side: 1, lane: 4,
  },
  {
    id: 'M01', family: 'inband', source: 'U37 · BF3 M1', target: 'SN5600D · 带内接入叶',
    medium: '400 GbE · QSFP112 光模块 + 单模光纤', scope: '出柜',
    start: [.1803, 1.7753, .5400], plug: 'qsfp', side: 1, lane: 5,
  },
  {
    id: 'O01', family: 'oob', source: 'U37 · 主板 BMC', target: 'U45 · SN2201 端口 1',
    medium: '1 GbE · RJ45 Cat 6 铜缆', scope: '柜内',
    start: [.0838, 1.7669, .5360], end: [-.1770, 2.1257, .537755], plug: 'rj45', side: -1, lane: 0,
  },
  {
    id: 'O02', family: 'oob', source: 'U37 · BF3 BMC', target: 'U45 · SN2201 端口 2',
    medium: '1 GbE · RJ45 Cat 6 铜缆', scope: '柜内',
    start: [.1442, 1.7762, .5370], end: [-.1770, 2.1118, .537755], plug: 'rj45', side: -1, lane: 1,
  },
  {
    id: 'O03', family: 'oob', source: 'U45 · SN2201 端口 49', target: '柜外 · OOB 汇聚交换机',
    medium: '100 GbE · QSFP28 光模块 + 光纤', scope: '出柜',
    start: [.1777, 2.1269, .5406], plug: 'qsfp', side: 1, lane: 6,
  },
]

// The same module repeats at every 1U position, with a gap for the NVLink trays.
const traySlots = [37, 36, 35, 34, 33, 32, 31, 30, 29, 28, 18, 17, 16, 15, 14, 13, 12, 11]
const accessColumns = [
  -.1770, -.1630, -.1490, -.1351, -.1210, -.1071, -.0932, -.0792,
  -.0590, -.0450, -.0310, -.0170, -.0030, .0108, .0248, .0388, .0590, .0730,
]

export const rackContext = traySlots.slice(1).flatMap((slot, index) => {
  const layer = index + 1
  const offset = (slot - 37) * .04445
  return links.filter(wire => wire.id !== 'O03').map((wire): { wire: Wire, layer: number } => ({
    layer,
    wire: {
      ...wire,
      id: wire.id + '-U' + slot,
      source: wire.source.replace('U37', 'U' + slot),
      target: wire.end ? 'U45 · SN2201 端口 ' + (layer * 2 + wire.lane + 1) : wire.target,
      start: [wire.start[0], wire.start[1] + offset, wire.start[2]],
      end: wire.end ? [accessColumns[layer], wire.end[1], wire.end[2]] : undefined,
    },
  }))
})

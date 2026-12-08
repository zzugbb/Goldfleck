export type PartId = 'fan-1' | 'fan-2' | 'inlet' | 'outlet'

interface Part {
  label: string
  code: string
  kind: 'fan' | 'water'
  position: string
  note: string
}

export const parts: Record<PartId, Part> = {
  'fan-1': {
    label: '风机 1',
    code: 'FAN-01',
    kind: 'fan',
    position: '机顶 · 靠近接管端',
    note: '以两个水口所在的机体端部为起点，最近的一台风机编号为 1。',
  },
  'fan-2': {
    label: '风机 2',
    code: 'FAN-02',
    kind: 'fan',
    position: '机顶 · 远离接管端',
    note: '从两个水口所在的端部沿机顶数，越过风机 1 即是风机 2。',
  },
  inlet: {
    label: '回水入口',
    code: 'IN',
    kind: 'water',
    position: '接管端 · 上总管',
    note: '设施回水从 CDU 流到干冷器，由此进入盘管。',
  },
  outlet: {
    label: '供水出口',
    code: 'OUT',
    kind: 'water',
    position: '接管端 · 下总管',
    note: '设施水在盘管中冷却后，由此流出干冷器，返回 CDU。',
  },
}

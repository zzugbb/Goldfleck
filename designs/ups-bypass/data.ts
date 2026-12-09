export type Point = readonly [number, number, number]
export type Mode = 'normal' | 'maintenance'
export type View = 'room' | 'ac' | 'dc'
export type Signal = 'protected' | 'utility' | 'battery' | 'standby' | 'off'

export const equipment = {
  lv: { code: 'LV', label: '低压进线柜', x: -2.12, w: .82, h: 2.02, d: .81,
    detail: '同一上游进线分给 UPS 设备组和两条制冷直馈。在本样板中，制冷设备走低压直馈。' },
  bypass: { code: 'MB', label: '检修旁路柜', x: -1.1575, w: .315, h: 1.88, d: 1.067,
    detail: '左置 SIAC-B。切换演练工况可核对 UPS 旁路和正常供电共用的下游馈线。' },
  ups: { code: 'UPS', label: 'UPS 主柜', x: -.72, w: .560, h: 1.88, d: 1.067,
    detail: '93PM Gen 2 顶排风样板。正常供电经逆变器输出，上游失电时由样板电池接续。' },
  battery: { code: 'BAT', label: '电池柜', x: -.08, w: .64, h: 1.88, d: 1.001,
    detail: '柜底直流护套进 UPS 底部落线板。检修旁路工况下，电池后备从负载侧隔离。' },
  output: { code: 'DB', label: '负载配电柜', x: .93, w: .72, h: 1.99, d: .79,
    detail: '仅分配两条 IT 馈线。正常逆变供电、失电后电池逆变和检修旁路均从这组出线接到相同设备。' },
} as const

export type Equipment = keyof typeof equipment
export const equipmentIds = Object.keys(equipment) as Equipment[]

export const loads = {
  compute: { code: 'IT-01', label: '计算柜 R01', branch: 'critical', detail: '从 DB 负载配电柜出线，沿下层桥架到 IT-01 穿墙点。' },
  network: { code: 'IT-02', label: '网络柜 N01', branch: 'critical', detail: '从 DB 负载配电柜出线，沿下层桥架到 IT-02 穿墙点。' },
  cdu: { code: 'ME-01', label: 'CDU', branch: 'direct', detail: '从 LV 直接出线，沿上层桥架到 ME-01 穿墙点。' },
  cooling: { code: 'ME-02', label: '精密空调', branch: 'direct', detail: '从 LV 直接出线，沿上层桥架到 ME-02 穿墙点。' },
} as const

export type Load = keyof typeof loads
export const loadIds = Object.keys(loads) as Load[]
export type Mark = Equipment | Load
export type Focus = Mark | null
export const labels = { ...equipment, ...loads }

export const edgeIds = ['supply', 'normal', 'inverter', 'bypassIn', 'bypassOut', 'battery', 'it', 'mechanical'] as const
export type Edge = typeof edgeIds[number]
export type Reserve = 'ready' | 'active' | 'lost' | 'none'
export type Reading = { powered: boolean; signal: Signal; reserve: Reserve; from: string }

export function evaluate(mode: Mode, mains: boolean) {
  const online = mode === 'normal'
  const utility: Signal = mains ? 'utility' : 'off'
  const critical: Signal = online ? (mains ? 'protected' : 'battery') : utility
  const dc: Signal = online ? (mains ? 'standby' : 'battery') : 'off'
  const edges: Record<Edge, Signal> = {
    supply: utility, normal: online ? utility : 'off', inverter: online ? critical : 'off',
    bypassIn: online ? 'off' : utility, bypassOut: online ? 'off' : utility,
    battery: dc, it: critical, mechanical: utility,
  }
  const reserves: Reserve = online ? (mains ? 'ready' : 'active') : 'lost'
  const readings = Object.fromEntries(loadIds.map(id => {
    const protectedLoad = loads[id].branch === 'critical'
    const signal = protectedLoad ? critical : utility
    return [id, {
      powered: signal !== 'off',
      signal,
      reserve: protectedLoad ? reserves : 'none',
      from: protectedLoad ? (online ? (mains ? 'UPS 逆变输出' : '电池经 UPS 逆变') : (mains ? '低压经检修旁路' : '旁路无上游电源'))
        : (mains ? '低压直馈' : '直馈无上游电源'),
    }]
  })) as Record<Load, Reading>
  const nodeStatus = {
    utility: mains ? '上游可用' : '模拟失电',
    lv: mains ? '进线有电' : '进线失电',
    ups: online ? (mains ? '双变换' : '电池逆变') : '退出负载供电',
    battery: online ? (mains ? '后备就绪' : '正在供电') : '后备与负载隔离',
    bypass: online ? '检修旁路未投入' : (mains ? '旁路供电' : '旁路无上游电源'),
    output: critical === 'off' ? 'IT 出线失电' : 'IT 出线有电',
    it: critical === 'off' ? '2 路失电' : '2 路有电',
    mechanical: mains ? '2 路有电' : '2 路失电',
  } as const
  const powered = loadIds.filter(id => readings[id].powered).length
  const backed = loadIds.filter(id => readings[id].reserve === 'ready' || readings[id].reserve === 'active').length
  const summary = online
    ? mains ? 'IT 经 UPS 供电，制冷设备由低压直馈。' : 'IT 由电池经 UPS 维持，CDU 和精密空调的直馈同时失电。'
    : mains ? 'IT 仍有电，电源改由检修旁路送出，电池后备已退出。' : '旁路与制冷直馈都失去上游电源，样板中的四个负载均失电。'
  return { edges, readings, nodeStatus, powered, backed, summary }
}

export const reserveLabels: Record<Reserve, string> = {
  ready: '后备就绪', active: '电池供电中', lost: '已无电池后备', none: '未接电池后备',
}

export const colors: Record<Signal, string> = {
  protected: '#76efce', utility: '#ffc273', battery: '#a9bbff', standby: '#9cafe4', off: '#627379',
}

export const front = .055
export const leftWall = -2.94
export const rightWall = 2.65
export const roomBounds = { width: 5.80, depth: 3.88, centerX: -.12, centerZ: -.193 } as const

export const terminals = {
  source: [-2.963, 2.284, -1.31],
  lvSource: [-2.37, equipment.lv.h, -.64],
  lvFeed: [-2.15, equipment.lv.h, -.64],
  sideIn: [-1.235, equipment.bypass.h, -.74],
  sideOut: [-1.092, equipment.bypass.h, -.74],
  outputIn: [.68, equipment.output.h, -.52],
  outputIt1: [.95, equipment.output.h, -.35],
  outputIt2: [1.145, equipment.output.h, -.35],
  lvCdu: [-1.83, equipment.lv.h, -.45],
  lvCooling: [-1.99, equipment.lv.h, -.45],
  compute: [rightWall + .108, 2.284, -1.575],
  network: [rightWall + .108, 2.284, -1.419],
  cdu: [rightWall + .108, 2.565, -1.575],
  cooling: [rightWall + .108, 2.565, -1.748],
  batteryBottom: [-.14, .038, -.74],
  upsBottom: [-.69, .038, -.74],
} as const satisfies Record<string, Point>

const t = terminals
function feed(from: Point, to: Point, height: number, lane: number): Point[] {
  return [from, [from[0], height, from[2]], [from[0], height, lane],
    [to[0], height, lane], [to[0], height, to[2]], to]
}

export const physical = {
  supply: { points: [t.source, [-2.37, 2.284, -1.31], [-2.37, 2.284, -.64], t.lvSource], radius: .025 },
  feed: { points: feed(t.lvFeed, t.sideIn, 2.337, -1.463), radius: .024 },
  shared: { points: feed(t.sideOut, t.outputIn, 2.337, -1.697), radius: .026 },
  compute: { points: [t.outputIt1, [.95, 2.284, -.35], [.95, 2.284, -1.575], t.compute], radius: .020 },
  network: { points: [t.outputIt2, [1.145, 2.284, -.35], [1.145, 2.284, -1.419], t.network], radius: .017 },
  cdu: { points: [t.lvCdu, [-1.83, 2.565, -.45], [-1.83, 2.565, -1.575], t.cdu], radius: .022 },
  cooling: { points: [t.lvCooling, [-1.99, 2.565, -.45], [-1.99, 2.565, -1.748], t.cooling], radius: .021 },
  battery: { points: [t.batteryBottom, [-.14, -.227, -.74], [-.14, -.227, -1.079],
    [-.69, -.227, -1.079], [-.69, -.227, -.74], t.upsBottom], radius: .021 },
} as const satisfies Record<string, { points: readonly Point[]; radius: number }>

export type Route = keyof typeof physical
export const routeIds = Object.keys(physical) as Route[]
export const ladders = {
  lower: { z: -1.528, y: 2.203, width: .566, start: leftWall+.061, end: rightWall-.019,
    routes: ['supply', 'feed', 'shared', 'compute', 'network'] },
  upper: { z: -1.652, y: 2.485, width: .459, start: -2.14, end: rightWall-.019,
    routes: ['cdu', 'cooling'] },
} as const satisfies Record<string, { z: number; y: number; width: number; start: number; end: number; routes: readonly Route[] }>
export const routeOwners = {
  supply: ['lv', 'bypass', 'ups', 'output', ...loadIds],
  feed: ['lv', 'bypass', 'ups', 'output', 'compute', 'network'],
  shared: ['bypass', 'ups', 'output', 'compute', 'network'],
  compute: ['output', 'compute'],
  network: ['output', 'network'],
  cdu: ['lv', 'cdu'],
  cooling: ['lv', 'cooling'],
  battery: ['battery', 'ups', 'compute', 'network'],
} as const satisfies Record<Route, readonly Mark[]>

export function routeSignal(route: Route, state: ReturnType<typeof evaluate>): Signal {
  switch (route) {
    case 'supply': return state.edges.supply
    case 'feed': return state.edges.supply
    case 'shared': return state.edges.it
    case 'battery': return state.edges.battery
    default: return state.readings[route].signal
  }
}

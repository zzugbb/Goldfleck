export const routes = {
  facility: {
    name: '设施水回路',
    subtitle: 'FWS · CDU 一次侧',
    supply: '设施水供管 → CDU 设施水入口',
    return: 'CDU 设施水出口 → 设施水回管',
  },
  'rack-a': {
    name: 'A 柜支路',
    subtitle: 'TCS · 设备冷却侧',
    supply: 'CDU → 供液主管 → A 柜供液口',
    return: 'A 柜回液口 → 回液主管 → CDU',
  },
  'rack-b': {
    name: 'B 柜支路',
    subtitle: 'TCS · 设备冷却侧',
    supply: 'CDU → 供液主管 → B 柜供液口',
    return: 'B 柜回液口 → 回液主管 → CDU',
  },
} as const

export type RouteId = keyof typeof routes
export type View = 'system' | 'unit' | 'ports' | 'rack-ports' | 'cdu-wiring'
export type Flow = 'supply' | 'return'

export const flowColors = { supply: '#4f9fdb', return: '#d78267' }

export const cduWires = {
  'power-a': {
    name: '主电源 A',
    source: '前顶盖内 · Supply A 端子',
    target: '设施配电柜 · 外部隔离开关',
    note: '主电缆从后顶板穿入，通往前顶盖下的电源接线箱。电源 B 随 ATS 选配。',
    entryLabel: '主电源进线',
    endpointLabel: '至设施配电柜',
    color: '#e7b27c',
  },
  'eth-a': {
    name: 'ETH A · 以太网',
    source: '后顶盖内 · ETH A（RJ45）',
    target: '设施监控网 · 接入交换机',
    note: '使用屏蔽 Cat5e 网线。ETH B 是同区的冗余网口。',
    entryLabel: 'ETH A 进线',
    endpointLabel: '至监控交换机',
    color: '#8ac6e7',
  },
  rs485: {
    name: 'SK11 · RS-485',
    source: '后顶盖内 · SK11 端子排',
    target: 'BMS · 串口网关',
    note: '这里展示用于设备监控的 Modbus RTU 路径。SK11 也提供多台 CDU 群控用的 CAN 总线端子。',
    entryLabel: 'SK11 进线',
    endpointLabel: '至 BMS 串口网关',
    color: '#b9a2db',
  },
} as const

export type WiringId = keyof typeof cduWires

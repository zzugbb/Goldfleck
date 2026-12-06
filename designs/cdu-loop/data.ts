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
export type View = 'system' | 'unit' | 'ports' | 'rack-ports'
export type Flow = 'supply' | 'return'

export const flowColors = { supply: '#4f9fdb', return: '#d78267' }

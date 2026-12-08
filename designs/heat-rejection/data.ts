export type SystemId = 'condenser' | 'dry-cooler'
export type RouteId = 'hot-gas' | 'liquid' | 'return' | 'supply'
export type Selection = { system: SystemId; route?: RouteId }
export type View = 'overview' | 'connection' | 'wiring'

export const systems = {
  condenser: { number: '01', name: '风冷冷凝器', model: 'Liebert MC MCM080', room: '01 号机房', endpoint: '精密空调', routes: ['hot-gas', 'liquid'] },
  'dry-cooler': { number: '02', name: '干式冷却器', model: 'Liebert DSO225A', room: '02 号机房', endpoint: 'CDU 设施侧', routes: ['return', 'supply'] },
} as const

export const routes = {
  'hot-gas': { system: 'condenser', name: '热气管', from: '精密空调', to: '冷凝器', medium: '高温气态制冷剂', color: '#ad552d', outward: true },
  liquid: { system: 'condenser', name: '液管', from: '冷凝器', to: '精密空调', medium: '液态制冷剂', color: '#206d6a', outward: false },
  return: { system: 'dry-cooler', name: '回水管', from: 'CDU', to: '干冷器', medium: '回水', color: '#a46b29', outward: true },
  supply: { system: 'dry-cooler', name: '供水管', from: '干冷器', to: 'CDU', medium: '供水', color: '#3b65a2', outward: false },
} satisfies Record<RouteId, { system: SystemId; name: string; from: string; to: string; medium: string; color: string; outward: boolean }>

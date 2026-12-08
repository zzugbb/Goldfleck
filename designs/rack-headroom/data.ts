export const rackIds = ['R01', 'R02', 'R03'] as const
export type RackId = typeof rackIds[number]
export type Mode = 'space' | 'power' | 'cooling'
export type CduId = 'CDU-01' | 'CDU-02'
export type Range = readonly [number, number]
export type Point = [number, number, number]

export const rackSize = 42
export const pitch = .04445
export const rackBase = .125
export const rackDepth = .57
export const railCenter = .23255
export const faceWidth = .4826
export const faceZ = .54
export const rackZ = .62
export const rackHeight = 2.13
export const cduHeight = 1.82
export const cduZ = -1.30
export const panelZ = -1.30
export const panelHeight = 2.03

type Rack = { x: number; occupied: Range[]; reserved: Range[]; power: number; a: number; b: number; liquid: number; airLimit: number; cdu: CduId }
export const racks: Record<RackId, Rack> = {
  R01: { x: -2.08, occupied: [[1,14],[20,30],[36,42]], reserved: [[31,33]], power: 160, a: 260, b: 250, liquid: 130, airLimit: 75, cdu: 'CDU-01' },
  R02: { x: 0, occupied: [[1,23],[30,34],[37,42]], reserved: [[28,29]], power: 85, a: 200, b: 140, liquid: 65, airLimit: 60, cdu: 'CDU-02' },
  R03: { x: 2.08, occupied: [[1,12],[21,28],[35,42]], reserved: [[13,14],[32,34]], power: 88, a: 230, b: 220, liquid: 63, airLimit: 60, cdu: 'CDU-02' },
}
export const cdus = {
  'CDU-01': { x: 3.05, limit: 160 },
  'CDU-02': { x: 4.17, limit: 280 },
}
export const panels = { A: -4.17, B: -3.05 }
export const initial = { units: 4, power: 80, liquid: 60 }
export type Server = typeof initial

export function slotState(id: RackId, unit: number) {
  const { occupied, reserved } = racks[id]
  if (occupied.some(([first, last]) => unit >= first && unit <= last)) return 'occupied'
  if (reserved.some(([first, last]) => unit >= first && unit <= last)) return 'reserved'
  return 'free'
}

// Store capacity in tenths of a kW so equality stays exact.
export type Measure = { used: number; next: number; limit: number | null }
export function measureState({next,limit}: Measure) {
  return limit === null ? 'unknown' : next > limit ? 'blocked' : 'pass'
}
export function evaluate(id: RackId, server: Server, missingB: boolean) {
  const rack = racks[id]
  let first = 0, longest = 0, run = 0
  for (let unit = 1; unit <= rackSize; unit++) {
    run = slotState(id, unit) === 'free' ? run + 1 : 0
    longest = Math.max(longest, run)
    if (!first && run === server.units) first = unit - run + 1
  }
  const space: Range | null = first ? [first, first + server.units - 1] : null
  const peers = rackIds.filter(peer => racks[peer].cdu === rack.cdu)
  const usedLiquid = peers.reduce((sum, peer) => sum + racks[peer].liquid, 0)
  const power = rack.power + server.power
  const air = rack.power - rack.liquid
  const a: Measure = { used: rack.power, next: power, limit: rack.a }
  const b: Measure = { used: rack.power, next: power, limit: missingB ? null : rack.b }
  const liquid: Measure = { used: usedLiquid, next: usedLiquid + server.liquid, limit: cdus[rack.cdu].limit }
  const airflow: Measure = { used: air, next: air + server.power - server.liquid, limit: rack.airLimit }
  const fails = (metric: Measure) => measureState(metric) === 'blocked'
  const failures: { mode: Mode; label: string }[] = []
  if (!space) failures.push({ mode: 'space', label: '连续 U 位不足' })
  const failsA = fails(a), failsB = fails(b)
  if (failsA || failsB) failures.push({ mode: 'power', label: '单路供电不足' })
  if (fails(liquid) || fails(airflow)) failures.push({ mode: 'cooling', label: '冷却不足' })
  const mode = failures[0]?.mode ?? (missingB ? 'power' : 'space')
  const focus: Focus = mode === 'power'
    ? failsA && failsB ? null : failsA ? 'A' : 'B'
    : mode === 'cooling' ? fails(liquid) ? 'liquid' : 'air' : null
  return { space, longest, a, b, liquid, airflow, peers, failures, missingB, focus, mode,
    status: failures.length ? 'blocked' : missingB ? 'unknown' : 'pass',
    label: failures.length > 1 ? failures.map(failure => failure.label).join('、') : failures[0]?.label ?? (missingB ? '待核实' : '可安排'),
  } as const
}

export type Side = 'A' | 'B'
export type Focus = Side | 'liquid' | 'air' | null
export const sides = ['A','B'] as const
export const water = ['supply','return'] as const
export type Water = typeof water[number]
export const colors = { A:'#b4c5ff', B:'#f0bb70', supply:'#68e0cf', return:'#e59b87', air:'#b7e0a0' }
export const busY = 3.18
export const beamY = 3.65
export const rackPipeZ = rackZ-.47

export function circuit(side: Side) {
  const x = panels[side]
  const z = side === 'A' ? .54 : .91
  const tapX = (id: RackId) => racks[id].x+(side === 'A' ? -.25 : .25)
  const end = tapX('R03')+.18
  return {
    x,z,end,tapX,
    feeder: [[x,panelHeight,panelZ+.12],[x,3.47,panelZ+.12],[x,3.47,z],[x,busY,z]] as Point[],
  }
}

export function liquidLine(cdu: CduId, kind: Water) {
  const main = cdu === 'CDU-01'
  const supply = kind === 'supply'
  const ids = rackIds.filter(id => racks[id].cdu === cdu)
  const offset = supply ? -.105 : .105
  const x = cdus[cdu].x+(supply ? -.15 : .15)
  const z = (main ? -1.06 : -.69)+(supply ? 0 : .21)
  const y = (main ? 2.53 : 2.93)+(supply ? 0 : .20)
  const tapX = (id: RackId) => racks[id].x+offset
  const end = tapX(ids[0])-.13
  const header: Point[] = [[x,cduHeight,cduZ-.22],[x,y,cduZ-.22],[x,y,z],[end,y,z]]
  const hose = (id: RackId): Point[] => {
    const x = tapX(id)
    return [[x,y,z],[x,y,z+.21],[x,y-.155,z+.38],[x,rackHeight+.20,rackPipeZ],[x,rackHeight,rackPipeZ]]
  }
  return { x,y,z,end,ids,header,tapX,hose }
}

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
export const rackZ = .62
export const rackHeight = 2.13
export const cduHeight = 1.82
export const cduZ = -1.30
export const panelZ = -1.30
export const panelHeight = 2.03

type Rack = { x: number; occupied: Range[]; reserved: Range[]; watts: number; a: number; b: number; liquid: number; airLimit: number; cdu: CduId }
export const racks: Record<RackId, Rack> = {
  R01: { x: -2.08, occupied: [[1,14],[20,30],[36,42]], reserved: [[31,33]], watts: 160, a: 260, b: 250, liquid: 130, airLimit: 75, cdu: 'CDU-01' },
  R02: { x: 0, occupied: [[1,23],[30,34],[37,42]], reserved: [[28,29]], watts: 85, a: 200, b: 140, liquid: 65, airLimit: 60, cdu: 'CDU-02' },
  R03: { x: 2.08, occupied: [[1,12],[21,28],[35,42]], reserved: [[13,14],[32,34]], watts: 88, a: 230, b: 220, liquid: 63, airLimit: 60, cdu: 'CDU-02' },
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

export type Measure = { used: number; next: number; limit: number | null }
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
  const power = rack.watts + server.power
  const air = rack.watts - rack.liquid
  const a: Measure = { used: rack.watts, next: power, limit: rack.a }
  const b: Measure = { used: rack.watts, next: power, limit: missingB ? null : rack.b }
  const liquid: Measure = { used: usedLiquid, next: usedLiquid + server.liquid, limit: cdus[rack.cdu].limit }
  const airflow: Measure = { used: air, next: air + server.power - server.liquid, limit: rack.airLimit }
  const fails = (metric: Measure) => metric.limit !== null && metric.next > metric.limit
  const failures: { mode: Mode; label: string }[] = []
  if (!space) failures.push({ mode: 'space', label: '连续 U 位不足' })
  if (fails(a) || fails(b)) failures.push({ mode: 'power', label: '单路供电不足' })
  if (fails(liquid) || fails(airflow)) failures.push({ mode: 'cooling', label: '冷却不足' })
  return { space, longest, a, b, liquid, airflow, peers, failures, missingB,
    status: failures.length ? 'blocked' : missingB ? 'unknown' : 'pass',
    label: failures.length > 1 ? failures.map(failure => failure.label).join('、') : failures[0]?.label ?? (missingB ? '待核实' : '可安排'),
    mode: failures[0]?.mode ?? (missingB ? 'power' : 'space'),
  } as const
}

export type Run = {
  mode: Exclude<Mode,'space'>; name: string; ids: readonly RackId[]; color: string; radius: number; points: Point[]
}
export const routes: Run[] = []
const run = (mode: Run['mode'], name: string, ids: readonly RackId[], color: string, radius: number, points: Point[]) =>
  routes.push({ mode, name, ids, color, radius, points })

for (const [index, side] of (['A','B'] as const).entries()) {
  const y = 2.98 + index * .25, lane = .45 + index * .25, panelX = panels[side], offset = index ? .28 : -.28
  const color = index ? '#f0b96b' : '#bdc6ff'
  const end = racks.R03.x + offset
  run('power', `${side} 路母线`, rackIds, color, .033, [[panelX,panelHeight,panelZ+.12],[panelX,y,panelZ+.12],[panelX,y,lane],[end,y,lane]])
  for (const id of rackIds) {
    const x = racks[id].x + offset
    run('power', `${id}_${side}`, [id], color, .022, [[x,y,lane],[x,rackHeight,lane]])
  }
}

for (const cdu of Object.keys(cdus) as CduId[]) {
  const ids = rackIds.filter(id => racks[id].cdu === cdu)
  for (const [index, kind] of (['供液','回液'] as const).entries()) {
    const x = cdus[cdu].x + (index ? .13 : -.13)
    const z = cduZ-.22, lane = (cdu === 'CDU-01' ? -1.18 : -.62) + index*.20
    const y = (cdu === 'CDU-01' ? 2.51 : 2.91) + index*.17
    const offset = index ? .08 : -.08
    const color = index ? '#e59b87' : '#68e0cf'
    const end = racks[ids[0]].x + offset
    run('cooling', `${cdu}_${kind}`, ids, color, .043, [[x,cduHeight,z],[x,y,z],[x,y,lane],[end,y,lane]])
    for (const id of ids) {
      const branchX = racks[id].x + offset
      run('cooling', `${id}_${kind}`, ids, color, .027, [[branchX,y,lane],[branchX,y,rackZ-.48],[branchX,rackHeight,rackZ-.48]])
    }
  }
}

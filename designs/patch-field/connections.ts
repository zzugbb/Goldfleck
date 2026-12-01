export type Bank = 'A' | 'B'
export type Port = { bank: Bank; row: number }
export type Lead = {
  a: number
  b: number
  color: readonly [number, number, number]
  sag: number
  skew: number
}

export const leads: Lead[] = [
  { a: 1, b: 3, color: [220, 161, 40], sag: 0.047, skew: 0.043 },
  { a: 2, b: 5, color: [210, 54, 55], sag: 0.069, skew: 0.072 },
  { a: 3, b: 1, color: [57, 145, 148], sag: 0.039, skew: -0.04 },
  { a: 4, b: 4, color: [111, 157, 195], sag: 0.083, skew: -0.02 },
  { a: 5, b: 2, color: [158, 131, 173], sag: 0.036, skew: -0.05 },
]

export function name(port: Port) {
  return port.bank + String(port.row).padStart(2, '0')
}
export function connection(port: Port) {
  return leads.find(
    (lead) => port.row === (port.bank === 'A' ? lead.a : lead.b),
  )
}
export function peer(port: Port): Port | undefined {
  const lead = connection(port)
  if (!lead) return undefined
  return port.bank === 'A'
    ? { bank: 'B', row: lead.b }
    : { bank: 'A', row: lead.a }
}

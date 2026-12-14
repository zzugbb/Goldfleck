// Millimetres. The front wall surface is Z = 0, outside is +Z.
export const size = {
  face: [650, 260],
  opening: [610, 232],
  wall: 200,
  duct: [470, 190],
  joint: -400,
  end: -1440,
  hangers: [-600, -1120],
} as const

// Both floor strips use the same building datum and viewing direction.
// On the west elevation the observer sees increasing room X to the left.
export const facade = { centerX: 12250, width: 8100, axisHeight: 2510 }
export const floors = [
  { name: '检修区', roomX: 9000, level: 0, supply: 350, exhaust: 3950 },
  { name: '配电区', roomX: 9250, level: 5000, supply: -250, exhaust: 6250 },
] as const

export function ports(floor: number) {
  const { roomX, level, supply, exhaust } = floors[floor]
  const origin = facade.centerX - roomX
  return {
    pitch: exhaust - supply,
    supply: origin - supply,
    exhaust: origin - exhaust,
    elevation: level + facade.axisHeight,
  }
}

export type Role = 'supply' | 'exhaust'

// In the model +Z points out of the building. The native arrow points along +X.
export function direction(role: Role) {
  const sign = role === 'supply' ? -1 : 1
  return { sign, turn: (-sign * Math.PI) / 2, text: sign < 0 ? '室外 → 室内' : '室内 → 室外' }
}

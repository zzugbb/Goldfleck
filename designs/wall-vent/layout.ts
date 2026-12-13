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

// Viewed from outside, increasing room X runs towards the left.
export const floors = [
  { name: '检修区', supply: 350, exhaust: 3950 },
  { name: '配电区', supply: -250, exhaust: 6250 },
] as const

export function ports(floor: number) {
  const { supply, exhaust } = floors[floor]
  const pitch = exhaust - supply
  return { pitch, supply: pitch / 2, exhaust: -pitch / 2 }
}

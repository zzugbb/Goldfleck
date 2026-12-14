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

// Screen pixels. Spread labels only where their projected boxes overlap.
// The leaders always end at the original projected points.
export function placeLabels(points: { x: number; y: number }[], width: number, w: number, h: number) {
  const step = w + 6,
    margin = w / 2 + 3
  const labels = points.map(({ x, y }, i) => ({ x, y, i })).sort((a, b) => a.x - b.x)
  // Pack from both edges and average the two valid layouts. This keeps a
  // cluster centred on its anchors even when viewed exactly edge-on.
  function pack(direction: number) {
    const centers = points.map((p) => p.x)
    for (const dir of [direction, -direction]) {
      const order = dir === 1 ? labels : [...labels].reverse()
      for (const [i, a] of order.entries()) {
        let x = dir === 1 ? Math.max(margin, centers[a.i]) : Math.min(width - margin, centers[a.i])
        for (const b of order.slice(0, i)) {
          if (Math.abs(a.y - b.y) >= h + 5) continue
          if (dir === 1) x = Math.max(x, centers[b.i] + step)
          else x = Math.min(x, centers[b.i] - step)
        }
        centers[a.i] = x
      }
    }
    return centers
  }
  const left = pack(1),
    right = pack(-1)
  return left.map((x, i) => (x + right[i]) / 2)
}

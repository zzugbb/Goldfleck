export type Rack = {
  id: string
  x: number
  depth: number
  profile: readonly [number, number, number, number]
}
export const levels = [1, 14, 28, 42] as const

// Inlet temperatures for the four sensor heights of each simulated rack.
const profiles: Rack['profile'][] = [
  [19.2, 21.1, 23.2, 24.3],
  [19.7, 22.6, 26.8, 28.0],
  [20.3, 23.2, 29.6, 31.0],
  [19.9, 21.5, 23.7, 26.2],
  [18.5, 20.1, 22.3, 24.1],
  [19.6, 22.9, 27.6, 29.4],
  [21.0, 24.8, 31.4, 34.2],
  [19.4, 22.0, 25.2, 26.7],
]

export const racks: Rack[] = profiles.map((profile, index) => ({
  id: (index < 4 ? 'A0' : 'B0') + ((index % 4) + 1),
  x: (index % 4) * 1.14,
  depth: index < 4 ? 1.92 : 0,
  profile,
}))

export function temperature(rack: Rack, level: number) {
  const upper = levels.findIndex((height) => height >= level)
  if (upper < 1) return rack.profile[upper === 0 ? 0 : 3]
  const lower = upper - 1
  const fraction = (level - levels[lower]) / (levels[upper] - levels[lower])
  return (
    rack.profile[lower] + fraction * (rack.profile[upper] - rack.profile[lower])
  )
}

const stops = [
  [18, 70, 104, 196],
  [22, 64, 149, 220],
  [25, 111, 210, 217],
  [28, 237, 230, 160],
  [30, 239, 165, 75],
  [32, 228, 90, 51],
  [36, 189, 49, 42],
]

export function heatColor(degrees: number, alpha = 1) {
  const upper = stops.findIndex((stop) => stop[0] >= degrees)
  const hi = stops[upper < 0 ? stops.length - 1 : upper]
  const lo = stops[Math.max(0, stops.indexOf(hi) - 1)]
  const t =
    hi === lo
      ? 0
      : Math.max(0, Math.min(1, (degrees - lo[0]) / (hi[0] - lo[0])))
  const rgb = [1, 2, 3].map((i) => Math.round(lo[i] + (hi[i] - lo[i]) * t))
  return `rgba(${rgb.join(',')},${alpha})`
}

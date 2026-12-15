// Metres, +Y up, +Z toward the operator. Each pair of adjacent pins is one rigid slat.
export const width = 2.8,
  height = 2.8,
  initial = 1.58
export const load = { width: 0.85, height: 2.32, depth: 1.3 }
export const pitch = 0.075,
  count = 51,
  shoe = 0.096,
  track = 0.068
export const shaft = { y: 3.235, z: 0.253, r: 0.126 }
export const speed = 0.4
const lip = 2.9
const advance = 0.023 / (2 * Math.PI)
type Pin = { y: number; z: number }
export const distance = (a: Pin, b: Pin) => Math.hypot(a.y - b.y, a.z - b.z)

// Sample an Archimedean spiral by chord length, not by arc length.
const winding = [{ angle: 0, r: shaft.r }]
for (let j = 0; j < count; j++) {
  const last = winding[j]
  let lo = 0,
    hi = 0.8
  for (let k = 0; k < 32; k++) {
    const a = (lo + hi) / 2,
      r = last.r + a * advance
    if (Math.hypot(r * Math.sin(a), last.r - r * Math.cos(a)) < pitch) lo = a
    else hi = a
  }
  winding.push({ angle: last.angle + hi, r: last.r + hi * advance })
}

function chain(turn: number) {
  const pins: Pin[] = []
  const guide = { y: lip, z: track }
  for (const { angle, r } of winding) {
    const t = turn - angle
    const next = { y: shaft.y + r * Math.sin(t), z: shaft.z - r * Math.cos(t) }
    const last = pins.at(-1)
    // Leave the coil at the tangent from the flared guide mouth.
    if (last && t < 0.2 && (next.y - last.y) * (guide.z - last.z) >= (next.z - last.z) * (guide.y - last.y))
      break
    pins.push(next)
  }
  while (pins.length <= count) {
    const last = pins.at(-1)!
    const d = distance(last, guide)
    if (last.y <= lip || d <= pitch) {
      pins.push({ y: last.y - Math.sqrt(pitch ** 2 - (last.z - track) ** 2), z: track })
    } else {
      pins.push({ y: last.y + ((lip - last.y) * pitch) / d, z: last.z + ((track - last.z) * pitch) / d })
    }
  }
  return pins
}
export function pose(clearance: number) {
  const y = Math.max(0, Math.min(height, clearance)) + shoe
  let lo = 0,
    hi = winding[count].angle
  for (let step = 0; step < 26; step++) {
    const turn = (lo + hi) * 0.5
    if (chain(turn)[count].y < y) lo = turn
    else hi = turn
  }
  const turn = (lo + hi) * 0.5
  const pins = chain(turn)
  const slats = pins
    .slice(1)
    .map((p, i) => ({ y: p.y, z: p.z, angle: Math.atan2(pins[i].z - p.z, pins[i].y - p.y) }))
  return { turn, pins, slats }
}

export function margin(h: number) {
  return Math.round((h - load.height) * 1000)
}
export function canPass(h: number) {
  return margin(h) > 0
}

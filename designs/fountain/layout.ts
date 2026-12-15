export const floor = 0.145
export const water = 0.405
export const outlet = 0.435
export const spacing = 1.52
export const normalHeight = 1.9
export const maxHeight = 2.3
export const minHeight = 0.7
export const range = [-2, -1, 0, 1, 2]
export const tau = 2 * Math.PI
// A vertical core and two pitched crowns. Height is measured above the waterline.
export const ports = [
  { x: 0, z: 0, dx: 0, dz: 0, scale: 1, radius: 0.018 },
  ...[5, 10].flatMap((count, tier) =>
    Array.from({ length: count }, (_, i) => {
      const angle = (tau * (i + (tier ? 0.5 : 0))) / count,
        r = tier ? 0.054 : 0.033,
        slope = tier ? 0.195 : 0.093
      return {
        x: r * Math.cos(angle),
        z: r * Math.sin(angle),
        dx: slope * Math.cos(angle),
        dz: slope * Math.sin(angle),
        scale: tier ? 0.39 : 0.75,
        radius: tier ? 0.0055 : 0.006,
      }
    }),
  ),
]
export type Port = (typeof ports)[number]
export function lift(i: number, h: number) {
  return h * [1, 0.66, 0.42][Math.abs(i)]
}
export function path(i: number, port: Port, h: number, flow = 1) {
  const rise = lift(i, h) * port.scale + water - outlet
  const speed = Math.sqrt(2 * 9.81 * rise) * flow
  const duration = (speed + Math.sqrt(speed * speed + 2 * 9.81 * (outlet - water))) / 9.81
  return { speed, duration }
}
export function point(i: number, port: Port, h: number, f: number) {
  const { speed, duration } = path(i, port, h)
  const t = duration * f
  return [
    i * spacing + port.x + port.dx * speed * t,
    outlet + t * (speed - 4.905 * t),
    port.z + port.dz * speed * t + (port.scale === 1 ? 0.105 * f * f : 0),
  ] as const
}

export function landingRadius(i: number, port: Port, h: number, flow = 1) {
  const { speed, duration } = path(i, port, h, flow)
  return Math.hypot(port.x + port.dx * speed * duration, port.z + port.dz * speed * duration)
}

// Store launch conditions at fixed intervals, independent of the display frame rate.
// Include the longest flight plus the secondary spray (0.34 s).
export const samples = 108
export const frequency = 60
export function launchHistory() {
  const values = new Float32Array(samples * 2)
  let remainder = 0
  function reset(height: number, flow: number) {
    for (let k = 0; k < values.length; k += 2) {
      values[k] = height
      values[k + 1] = flow
    }
    remainder = 0
  }
  reset(normalHeight, 1)
  function advance(dt: number, height: number, flow: number) {
    remainder += dt * frequency
    while (remainder >= 1) {
      values.copyWithin(2, 0)
      values[0] = height
      values[1] = flow
      remainder--
    }
  }
  return { values, reset, advance }
}

// Metres, Y up. The three parking spaces start at Z=inset and open towards +Z.
export const pitch = 2.8
export const posts = [-3.9, -1.4, 1.4, 3.9]
export const slope = (7 * Math.PI) / 180
export const origin = { y: 2.96, z: -0.435 }
export const beamBottom = -0.43
export const panel = { width: 1.134, length: 1.762, height: 0.03, holeX: 0.5475, holeZ: 0.55 }
export const longitudinal = panel.length + 0.024
export const lateral = panel.width + 0.024
export const rows = [0, 1, 2].map((i) => panel.length / 2 + i * longitudinal)
export const depth = rows[2] + panel.length / 2
export const start = 0.5,
  end = 4.6
export const inset = 0.14
export const setback = 0.8
export const charger = { x: -2.2, z: -0.4 }

export function onRoof(x: number, y: number, z: number): [number, number, number] {
  return [
    x,
    origin.y + y * Math.cos(slope) + z * Math.sin(slope),
    origin.z + z * Math.cos(slope) - y * Math.sin(slope),
  ]
}
export function headroom(z: number) {
  return origin.y + beamBottom / Math.cos(slope) + (z - origin.z) * Math.tan(slope)
}

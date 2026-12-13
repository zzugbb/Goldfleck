import { png } from '../../scripts/glb-surfaces.mjs'
import { saveMetalwork } from '../../scripts/metalwork-glb.mjs'

// Half cells, ribbon contacts and a wider insulating band between the two halves.
// Encode the pattern into the laminate instead of exporting thousands of hairlines.
const cells = png(1152, 1800, 3, (x, y) => {
  const u = x % 192,
    v = y % 75
  const margin = Math.abs(y - 899.5)
  if (margin < 5 || u < 2 || v < 2) return [164, 175, 185]
  if (Math.min(u, 193 - u) + Math.min(v, 76 - v) < 9) return [127, 139, 150]
  // Narrow tinned ribbons, small contact pads and much finer cross fingers.
  const ribbon = u % 12 === 7
  const pad = Math.abs((u % 12) - 7) <= 1 && (v === 9 || v === 37 || v === 65)
  const b = (Math.floor(x / 192) * 11 + Math.floor(y / 75) * 7) % 8
  const tone = b + (v % 3 === 1 ? 7 : 0)
  if (pad) return [149, 166, 180]
  return ribbon ? [64, 86, 108] : [9 + tone, 25 + tone, 47 + tone * 1.45]
})

export function save(root, name) {
  return saveMetalwork(root, name, import.meta.url, { Cells: [cells, 'Half cut'] })
}

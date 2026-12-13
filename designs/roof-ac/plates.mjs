import { png } from '../../scripts/glb-surfaces.mjs'
import { body, mount, pipes } from './layout.ts'

// Original single-stroke lettering on a 5 × 7 grid. Each digit pair is
// an (x, y) point. A space separates pen strokes within a glyph.
const paths = {
  ' ': '', '/': '4006', '.': '2526',
  0: '103041453616050110', 1: '012026 0646', 2: '01103041420646',
  3: '004023334445361605', 4: '3036 300444', 5: '4000033344453606',
  6: '30100105163645443303', 7: '004016', 8: '103041423313020110 133344453616050413',
  9: '43130201103041453616', A: '062046 1434', C: '4130100105163645',
  D: '00063645413000', E: '40000646 0333', F: '400006 0333',
  G: '41301001051636454323', H: '0006 0343 4046', I: '0040 2026 0646',
  L: '000646', M: '0600234046', N: '06004640', O: '103041453616050110',
  Q: '103041443616050110 2446', S: '413010010213334445361605',
  T: '0040 2026', U: '000516364540', W: '0005234540', X: '0046 4006',
}
const dark = [25, 43, 53], light = [237, 239, 233], orange = [242, 107, 41]
function plate(w, h) {
  const scale = 4, width = w * scale, height = h * scale
  const buffer = Array(width * height).fill(dark)
  function bar(x, y, w, h, color) {
    for (let j = y * scale; j < (y + h) * scale; j++)
      buffer.fill(color, j * width + x * scale, j * width + (x + w) * scale)
  }
  function label(x, y, text, color, n = 1) {
    const step = n * scale
    const radius = step * (n === 1 ? 0.38 : 0.51)
    function point(cx, cy) {
      for (let v = Math.floor(cy - radius); v <= cy + radius; v++)
        for (let u = Math.floor(cx - radius); u <= cx + radius; u++)
          if (Math.hypot(u + 0.5 - cx, v + 0.5 - cy) <= radius) buffer[v * width + u] = color
    }
    for (const c of text) {
      for (const stroke of paths[c].split(' ')) {
        for (let i = 2; i < stroke.length; i += 2) {
          const a = Number(stroke[i - 2]), b = Number(stroke[i - 1])
          const dx = Number(stroke[i]) - a, dy = Number(stroke[i + 1]) - b
          const count = Math.ceil(2 * step * Math.hypot(dx, dy))
          for (let j = 0; j <= count; j++)
            point(x * scale + step * (a + 0.5 + dx * j / count), y * scale + step * (b + 0.5 + dy * j / count))
        }
      }
      x += 6 * n
    }
  }
  const bytes = () => png(width, height, 3, (x, y) => buffer[y * width + x])
  return { bar, label, bytes }
}

export function badge(text) {
  const { bar, label, bytes } = plate(112, 30)
  bar(0, 0, 5, 30, orange)
  label(14, 8, text, light, 2)
  return [bytes(), text]
}

export function servicePlate() {
  const { bar, label, bytes } = plate(144, 144)
  bar(0, 0, 8, 25, orange)
  label(15, 5, 'GF / AC', light, 2)
  label(121, 12, 'MM', light)
  bar(2, 25, 140, 117, light)
  const specs = [
    ['CASE W', body.width], ['CASE D', body.depth], ['UNIT H', body.height],
    ['LIQ OD', pipes[0].diameter], ['GAS OD', pipes[1].diameter],
    ['MOUNT', 2 * mount.halfPitch + ' X ' + 2 * mount.halfDepth],
  ]
  specs.forEach(([name, value], i) => {
    const y = 26 + i * 19
    if (i) bar(5, y, 134, 1, dark)
    label(9, y + 6, name, dark)
    label(136 - String(value).length * 6, y + 6, String(value), dark)
  })
  bar(56, 26, 1, 114, dark)
  return [bytes(), 'Reference dimensions in mm']
}

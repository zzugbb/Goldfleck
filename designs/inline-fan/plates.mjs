// Stroke lettering for this sample. All dimensions printed on the plate come from the model.
import { png } from '../../scripts/glb-surfaces.mjs'
import { fan } from './layout.ts'

const strokes = {
  A: '060210304246 0444',
  B: '06003041423303 3344453606',
  C: '400001050646',
  D: '06003041453606',
  E: '40000646 0333',
  F: '400006 0333',
  G: '41301001051636454323',
  H: '0006 0343 4046',
  I: '0040 2026 0646',
  J: '004045361605',
  K: '0006 400346',
  L: '000646',
  M: '0600234046',
  N: '06004640',
  O: '103041453616050110',
  P: '06003041423303',
  R: '06003041423303 2346',
  T: '0040 2026',
  U: '000516364540',
  X: '0046 4006',
  0: '103041453616050110 0541',
  1: '112026 1636',
  2: '01103041420646',
  3: '0040233445360615',
  4: '36300343',
  5: '400003334445361605',
  6: '3010010516364544331304',
  7: '004016',
  8: '103041423313020110 1304051636454433',
  9: '1636454130100102133342',
  '-': '0343',
  '/': '4006',
}
function print(width, height, artwork) {
  const pixels = new Uint8Array(width * height).fill(227)
  function line(x, y, u, v, r = 1, ink = 41) {
    const dx = u - x,
      dy = v - y
    for (let i = Math.floor(Math.min(x, u) - r); i <= Math.max(x, u) + r; i++)
      for (let j = Math.floor(Math.min(y, v) - r); j <= Math.max(y, v) + r; j++) {
        const t = Math.max(0, Math.min(1, ((i - x) * dx + (j - y) * dy) / (dx * dx + dy * dy)))
        if (Math.hypot(i - x - t * dx, j - y - t * dy) <= r) pixels[j * width + i] = ink
      }
  }
  function text(x, y, label, size, ink) {
    for (const char of label) {
      if (char !== ' ')
        for (const path of strokes[char].split(' ')) {
          for (let i = 2; i < path.length; i += 2) {
            const a = x + path[i - 2] * size,
              b = y + path[i - 1] * size,
              c = x + path[i] * size,
              d = y + path[i + 1] * size
            line(a, b, c, d, size * 0.55, ink)
          }
        }
      x += size * 6.6
    }
  }
  artwork(line, text)
  return png(width, height, 1, (x, y) => [pixels[x + y * width]])
}
export const plates = {
  'Duct plate': [
    print(512, 384, (line, text) => {
      for (let y = 10; y < 99; y++) line(10, y, 501, y, 1, 33)
      text(37, 40, 'GF / INLINE FAN', 4.6, 248)
      text(32, 124, fan.port.join(' X ') + ' MM', 5.2)
      line(16, 179, 495, 179, 2)
      text(32, 207, 'PITCH ' + fan.pitch.join(' X '), 3.9)
      text(32, 260, 'LENGTH ' + fan.half * 2 + ' MM', 3.9)
      line(16, 309, 495, 309, 2)
      text(32, 333, 'GOLDFLECK / IF-01', 3.6)
    }),
    'Fan dimensions',
  ],
  'Motor plate': [
    print(384, 176, (line, text) => {
      text(29, 23, 'MOTOR / M1', 5.2)
      line(17, 87, 366, 87, 2)
      text(29, 114, 'GF / JB-01', 4.5)
    }),
    'Junction box ID',
  ],
}

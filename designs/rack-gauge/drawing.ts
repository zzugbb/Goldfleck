import { capacity, endOf, installed, type Unit } from './planner'

type Point = [number, number]
const ink = '#f7ebcd',
  dim = '#bdd1d0',
  muted = '#90afb6',
  blue = '#14385e',
  deep = '#0b2a4d',
  coral = '#ff9777'
export function geometry(compact: boolean) {
  const width = compact ? 600 : 820,
    height = compact ? 525 : 600
  const bay = compact ? 352 : 405,
    x = compact ? 102 : 277,
    y = compact ? 62 : 76
  const row = bay * (44.45 / 482.6),
    bottom = y + row * capacity
  return { width, height, bay, x, y, row, bottom, compact }
}
type Layout = ReturnType<typeof geometry>

export function render(
  ctx: CanvasRenderingContext2D,
  g: Layout,
  draft: Unit,
  additions: Unit[],
  valid: boolean,
  placed: boolean,
) {
  const { width: W, height: H, bay, x, y, row, bottom, compact } = g
  ctx.clearRect(0, 0, W, H)
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  function line(points: Point[], color = ink, weight = 1) {
    ctx.beginPath()
    points.forEach(([px, py], i) =>
      i ? ctx.lineTo(px, py) : ctx.moveTo(px, py),
    )
    ctx.strokeStyle = color
    ctx.lineWidth = weight
    ctx.stroke()
  }
  function box(
    px: number,
    py: number,
    w: number,
    h: number,
    color: string,
    fill?: string,
    weight = 1,
    r = 0,
  ) {
    ctx.beginPath()
    ctx.roundRect(px, py, w, h, r)
    if (fill) {
      ctx.fillStyle = fill
      ctx.fill()
    }
    ctx.strokeStyle = color
    ctx.lineWidth = weight
    ctx.stroke()
  }
  function dot(
    px: number,
    py: number,
    r: number,
    color: string,
    fill?: string,
  ) {
    ctx.beginPath()
    ctx.arc(px, py, r, 0, Math.PI * 2)
    if (fill) {
      ctx.fillStyle = fill
      ctx.fill()
    }
    ctx.strokeStyle = color
    ctx.lineWidth = 0.85
    ctx.stroke()
  }
  function label(
    text: string,
    px: number,
    py: number,
    size: number,
    color = ink,
    align: CanvasTextAlign = 'left',
    weight = '',
  ) {
    ctx.textAlign = align
    ctx.fillStyle = color
    ctx.font = weight + ' ' + size + 'px Georgia,"Songti SC",serif'
    ctx.fillText(text, px, py)
    ctx.textAlign = 'left'
  }
  function poly(points: Point[], color: string) {
    ctx.beginPath()
    points.forEach(([a, b], i) => (i ? ctx.lineTo(a, b) : ctx.moveTo(a, b)))
    ctx.closePath()
    ctx.fillStyle = color
    ctx.fill()
  }
  function horizontalDimension(
    x1: number,
    x2: number,
    py: number,
    title: string,
  ) {
    const mid = (x1 + x2) / 2,
      half = 65
    line(
      [
        [x1, py - 6],
        [x1, py + 7],
      ],
      dim,
    )
    line(
      [
        [x2, py - 6],
        [x2, py + 7],
      ],
      dim,
    )
    line(
      [
        [x1, py],
        [mid - half, py],
      ],
      dim,
    )
    line(
      [
        [mid + half, py],
        [x2, py],
      ],
      dim,
    )
    poly(
      [
        [x1, py],
        [x1 + 7, py - 2.2],
        [x1 + 7, py + 2.2],
      ],
      dim,
    )
    poly(
      [
        [x2, py],
        [x2 - 7, py - 2.2],
        [x2 - 7, py + 2.2],
      ],
      dim,
    )
    label(title, mid, py + 4, 13, ink, 'center')
  }
  function verticalDimension(px: number, top: number, base: number) {
    const mid = (top + base) / 2
    line(
      [
        [px - 8, top],
        [px + 8, top],
      ],
      dim,
    )
    line(
      [
        [px - 8, base],
        [px + 8, base],
      ],
      dim,
    )
    line(
      [
        [px, top],
        [px, mid - 13],
      ],
      dim,
    )
    line(
      [
        [px, mid + 10],
        [px, base],
      ],
      dim,
    )
    poly(
      [
        [px, top],
        [px - 2.2, top + 7],
        [px + 2.2, top + 7],
      ],
      dim,
    )
    poly(
      [
        [px, base],
        [px - 2.2, base - 7],
        [px + 2.2, base - 7],
      ],
      dim,
    )
    label('12U', px, mid + 3, 14, ink, 'center', 'bold')
  }
  function perforations(
    left: number,
    top: number,
    w: number,
    h: number,
    step: number,
    color: string,
  ) {
    ctx.fillStyle = color
    const lines = Math.floor(h / step)
    for (let r = 0; r < lines; r++) {
      const shift = (r % 2) * step * 0.43
      for (let a = step * 0.55 + shift; a < w - 1; a += step) {
        ctx.beginPath()
        ctx.arc(left + a, top + (r + 0.6) * step, step * 0.2, 0, Math.PI * 2)
        ctx.fill()
      }
    }
  }
  function fan(cx: number, cy: number, r: number, color: string) {
    box(cx - r - 2, cy - r - 2, r * 2 + 4, r * 2 + 4, color, undefined, 0.65, 2)
    for (const factor of [1, 0.77, 0.5, 0.24]) dot(cx, cy, r * factor, color)
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3
      line(
        [
          [cx + Math.cos(a) * r * 0.28, cy + Math.sin(a) * r * 0.28],
          [
            cx + Math.cos(a + 0.25) * r * 0.92,
            cy + Math.sin(a + 0.25) * r * 0.92,
          ],
        ],
        color,
        0.85,
      )
    }
    for (const dx of [-1, 1])
      for (const dy of [-1, 1])
        dot(cx + dx * (r - 0.6), cy + dy * (r - 0.6), 0.9, color)
  }
  function paintDevice(device: Unit, mode: 'fixed' | 'new' | 'preview') {
    const top = bottom - row * endOf(device) + 1,
      h = row * device.size - 2
    const c = mode === 'preview' ? deep : ink,
      f = mode === 'preview' ? coral : mode === 'new' ? '#244b6b' : blue
    box(x + 1, top, bay - 2, h, c, f, 1.3, 1.8)
    box(x + 4, top + 3, bay - 8, h - 6, c, undefined, 0.6, 1)
    for (const side of [x + 8, x + bay - 8]) {
      for (const yy of [top + 6, top + h - 6]) {
        dot(side, yy, 2.3, c)
        line(
          [
            [side - 1.1, yy + 0.8],
            [side + 1.1, yy - 0.8],
          ],
          c,
          0.55,
        )
      }
    }
    ctx.save()
    ctx.translate(x + 15, top + 4)
    const inner = bay - 30,
      high = h - 8
    if (device.face === 'network') {
      const start = inner * 0.145,
        portW = inner * 0.052,
        portH = Math.min(9, high * 0.37)
      for (let i = 0; i < 12; i++) {
        const px = start + i * portW + (i >= 6 ? 4 : 0)
        box(px, high * 0.5 - portH / 2, portW - 2, portH, c, undefined, 0.9, 1)
        for (let k = 1; k <= 3; k++)
          line(
            [
              [px + k * 2, high * 0.5 + portH / 2 - 2],
              [px + k * 2, high * 0.5 + portH / 2],
            ],
            c,
            0.55,
          )
      }
      for (let i = 0; i < 8; i++)
        dot(
          6 + (i % 4) * 5.4,
          high * 0.43 + Math.floor(i / 4) * 4.3,
          0.85,
          c,
          c,
        )
      perforations(inner * 0.83, 2, inner * 0.16, high - 2, 3.3, c)
    } else if (device.face === 'compute') {
      const r = Math.min(high * 0.35, inner * 0.061)
      fan(inner * 0.105, high / 2, r, c)
      fan(inner * 0.285, high / 2, r, c)
      const grille = inner * 0.395
      box(grille, 4, inner * 0.28, high - 8, c, undefined, 0.65)
      perforations(grille + 2, 6, inner * 0.28 - 4, high - 12, 4.15, c)
      for (let i = 0; i < 2; i++) {
        const yy = high * 0.11 + i * high * 0.4
        box(inner * 0.71, yy, inner * 0.23, high * 0.31, c, undefined, 1, 1.6)
        box(
          inner * 0.737,
          yy + 3,
          inner * 0.11,
          high * 0.31 - 6,
          c,
          undefined,
          0.7,
        )
        dot(inner * 0.9, yy + high * 0.155, 1.8, c, c)
      }
      line(
        [
          [inner * 0.97, high * 0.28],
          [inner * 0.97, high * 0.74],
        ],
        c,
        2,
      )
    } else {
      const cols = 6,
        rows = device.size === 4 ? 4 : 2
      const dw = (inner - 9) / cols,
        dh = (high - 4) / rows
      for (let j = 0; j < rows; j++)
        for (let i = 0; i < cols; i++) {
          const xx = 4 + i * dw,
            yy = 2 + j * dh
          box(xx + 1, yy + 1, dw - 3, dh - 2, c, undefined, 0.8, 1.4)
          perforations(xx + 3, yy + 3, dw * 0.53, dh - 6, 3.4, c)
          box(
            xx + dw * 0.65,
            yy + dh * 0.34,
            dw * 0.19,
            dh * 0.32,
            c,
            undefined,
            0.7,
          )
        }
    }
    ctx.restore()
  }

  const left = x - 45,
    right = x + bay + 19,
    top = y - 23,
    base = bottom + 19
  if (!compact) {
    label('12U 服务器机柜', 10, 104, 19, ink, 'left', 'bold')
    label('机架正视图', 10, 126, 14, dim)
    line(
      [
        [10, 156],
        [161, 156],
      ],
      muted,
    )
    label('面板宽度', 10, 179, 13, dim)
    label('19 in', 159, 179, 15, ink, 'right')
    line(
      [
        [10, 191],
        [161, 191],
      ],
      muted,
      0.65,
    )
    label('单位高度', 10, 212, 13, dim)
    label('44.45 mm', 159, 212, 15, ink, 'right')
    line(
      [
        [10, 224],
        [161, 224],
      ],
      muted,
      0.65,
    )
    // The inset locates the front elevation on the cabinet body.
    const b: Point = [27, 414],
      rw = 76,
      rh = 93,
      dx = 25,
      dy = -16
    box(b[0], b[1] - rh, rw, rh, dim, undefined, 1.05)
    line(
      [
        [b[0], b[1] - rh],
        [b[0] + dx, b[1] - rh + dy],
        [b[0] + rw + dx, b[1] - rh + dy],
        [b[0] + rw, b[1] - rh],
      ],
      dim,
    )
    line(
      [
        [b[0] + rw, b[1]],
        [b[0] + rw + dx, b[1] + dy],
        [b[0] + rw + dx, b[1] - rh + dy],
      ],
      dim,
    )
    box(b[0] + 5, b[1] - rh + 5, rw - 10, rh - 11, ink)
    for (let k = 1; k < 12; k++)
      line(
        [
          [b[0] + 8, b[1] - rh + 6 + k * 6.8],
          [b[0] + rw - 8, b[1] - rh + 6 + k * 6.8],
        ],
        muted,
        0.55,
      )
    label('正面', 65, 438, 13, dim, 'center')
  }
  horizontalDimension(x, x + bay, top - 20, '482.6 mm / 19 in')
  verticalDimension(right + 28, y, bottom)
  const shell = [
    [left, top],
    [left + 14, top - 14],
    [right - 14, top - 14],
    [right, top],
    [right, base],
    [left, base],
    [left, top],
  ] as Point[]
  line(shell, ink, 1.8)
  for (const xx of [left + 3, right - 9])
    box(xx, top + 4, 6, base - top - 8, dim, undefined, 0.9)
  box(left + 1, top, right - left - 2, 14, ink, blue, 1.3)
  box(left + 1, base - 14, right - left - 2, 14, ink, blue, 1.3)
  for (const yy of [top + 3, base - 11]) {
    perforations(left + 45, yy, right - left - 90, 8, 3.2, dim)
    for (const xx of [left + 11, right - 11]) dot(xx, yy + 3.8, 2.3, dim)
  }
  for (const xx of [left + 10, right - 29]) {
    box(xx, base + 1, 17, 6, ink, blue, 0.9)
    box(xx - 2, base + 7, 21, 4, ink, blue, 0.9)
  }
  for (const xx of [x - 11, x + bay + 2]) {
    box(xx, y - 3, 9, bottom - y + 6, dim, deep, 0.9)
    for (let u = 0; u < 12; u++)
      for (const offset of [0.17, 0.5, 0.83]) {
        const cy = y + (u + offset) * row
        box(xx + 2, cy - 1.8, 5, 3.6, dim, undefined, 0.65)
      }
  }
  for (let u = 1; u <= capacity; u++) {
    const cy = bottom - (u - 0.5) * row
    label(String(u).padStart(2, '0'), x - 17, cy + 4, 13, dim, 'right')
    line(
      [
        [left + 12, cy + row / 2],
        [x - 13, cy + row / 2],
      ],
      muted,
      0.55,
    )
    ctx.setLineDash([2, 3])
    line(
      [
        [x, cy + row / 2],
        [x + bay, cy + row / 2],
      ],
      '#83a7ba',
      0.65,
    )
    ctx.setLineDash([])
  }
  for (const device of installed) paintDevice(device, 'fixed')
  for (const device of additions) paintDevice(device, 'new')
  if (!placed && valid) paintDevice(draft, 'preview')
  const low = bottom - (draft.start - 1) * row,
    high = Math.max(y, bottom - endOf(draft) * row)
  if (!placed && !valid) {
    ctx.save()
    ctx.beginPath()
    ctx.rect(x + 1, high + 1, bay - 2, low - high - 2)
    ctx.clip()
    for (let p = x - (low - high); p < x + bay; p += 9)
      line(
        [
          [p, low],
          [p + low - high, high],
        ],
        '#ff9a7899',
        0.85,
      )
    ctx.restore()
    ctx.setLineDash([5, 3])
    box(x + 1, high + 1, bay - 2, low - high - 2, coral, undefined, 1.7)
    ctx.setLineDash([])
  }
  const bracketX = x - 50
  line(
    [
      [bracketX + 5, high + 1],
      [bracketX, high + 1],
      [bracketX, low - 1],
      [bracketX + 5, low - 1],
    ],
    coral,
    2,
  )
  const centre = bottom - (draft.start - 0.5) * row
  poly(
    [
      [bracketX + 1, centre],
      [bracketX - 6, centre - 4],
      [bracketX - 6, centre + 4],
    ],
    coral,
  )
  label('U 位自下向上编号', x + bay * 0.5, base + 35, 13, dim, 'center')
}

import { leads, connection, type Lead, type Port } from './connections'

type Shade = string | CanvasGradient | CanvasPattern
type Point = { x: number; y: number }
const panelWidth = 950

export function geometry(width: number, height: number) {
  const h = (panelWidth * height) / width
  const compact = width < 570
  const x = compact ? 138 : 104
  const boot = compact ? 83 : 89
  const pitch = (0.675 * h) / 5
  const portY = (row: number) => 0.201 * h + (row - 1) * pitch
  return { w: panelWidth, h, x, boot, compact, pitch, portY }
}
type Layout = ReturnType<typeof geometry>

function linear(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  colors: string[],
) {
  const shade = ctx.createLinearGradient(x1, y1, x2, y2)
  colors.forEach((color, i) =>
    shade.addColorStop(i / (colors.length - 1), color),
  )
  return shade
}

function rect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: Shade,
  edge?: Shade,
  line = 1,
) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
  ctx.fillStyle = fill
  ctx.fill()
  if (edge) {
    ctx.strokeStyle = edge
    ctx.lineWidth = line
    ctx.stroke()
  }
}
function oval(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: Shade,
) {
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fillStyle = color
  ctx.fill()
}
function screw(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  angle: number,
) {
  ctx.save()
  ctx.translate(x, y)
  oval(ctx, 0, 1, r + 1, linear(ctx, 0, -r, 0, r, ['#5e5d57', '#fffffa']))
  oval(
    ctx,
    0,
    0,
    r,
    linear(ctx, -r, -r, r, r, [
      '#a7a8a2',
      '#ffffff',
      '#83847c',
      '#deded9',
      '#72756e',
    ]),
  )
  const cap = ctx.createRadialGradient(-r * 0.25, -r * 0.32, 0, 0, 0, r * 0.84)
  cap.addColorStop(0, '#f6f7f2')
  cap.addColorStop(0.63, '#b9bbb4')
  cap.addColorStop(1, '#75776f')
  oval(ctx, 0, 0, r * 0.83, cap)
  ctx.rotate(angle)
  rect(ctx, -r * 0.51, -r * 0.12, r * 1.02, r * 0.24, r * 0.055, '#41423b')
  rect(ctx, -r * 0.12, -r * 0.47, r * 0.24, r * 0.94, r * 0.055, '#33352e')
  ctx.restore()
}

function socket(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  occupied: boolean,
  scale: number,
) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(scale, scale)
  rect(
    ctx,
    -22,
    -21,
    44,
    42,
    3,
    linear(ctx, -18, -22, 18, 21, ['#fbfaf1', '#7e807a', '#dadad4', '#777872']),
    '#747670',
    1,
  )
  rect(ctx, -20.5, -19.5, 41, 39, 2.6, '#272a27', '#191b18', 1)
  rect(
    ctx,
    -17.3,
    -16.5,
    34.6,
    33,
    1.8,
    linear(ctx, -10, -15, 12, 17, ['#444741', '#262a27', '#363932']),
    '#a7a9a0',
    0.65,
  )
  rect(ctx, -10.7, -12.3, 21.4, 24.6, 1.2, '#111410', '#2c312b', 2)
  if (!occupied) {
    rect(
      ctx,
      -6.2,
      -8,
      12.4,
      17,
      0.8,
      linear(ctx, -5, -7, 5, 9, ['#292c27', '#10120f', '#191b17']),
    )
    rect(ctx, -12, -12.8, 24, 1.3, 0.2, '#777b73')
    rect(ctx, -9, 10.5, 18, 1.3, 0.2, '#60645b')
  }
  ctx.restore()
}

function steelGrain(ctx: CanvasRenderingContext2D, brush: boolean) {
  const tile = document.createElement('canvas')
  tile.width = 192
  tile.height = 128
  const tc = tile.getContext('2d')!,
    data = tc.createImageData(tile.width, tile.height)
  let seed = 47
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  for (let y = 0; y < tile.height; y++) {
    const streak = (random() - 0.5) * 0.75
    let carry = 0
    for (let x = 0; x < tile.width; x++) {
      carry = carry * 0.85 + (random() - 0.5) * 0.15
      const n = brush
        ? streak + carry * 0.85 + (random() - 0.5) * 0.28
        : (random() - 0.5) * 0.63
      const i = 4 * (y * tile.width + x),
        white = n > 0 ? 255 : 0
      data.data[i] = data.data[i + 1] = data.data[i + 2] = white
      data.data[i + 3] = Math.abs(n) * (brush ? 62 : 35)
    }
  }
  tc.putImageData(data, 0, 0)
  return ctx.createPattern(tile, 'repeat')!
}

function rail(
  ctx: CanvasRenderingContext2D,
  g: Layout,
  side: 'A' | 'B',
  grain: CanvasPattern,
) {
  const { w, h, compact } = g
  const rw = compact ? 176 : 126,
    rx = side === 'A' ? 31 : w - 31 - rw
  const ry = h * 0.074,
    rh = h * 0.853
  ctx.save()
  ctx.shadowColor = '#262724a0'
  ctx.shadowBlur = 13
  ctx.shadowOffsetX = side === 'A' ? 8 : -4
  ctx.shadowOffsetY = 4
  rect(ctx, rx, ry, rw, rh, 8, '#939590')
  ctx.restore()
  rect(
    ctx,
    rx,
    ry,
    rw,
    rh,
    8,
    linear(ctx, rx, ry, rx + rw, ry + rh, [
      '#f0f0e9',
      '#bfc2bb',
      '#edece7',
      '#c1c3bc',
      '#e9e9e3',
    ]),
    '#575a54',
    1.4,
  )
  rect(ctx, rx + 2, ry + 2, rw - 4, rh - 4, 7, grain, '#fbfbf5', 1.1)
  rect(ctx, rx + 5, ry + 5, rw - 10, rh - 10, 5, '#0000', '#a5a7a0', 0.6)
  const middle = side === 'A' ? g.x : w - g.x
  ctx.textAlign = 'center'
  ctx.font = '650 ' + (compact ? 48 : 36) + 'px Arial, sans-serif'
  ctx.fillStyle = '#fffefa'
  ctx.fillText(side, middle, ry + 0.083 * h + 1.1)
  ctx.fillStyle = '#252823'
  ctx.fillText(side, middle, ry + 0.083 * h)
  screw(ctx, rx + 10, ry + 11, 3.5, 0.48)
  screw(ctx, rx + rw - 11, ry + 11, 3.5, -0.26)
  screw(ctx, rx + 10, ry + rh - 10, 3.5, -0.57)
  screw(ctx, rx + rw - 11, ry + rh - 10, 3.5, 0.32)
  const numberX =
    side === 'A' ? rx + (compact ? 40 : 27) : rx + rw - (compact ? 40 : 27)
  ctx.font = '540 ' + (compact ? 27 : 17.5) + 'px Arial, sans-serif'
  ctx.textBaseline = 'middle'
  for (let row = 1; row <= 6; row++) {
    const y = g.portY(row)
    socket(ctx, middle, y, !!connection({ bank: side, row }), compact ? 1.2 : 1)
    const text = String(row).padStart(2, '0')
    ctx.fillStyle = '#fffffa'
    ctx.fillText(text, numberX, y + 1)
    ctx.fillStyle = '#292c26'
    ctx.fillText(text, numberX, y)
  }
  ctx.textBaseline = 'alphabetic'
  ctx.textAlign = 'left'
}

export function chassis(ctx: CanvasRenderingContext2D, g: Layout) {
  const { w, h } = g,
    grain = steelGrain(ctx, true),
    matte = steelGrain(ctx, false)
  rect(
    ctx,
    1,
    1,
    w - 2,
    h - 2,
    10,
    linear(ctx, 0, 0, w, h, [
      '#eaeae3',
      '#92958f',
      '#d6d8d2',
      '#aaada6',
      '#ecece5',
    ]),
    '#81847d',
    1.8,
  )
  rect(ctx, 3, 3, w - 6, h - 6, 9, grain, '#fdfdf7', 1.7)
  rect(ctx, 6, 6, w - 12, h - 12, 6, '#0000', '#9a9c96', 0.8)
  const sy = h * 0.072,
    sh = h * 0.857
  rect(ctx, 29, sy, w - 58, sh, 9, '#696b65', '#f8f9f2', 2.8)
  rect(
    ctx,
    31,
    sy + 2,
    w - 62,
    sh - 4,
    8,
    linear(ctx, 0, sy, 0, sy + sh, [
      '#969995',
      '#c9ccc5',
      '#d8d9d2',
      '#c4c7c0',
      '#d3d5ce',
    ]),
    '#555951',
    1.4,
  )
  ctx.save()
  ctx.beginPath()
  ctx.roundRect(32, sy + 3, w - 64, sh - 6, 7)
  ctx.clip()
  ctx.fillStyle = matte
  ctx.fillRect(31, sy, w - 62, sh)
  const topShadow = ctx.createLinearGradient(0, sy, 0, sy + 29)
  topShadow.addColorStop(0, '#2427228c')
  topShadow.addColorStop(0.4, '#3a3d382e')
  topShadow.addColorStop(1, '#3a3d3800')
  ctx.fillStyle = topShadow
  ctx.fillRect(31, sy, w - 62, 31)
  ctx.restore()
  rail(ctx, g, 'A', grain)
  rail(ctx, g, 'B', grain)
  for (const x of [18, w - 18])
    for (const y of [18, h - 18]) screw(ctx, x, y, 9.1, x / w + y / h)
}

function rgb(color: Lead['color'], factor: number, white = 0) {
  return (
    'rgb(' +
    color
      .map((v) =>
        Math.round(Math.min(255, v * factor * (1 - white) + 255 * white)),
      )
      .join(',') +
    ')'
  )
}
export function cablePoints(g: Layout, lead: Lead) {
  const result: Point[] = []
  const left = g.x + g.boot - 4,
    right = g.w - left
  const y1 = g.portY(lead.a),
    y2 = g.portY(lead.b)
  const segments = 110
  for (let i = 0; i <= segments; i++) {
    const t = i / segments,
      bel = 16 * t * t * (1 - t) * (1 - t)
    result.push({
      x: left + (right - left) * t,
      y:
        y1 +
        (y2 - y1) * t * t * (3 - 2 * t) +
        g.h * bel * (lead.sag + lead.skew * (2 * t - 1)),
    })
  }
  return result
}

function path(ctx: CanvasRenderingContext2D, points: Point[], shift = 0) {
  ctx.beginPath()
  points.forEach((p, i) =>
    i ? ctx.lineTo(p.x, p.y + shift) : ctx.moveTo(p.x, p.y + shift),
  )
}

function cable(
  ctx: CanvasRenderingContext2D,
  points: Point[],
  color: Lead['color'],
  r: number,
) {
  const normals = points.map((_, i) => {
    const p = points[Math.max(0, i - 1)],
      q = points[Math.min(points.length - 1, i + 1)],
      len = Math.hypot(q.x - p.x, q.y - p.y)
    return { x: -(q.y - p.y) / len, y: (q.x - p.x) / len }
  })
  const divisions = 21
  // A cable is a tube. Paint adjacent projected strips along its local normal,
  // with a narrow off-centre highlight and a darker underside at every bend.
  for (let k = 0; k < divisions; k++) {
    const low = ((k / divisions) * 2 - 1) * r,
      high = (((k + 1) / divisions) * 2 - 1) * r
    const s = (low + high) / (2 * r)
    const light = 0.7 + 0.3 * Math.sqrt(Math.max(0, 1 - s * s)) - 0.22 * s
    const gloss = 0.32 * Math.exp(-(((s + 0.55) / 0.21) ** 2))
    ctx.beginPath()
    points.forEach((p, i) => {
      const n = normals[i],
        v = low - (k ? 0.26 : 0),
        x = p.x + n.x * v,
        y = p.y + n.y * v
      if (i) ctx.lineTo(x, y)
      else ctx.moveTo(x, y)
    })
    for (let i = points.length - 1; i >= 0; i--) {
      const p = points[i],
        n = normals[i]
      ctx.lineTo(p.x + n.x * high, p.y + n.y * high)
    }
    ctx.closePath()
    ctx.fillStyle = rgb(color, light, gloss)
    ctx.fill()
  }
}

function plug(
  ctx: CanvasRenderingContext2D,
  g: Layout,
  side: 'A' | 'B',
  row: number,
  c: Lead['color'],
) {
  const x = side === 'A' ? g.x : g.w - g.x,
    y = g.portY(row),
    dir = side === 'A' ? 1 : -1
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(dir * (g.boot / 89), g.compact ? 1.14 : 1)
  ctx.save()
  ctx.shadowColor = '#292c2475'
  ctx.shadowBlur = 4
  ctx.shadowOffsetY = 3
  rect(ctx, 0, -14, 45, 28, 3, rgb(c, 0.8))
  ctx.restore()
  const boot = linear(ctx, 0, -9, 0, 10, [
    rgb(c, 0.71),
    rgb(c, 1.04, 0.22),
    rgb(c, 0.99),
    rgb(c, 0.82),
    rgb(c, 0.47),
  ])
  ctx.beginPath()
  ctx.moveTo(39, -12)
  ctx.lineTo(53, -10)
  ctx.lineTo(89, -6)
  ctx.lineTo(89, 6)
  ctx.lineTo(53, 10)
  ctx.lineTo(39, 12)
  ctx.closePath()
  ctx.fillStyle = boot
  ctx.fill()
  ctx.lineWidth = 0.7
  ctx.strokeStyle = rgb(c, 0.58)
  ctx.stroke()
  for (let i = 0; i < 5; i++) {
    const x = 56 + i * 5.3,
      h = 8.8 - i * 0.65
    ctx.beginPath()
    ctx.moveTo(x - 1, -h)
    ctx.quadraticCurveTo(x + 1.6, -h * 0.25, x + 0.65, h)
    ctx.lineWidth = 1.45
    ctx.strokeStyle = rgb(c, 0.46)
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(x + 0.8, -h)
    ctx.quadraticCurveTo(x + 3.2, -h * 0.25, x + 2.35, h)
    ctx.lineWidth = 0.8
    ctx.strokeStyle = rgb(c, 1.05, 0.38)
    ctx.stroke()
  }
  rect(
    ctx,
    -1.5,
    -13.7,
    46,
    27.4,
    3.7,
    linear(ctx, 0, -14, 0, 14, [
      rgb(c, 0.7),
      rgb(c, 1.04, 0.32),
      rgb(c, 1.01),
      rgb(c, 0.99),
      rgb(c, 0.82),
      rgb(c, 0.57),
    ]),
    rgb(c, 0.57),
    0.8,
  )
  rect(ctx, 1, -11.5, 6, 23, 1.3, rgb(c, 0.79))
  rect(ctx, 12, -9.3, 23, 18.6, 1.5, rgb(c, 0.98), rgb(c, 0.85), 0.6)
  ctx.fillStyle = rgb(c, 1.03, 0.42)
  ctx.fillRect(4, -11.2, 34, 1.2)
  ctx.restore()
}

export function wiring(ctx: CanvasRenderingContext2D, g: Layout, port: Port) {
  const selected = connection(port)
  const order = leads.filter((lead) => lead !== selected)
  if (selected) order.push(selected)
  const curves = order.map((lead) => ({ lead, points: cablePoints(g, lead) }))
  const radius = g.compact ? 7.1 : 5.75
  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  for (const { points } of curves) {
    ctx.save()
    const shadow = points.map((point, index) => {
      const lift = Math.sin((Math.PI * index) / (points.length - 1))
      return { x: point.x + lift * 4, y: point.y + 3 + lift * 18 }
    })
    ctx.filter = 'blur(4px)'
    path(ctx, shadow)
    ctx.lineWidth = radius * 2.3
    ctx.strokeStyle = '#454a4142'
    ctx.stroke()
    ctx.restore()
  }
  for (const { lead, points } of curves) {
    path(ctx, points, 0.8)
    ctx.lineWidth = radius * 2 + 0.8
    ctx.strokeStyle = '#35392f40'
    ctx.stroke()
    cable(ctx, points, lead.color, radius)
    plug(ctx, g, 'A', lead.a, lead.color)
    plug(ctx, g, 'B', lead.b, lead.color)
  }
  const marks: Port[] = [port]
  if (selected)
    marks.push({
      bank: port.bank === 'A' ? 'B' : 'A',
      row: port.bank === 'A' ? selected.b : selected.a,
    })
  marks.forEach((endpoint, i) => {
    const x = endpoint.bank === 'A' ? g.x : g.w - g.x,
      y = g.portY(endpoint.row)
    const c = selected ? rgb(selected.color, 0.7) : '#43483e'
    const width = g.compact ? 49 : 39
    ctx.fillStyle = c
    ctx.fillRect(
      x - width / 2,
      y + (g.compact ? 30 : 25),
      width,
      i === 0 ? 2.8 : 1.4,
    )
  })
  ctx.restore()
}

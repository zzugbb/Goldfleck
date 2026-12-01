import { heatColor, racks, temperature, type Rack } from './model'

export const atlasSize = { width: 930, height: 575 }
const { width: W, height: H } = atlasSize
const ink = '#1d3476',
  blue = '#415a91',
  red = '#ce472c'
type Point = [number, number]
type CabinetHit = { id: string; outline: Point[] }

function project(x: number, d: number, u: number): Point {
  return [107 + x * 131 + d * 64, 437 + x * 20 - d * 49.5 - u * 5.82]
}

export function pickCabinet(hits: CabinetHit[], x: number, y: number) {
  for (let hitIndex = hits.length - 1; hitIndex >= 0; hitIndex--) {
    const hit = hits[hitIndex]
    let inside = false
    const polygon = hit.outline
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
      const [ax, ay] = polygon[i],
        [bx, by] = polygon[j]
      if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax)
        inside = !inside
    }
    if (inside) return hit.id
  }
  return undefined
}

export function drawAtlas(
  canvas: HTMLCanvasElement,
  selected: Rack,
  height: number,
): CabinetHit[] {
  const ctx = canvas.getContext('2d')!
  const width = canvas.clientWidth
  if (!width) return []
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 3)
  const canvasWidth = Math.round(width * pixelRatio)
  const canvasHeight = Math.round(canvas.clientHeight * pixelRatio)
  if (canvas.width !== canvasWidth || canvas.height !== canvasHeight) {
    canvas.width = canvasWidth
    canvas.height = canvasHeight
  }
  ctx.setTransform(canvasWidth / W, 0, 0, canvasHeight / H, 0, 0)
  ctx.clearRect(0, 0, W, H)
  ctx.lineJoin = 'round'
  const hits: CabinetHit[] = []

  function stroke(points: Point[], color: string, lineWidth = 1) {
    ctx.beginPath()
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
    ctx.strokeStyle = color
    ctx.lineWidth = lineWidth
    ctx.stroke()
  }
  function polygon(points: Point[], color: string) {
    ctx.beginPath()
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
    ctx.closePath()
    ctx.fillStyle = color
    ctx.fill()
  }
  function text(
    s: string,
    p: Point,
    size: number,
    color: string,
    align: CanvasTextAlign = 'left',
    weight = '',
  ) {
    ctx.fillStyle = color
    ctx.font = weight + ' ' + size + 'px Georgia, serif'
    ctx.textAlign = align
    ctx.fillText(s, ...p)
    ctx.textAlign = 'left'
  }

  // The cabinet faces are local drawing planes. Each is projected using the
  // same axes as the slice, so the trace stays at the corresponding U height.
  function face(
    origin: Point,
    right: Point,
    bottom: Point,
    w: number,
    h: number,
    paint: () => void,
  ) {
    ctx.save()
    ctx.transform(
      (right[0] - origin[0]) / w,
      (right[1] - origin[1]) / w,
      (bottom[0] - origin[0]) / h,
      (bottom[1] - origin[1]) / h,
      origin[0],
      origin[1],
    )
    paint()
    ctx.restore()
  }

  function front(rack: Rack, selectedRack: boolean) {
    const w = 121,
      h = 244
    ctx.fillStyle = '#eff2e9'
    ctx.fillRect(0, 0, w, h)
    ctx.strokeStyle = ink
    ctx.lineWidth = 1.4
    ctx.strokeRect(0, 0, w, h)
    ctx.strokeStyle = blue
    ctx.lineWidth = 0.9
    ctx.strokeRect(3, 3, w - 6, h - 6)
    ctx.fillStyle = '#cedae1'
    ctx.fillRect(7, 8, w - 14, h - 15)
    ctx.strokeStyle = ink
    ctx.strokeRect(7, 8, w - 14, h - 15)
    let slot = 0
    const pattern = [2, 2, 3, 1, 2, 2, 1, 4, 2, 1, 2]
    let module = Number(rack.id[2])
    while (slot < 42) {
      const units = Math.min(pattern[module % pattern.length], 42 - slot)
      const top = 9 + slot * 5.36
      const high = units * 5.36 - 0.75
      ctx.fillStyle = module % 4 === 0 ? '#c2d3dc' : '#e1e8e7'
      ctx.fillRect(10, top, w - 20, high)
      ctx.strokeStyle = '#435b87'
      ctx.lineWidth = 0.55
      ctx.strokeRect(10, top, w - 20, high)
      const center = top + high * 0.5
      for (let row = 0; row < Math.max(1, units - 1); row++) {
        const sy = center + (row - Math.max(0, units - 2) / 2) * 3
        ctx.fillStyle = blue
        for (let hole = 0; hole < 15; hole++)
          ctx.fillRect(15 + hole * 3.6 + (row % 2) * 0.6, sy - 0.6, 2.2, 1.15)
      }
      ctx.fillStyle = '#455d87'
      ctx.fillRect(77, center - 1.3, 12, 2.6)
      ctx.strokeStyle = blue
      ctx.strokeRect(93, center - 1.9, 8, 3.8)
      ctx.fillRect(104, center - 0.7, 2.6, 1.4)
      slot += units
      module++
    }
    for (let y = 5; y < h - 3; y += 10) {
      ctx.fillStyle = blue
      ctx.fillRect(3.6, y, 1.3, 2)
      ctx.fillRect(w - 5.2, y, 1.3, 2)
    }
    const bottom = h - ((height - 0.5) / 42) * h
    const band = 15
    const top = Math.max(0, bottom - band / 2),
      end = Math.min(h, bottom + band / 2)
    ctx.fillStyle = heatColor(temperature(rack, height), 0.82)
    ctx.fillRect(0, top, w, end - top)
    stroke(
      [
        [0, bottom],
        [w, bottom],
      ],
      heatColor(temperature(rack, height)),
      1.6,
    )
    if (selectedRack) {
      ctx.strokeStyle = red
      ctx.lineWidth = 2.15
      ctx.strokeRect(0.7, 0.7, w - 1.4, h - 1.4)
    }
  }

  function cabinet(rack: Rack) {
    const { x, depth: d } = rack
    const w = 1,
      deep = 0.86,
      top = 42
    const q = (dx: number, dd: number, u: number) => project(x + dx, d + dd, u)
    const selectedRack = rack === selected
    for (const offset of [0.07, 0.89]) {
      polygon(
        [
          q(offset, 0, 0),
          q(offset + 0.045, 0, 0),
          q(offset + 0.045, 0, -0.9),
          q(offset, 0, -0.9),
        ],
        ink,
      )
    }
    face(q(w, 0, top), q(w, deep, top), q(w, 0, 0), 50, 244, () => {
      ctx.fillStyle = '#d1dde2'
      ctx.fillRect(0, 0, 50, 244)
      ctx.save()
      ctx.beginPath()
      ctx.rect(3, 4, 44, 236)
      ctx.clip()
      for (let y = -60; y < 290; y += 3.1)
        stroke(
          [
            [0, y],
            [50, y + 32],
          ],
          '#8299b2',
          0.54,
        )
      ctx.restore()
      ctx.strokeStyle = blue
      ctx.lineWidth = 0.65
      ctx.strokeRect(3, 4, 44, 236)
      ctx.strokeStyle = ink
      ctx.lineWidth = 1.2
      ctx.strokeRect(0, 0, 50, 244)
      const center = 244 - ((height - 0.5) / 42) * 244
      const start = Math.max(0, center - 7.5),
        end = Math.min(244, center + 7.5)
      ctx.fillStyle = heatColor(temperature(rack, height), 0.48)
      ctx.fillRect(0, start, 50, end - start)
    })
    face(q(0, 0, top), q(w, 0, top), q(0, 0, 0), 121, 244, () =>
      front(rack, selectedRack),
    )
    face(q(0, deep, top), q(w, deep, top), q(0, 0, top), 121, 56, () => {
      ctx.fillStyle = '#f6f6eb'
      ctx.fillRect(0, 0, 121, 56)
      ctx.strokeStyle = selectedRack ? red : ink
      ctx.lineWidth = selectedRack ? 2 : 1.3
      ctx.strokeRect(0, 0, 121, 56)
      ctx.strokeStyle = blue
      ctx.lineWidth = 0.65
      ctx.strokeRect(3, 3, 115, 49)
      ctx.fillStyle = '#cbd9de'
      ctx.fillRect(16, 6, 90, 22)
      ctx.strokeStyle = blue
      ctx.strokeRect(16, 6, 90, 22)
      for (let i = 0; i < 27; i++)
        stroke(
          [
            [19 + i * 3.12, 8],
            [20 + i * 3.12, 26],
          ],
          blue,
          0.84,
        )
      for (const x of [6, 115])
        for (const y of [6, 49]) {
          ctx.fillStyle = ink
          ctx.fillRect(x, y, 1.8, 1.8)
        }
      text(rack.id, [60, 47], 18, ink, 'center', 'bold italic')
    })
    hits.push({
      id: rack.id,
      outline: [
        q(0, 0, 0),
        q(0, 0, top),
        q(0, deep, top),
        q(w, deep, top),
        q(w, deep, 0),
        q(w, 0, 0),
      ],
    })
  }

  // A strip of the calculated plane is visible in the open aisle. Paint the
  // rear row first, then its aisle, so the near row occludes the rear slice.
  function apron(row: Rack[], near: number, far: number) {
    const z = height - 0.5
    const gradient = ctx.createLinearGradient(
      ...project(0, near, z),
      ...project(4.42, near, z),
    )
    row.forEach((rack, index) =>
      gradient.addColorStop(
        (index + 0.5) / 4,
        heatColor(temperature(rack, height), 0.42),
      ),
    )
    ctx.fillStyle = gradient
    ctx.beginPath()
    const points = [
      project(-0.13, near, z),
      project(4.52, near, z),
      project(4.52, far, z),
      project(-0.13, far, z),
    ]
    points.forEach(([x, y], index) =>
      index ? ctx.lineTo(x, y) : ctx.moveTo(x, y),
    )
    ctx.closePath()
    ctx.fill()
    stroke([points[0], points[1]], '#6cabae', 0.9)
    stroke([points[1], points[2]], '#749cae', 0.7)
  }
  ctx.fillStyle = '#faf9f2'
  ctx.fillRect(0, 0, W, H)
  for (let x = 0.5; x < W; x += 12)
    stroke(
      [
        [x, 0],
        [x, H],
      ],
      '#dbe3e4',
      0.46,
    )
  for (let y = 0.5; y < H; y += 12)
    stroke(
      [
        [0, y],
        [W, y],
      ],
      '#dbe3e4',
      0.46,
    )
  for (let x = 0.5; x < W; x += 60)
    stroke(
      [
        [x, 0],
        [x, H],
      ],
      '#cdd9e0',
      0.68,
    )
  for (let y = 0.5; y < H; y += 60)
    stroke(
      [
        [0, y],
        [W, y],
      ],
      '#cdd9e0',
      0.68,
    )
  for (let x = -0.4; x <= 4.85; x += 0.25)
    stroke([project(x, -0.6, 0), project(x, 3.1, 0)], '#a6b8cd', 0.66)
  for (let y = -0.6; y <= 3.1; y += 0.25)
    stroke([project(-0.4, y, 0), project(4.85, y, 0)], '#a6b8cd', 0.66)
  for (const rack of racks) {
    const x = rack.x,
      d = rack.depth
    polygon(
      [
        project(x - 0.03, d - 0.065, -0.5),
        project(x + 1.11, d - 0.065, -0.5),
        project(x + 1.11, d + 0.87, -0.5),
        project(x - 0.03, d + 0.87, -0.5),
      ],
      '#667c972b',
    )
  }
  racks.slice(0, 4).forEach(cabinet)
  apron(racks.slice(0, 4), 0.87, 1.92)
  racks.slice(4).forEach(cabinet)
  apron(racks.slice(4), -0.22, 0)

  const x0 = 59,
    y0 = project(0, 0, 0)[1]
  stroke(
    [
      [x0, y0],
      [x0, y0 - 42 * 5.82],
    ],
    ink,
    0.96,
  )
  for (let u = 1; u <= 42; u++) {
    const y = y0 - (u - 0.5) * 5.82
    const major = [1, 14, 28, 42].includes(u)
    stroke(
      [
        [x0 - (major ? 5 : 2), y],
        [x0 + (major ? 5 : 2), y],
      ],
      major ? ink : blue,
      major ? 1.25 : 0.65,
    )
    if (major) text(u + 'U', [x0 - 9, y + 3.5], 13, ink, 'right')
  }
  const tick = y0 - (height - 0.5) * 5.82
  polygon(
    [
      [x0 + 7, tick],
      [x0 + 14, tick - 3.7],
      [x0 + 14, tick + 3.7],
    ],
    red,
  )
  const anchor = project(selected.x + 0.87, selected.depth + 0.1, 42)
  const elbow: Point = [Math.max(690, anchor[0] - 32), 28]
  stroke([anchor, elbow, [908, 28]], red, 1.25)
  ctx.beginPath()
  ctx.arc(...anchor, 3.4, 0, Math.PI * 2)
  ctx.fillStyle = red
  ctx.fill()
  text(selected.id, [908, 23], 23, ink, 'right', 'bold')
  return hits
}

import { entrance, racks, rackSize, roomSize, routeFor, type Rack, type Side } from './model'

type Pixel = { x: number; y: number }
type View = 'room' | 'plan'
type Project = (x: number, z: number, height?: number) => Pixel
type RackHit = { rack: Rack; faces: Pixel[][] }
type Drawing = { racks: RackHit[]; entrance: Pixel; pin: Pixel; cutaway: boolean }

const { width: roomW, depth: roomD } = roomSize
const { width: rackW, depth: rackD, height: rackH } = rackSize
const accent = '#ad4929'
const yaw = 12 * Math.PI / 180
const elevation = 43 * Math.PI / 180
const sin = Math.sin(yaw)
const cos = Math.cos(yaw)

function camera(width: number, height: number, view: View) {
  const raw: Project = (x, z, h = 0) => view === 'plan'
    ? { x, y: z }
    : { x: x * cos - z * sin, y: (x * sin + z * cos) * Math.sin(elevation) - h * Math.cos(elevation) }
  const bounds = [
    raw(0, 0, .5), raw(roomW, 0, .5), raw(0, roomD, -.15), raw(roomW, roomD, -.15),
  ]
  const minX = Math.min(...bounds.map(p => p.x))
  const maxX = Math.max(...bounds.map(p => p.x))
  const minY = Math.min(...bounds.map(p => p.y))
  const maxY = Math.max(...bounds.map(p => p.y))
  const margin = width < 440 ? 10 : 20
  const scale = Math.min((width - margin * 2) / (maxX - minX), (height - margin * 2) / (maxY - minY))
  const project: Project = (x, z, h) => {
    const p = raw(x, z, h)
    return { x: width / 2 + (p.x - (minX + maxX) / 2) * scale, y: height / 2 + (p.y - (minY + maxY) / 2) * scale }
  }
  return { project, scale }
}

function trace(path: CanvasRenderingContext2D | Path2D, points: Pixel[], close = false) {
  path.moveTo(points[0].x, points[0].y)
  for (const p of points.slice(1)) path.lineTo(p.x, p.y)
  if (close) path.closePath()
}

// Clip a route segment against the projected, clockwise silhouette of a rack.
function crossesRack(a: Pixel, b: Pixel, outline: Pixel[]) {
  let enter = 0, leave = 1
  for (let i = 0; i < outline.length; i++) {
    const p = outline[i], q = outline[(i + 1) % outline.length]
    const dx = q.x - p.x, dy = q.y - p.y
    const start = dx * (a.y - p.y) - dy * (a.x - p.x)
    const end = dx * (b.y - p.y) - dy * (b.x - p.x)
    if (start < 0 && end < 0) return false
    if (start < 0) enter = Math.max(enter, start / (start - end))
    if (end < 0) leave = Math.min(leave, start / (start - end))
    if (enter > leave) return false
  }
  return true
}

export function drawRoom(canvas: HTMLCanvasElement, state: { rack: Rack; side: Side; view: View }): Drawing {
  const width = canvas.clientWidth
  const height = canvas.clientHeight
  const ctx = canvas.getContext('2d')!
  if (!width || !height) return { racks: [], pin: { x: 0, y: 0 }, entrance: { x: 0, y: 0 }, cutaway: false }
  const ratio = Math.min(window.devicePixelRatio || 1, 3)
  const w = Math.round(width * ratio)
  const h = Math.round(height * ratio)
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w
    canvas.height = h
  }
  ctx.setTransform(w / width, 0, 0, h / height, 0, 0)
  ctx.clearRect(0, 0, width, height)
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  const { project, scale } = camera(width, height, state.view)
  const plan = state.view === 'plan'
  const pen = Math.max(.62, Math.min(1.4, scale / 48))
  const hits: RackHit[] = []
  let cutaway = false

  function stroke(points: Pixel[], color: string, weight = 1) {
    ctx.beginPath()
    trace(ctx, points)
    ctx.strokeStyle = color
    ctx.lineWidth = weight * pen
    ctx.stroke()
  }

  function face(points: Pixel[], fill: string | CanvasGradient, edge?: string) {
    ctx.beginPath()
    trace(ctx, points, true)
    ctx.fillStyle = fill
    ctx.fill()
    if (edge) {
      ctx.strokeStyle = edge
      ctx.lineWidth = .7 * pen
      ctx.stroke()
    }
  }

  function tile(x0: number, z0: number, x1: number, z1: number, y = 0) {
    return [project(x0, z0, y), project(x1, z0, y), project(x1, z1, y), project(x0, z1, y)]
  }

  function shade(a: Pixel, b: Pixel, light: string, dark: string) {
    const gradient = ctx.createLinearGradient(a.x, a.y, b.x, b.y)
    gradient.addColorStop(0, light)
    gradient.addColorStop(1, dark)
    return gradient
  }

  const deck = tile(0, 0, roomW, roomD)
  ctx.save()
  ctx.shadowColor = '#393e3033'
  ctx.shadowBlur = 8 * pen
  ctx.shadowOffsetY = 4 * pen
  face(deck, '#e2dfd3')
  ctx.restore()
  if (!plan) {
    const base = tile(0, 0, roomW, roomD, -.15)
    face([deck[1], deck[2], base[2], base[1]], '#b7b5a8')
    face([deck[2], deck[3], base[3], base[2]], '#c9c6b7')
  }
  face(deck, shade(deck[0], deck[2], '#ebe5d8', '#e4dfd1'), '#bdb7a7')
  for (let x = .6; x < roomW; x += .6) stroke([project(x, 0), project(x, roomD)], '#d1d0c3', .55)
  for (let z = .6; z < roomD; z += .6) stroke([project(0, z), project(roomW, z)], '#d1d0c3', .55)

  // Raised perimeter curbs leave an open entrance from the service corridor.
  for (const [x0, z0, x1, z1] of [[0, 0, roomW, .12], [0, .12, .12, roomD - 1.38]]) {
    const floor = tile(x0, z0, x1, z1)
    const top = tile(x0, z0, x1, z1, .48)
    if (!plan) {
      face([floor[1], floor[2], top[2], top[1]], '#c3c5b8')
      face([floor[2], floor[3], top[3], top[2]], '#d7d8cb')
    }
    face(top, '#ececdf', '#c0c2b5')
  }

  for (const rack of racks) {
    const x = rack.x - rackW / 2
    const z = rack.z - rackD / 2
    face(tile(x + .08, z - .11, x + rackW + .25, z + rackD + .06), '#535c4520')
    face(tile(x + .04, z - .04, x + rackW + .13, z + rackD + .03), '#434b3624')
  }

  const route = routeFor(state.rack, state.side).map(p => project(p.x, p.z))
  const pathWidth = Math.max(2.5, scale * .085)
  stroke(route, '#fff6df', (pathWidth + 2.2) / pen)
  stroke(route, accent, pathWidth / pen)
  for (let i = 1; i < route.length; i++) {
    const a = route[i - 1], b = route[i]
    const length = Math.hypot(b.x - a.x, b.y - a.y)
    if (length < pathWidth * 5) continue
    const dx = (b.x - a.x) / length, dy = (b.y - a.y) / length
    const center = { x: a.x + (b.x - a.x) * .55, y: a.y + (b.y - a.y) * .55 }
    const tip = { x: center.x + dx * pathWidth, y: center.y + dy * pathWidth }
    const left = { x: center.x - dy * pathWidth * .8, y: center.y + dx * pathWidth * .8 }
    const right = { x: center.x + dy * pathWidth * .8, y: center.y - dx * pathWidth * .8 }
    face([tip, left, right], accent)
  }

  const silhouettes = new Path2D()
  const ordered = [...racks].sort((a, b) => (a.x - b.x) * sin + (a.z - b.z) * cos)
  const arrival = state.rack.front * (state.side === 'front' ? 1 : -1)
  for (const rack of ordered) {
    const x = rack.x - rackW / 2, z = rack.z - rackD / 2
    const top = tile(x, z, x + rackW, z + rackD, rackH)
    const base = tile(x, z, x + rackW, z + rackD)
    const selected = state.rack.id === rack.id
    const outline = [top[0], top[1], base[1], base[2], base[3], top[3]]
    const cut = !plan && !selected && route.some((p, i) => i > 0 && crossesRack(route[i - 1], p, outline))
    if (cut) {
      cutaway = true
      ctx.save()
      ctx.setLineDash([2.4 * pen, 3.1 * pen])
      stroke([...top, top[0]], '#868e7773', .84)
      for (const index of [1, 2, 3]) stroke([top[index], base[index]], '#868e7761', .84)
      ctx.restore()
      const plinth = tile(x, z, x + rackW, z + rackD, .26)
      const right = [plinth[1], plinth[2], base[2], base[1]]
      const front = [plinth[2], plinth[3], base[3], base[2]]
      face(right, '#999f8d', '#898f7d')
      face(front, '#adb29e', '#898f7d')
      face(plinth, '#c7cbb9', '#949c86')
      const panel = tile(x + .09, z + .11, x + rackW - .09, z + rackD - .11, .26)
      face(panel, '#b8bfaa', '#a7ae98')
      const center = project(rack.x, rack.z, .26)
      ctx.fillStyle = '#56634f'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.font = 'bold ' + Math.max(6.5, scale * .22) + 'px Georgia, serif'
      ctx.fillText(rack.id, center.x, center.y)
      hits.push({ rack, faces: [right, front, plinth] })
      continue
    }
    const activeDoor = selected && arrival === 1
    const edge = selected ? '#84432e' : '#596458'
    const side = [top[1], top[2], base[2], base[1]]
    const door = [top[2], top[3], base[3], base[2]]
    if (!plan) {
      face(side, selected ? '#ad836b' : '#858b7b', edge)
      const panel = (depth: number, y: number) => project(x + rackW, z + depth, y)
      face([panel(.07, .12), panel(rackD - .07, .12), panel(rackD - .07, rackH - .1), panel(.07, rackH - .1)],
        selected ? '#b58d76' : '#949b89', edge)
      stroke([panel(.12, rackH - .24), panel(rackD - .14, rackH - .24)], selected ? '#cb9980' : '#a7b2a0', 1)
      for (const pos of [.12, .87]) {
        stroke([panel(pos, .22), panel(pos, .28)], edge, 1.2)
        stroke([panel(pos, rackH - .24), panel(pos, rackH - .18)], edge, 1.2)
      }

      const p = (offset: number, y: number) => project(x + offset, z + rackD, y)
      const doorPanel = (left: number, right: number, bottom: number, topY: number) =>
        [p(left, bottom), p(right, bottom), p(right, topY), p(left, topY)]
      face(door, shade(top[3], base[2], selected ? '#d5ab8e' : '#b2b8a5', selected ? '#bf967a' : '#9ba38e'), edge)
      const rear = rack.front === -1
      face(doorPanel(.07, rackW - .07, .13, rackH - .09),
        selected ? '#c29b7e' : '#a1ab97', activeDoor ? accent : '#86907c')
      const bands = rear ? 13 : 10
      for (let band = 0; band < bands; band++) {
        const y = .52 + band / bands * (rackH - 1.02)
        stroke([p(.17, y), p(rackW - .17, y)], selected ? '#826c55' : '#6c7966', 1.05)
        stroke([p(.17, y - .019), p(rackW - .17, y - .019)], selected ? '#dec0a2' : '#c3c9b5', .65)
      }
      if (rear) stroke([p(rackW / 2, .17), p(rackW / 2, rackH - .19)], '#747d6980', .72)
      for (let tooth = 0; tooth < 13; tooth++) {
        const offset = .17 + tooth * .045
        stroke([p(offset, .21), p(offset, .3)], edge, .7)
      }
      face(doorPanel(.59, .74, .34, .42), '#d5d0b8', '#898b75')
      stroke([p(rackW - .095, .85), p(rackW - .095, 1.1)], '#48523f', 2.1)
      if (activeDoor) stroke([p(.075, rackH - .075), p(rackW - .075, rackH - .075)], accent, 2.2)
      trace(silhouettes, outline, true)
    }

    face(top, shade(top[0], top[2], selected ? '#f0c19c' : '#cbd0bf', selected ? '#d5a17d' : '#b1b8a6'), edge)
    stroke([top[1], top[2], top[3]], selected ? '#f3cfac' : '#e2e3d5', .88)
    for (const dx of [.055, rackW - .055]) {
      for (const dz of [.07, rackD - .07]) {
        face(tile(x + dx, z + dz, x + dx + .029, z + dz + .036, rackH), selected ? '#8c6950' : '#79816e')
      }
    }
    if (selected || plan) {
      const direction = selected ? arrival : rack.front
      const zEdge = direction === 1 ? z + rackD : z
      face(tile(x + .015, zEdge, x + rackW - .015, zEdge - direction * .09, rackH),
        selected ? '#9f4324' : '#626f5e')
    }
    const id = project(rack.x, rack.z, rackH)
    ctx.save()
    ctx.translate(id.x, id.y)
    if (!plan) ctx.rotate(Math.atan2(sin * Math.sin(elevation), cos))
    ctx.font = 'bold ' + Math.max(6.5, scale * .25) + 'px Georgia, serif'
    ctx.fillStyle = selected ? '#583421' : '#3d493d'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(rack.id, 0, 0)
    ctx.restore()
    hits.push({ rack, faces: plan ? [top] : [side, door, top] })
  }

  // A dashed trace is confined to the occluding silhouettes, leaving the
  // continuous portion on the floor and keeping hidden segments distinguishable.
  if (!plan) {
    ctx.save()
    ctx.clip(silhouettes)
    ctx.setLineDash([3 * pen, 3.5 * pen])
    stroke(route, '#ffdbb7', 1.65)
    ctx.restore()
  }

  const entry = project(entrance.x, entrance.z)
  const pin = route[route.length - 1]
  for (const [point, color] of [[entry, '#495544'], [pin, accent]] as const) {
    ctx.beginPath()
    ctx.arc(point.x, point.y, Math.max(3.2, scale * .095), 0, Math.PI * 2)
    ctx.fillStyle = '#f6efdf'
    ctx.fill()
    ctx.strokeStyle = color
    ctx.lineWidth = 1.7 * pen
    ctx.stroke()
  }
  return { racks: hits, entrance: entry, pin, cutaway }
}

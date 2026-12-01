import { connection, name, peer, type Bank, type Port } from './connections'
import { cablePoints, chassis, geometry, wiring } from './panel'

const canvas = document.querySelector<HTMLCanvasElement>('#panel')!
const surface = canvas.getContext('2d')!
const substrate = document.createElement('canvas')
const portList = document.querySelector<HTMLElement>('#ports')!
const reverse = document.querySelector<HTMLButtonElement>('#reverse')!
const from = document.querySelector<HTMLElement>('#from')!
const to = document.querySelector<HTMLElement>('#to')!
const arrow = document.querySelector<HTMLElement>('#arrow')!
const spoken = document.querySelector<HTMLElement>('#spoken')!
const traveller = document.querySelector<HTMLElement>('#traveller')!
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
let selected: Port = { bank: 'A', row: 2 }
let layout = geometry(950, 620)

function paint() {
  surface.setTransform(1, 0, 0, 1, 0, 0)
  surface.clearRect(0, 0, canvas.width, canvas.height)
  surface.drawImage(substrate, 0, 0)
  surface.setTransform(
    canvas.width / layout.w,
    0,
    0,
    canvas.height / layout.h,
    0,
    0,
  )
  wiring(surface, layout, selected)
}

function select(port: Port, showDirection = true) {
  selected = port
  const far = peer(port)
  from.textContent = name(port)
  to.textContent = far ? name(far) : '空闲'
  spoken.textContent = far ? name(port) + ' 连接到 ' + name(far) : name(port) + ' 为空闲端口'
  to.classList.toggle('idle', !far)
  arrow.hidden = !far
  reverse.disabled = !far
  for (const [id, button] of portButtons) {
    button.setAttribute('aria-pressed', String(id === name(port)))
  }
  paint()
  traveller.getAnimations().forEach((animation) => animation.cancel())
  traveller.hidden = true
  const lead = connection(port)
  if (!showDirection || !lead || reducedMotion.matches) return
  const route = cablePoints(layout, lead)
  if (port.bank === 'B') route.reverse()
  traveller.hidden = false
  const trip = traveller.animate(
    route.map((point, index) => ({
      left: (point.x * 100) / layout.w + '%',
      top: (point.y * 100) / layout.h + '%',
      opacity: Math.min(1, index / 5, (route.length - 1 - index) / 5),
    })),
    { duration: 860, easing: 'ease-in-out' },
  )
  trip.onfinish = () => {
    traveller.hidden = true
  }
}

const portButtons = new Map<string, HTMLButtonElement>()
for (const bank of ['A', 'B'] as const) {
  for (let row = 1; row <= 6; row++) {
    const port = { bank, row }
    const button = document.createElement('button')
    button.type = 'button'
    button.setAttribute(
      'aria-label',
      name(port) + (connection(port) ? ' 已接线' : ' 空闲端口'),
    )
    button.title = name(port) + (connection(port) ? ' · 追踪跳线' : ' · 空闲')
    button.addEventListener('click', () => select(port))
    button.addEventListener('keydown', (event) => {
      let target: Port
      if (event.key === 'ArrowUp') target = { bank, row: Math.max(1, row - 1) }
      else if (event.key === 'ArrowDown')
        target = { bank, row: Math.min(6, row + 1) }
      else if (event.key === 'ArrowLeft') target = { bank: 'A', row }
      else if (event.key === 'ArrowRight') target = { bank: 'B', row }
      else return
      event.preventDefault()
      portButtons.get(name(target))?.focus()
      select(target)
    })
    portList.append(button)
    portButtons.set(name(port), button)
  }
}
reverse.addEventListener('click', () => {
  const other = peer(selected)
  if (other) select(other)
})

function resize() {
  const { width, height } = canvas.getBoundingClientRect()
  if (!width || !height) return
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 3)
  canvas.width = substrate.width = Math.round(width * pixelRatio)
  canvas.height = substrate.height = Math.round(height * pixelRatio)
  layout = geometry(width, height)
  const back = substrate.getContext('2d')!
  back.setTransform(
    canvas.width / layout.w,
    0,
    0,
    canvas.height / layout.h,
    0,
    0,
  )
  chassis(back, layout)

  const offset = layout.compact ? 94 : 68
  const touchHeight = Math.min(
    layout.pitch - 1,
    Math.max(51, (44 * layout.w) / width),
  )
  const hitWidth = offset + layout.boot
  for (const [id, button] of portButtons) {
    const bank = id[0] as Bank
    const row = Number(id.slice(1))
    const x =
      bank === 'A' ? layout.x - offset : layout.w - layout.x - layout.boot
    const y = layout.portY(row) - touchHeight / 2
    Object.assign(button.style, {
      left: (100 * x) / layout.w + '%',
      top: (100 * y) / layout.h + '%',
      width: (100 * hitWidth) / layout.w + '%',
      height: (100 * touchHeight) / layout.h + '%',
    })
  }
  select(selected, false)
}

new ResizeObserver(resize).observe(canvas)
resize()

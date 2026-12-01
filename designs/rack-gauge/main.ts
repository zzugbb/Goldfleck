import { geometry, render } from './drawing'
import {
  capacity,
  conflicts,
  contains,
  devices,
  endOf,
  installed,
  interval,
  u,
  type Size,
  type Unit,
} from './planner'

const canvas = document.querySelector<HTMLCanvasElement>('#cabinet')!
const ctx = canvas.getContext('2d')!
const slotGroup = document.querySelector<HTMLElement>('#slots')!
const types = [...document.querySelectorAll<HTMLButtonElement>('[data-size]')]
const down = document.querySelector<HTMLButtonElement>('#down')!
const up = document.querySelector<HTMLButtonElement>('#up')!
const place = document.querySelector<HTMLButtonElement>('#place')!
const undo = document.querySelector<HTMLButtonElement>('#undo')!
const startLabel = document.querySelector<HTMLOutputElement>('#start')!
const intervalLabel = document.querySelector<HTMLOutputElement>('#interval')!
const reason = document.querySelector<HTMLElement>('#reason')!
const total = document.querySelector<HTMLElement>('#total')!
const meter = document.querySelector<HTMLElement>('#meter')!

const additions: Unit[] = []
let size: Size = 2
let start = 8
let placed = false
let layout = geometry(false)

const slotButtons = Array.from({ length: capacity }, (_, i) => {
  const slot = i + 1
  const button = document.createElement('button')
  button.type = 'button'
  button.addEventListener('click', () => chooseStart(slot))
  button.addEventListener('keydown', (event) => {
    const targets: Record<string, number> = {
      ArrowUp: slot + 1,
      ArrowDown: slot - 1,
      Home: 1,
      End: capacity,
    }
    if (!(event.key in targets)) return
    event.preventDefault()
    chooseStart(targets[event.key])
    slotButtons[start - 1].focus()
  })
  slotGroup.append(button)
  return button
})
const segments = Array.from({ length: capacity }, () => {
  const cell = document.createElement('i')
  meter.append(cell)
  return cell
})

function current(): Unit {
  return { ...devices[size], size, start }
}
function chooseStart(slot: number) {
  start = Math.max(1, Math.min(capacity, slot))
  placed = false
  update()
}

function update() {
  const draft = current(),
    occupied = [...installed, ...additions]
  const issues = conflicts(start, size, occupied)
  const valid = issues.length === 0
  const used = occupied.reduce((sum, device) => sum + device.size, 0)
  startLabel.value = u(start)
  intervalLabel.value = interval(start, endOf(draft))
  reason.textContent = placed
    ? draft.name + '已放入，现占 ' + size + 'U。'
    : valid
      ? '连续 ' + size + 'U 可用'
      : issues.join('。') + '。'
  place.disabled = placed || !valid
  place.textContent = placed ? '已放入' : '放入机柜'
  undo.disabled = !additions.length
  if (additions.length) {
    const last = additions[additions.length - 1]
    undo.title = '撤回 ' + last.name + ' ' + interval(last.start, endOf(last))
    undo.setAttribute('aria-label', undo.title)
  } else {
    undo.removeAttribute('title')
    undo.setAttribute('aria-label', '撤回本轮放置')
  }
  down.disabled = start === 1
  up.disabled = start === capacity
  types.forEach((button) =>
    button.setAttribute(
      'aria-pressed',
      String(Number(button.dataset.size) === size),
    ),
  )
  total.textContent = '已用 ' + used + 'U · 空余 ' + (capacity - used) + 'U'
  slotButtons.forEach((button, i) => {
    const slot = i + 1,
      owner = occupied.find((device) => contains(device, slot))
    const label = u(slot) + '，' + (owner ? owner.name + '占用' : '空闲')
    button.title = label
    button.setAttribute('aria-label', label + '，选作起点')
    button.setAttribute('aria-pressed', String(slot === start))
    segments[i].className = owner
      ? 'used'
      : !placed && valid && contains(draft, slot)
        ? 'draft'
        : ''
  })
  render(ctx, layout, draft, additions, valid, placed)
}

types.forEach((button) =>
  button.addEventListener('click', () => {
    size = Number(button.dataset.size) as Size
    placed = false
    update()
  }),
)
down.addEventListener('click', () => chooseStart(start - 1))
up.addEventListener('click', () => chooseStart(start + 1))
place.addEventListener('click', () => {
  const draft = current()
  if (placed || conflicts(start, size, [...installed, ...additions]).length)
    return
  additions.push(draft)
  placed = true
  update()
})
undo.addEventListener('click', () => {
  const last = additions.pop()
  if (!last) return
  start = last.start
  size = last.size
  placed = false
  update()
})

function resize() {
  const width = canvas.clientWidth,
    height = canvas.clientHeight
  if (!width || !height) return
  layout = geometry(matchMedia('(max-width: 750px)').matches)
  const scale = Math.min(window.devicePixelRatio || 1, 3)
  canvas.width = Math.round(scale * width)
  canvas.height = Math.round(scale * height)
  ctx.setTransform(
    canvas.width / layout.width,
    0,
    0,
    canvas.height / layout.height,
    0,
    0,
  )
  slotButtons.forEach((button, i) => {
    const left = layout.x - 40,
      top = layout.bottom - (i + 1) * layout.row
    Object.assign(button.style, {
      left: (100 * left) / layout.width + '%',
      top: (100 * top) / layout.height + '%',
      width: (100 * (layout.bay + 40)) / layout.width + '%',
      height: (100 * layout.row) / layout.height + '%',
    })
  })
  update()
}
new ResizeObserver(resize).observe(canvas)
resize()

import { atlasSize, drawAtlas, pickCabinet } from './drawing'
import { racks, temperature, type Rack } from './model'

const canvas = document.querySelector<HTMLCanvasElement>('#drawing')!
const rackName = document.querySelector<HTMLElement>('#rack-name')!
const readout = document.querySelector<HTMLElement>('#temp')!
const slice = document.querySelector<HTMLInputElement>('#slice')!
const levelLabel = document.querySelector<HTMLElement>('#level')!
const rackList = document.querySelector<HTMLElement>('#racks')!
const stops = [...document.querySelectorAll<HTMLButtonElement>('.stops button')]
let selected = racks[6]
let level = Number(slice.value)
let hits: ReturnType<typeof drawAtlas> = []

function redraw() {
  hits = drawAtlas(canvas, selected, level)
}

function update() {
  rackName.textContent = selected.id
  const degrees = temperature(selected, level)
  readout.textContent = degrees.toFixed(1)
  readout.parentElement!.style.color =
    degrees >= 30 ? 'var(--accent)' : degrees >= 26 ? '#786135' : '#315982'
  levelLabel.textContent = String(level)
  slice.value = String(level)
  slice.setAttribute('aria-valuetext', level + ' U')
  rackButtons.forEach((button, i) =>
    button.setAttribute('aria-pressed', String(racks[i] === selected)),
  )
  stops.forEach((button) =>
    button.setAttribute('aria-pressed', String(Number(button.value) === level)),
  )
  redraw()
}

function selectRack(rack: Rack) {
  selected = rack
  update()
}

const rackButtons = racks.map((rack, index) => {
  const button = document.createElement('button')
  button.type = 'button'
  button.textContent = rack.id
  button.setAttribute('aria-label', '选择机柜 ' + rack.id)
  button.addEventListener('click', () => selectRack(rack))
  button.addEventListener('keydown', (event) => {
    const delta: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -4,
      ArrowDown: 4,
    }
    if (!(event.key in delta)) return
    event.preventDefault()
    const next = Math.max(
      0,
      Math.min(racks.length - 1, index + delta[event.key]),
    )
    rackButtons[next].focus()
    selectRack(racks[next])
  })
  rackList.append(button)
  return button
})

function setLevel(value: number) {
  level = value
  update()
}

slice.addEventListener('input', () => setLevel(Number(slice.value)))
stops.forEach((button) =>
  button.addEventListener('click', () => setLevel(Number(button.value))),
)

function rackAt(event: PointerEvent | MouseEvent) {
  const bounds = canvas.getBoundingClientRect()
  const x =
    ((event.clientX - bounds.left - canvas.clientLeft) / canvas.clientWidth) *
    atlasSize.width
  const y =
    ((event.clientY - bounds.top - canvas.clientTop) / canvas.clientHeight) *
    atlasSize.height
  return pickCabinet(hits, x, y)
}

canvas.addEventListener('pointermove', (event) => {
  canvas.style.cursor = rackAt(event) ? 'pointer' : 'default'
})
canvas.addEventListener('click', (event) => {
  const id = rackAt(event)
  const rack = racks.find((item) => item.id === id)
  if (rack) selectRack(rack)
})

new ResizeObserver(redraw).observe(canvas)
update()

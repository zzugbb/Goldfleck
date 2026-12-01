const panels = Array.from(document.querySelectorAll<HTMLElement>('[data-panel]'))
const controls = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-step]'))
const replay = document.querySelector<HTMLButtonElement>('#replay')!
const panorama = document.querySelector<HTMLElement>('.panorama')!
const lantern = document.querySelector<HTMLElement>('.lantern')!
const status = document.querySelector('#status')!
const counter = document.querySelector('#count')!
const description = document.querySelector('#description')!
const reduced = matchMedia('(prefers-reduced-motion: reduce)')

// Coordinates follow the centre of the gilded ribbon in the original 1672 × 941 plate.
const route = [
  [68, 470], [114, 465], [249, 425], [298, 433], [492, 518], [563, 510],
  [691, 464], [820, 417], [860, 414], [907, 424], [1027, 471], [1053, 480],
  [1083, 520], [1092, 522], [1188, 530], [1230, 521], [1424, 447],
  [1470, 437], [1519, 445], [1608, 477],
]
const distance = [0]
for (let i = 1; i < route.length; i++) {
  distance[i] = distance[i - 1] + Math.hypot(route[i][0] - route[i - 1][0], route[i][1] - route[i - 1][1])
}

const starts = [[-1, 1], [1, -1], [1, 1], [-1, -1]]
let opening = 0
let levels = [...starts[opening]]
let moves = 0
let connected = false
let walkFrame = 0

function placeLight(fraction: number) {
  const travelled = fraction * distance[distance.length - 1]
  let segment = distance.findIndex(value => value >= travelled)
  if (segment < 1) segment = 1
  const start = route[segment - 1]
  const end = route[segment]
  const weight = (travelled - distance[segment - 1]) / (distance[segment] - distance[segment - 1])
  const x = start[0] + (end[0] - start[0]) * weight
  const y = start[1] + (end[1] - start[1]) * weight
  lantern.style.left = (100 * x / 1672) + '%'
  // Each scene plate is 20% taller than the aperture to allow vertical travel.
  lantern.style.top = (-10 + 120 * y / 941) + '%'
}

function crossBridge() {
  connected = true
  panorama.classList.add('connected')
  status.textContent = '山路已通'
  controls.forEach(button => { button.hidden = true })
  replay.hidden = false
  replay.focus({ preventScroll: true })
  const start = performance.now() + 500
  const tick = (time: number) => {
    const t = reduced.matches ? 1 : Math.min(1, Math.max(0, (time - start) / 4200))
    placeLight(t * t * (3 - 2 * t))
    if (t < 1) walkFrame = requestAnimationFrame(tick)
    else status.textContent = '灯已过山'
  }
  walkFrame = requestAnimationFrame(tick)
}

function describe() {
  const states = ['高于桥面', '与桥面齐平', '低于桥面']
  description.textContent = levels.map((level, i) => '景片' + (i + 1) + states[level + 1]).join('，')
}

function adjust(index: number, next: number) {
  if (connected || next === levels[index]) return
  levels[index] = next
  panels[index].style.setProperty('--level', String(next))
  moves++
  counter.textContent = String(moves).padStart(2, '0')
  describe()
  if (levels.every(level => level === 0)) crossBridge()
  else status.textContent = levels.includes(0) ? '一景已合' : '行灯待发'
}

function cycle(index: number) {
  adjust(index, levels[index] === 1 ? -1 : levels[index] + 1)
}

controls.forEach((button, index) => button.addEventListener('click', () => cycle(index)))
document.addEventListener('keydown', event => {
  if (event.ctrlKey || event.altKey || event.metaKey || event.repeat || connected) return
  if (event.key === '1' || event.key === '2') {
    event.preventDefault()
    cycle(Number(event.key) - 1)
  }
})

panels.forEach((panel, index) => {
  let drag: { y: number; pointer: number; from: number } | undefined
  const clamp = (n: number) => Math.max(-1, Math.min(1, n))
  const steps = (y: number) => drag ? (y - drag.y) / (panel.clientHeight * .084) : 0

  panel.addEventListener('pointerdown', event => {
    if (connected || drag || event.button !== 0) return
    drag = { y: event.clientY, pointer: event.pointerId, from: levels[index] }
    panel.setPointerCapture(event.pointerId)
    panel.classList.add('dragging')
  })
  panel.addEventListener('pointermove', event => {
    if (drag?.pointer === event.pointerId) {
      panel.style.setProperty('--level', String(clamp(drag.from + steps(event.clientY))))
    }
  })
  panel.addEventListener('pointerup', event => {
    if (!drag || drag.pointer !== event.pointerId) return
    const shift = steps(event.clientY)
    const next = clamp(Math.round(drag.from + shift))
    panel.classList.remove('dragging')
    panel.style.setProperty('--level', String(levels[index]))
    drag = undefined
    if (Math.abs(shift) < .15) cycle(index)
    else adjust(index, next)
  })
  panel.addEventListener('lostpointercapture', () => {
    drag = undefined
    panel.classList.remove('dragging')
    panel.style.setProperty('--level', String(levels[index]))
  })
})

replay.addEventListener('click', () => {
  cancelAnimationFrame(walkFrame)
  opening = (opening + 1) % starts.length
  levels = [...starts[opening]]
  moves = 0
  connected = false
  panorama.classList.remove('connected')
  panels.forEach((panel, index) => panel.style.setProperty('--level', String(levels[index])))
  placeLight(0)
  status.textContent = '行灯待发'
  counter.textContent = '00'
  replay.hidden = true
  controls.forEach(button => { button.hidden = false })
  controls[0].focus({ preventScroll: true })
  describe()
})
placeLight(0)
describe()

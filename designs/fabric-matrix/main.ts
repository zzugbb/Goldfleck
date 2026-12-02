// Each row sends, each column receives. Opposite directions are sampled independently.
const samples = [
  [  0, 392, 354, 378, 108, 198, 276, 226],
  [392,   0, 382, 346, 212, 272,  76, 258],
  [360, 378,   0, 394, 286, 184, 264, 218],
  [384, 358, 390,   0, 194, 254, 228, 282],
  [112, 226, 284, 204,   0, 388, 356, 376],
  [210, 268, 386, 252, 380,   0, 394, 342],
  [278,  80, 260, 224, 354, 398,   0, 382],
  [234, 254, 206, 286, 372, 350, 378,   0],
]
const ceiling = 400
const matrix = document.getElementById('matrix')!
const swap = document.getElementById('swap')!
const cells: HTMLButtonElement[] = []
const rows: HTMLElement[] = []
const columns: HTMLElement[] = []
let sender = 2
let receiver = 5

const label = (index: number) => String(index).padStart(2, '0')
const node = (index: number) => 'N' + label(index)

function renderReading(direction: 'out' | 'back', from: number, to: number) {
  const value = samples[from][to]
  const percent = (value * 100 / ceiling) + '%'
  document.getElementById(direction + '-path')!.textContent = node(from) + ' → ' + node(to)
  document.getElementById(direction + '-value')!.textContent = String(value)
  document.getElementById(direction + '-percent')!.textContent = percent
  document.getElementById(direction + '-meter')!.style.setProperty('--fill', percent)
}

function render() {
  const out = samples[sender][receiver]
  const back = samples[receiver][sender]
  let difference = '去程与回程相同'
  if (out !== back) {
    const comparison = out < back ? '低' : '高'
    difference = `去程比回程${comparison} ${Math.abs(out - back)} GB/s`
  }

  rows.forEach((axis, index) => axis.classList.toggle('active', sender === index))
  columns.forEach((axis, index) => axis.classList.toggle('active', receiver === index))
  for (const button of cells) {
    const from = Number(button.dataset.from)
    const to = Number(button.dataset.to)
    const selected = from === sender && to === receiver
    button.classList.toggle('outbound', selected)
    button.classList.toggle('inbound', from === receiver && to === sender)
    button.tabIndex = selected ? 0 : -1
    button.setAttribute('aria-pressed', String(selected))
  }

  document.getElementById('pair-from')!.textContent = node(sender)
  document.getElementById('pair-to')!.textContent = node(receiver)
  renderReading('out', sender, receiver)
  renderReading('back', receiver, sender)
  document.getElementById('delta')!.textContent = difference
  document.getElementById('announcement')!.textContent =
    `${node(sender)} 到 ${node(receiver)}，去程 ${out} GB/s，回程 ${back} GB/s。${difference}。`
}

function select(from: number, to: number) {
  if (from === sender && to === receiver) return
  sender = from
  receiver = to
  render()
}

const steps: Record<string, readonly [number, number]> = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
}

function navigate(event: KeyboardEvent, from: number, to: number) {
  const step = steps[event.key]
  if (!step) return
  event.preventDefault()
  let nextFrom = from + step[0]
  let nextTo = to + step[1]
  if (nextFrom === nextTo) {
    nextFrom += step[0]
    nextTo += step[1]
  }
  matrix.querySelector<HTMLButtonElement>(`.cell[data-from="${nextFrom}"][data-to="${nextTo}"]`)?.focus()
}

function addLabel(className: string, text = '') {
  const span = document.createElement('span')
  span.className = className
  span.textContent = text
  span.setAttribute('aria-hidden', 'true')
  matrix.append(span)
  return span
}

addLabel('corner')
for (let index = 0; index < samples.length; index++) {
  columns.push(addLabel('axis column-axis', label(index)))
}
samples.forEach((row, from) => {
  rows.push(addLabel('axis row-axis', label(from)))
  row.forEach((value, to) => {
    if (from === to) {
      addLabel('diagonal')
      return
    }
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'cell'
    button.dataset.from = String(from)
    button.dataset.to = String(to)
    button.style.setProperty('--ink', `color-mix(in srgb, var(--high-ink) ${value * 100 / ceiling}%, var(--low-ink))`)
    button.setAttribute('aria-label', node(from) + ' 到 ' + node(to) + '，' + value + ' GB/s')
    button.addEventListener('focus', () => select(from, to))
    button.addEventListener('click', () => {
      button.focus({ preventScroll: true })
      select(from, to)
    })
    button.addEventListener('keydown', event => navigate(event, from, to))
    cells.push(button)
    matrix.append(button)
  })
})

swap.addEventListener('click', () => select(receiver, sender))
render()

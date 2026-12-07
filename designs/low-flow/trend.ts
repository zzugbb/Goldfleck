import { defaultSampleIndex, lowFlowLimit, samples } from './data'

const plotWidth = 1000
const plotHeight = 100
const tickStep = 20
const values = [lowFlowLimit, ...samples.flatMap(sample => sample.flow === null ? [] : [sample.flow])]
const top = Math.ceil(Math.max(...values) / tickStep) * tickStep
const bottom = Math.max(0, Math.floor((Math.min(...values) - tickStep / 2) / tickStep) * tickStep)
const column = plotWidth / samples.length
const x = (index: number) => (index + 0.5) * column
const y = (value: number) => plotHeight * (top - value) / (top - bottom)

function makeGrid() {
  const scale = document.querySelector<HTMLElement>('#chart-scale')!
  const ticks = document.querySelector<HTMLElement>('#chart-ticks')!
  const lines: string[] = []
  for (let value = top; value >= bottom; value -= tickStep) {
    const label = document.createElement('span')
    label.textContent = String(value)
    label.style.top = y(value) + '%'
    scale.append(label)
    lines.push(`M0 ${y(value)}H${plotWidth}`)
  }
  for (const [index, sample] of samples.entries()) {
    const label = document.createElement('span')
    label.textContent = sample.time
    ticks.append(label)
    const position = x(index)
    lines.push(`M${position} 0V${plotHeight}`)
  }
  fitTimeLabels(ticks)
  return lines.join('')
}

function fitTimeLabels(ticks: HTMLElement) {
  const labels = [...ticks.querySelectorAll('span')]
  const middle = labels.map((_, index) => index)
    .filter(index => index > 0 && index < labels.length - 1 && index !== defaultSampleIndex)
    .sort((a, b) => a % 2 - b % 2)
  const priority = [0, labels.length - 1, defaultSampleIndex, ...middle]

  function layout() {
    const width = ticks.clientWidth
    const widths = labels.map(label => label.getBoundingClientRect().width)
    const occupied: Array<{ left: number; right: number }> = []
    for (const index of priority) {
      const label = labels[index]
      const half = widths[index] / 2
      const center = Math.max(half, Math.min(width - half, x(index) * width / plotWidth))
      const left = center - half
      const right = center + half
      const fits = !occupied.some(range => left < range.right + 6 && right > range.left - 6)
      label.style.left = center + 'px'
      label.style.visibility = fits ? 'visible' : 'hidden'
      if (fits) occupied.push({ left, right })
    }
  }

  const resize = new ResizeObserver(layout)
  resize.observe(ticks)
  for (const label of labels) resize.observe(label)
  layout()
}

function makeTraces() {
  const traces = { normal: '', low: '' }
  for (let index = 1; index < samples.length; index++) {
    const a = samples[index - 1].flow
    const b = samples[index].flow
    if (a === null || b === null) continue
    const xa = x(index - 1)
    const xb = x(index)
    const start = a < lowFlowLimit ? 'low' : 'normal'
    const end = b < lowFlowLimit ? 'low' : 'normal'
    if (start === end) {
      traces[start] += `M${xa} ${y(a)}L${xb} ${y(b)}`
      continue
    }
    const cross = xa + (lowFlowLimit - a) / (b - a) * (xb - xa)
    traces[start] += `M${xa} ${y(a)}L${cross} ${y(lowFlowLimit)}`
    traces[end] += `M${cross} ${y(lowFlowLimit)}L${xb} ${y(b)}`
  }
  return traces
}

function makeGaps() {
  const labels = document.createDocumentFragment()
  const gaps: string[] = []
  let start = -1
  for (let index = 0; index <= samples.length; index++) {
    if (samples[index]?.flow === null) {
      if (start < 0) start = index
    } else if (start >= 0) {
      const count = index - start
      gaps.push(`<rect data-gap x="${start * column}" width="${count * column}" y="0" height="${plotHeight}" fill="url(#hatch)" />`)
      const label = document.createElement('span')
      label.className = 'gap-caption'
      label.style.left = 100 * (start + count / 2) / samples.length + '%'
      label.textContent = '断采'
      const duration = document.createElement('span')
      duration.textContent = ' ' + count + ' 分钟'
      label.append(duration)
      label.setAttribute('aria-hidden', 'true')
      labels.append(label)
      start = -1
    }
  }
  document.querySelector('#plot')!.append(labels)
  return gaps.join('')
}

export function mountTrend(onSelect: (index: number) => void) {
  const group = document.querySelector<HTMLElement>('#plot-samples')!
  const plot = document.querySelector<SVGSVGElement>('#trend-plot')!
  const point = document.querySelector<HTMLElement>('#chart-point')!
  const traces = makeTraces()
  const samplesMarkup = samples.map((sample, index) => sample.flow === null ? '' :
    `<path class="trace ${sample.flow < lowFlowLimit ? 'low' : 'normal'}" d="M${x(index)} ${y(sample.flow)}h.01" />`).join('')
  plot.innerHTML = `
    <defs><pattern id="hatch" width="12" height="7" patternUnits="userSpaceOnUse">
      <path class="hatch" d="M-3 7L9 0M9 7l12 -7"/>
    </pattern></defs>
    <path class="grid-lines" d="${makeGrid()}" />
    ${makeGaps()}
    <path class="limit" d="M0 ${y(lowFlowLimit)}H${plotWidth}" />
    <path class="trace normal" d="${traces.normal}" />
    <path class="trace low" d="${traces.low}" />
    ${samplesMarkup}
    <line id="playhead" class="playhead" y1="0" y2="${plotHeight}" />
  `
  const playhead = plot.querySelector('#playhead')!
  const sampleButtons = samples.map((sample, index) => {
    const button = document.createElement('button')
    button.type = 'button'
    button.dataset.sample = String(index)
    button.setAttribute('aria-label', sample.time + '，' + (sample.flow === null ? '流量断采' : sample.flow + ' L/min'))
    button.addEventListener('click', () => onSelect(index))
    group.append(button)
    return button
  })
  group.addEventListener('keydown', event => {
    const current = sampleButtons.indexOf(event.target as HTMLButtonElement)
    if (current < 0) return
    const jumps: Record<string, number> = {
      ArrowLeft: Math.max(0, current - 1),
      ArrowRight: Math.min(samples.length - 1, current + 1),
      Home: 0,
      End: samples.length - 1,
    }
    const next = jumps[event.key]
    if (typeof next !== 'number') return
    event.preventDefault()
    onSelect(next)
    sampleButtons[next].focus({ preventScroll: true })
  })
  return (index: number) => {
    const sample = samples[index]
    const position = x(index)
    const state = sample.flow === null ? 'missing' : sample.flow < lowFlowLimit ? 'low' : 'normal'
    for (const side of ['x1', 'x2']) playhead.setAttribute(side, String(position))
    plot.dataset.state = state
    point.hidden = sample.flow === null
    if (sample.flow !== null) {
      point.style.left = 100 * position / plotWidth + '%'
      point.style.top = y(sample.flow) + '%'
      point.dataset.state = state
    }
    sampleButtons.forEach((button, minute) => {
      button.tabIndex = minute === index ? 0 : -1
      button.setAttribute('aria-pressed', String(minute === index))
    })
  }
}

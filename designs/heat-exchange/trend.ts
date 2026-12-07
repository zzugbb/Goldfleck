import { defaultSampleIndex, samples, type Sample } from './data'

const width = 1000
const step = width / samples.length
const x = (index: number) => (index + 0.5) * step
const y = (value: number) => (32 - value) / 12 * 100
const series = { facility: 'TT-31', cabinet: 'TT-21' } as const

function temperature(sample: Sample, side: keyof typeof series) {
  const reading = sample.readings[series[side]]
  return reading.quality === 'valid' && reading.observedAt === sample.time ? reading.value : null
}

function fitLabels(host: HTMLElement, labels: HTMLElement[], positions: number[], axis: 'left' | 'top', preferred?: number) {
  const last = labels.length - 1
  const other = labels.map((_, i) => i).filter(i => i !== 0 && i !== last && i !== preferred)
  const priority = [0, last, ...(preferred === undefined ? [] : [preferred]), ...other.sort((a, b) => a % 2 - b % 2)]
  const horizontal = axis === 'left'
  const gap = horizontal ? 6 : 3
  function place() {
    const available = horizontal ? host.clientWidth : host.clientHeight
    const sizes = labels.map(label => {
      const rect = label.getBoundingClientRect()
      return horizontal ? rect.width : rect.height
    })
    const placed: { start: number; end: number }[] = []
    for (const index of priority) {
      const half = sizes[index] / 2
      const target = positions[index] * available
      const center = horizontal ? Math.max(half, Math.min(available - half, target)) : target
      const start = center - half, end = center + half
      const fits = !placed.some(previous => start < previous.end + gap && end > previous.start - gap)
      labels[index].style[axis] = center + 'px'
      labels[index].style.visibility = fits ? 'visible' : 'hidden'
      if (fits) placed.push({ start, end })
    }
  }
  const resize = new ResizeObserver(place)
  resize.observe(host)
  for (const label of labels) resize.observe(label)
  place()
}

function drawSeries(side: keyof typeof series) {
  let line = '', dots = '', hasPrevious = false
  for (const [index, sample] of samples.entries()) {
    const value = temperature(sample, side)
    if (value === null) {
      hasPrevious = false
      continue
    }
    line += `${hasPrevious ? 'L' : 'M'}${x(index)} ${y(value)}`
    dots += `M${x(index)} ${y(value)}h.01`
    hasPrevious = true
  }
  return `<path class="chart-trace" data-side="${side}" d="${line}" /><path class="chart-dots" data-side="${side}" d="${dots}" />`
}

export function mountTrend(onChoose: (index: number) => void) {
  const group = document.querySelector<HTMLElement>('#plot-samples')!
  const plot = document.querySelector<HTMLElement>('#plot')!
  const svg = document.querySelector<SVGSVGElement>('#trend-plot')!
  const scale = document.querySelector<HTMLElement>('#chart-scale')!
  const ticks = document.querySelector<HTMLElement>('#chart-ticks')!
  document.querySelector('#time-range')!.textContent = samples[0].time + '–' + samples[samples.length - 1].time

  const grid: string[] = []
  const scaleValues = [32, 30, 28, 26, 24, 22, 20]
  const scaleLabels = scaleValues.map(value => {
    grid.push(`M0 ${y(value)}H${width}`)
    const tick = document.createElement('span')
    tick.textContent = String(value)
    scale.append(tick)
    return tick
  })
  fitLabels(scale, scaleLabels, scaleValues.map(value => y(value) / 100), 'top')
  const labels = samples.map((sample, index) => {
    grid.push(`M${x(index)} 0V100`)
    const label = document.createElement('span')
    label.textContent = sample.time
    ticks.append(label)
    return label
  })
  fitLabels(ticks, labels, samples.map((_, index) => x(index) / width), 'left', defaultSampleIndex)
  svg.innerHTML = `<path class="chart-grid" d="${grid.join('')}" />
    ${drawSeries('facility')}${drawSeries('cabinet')}<line id="playhead" class="playhead" y1="0" y2="100" />`
  const playhead = svg.querySelector('#playhead')!
  const cursorPoints = (Object.keys(series) as (keyof typeof series)[]).map(side => {
    const marker = document.createElement('span')
    marker.className = 'chart-point'
    marker.dataset.side = side
    marker.setAttribute('aria-hidden', 'true')
    plot.append(marker)
    return { side, marker }
  })

  const buttons = samples.map((sample, index) => {
    const facility = temperature(sample, 'facility'), cabinet = temperature(sample, 'cabinet')
    const withUnit = (value: number | null) => value === null ? '无同刻样本' : value.toFixed(1) + ' °C'
    const button = document.createElement('button')
    button.type = 'button'
    button.dataset.sample = String(index)
    button.setAttribute('aria-label', `${sample.time}，设施供水 ${withUnit(facility)}，柜侧供液 ${withUnit(cabinet)}`)
    button.addEventListener('click', () => onChoose(index))
    group.append(button)
    return button
  })
  group.addEventListener('keydown', event => {
    const current = buttons.indexOf(event.target as HTMLButtonElement)
    if (current < 0) return
    const jump = { ArrowLeft: Math.max(0, current - 1), ArrowRight: Math.min(samples.length - 1, current + 1),
      Home: 0, End: samples.length - 1 } as Record<string, number>
    const nextIndex = jump[event.key]
    if (typeof nextIndex !== 'number') return
    event.preventDefault()
    onChoose(nextIndex)
    buttons[nextIndex].focus({ preventScroll: true })
  })
  return (index: number) => {
    const position = x(index)
    playhead.setAttribute('x1', String(position))
    playhead.setAttribute('x2', String(position))
    for (const { side, marker } of cursorPoints) {
      const value = temperature(samples[index], side)
      marker.hidden = value === null
      if (value === null) continue
      marker.style.left = 100 * position / width + '%'
      marker.style.top = y(value) + '%'
    }
    buttons.forEach((button, minute) => {
      button.tabIndex = minute === index ? 0 : -1
      button.setAttribute('aria-pressed', String(minute === index))
    })
  }
}

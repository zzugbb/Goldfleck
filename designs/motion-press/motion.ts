type Preset = { name: string; points: readonly [number, number, number, number] }

const presets: Record<string, Preset> = {
  decelerate: { name: '减速', points: [0.16, 1, 0.3, 1] },
  accelerate: { name: '加速', points: [0.7, 0, 0.84, 0] },
  both: { name: '缓入缓出', points: [0.65, 0, 0.35, 1] },
}
const duration = 1200
const time = document.querySelector<HTMLInputElement>('#time')!
const elapsed = document.querySelector<HTMLElement>('#elapsed')!
const choiceName = document.querySelector<HTMLElement>('#choice-name')!
const code = document.querySelector<HTMLElement>('#css-value')!
const curvePath = document.querySelector<SVGPathElement>('#curve-path')!
const curvePoint = document.querySelector<SVGCircleElement>('#curve-point')!
const replay = document.querySelector<HTMLButtonElement>('#replay')!
const playLabel = document.querySelector<HTMLElement>('#play-label')!
const playMark = document.querySelector<HTMLElement>('.play-mark')!
const copyButton = document.querySelector<HTMLButtonElement>('#copy')!
const feedback = document.querySelector<HTMLElement>('#feedback')!
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')

function lane(id: string) {
  return {
    track: document.querySelector<HTMLElement>('#' + id + '-lane')!,
    bar: document.querySelector<SVGPathElement>('#' + id + '-bar')!,
    value: document.querySelector<HTMLElement>('#' + id + '-value')!,
  }
}
const linearLane = lane('linear')
const easedLane = lane('eased')
let selected = presets.decelerate
let position = Number(time.value)
let state: 'ready' | 'running' | 'paused' = 'ready'
let frame = 0
let copyReset = 0

function coordinate(t: number, c1: number, c2: number) {
  const u = 1 - t
  return 3 * u * u * t * c1 + 3 * u * t * t * c2 + t * t * t
}

function easedPosition(progress: number, [x1, y1, x2, y2]: Preset['points']) {
  if (progress === 0 || progress === 1) return progress
  // CSS specifies progress on the x axis. Find its curve parameter before reading y.
  let low = 0
  let high = 1
  for (let i = 0; i < 28; i++) {
    const mid = (low + high) / 2
    if (coordinate(mid, x1, x2) < progress) low = mid
    else high = mid
  }
  return coordinate((low + high) / 2, y1, y2)
}

function drawLane(target: ReturnType<typeof lane>, fraction: number) {
  const x = fraction * 1000
  const tail = Math.max(0, x - 16)
  const percent = Number((fraction * 100).toFixed(1))
  target.bar.setAttribute('d', 'M0 14 H' + tail + ' L' + x + ' 24 L' + tail + ' 34 H0 Z')
  target.value.textContent = percent + '%'
  target.track.setAttribute('aria-valuenow', String(percent))
}

function show(ms: number) {
  // The timecode, slider and distance readings all show the same hundredth of a second.
  position = Math.max(0, Math.min(duration, Math.round(ms / 10) * 10))
  const fraction = position / duration
  const distance = easedPosition(fraction, selected.points)
  drawLane(linearLane, fraction)
  drawLane(easedLane, distance)
  curvePoint.setAttribute('cx', String(100 * fraction))
  curvePoint.setAttribute('cy', String(72 * (1 - distance)))
  elapsed.textContent = (position / 1000).toFixed(2)
  time.value = String(position)
  time.setAttribute('aria-valuetext', elapsed.textContent + ' 秒，选定曲线已走过 ' + easedLane.value.textContent)
  time.style.setProperty('--time', fraction * 100 + '%')
}

function setState(next: typeof state) {
  state = next
  const label = reduced.matches ? '逐段' : next === 'running' ? '暂停' : next === 'paused' ? '继续' : '重放'
  playLabel.textContent = label
  playMark.textContent = reduced.matches ? '→' : next === 'running' ? 'Ⅱ' : next === 'paused' ? '▷' : '↻'
  replay.title = reduced.matches ? '减少动态模式：每次前进四分之一，终点后回到起点' : label
  replay.setAttribute('aria-label', replay.title)
}

function stop(next: typeof state) {
  cancelAnimationFrame(frame)
  setState(next)
}

replay.addEventListener('click', () => {
  if (reduced.matches) {
    show(position >= duration ? 0 : (Math.floor(position / 300) + 1) * 300)
    return
  }
  if (state === 'running') {
    stop('paused')
    return
  }
  if (state !== 'paused' || position === duration) show(0)
  const start = performance.now() - position
  setState('running')
  function tick(now: number) {
    show(now - start)
    if (now - start >= duration) setState('ready')
    else frame = requestAnimationFrame(tick)
  }
  frame = requestAnimationFrame(tick)
})

time.addEventListener('input', () => {
  stop('ready')
  show(Number(time.value))
})
reduced.addEventListener('change', () => stop('ready'))
document.addEventListener('visibilitychange', () => {
  if (document.hidden && state === 'running') stop('paused')
})

function updatePreset() {
  const [x1, y1, x2, y2] = selected.points
  choiceName.textContent = selected.name
  easedLane.track.setAttribute('aria-label', selected.name + '跑道位置')
  code.textContent = 'cubic-bezier(' + selected.points.join(', ') + ')'
  curvePath.setAttribute('d', 'M0 72 C' + (x1 * 100) + ' ' + ((1 - y1) * 72) + ', ' + (x2 * 100) + ' ' + ((1 - y2) * 72) + ', 100 0')
  copyButton.textContent = '复制 CSS'
  feedback.textContent = ''
  show(position)
}

document.querySelectorAll<HTMLInputElement>('[name="easing"]').forEach(radio => {
  radio.addEventListener('change', () => {
    selected = presets[radio.value]
    updatePreset()
  })
})

copyButton.addEventListener('click', async () => {
  clearTimeout(copyReset)
  const value = code.textContent!
  try {
    await navigator.clipboard.writeText(value)
    if (code.textContent !== value) return
    copyButton.textContent = '已复制'
    feedback.textContent = '已复制 ' + value
  } catch {
    const range = document.createRange()
    range.selectNodeContents(code)
    const selection = window.getSelection()
    selection?.removeAllRanges()
    selection?.addRange(range)
    copyButton.textContent = '手动复制'
    feedback.textContent = '已选中缓动参数，请使用系统复制。'
  }
  copyReset = window.setTimeout(() => { copyButton.textContent = '复制 CSS' }, 2200)
})

updatePreset()
setState('ready')

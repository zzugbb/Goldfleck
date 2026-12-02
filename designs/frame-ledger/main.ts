const fps = 25
const lastFrame = 600
const events = [
  { frame: 100, name: '输入开始' },
  { frame: 200, name: '画面刷新' },
  { frame: 460, name: '载荷峰值' },
]

function pulse(time: number, center: number, width: number) {
  return Math.exp(-0.5 * ((time - center) / width) ** 2)
}

// Deterministic offline sample. The orange track measures frame size in KiB;
// the lower track counts input events observed during each 40 ms frame.
const clusters = [
  [1.4, .24, 11], [2.8, .32, 20], [4.3, .64, 46], [5.6, .28, 13],
  [7.95, .78, 64], [9.7, .54, 24], [12.1, .52, 26], [14, .69, 40],
  [15.2, .22, 15], [17.75, .75, 40], [18.6, .75, 63], [20.1, .46, 20],
  [22.3, .34, 10], [23.4, .16, 7],
]
const samples = Array.from({ length: lastFrame + 1 }, (_, frame) => {
  const t = frame / fps
  const envelope = clusters.reduce((sum, [center, width, level]) => sum + level * pulse(t, center, width), 0)
  const grain = .33 + .27 * Math.abs(Math.sin(frame * .17)) + .36 * Math.abs(Math.sin(frame * 2.352 + 1.7))
  const payload = frame === 460 ? 96 : Math.min(91, Math.round(3 + envelope * grain))
  const interaction = pulse(t, 4.34, .42) + pulse(t, 7.85, .64) + pulse(t, 12.4, .35)
    + pulse(t, 14.25, .77) + pulse(t, 18.6, .92)
  const inputs = frame < events[0].frame ? 0 : Math.round(interaction * (1 + 5 * Math.abs(Math.sin(frame * .79))))
  return { payload, inputs }
})

const work = document.querySelector<HTMLElement>('main.work')!
const scope = document.querySelector<HTMLCanvasElement>('#scope')!
const seek = document.querySelector<HTMLInputElement>('#seek')!
const play = document.querySelector<HTMLButtonElement>('#play')!
const prev = document.querySelector<HTMLButtonElement>('#prev')!
const next = document.querySelector<HTMLButtonElement>('#next')!
const clock = document.querySelector<HTMLElement>('#clock')!
const frameLabel = document.querySelector<HTMLElement>('#frame')!
const payloadLabel = document.querySelector<HTMLElement>('#payload')!
const inputsLabel = document.querySelector<HTMLElement>('#inputs')!
const status = document.querySelector<HTMLElement>('#status')!
const cursor = document.querySelector<HTMLElement>('#cursor')!
const eventList = document.querySelector<HTMLOListElement>('#index')!
let frame = Number(seek.value)
let playing = false
let animation = 0

function timestamp(value: number) {
  const ms = value * (1000 / fps)
  return '00:' + String(Math.floor(ms / 1000)).padStart(2, '0') + '.' + String(ms % 1000).padStart(3, '0')
}

// Seven segments ordered clockwise from the top, with the middle segment last.
const litSegments = ['abcdef', 'bc', 'abdeg', 'abcdg', 'bcfg', 'acdfg', 'acdefg', 'abc', 'abcdefg', 'abcdfg']
const digits = document.querySelector<HTMLElement>('#digits')!
const glyphs = Array.from(timestamp(0), char => {
  const cell = document.createElement('span')
  if (char === ':' || char === '.') {
    cell.className = char === ':' ? 'punct colon' : 'punct'
  } else {
    cell.className = 'digit'
    for (const segment of 'abcdefg') {
      const bar = document.createElement('i')
      bar.dataset.segment = segment
      cell.append(bar)
    }
  }
  digits.append(cell)
  return cell
})

function updateClock(time: string) {
  clock.textContent = time
  glyphs.forEach((cell, index) => {
    const char = time[index]
    if (!cell.childElementCount || cell.dataset.digit === char) return
    cell.dataset.digit = char
    const lit = litSegments[Number(char)]
    for (const bar of cell.querySelectorAll('i')) {
      bar.classList.toggle('lit', lit.includes(bar.dataset.segment!))
    }
  })
}

function draw() {
  const width = scope.clientWidth
  const height = scope.clientHeight
  if (!width || !height) return
  const scale = Math.min(window.devicePixelRatio || 1, 3)
  scope.width = Math.round(width * scale)
  scope.height = Math.round(height * scale)
  const ctx = scope.getContext('2d')
  if (!ctx) return
  ctx.scale(scale, scale)
  const baseline = .77 * height
  const lowerBaseline = height * .955
  function rule(x1: number, y1: number, x2: number, y2: number) {
    if (!ctx) return
    ctx.beginPath()
    ctx.moveTo(x1, y1)
    ctx.lineTo(x2, y2)
    ctx.stroke()
  }

  ctx.lineWidth = .75
  for (let part = 0; part <= 48; part++) {
    const x = .5 + (width - 1) * part / 48
    ctx.strokeStyle = part % 8 ? '#45483b' : '#6b6d5c'
    ctx.setLineDash(part % 8 ? [1, 4] : [3, 3])
    rule(x, 0, x, height)
  }
  ctx.setLineDash([3, 3])
  ctx.strokeStyle = '#646759'
  for (let i = 0; i <= 3; i++) rule(0, .5 + baseline * i / 3, width, .5 + baseline * i / 3)
  ctx.setLineDash([])
  ctx.strokeStyle = '#6a6d60'
  rule(0, height - 1, width, height - 1)
  ctx.strokeStyle = '#43473a'
  rule(0, lowerBaseline, width, lowerBaseline)

  // On small screens each column shows the largest sample in its time bin.
  const columns = Math.min(samples.length, Math.floor(width / 2.65))
  const step = width / columns
  const barWidth = Math.max(1, step * .60)
  const tint = ctx.createLinearGradient(0, 0, 0, baseline)
  tint.addColorStop(0, '#ffb568')
  tint.addColorStop(.65, '#ff8531')
  tint.addColorStop(1, '#b85721')
  for (let column = 0; column < columns; column++) {
    const start = Math.floor(column * samples.length / columns)
    const end = Math.floor((column + 1) * samples.length / columns)
    let payload = 0
    let inputs = 0
    for (let i = start; i < end; i++) {
      payload = Math.max(payload, samples[i].payload)
      inputs = Math.max(inputs, samples[i].inputs)
    }
    const x = column * step + (step - barWidth) / 2
    const amplitude = payload / 96 * (baseline - 2)
    ctx.fillStyle = tint
    ctx.fillRect(x, baseline - amplitude, barWidth, amplitude)
    ctx.fillStyle = '#a5a99b'
    const activity = .8 + (height * .10) * inputs / 6
    ctx.fillRect(x, lowerBaseline - activity, barWidth, activity)
  }
}

const eventButtons = events.map((event, index) => {
  const item = document.createElement('li')
  const button = document.createElement('button')
  button.type = 'button'
  button.innerHTML = '<span class="event-num" aria-hidden="true"></span><span class="event-name"></span><span class="event-time"></span><span class="event-arrow" aria-hidden="true">→</span>'
  button.querySelector('.event-num')!.textContent = String(index + 1).padStart(2, '0')
  button.querySelector('.event-name')!.textContent = event.name
  button.querySelector('.event-time')!.textContent = timestamp(event.frame)
  button.addEventListener('click', () => jump(event.frame))
  item.append(button)
  eventList.append(item)
  return button
})

function display(value: number) {
  frame = Math.max(0, Math.min(lastFrame, value))
  const time = timestamp(frame)
  seek.value = String(frame)
  const { payload, inputs } = samples[frame]
  seek.setAttribute('aria-valuetext', `${time}，第 ${frame} 帧，载荷 ${payload} KiB，输入 ${inputs} 次`)
  updateClock(time)
  frameLabel.textContent = String(frame).padStart(4, '0')
  payloadLabel.textContent = String(payload)
  inputsLabel.textContent = String(inputs)
  cursor.style.left = (frame * 100 / lastFrame) + '%'
  const focused = document.activeElement
  prev.disabled = frame === 0
  next.disabled = frame === lastFrame
  if ((focused === prev && prev.disabled) || (focused === next && next.disabled)) {
    play.focus({ preventScroll: true })
  }
  eventButtons.forEach((button, index) => {
    if (events[index].frame === frame) button.setAttribute('aria-current', 'true')
    else button.removeAttribute('aria-current')
  })
}

function setPlaying(active: boolean) {
  playing = active
  status.textContent = active ? '播放中' : (frame === lastFrame ? '已结束' : '已暂停')
  play.classList.toggle('playing', active)
  const label = active ? '暂停' : (frame === lastFrame ? '重新播放' : '播放')
  play.setAttribute('aria-label', label)
  play.title = label + '（空格）'
  cancelAnimationFrame(animation)
}

function jump(value: number) {
  display(value)
  setPlaying(false)
}

function togglePlay() {
  if (playing) {
    setPlaying(false)
    return
  }
  if (frame === lastFrame) display(0)
  setPlaying(true)
  const started = performance.now()
  const startFrame = frame
  function advance(now: number) {
    const value = Math.min(lastFrame, startFrame + Math.floor((now - started) * fps / 1000))
    if (value !== frame) display(value)
    if (frame < lastFrame) animation = requestAnimationFrame(advance)
    else setPlaying(false)
  }
  animation = requestAnimationFrame(advance)
}

play.addEventListener('click', togglePlay)
prev.addEventListener('click', () => jump(frame - 1))
next.addEventListener('click', () => jump(frame + 1))
seek.addEventListener('pointerdown', () => setPlaying(false))
seek.addEventListener('input', () => jump(Number(seek.value)))
work.addEventListener('keydown', (event) => {
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
  const target = event.target
  if (!(target instanceof Element) || target.closest('nav')) return
  if (event.code === 'Space' && !target.closest('button')) {
    event.preventDefault()
    if (!event.repeat) togglePlay()
  } else if (target !== seek && ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) {
    event.preventDefault()
    if (event.key === 'Home') jump(0)
    if (event.key === 'End') jump(lastFrame)
    if (event.key === 'ArrowLeft') jump(frame - 1)
    if (event.key === 'ArrowRight') jump(frame + 1)
  }
})
document.addEventListener('visibilitychange', () => { if (document.hidden) setPlaying(false) })

new ResizeObserver(draw).observe(scope)
display(frame)

if (document.activeElement === document.body && !location.hash) {
  work.focus({ preventScroll: true })
}

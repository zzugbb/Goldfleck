import { Receiver } from './sound'

const places = [
  { title: '店檐', translation: 'Under the eaves' },
  { title: '巷口', translation: 'At the alley mouth' },
  { title: '车窗', translation: 'By the bus window' },
]
const receiver = new Receiver()
const toggle = document.querySelector<HTMLButtonElement>('.listen')!
const listenText = document.querySelector('#listen-text')!
const error = document.querySelector<HTMLElement>('#sound-error')!
const stills = document.querySelectorAll<HTMLImageElement>('.still')
const canvas = document.querySelector('canvas')!
const graphics = canvas.getContext('2d')!
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
let place = 0
let playing = false
let animation = 0
let lastFrame = 0

function drawWave() {
  const width = canvas.clientWidth
  const height = canvas.clientHeight
  const ratio = window.devicePixelRatio || 1
  if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
    canvas.width = Math.round(width * ratio)
    canvas.height = Math.round(height * ratio)
  }
  graphics.setTransform(ratio, 0, 0, ratio, 0, 0)
  graphics.clearRect(0, 0, width, height)
  graphics.strokeStyle = '#48483e'
  graphics.lineWidth = 1.15
  graphics.beginPath()
  const signal = playing ? receiver.read() : null
  const bars = Math.max(1, Math.floor(width / 5.8))
  for (let i = 0; i < bars; i++) {
    const t = i / bars
    // Quiet preview of the transient pattern, then actual output while playing.
    const first = .30 + .23 * place
    const envelope = Math.exp(-Math.abs(t - first) * 25) + .42 * Math.exp(-Math.abs(t - .67) * 31)
    const shape = envelope * (.35 + .65 * Math.abs(Math.sin(i * 2.1 + place)))
    const peak = signal ? Math.min(1, Math.abs(signal[Math.floor(t * signal.length)] - 128) / 32) : shape
    const size = Math.max(.85, peak * height * .45)
    const x = (i + .5) * width / bars
    graphics.moveTo(x, height * .5 - size)
    graphics.lineTo(x, height * .5 + size)
  }
  graphics.stroke()
}

function refreshWave() {
  cancelAnimationFrame(animation)
  drawWave()
  if (!playing || reduced.matches || document.hidden) return
  function frame(time: number) {
    if (time - lastFrame > 65) { drawWave(); lastFrame = time }
    animation = requestAnimationFrame(frame)
  }
  animation = requestAnimationFrame(frame)
}
new ResizeObserver(refreshWave).observe(canvas)
reduced.addEventListener('change', refreshWave)
document.addEventListener('visibilitychange', refreshWave)

function updatePlayback() {
  toggle.setAttribute('aria-pressed', String(playing))
  listenText.textContent = playing ? '暂停雨声' : '收听雨声'
  if (!playing) receiver.silence()
  refreshWave()
}

document.querySelectorAll<HTMLInputElement>('[name="place"]').forEach(input => {
  input.addEventListener('change', () => {
    place = Number(input.value)
    const scene = places[place]
    document.querySelector('#place-name')!.textContent = scene.title
    document.querySelector('#translation')!.textContent = scene.translation
    document.querySelector('#current')!.textContent = String(place + 1).padStart(2, '0')
    stills.forEach((image, index) => image.classList.toggle('present', index === place))
    if (playing) receiver.tune(place)
    refreshWave()
  })
})

toggle.addEventListener('click', async () => {
  if (playing) {
    playing = false
    updatePlayback()
    return
  }
  toggle.disabled = true
  error.hidden = true
  try {
    await receiver.ready()
    receiver.tune(place)
    playing = true
  } catch {
    error.textContent = '暂时无法播放雨声，请检查浏览器声音权限后重试。'
    error.hidden = false
  } finally {
    toggle.disabled = false
    updatePlayback()
  }
})
window.addEventListener('pagehide', () => {
  playing = false
  updatePlayback()
})

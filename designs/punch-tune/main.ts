import {
  beatCount,
  beatSeconds,
  frameCount,
  pitches,
  presets,
  renderPcm,
  sampleRate,
  tailSeconds,
  wav,
  type Preset,
} from './audio'

const notes = document.querySelector<HTMLElement>('#notes')!
const beats = document.querySelector<HTMLElement>('.beat-labels')!
const pitchNames = document.querySelector<HTMLElement>('.pitch-labels')!
const score = document.querySelector<HTMLElement>('.score')!
const play = document.querySelector<HTMLButtonElement>('#play')!
const playLabel = play.querySelector('span')!
const tempo = document.querySelector<HTMLInputElement>('#tempo')!
const bpmLabel = document.querySelector<HTMLElement>('#bpm')!
const spec = document.querySelector<HTMLElement>('#spec')!
const hint = document.querySelector<HTMLElement>('#hint')!
const status = document.querySelector<HTMLElement>('#status')!
const save = document.querySelector<HTMLButtonElement>('#export')!
const empty = document.querySelector<HTMLButtonElement>('#empty')!
const restore = document.querySelector<HTMLButtonElement>('#restore')!
const choices = [
  ...document.querySelectorAll<HTMLButtonElement>('[data-preset]'),
]

const patterns: Record<Preset, number[]> = {
  pickup: [...presets.pickup],
  clear: [...presets.clear],
  save: [...presets.save],
}
let currentPreset: Preset = 'pickup'
let bpm = Number(tempo.value)
let cachedPcm: Int16Array | null = null
let audio: AudioContext | undefined
let playback: {
  source: AudioBufferSourceNode
  gain: GainNode
  start: number
  bpm: number
} | null = null
let pending = false
let request = 0
let animation = 0
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')

function samples() {
  cachedPcm ??= renderPcm(patterns[currentPreset], bpm)
  return cachedPcm
}

const beatLabels = Array.from({ length: beatCount }, (_, beat) => {
  const label = document.createElement('span')
  label.textContent = String(beat + 1)
  beats.append(label)
  return label
})
let focusedCell = 0
const cells: HTMLButtonElement[] = []
for (let row = 0; row < pitches.length; row++) {
  const pitch = pitches.length - 1 - row
  const label = document.createElement('span')
  label.textContent = pitches[pitch].name
  pitchNames.append(label)
  for (let beat = 0; beat < beatCount; beat++) {
    const cell = document.createElement('button')
    const index = row * beatCount + beat
    cell.type = 'button'
    cell.tabIndex = index === 0 ? 0 : -1
    cell.setAttribute(
      'aria-label',
      '第 ' + (beat + 1) + ' 拍 ' + pitches[pitch].name,
    )
    cell.addEventListener('focus', () => {
      cells[focusedCell].tabIndex = -1
      cell.tabIndex = 0
      focusedCell = index
    })
    cell.addEventListener('click', () => {
      patterns[currentPreset][beat] ^= 1 << pitch
      changed()
    })
    cell.addEventListener('keydown', (event) => {
      let destination: number
      switch (event.key) {
        case 'ArrowLeft':
          destination = row * beatCount + Math.max(beat - 1, 0)
          break
        case 'ArrowRight':
          destination = row * beatCount + Math.min(beat + 1, beatCount - 1)
          break
        case 'ArrowUp':
          destination = Math.max(0, row - 1) * beatCount + beat
          break
        case 'ArrowDown':
          destination = Math.min(pitches.length - 1, row + 1) * beatCount + beat
          break
        case 'Home':
          destination = row * beatCount
          break
        case 'End':
          destination = (row + 1) * beatCount - 1
          break
        default:
          return
      }
      event.preventDefault()
      cells[destination].focus()
    })
    cells.push(cell)
    notes.append(cell)
  }
}

function paintHead(elapsed: number) {
  const position = elapsed / beatSeconds(bpm)
  const beat = Math.min(beatCount - 1, Math.floor(position))
  const marker = reducedMotion.matches
    ? beat
    : Math.min(beatCount - 0.5, position)
  score.style.setProperty('--head', ((marker + 0.5) * 100) / beatCount + '%')
  beatLabels.forEach((label, index) =>
    label.classList.toggle('current', index === beat),
  )
  cells.forEach((cell, index) => {
    const onBeat = index % beatCount === beat && position < beatCount
    cell.classList.toggle(
      'sounding',
      !!playback && onBeat && cell.getAttribute('aria-pressed') === 'true',
    )
  })
}

function refresh() {
  const pattern = patterns[currentPreset]
  cells.forEach((cell, index) => {
    const pitch = pitches.length - 1 - Math.floor(index / beatCount)
    cell.setAttribute(
      'aria-pressed',
      String(!!(pattern[index % beatCount] & (1 << pitch))),
    )
  })
  choices.forEach((button) =>
    button.setAttribute(
      'aria-pressed',
      String(button.dataset.preset === currentPreset),
    ),
  )
  empty.disabled = !pattern.some(Boolean)
  restore.disabled = pattern.every(
    (mask, i) => mask === presets[currentPreset][i],
  )
  bpmLabel.textContent = String(bpm)
  tempo.setAttribute('aria-valuetext', bpm + ' BPM')
  tempo.style.setProperty(
    '--fill',
    (100 * (bpm - Number(tempo.min))) /
      (Number(tempo.max) - Number(tempo.min)) +
      '%',
  )
  spec.textContent =
    '44.1 kHz 单声道 · ' +
    (frameCount(bpm) / sampleRate).toFixed(2) +
    ' 秒，含 ' +
    tailSeconds +
    ' 秒尾音'
  hint.textContent = empty.disabled
    ? '空纸带，试听和导出均为静音。'
    : '点孔改谱，方向键移格。'
  const active = !!playback || pending
  play.classList.toggle('active', active)
  playLabel.textContent = active ? '停止' : '试听'
  paintHead(
    playback && audio ? Math.max(0, audio.currentTime - playback.start) : 0,
  )
}

function releaseSource() {
  cancelAnimationFrame(animation)
  if (!playback || !audio) return
  const { source, gain } = playback
  playback = null
  source.onended = () => {
    source.disconnect()
    gain.disconnect()
  }
  const now = audio.currentTime
  gain.gain.cancelScheduledValues(now)
  gain.gain.setValueAtTime(gain.gain.value, now)
  gain.gain.linearRampToValueAtTime(0, now + 0.008)
  source.stop(now + 0.009)
}

function stop() {
  request++
  pending = false
  releaseSource()
  refresh()
}

function tick() {
  if (!playback || !audio) return
  paintHead(Math.max(0, audio.currentTime - playback.start))
  animation = requestAnimationFrame(tick)
}

function startSource(fromBeginning: boolean) {
  if (!audio) return
  const pcm = samples()
  const buffer = audio.createBuffer(1, pcm.length, sampleRate)
  const channel = buffer.getChannelData(0)
  for (let i = 0; i < pcm.length; i++) channel[i] = pcm[i] / 32768

  // Map the old playhead to its beat in the new score; keep tail time in seconds.
  const now = audio.currentTime
  let offset = 0
  if (playback && !fromBeginning) {
    const oldPosition = Math.max(0, now - playback.start)
    const oldBeat = beatSeconds(playback.bpm)
    const oldMusicLength = beatCount * oldBeat
    offset =
      oldPosition < oldMusicLength
        ? (oldPosition / oldBeat) * beatSeconds(bpm)
        : beatCount * beatSeconds(bpm) + oldPosition - oldMusicLength
  }
  const replacing = !!playback
  releaseSource()
  if (offset >= buffer.duration) {
    refresh()
    return
  }
  const source = audio.createBufferSource()
  source.buffer = buffer
  const gain = audio.createGain()
  gain.gain.setValueAtTime(replacing ? 0 : 1, now)
  if (replacing) gain.gain.linearRampToValueAtTime(1, now + 0.008)
  source.connect(gain).connect(audio.destination)
  source.onended = () => {
    source.disconnect()
    gain.disconnect()
    if (playback?.source !== source) return
    playback = null
    cancelAnimationFrame(animation)
    refresh()
    status.textContent = '试听结束。'
  }
  playback = { source, gain, start: now - offset, bpm }
  source.start(now, offset)
  refresh()
  animation = requestAnimationFrame(tick)
}

async function toggle() {
  if (playback || pending) {
    stop()
    return
  }
  const ticket = ++request
  pending = true
  refresh()
  try {
    audio ??= new AudioContext()
    await audio.resume()
    if (ticket !== request) return
    pending = false
    startSource(true)
  } catch {
    if (ticket !== request) return
    stop()
    hint.textContent = '浏览器无法开启音频，可导出 WAV 播放。'
  }
}

function changed(rewind = false) {
  cachedPcm = null
  if (playback) startSource(rewind)
  else refresh()
}

choices.forEach((button) =>
  button.addEventListener('click', () => {
    currentPreset = button.dataset.preset as Preset
    changed(true)
  }),
)
tempo.addEventListener('input', () => {
  bpm = Number(tempo.value)
  changed()
})
empty.addEventListener('click', () => {
  patterns[currentPreset].fill(0)
  changed()
})
restore.addEventListener('click', () => {
  patterns[currentPreset] = [...presets[currentPreset]]
  changed(true)
})
play.addEventListener('click', toggle)
save.addEventListener('click', () => {
  const url = URL.createObjectURL(wav(samples()))
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = 'paper-chime-' + currentPreset + '-' + bpm + 'bpm.wav'
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000)
  status.textContent = '已导出 WAV。'
})
window.addEventListener('pagehide', stop)
refresh()

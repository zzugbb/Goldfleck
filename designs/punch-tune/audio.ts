export const sampleRate = 44_100
export const beatCount = 8
export const tailSeconds = 0.8
export const pitches = [
  { name: 'C5', frequency: 523.2511 },
  { name: 'D5', frequency: 587.3295 },
  { name: 'E5', frequency: 659.2551 },
  { name: 'G5', frequency: 783.9909 },
  { name: 'A5', frequency: 880 },
] as const

// Each mask describes one beat. Bit zero is C5 and bit four is A5.
export const presets = {
  pickup: [1, 4, 8, 0, 20, 8, 2, 5],
  clear: [5, 8, 16, 8, 12, 16, 8, 13],
  save: [8, 4, 0, 2, 4, 2, 1, 0],
} as const
export type Preset = keyof typeof presets
export type Pattern = readonly number[]

export function beatSeconds(bpm: number) {
  return 60 / bpm
}

export function frameCount(bpm: number) {
  return Math.ceil((beatCount * beatSeconds(bpm) + tailSeconds) * sampleRate)
}

function pluck(frequency: number, length: number) {
  const voice = new Float32Array(length)
  for (let i = 0; i < length; i++) {
    const time = i / sampleRate
    const phase = 2 * Math.PI * frequency * time
    const attack = 1 - Math.exp(-time / 0.0027)
    const release = Math.min(1, (length - 1 - i) / (sampleRate * 0.035))
    // The upper, inharmonic modes decay first, leaving the fundamental to ring.
    const fundamental = 0.52 * Math.exp(-time / 0.35) * Math.sin(phase)
    const upperModes =
      0.21 * Math.exp(-time / 0.12) * Math.sin(2.76 * phase) +
      0.07 * Math.exp(-time / 0.053) * Math.sin(5.44 * phase) +
      0.035 * Math.exp(-time / 0.022) * Math.sin(3.13 * phase)
    voice[i] = (fundamental + upperModes) * attack * release
  }
  return voice
}

// Both the speaker preview and the exported file read these exact PCM samples.
export function renderPcm(pattern: Pattern, bpm: number) {
  const step = beatSeconds(bpm)
  const mix = new Float32Array(frameCount(bpm))
  const voices = new Map<number, Float32Array>()
  for (let beat = 0; beat < beatCount; beat++) {
    const activePitches = pitches.filter(
      (_, index) => pattern[beat] & (1 << index),
    )
    if (!activePitches.length) continue
    const accent = beat % 4 === 0 ? 0.88 : 0.79
    const gain = accent / Math.sqrt(activePitches.length)
    const onset = Math.round(beat * step * sampleRate)

    for (const { frequency } of activePitches) {
      let voice = voices.get(frequency)
      if (!voice) {
        voice = pluck(frequency, Math.round((step + tailSeconds) * sampleRate))
        voices.set(frequency, voice)
      }
      const count = Math.min(voice.length, mix.length - onset)
      for (let i = 0; i < count; i++) mix[onset + i] += voice[i] * gain
    }
  }
  return Int16Array.from(mix, (value) =>
    Math.round(32_767 * 0.95 * Math.tanh(value * 1.25)),
  )
}

export function wav(pcm: Int16Array) {
  const headerBytes = 44
  const bytesPerSample = Int16Array.BYTES_PER_ELEMENT
  const file = new ArrayBuffer(headerBytes + pcm.byteLength)
  const view = new DataView(file)
  function writeTag(offset: number, tag: string) {
    for (let i = 0; i < tag.length; i++)
      view.setUint8(offset + i, tag.charCodeAt(i))
  }

  writeTag(0, 'RIFF')
  view.setUint32(4, file.byteLength - 8, true)
  writeTag(8, 'WAVE')
  writeTag(12, 'fmt ')
  view.setUint32(16, 16, true) // PCM format chunk size
  view.setUint16(20, 1, true) // signed integer PCM
  view.setUint16(22, 1, true) // mono
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * bytesPerSample, true)
  view.setUint16(32, bytesPerSample, true)
  view.setUint16(34, 16, true)
  writeTag(36, 'data')
  view.setUint32(40, pcm.byteLength, true)
  for (let i = 0; i < pcm.length; i++) {
    view.setInt16(headerBytes + i * bytesPerSample, pcm[i], true)
  }
  return new Blob([file], { type: 'audio/wav' })
}

/** Three listening positions around the same shower. A stereo bed carries small,
 * individually panned impacts. The window also carries the low hum of the bus. */
const acoustics = [
  { damping: .38, bed: .30, drops: 13, resonance: 870, decay: .049, hum: 0 },
  { damping: .63, bed: .43, drops: 38, resonance: 1720, decay: .019, hum: 0 },
  { damping: .085, bed: .42, drops: 7, resonance: 370, decay: .032, hum: .038 },
]

function rainLoop(audio: AudioContext, index: number): AudioBuffer {
  const profile = acoustics[index]
  const rate = 24000
  const seconds = 19
  const length = rate * seconds
  const overlap = Math.round(rate * .4)
  const channels = [new Float32Array(length + overlap), new Float32Array(length + overlap)]
  let seed = 823 + index
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }

  for (const samples of channels) {
    let air = 0
    let rumble = 0
    let gust = 0
    let nextGust = .65
    for (let i = 0; i < samples.length; i++) {
      if (i % 3200 === 0) nextGust = .42 + random() * .58
      gust += (nextGust - gust) * .00023
      const noise = random() * 2 - 1
      air += profile.damping * (noise - air)
      rumble += .015 * (noise - rumble)
      samples[i] = gust * (air * profile.bed + rumble * .48)
      if (profile.hum) {
        samples[i] += profile.hum * (Math.sin(2 * Math.PI * i * 52 / rate)
          + .28 * Math.sin(2 * Math.PI * i * 105 / rate))
      }
    }
  }

  for (let drop = 0; drop < (seconds + 1) * profile.drops; drop++) {
    const start = Math.floor(random() * channels[0].length)
    const pitch = profile.resonance * (.54 + random() * .88)
    const decay = profile.decay * (.68 + random() * .8)
    const level = .035 + .14 * random() ** 3
    const pan = random() * Math.PI / 2
    const left = Math.cos(pan)
    const right = Math.sin(pan)
    let phase = 0
    for (let j = 0; j < decay * rate * 4 && j + start < channels[0].length; j++) {
      const t = j / rate
      const envelope = Math.exp(-t / decay)
      phase += 2 * Math.PI * pitch * (1 + .32 * envelope) / rate
      const strike = (.5 * Math.sin(phase) + .5 * (random() * 2 - 1)) * envelope
      const value = level * Math.min(1, j / 36) * strike
      channels[0][start + j] += left * value
      channels[1][start + j] += right * value
    }
  }

  const result = audio.createBuffer(2, length, rate)
  channels.forEach((channel, side) => {
    for (let i = 0; i < overlap; i++) {
      const blend = i / overlap
      channel[i] = channel[length + i] * (1 - blend) + channel[i] * blend
    }
    result.copyToChannel(channel.subarray(0, length), side)
  })
  return result
}

export class Receiver {
  private context?: AudioContext
  private analyser?: AnalyserNode
  private buffers = new Map<number, AudioBuffer>()
  private track?: { source: AudioBufferSourceNode; gain: GainNode }
  private sample = new Uint8Array(512)

  async ready() {
    this.context ??= new AudioContext()
    if (!this.analyser) {
      this.analyser = this.context.createAnalyser()
      this.analyser.fftSize = this.sample.length
      this.analyser.connect(this.context.destination)
    }
    await this.context.resume()
  }

  tune(index: number) {
    const audio = this.context
    if (!audio || !this.analyser) return
    let buffer = this.buffers.get(index)
    if (!buffer) {
      buffer = rainLoop(audio, index)
      this.buffers.set(index, buffer)
    }
    this.silence()
    const source = audio.createBufferSource()
    source.buffer = buffer
    source.loop = true
    const gain = audio.createGain()
    gain.gain.setValueAtTime(0, audio.currentTime)
    gain.gain.linearRampToValueAtTime(.8, audio.currentTime + .4)
    source.connect(gain).connect(this.analyser)
    source.onended = () => { source.disconnect(); gain.disconnect() }
    source.start()
    this.track = { source, gain }
  }

  silence() {
    if (!this.track || !this.context) return
    const { gain, source } = this.track
    const now = this.context.currentTime
    gain.gain.cancelScheduledValues(now)
    gain.gain.setTargetAtTime(0, now, .045)
    source.stop(now + .32)
    this.track = undefined
  }

  read() {
    this.analyser?.getByteTimeDomainData(this.sample)
    return this.sample
  }
}

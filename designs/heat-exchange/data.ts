export type PointId = 'TT-21' | 'TT-22' | 'FT-21' | 'TT-31' | 'TT-32' | 'FT-31'

export type Reading =
  | { quality: 'valid'; value: number; observedAt: string }
  | { quality: 'stale'; value: null; observedAt: string }
  | { quality: 'missing'; value: null; observedAt: null }

export interface Sample {
  time: string
  readings: Record<PointId, Reading>
}

type Side = [supplyTemperature: number | Reading, returnTemperature: number | Reading, flow: number | Reading]

function snapshot(time: string, cabinet: Side, facility: Side): Sample {
  function read(input: number | Reading): Reading {
    return typeof input === 'number' ? { quality: 'valid', value: input, observedAt: time } : input
  }
  return {
    time,
    readings: {
      'TT-21': read(cabinet[0]), 'TT-22': read(cabinet[1]), 'FT-21': read(cabinet[2]),
      'TT-31': read(facility[0]), 'TT-32': read(facility[1]), 'FT-31': read(facility[2]),
    },
  }
}

const missing: Reading = { quality: 'missing', value: null, observedAt: null }

// 每行依次为柜侧、设施侧的合成读数。温度用 °C，体积流量用 L/min。
export const samples: readonly Sample[] = [
  snapshot('09:40', [26.2, 32.2, 60.0], [21.0, 25.8, 75.0]),
  snapshot('09:41', [26.3, 32.3, 60.1], [21.1, 25.9, 75.1]),
  snapshot('09:42', [27.0, 33.0, 60.2], [21.6, 26.4, 75.0]),
  snapshot('09:43', [28.1, 34.0, 60.1], [22.4, 27.1, 75.2]),
  snapshot('09:44', [29.4, 35.4, 60.0], [23.2, 28.0, missing]),
  snapshot('09:45', [29.6, 35.6, 60.2], [23.3, { quality: 'stale', value: null, observedAt: '09:44' }, 75.1]),
  snapshot('09:46', [29.1, { quality: 'valid', value: 35.6, observedAt: '09:45' }, 60.0], [22.9, 27.7, 75.0]),
  snapshot('09:47', [28.4, 34.4, 60.1], [missing, 27.2, 75.1]),
  snapshot('09:48', [27.4, 33.3, 60.0], [21.8, 26.5, 75.2]),
  snapshot('09:49', [26.5, 32.5, 60.1], [21.1, 25.9, 75.0]),
]

export const defaultSampleIndex = 4

const pairedTemperature: Partial<Record<PointId, PointId>> = {
  'TT-21': 'TT-22', 'TT-22': 'TT-21',
  'TT-31': 'TT-32', 'TT-32': 'TT-31',
}

export function temperatureDifference(sample: Sample, inlet: PointId, outlet: PointId):
  { value: number; reason: null } | { value: null; reason: string } {
  if (pairedTemperature[inlet] !== outlet) return { value: null, reason: '请选择同侧供回温度' }
  const first = sample.readings[inlet], second = sample.readings[outlet]
  if (first.quality === 'missing' || second.quality === 'missing') return { value: null, reason: '温度缺采' }
  if (first.quality === 'stale' || second.quality === 'stale') return { value: null, reason: '温度读数过期' }
  if (first.observedAt !== second.observedAt) return { value: null, reason: '采样时刻不同' }
  return { value: Number((second.value - first.value).toFixed(1)), reason: null }
}

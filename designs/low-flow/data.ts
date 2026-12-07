export type Reading =
  | { readonly status: 'valid'; readonly value: string }
  | { readonly status: 'stale' | 'missing'; readonly value: '' }

export interface Sample {
  time: string
  flow: number | null
  pump: Reading
  supply: Reading
  return: Reading
}

// 合成快照与演示下限使用 L/min。null 表示当分钟没有流量样本。
export const lowFlowLimit = 80
export const defaultSampleIndex = 4

const running: Reading = { status: 'valid', value: '运行' }
const open: Reading = { status: 'valid', value: '开启' }
const stale: Reading = { status: 'stale', value: '' }
const missing: Reading = { status: 'missing', value: '' }

export const samples: readonly Sample[] = [
  { time: '14:20', flow: 108, pump: running, supply: open, return: open },
  { time: '14:21', flow: 107, pump: running, supply: open, return: open },
  { time: '14:22', flow: 94, pump: running, supply: open, return: open },
  { time: '14:23', flow: 76, pump: running, supply: open, return: stale },
  { time: '14:24', flow: 64, pump: running, supply: open, return: stale },
  { time: '14:25', flow: null, pump: running, supply: open, return: stale },
  { time: '14:26', flow: null, pump: missing, supply: open, return: missing },
  { time: '14:27', flow: 73, pump: missing, supply: open, return: open },
  { time: '14:28', flow: 91, pump: running, supply: open, return: open },
  { time: '14:29', flow: 103, pump: running, supply: open, return: open },
]

import type { DesignMeta } from '../types'

export default {
  title: '帧谱',
  category: 'browse',
  scene: '离线回放',
  caption: '点选录制事件，跳到波形上的对应帧',
  kind: 'component',
  styleFamilies: ['diagram'],
  interactionPatterns: ['source-locate'],
  styles: ['工业仪表', '信号可视化'],
  keywords: ['录像', '录屏', '时间轴', '逐帧', 'KVM', 'replay'],
} satisfies DesignMeta

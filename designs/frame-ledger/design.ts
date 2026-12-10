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
  keywords: ['录像', '录屏', '时间轴', '逐帧', 'KVM', 'replay', '录制事件'],
  related: [
    { id: 'low-flow', reason: '对照时间轴事件如何与对应时点的设备状态联动' },
    { id: 'margin-notes', reason: '对照从摘要线索跳回出处的两种方式' },
  ],
} satisfies DesignMeta

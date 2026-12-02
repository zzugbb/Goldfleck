import type { DesignMeta } from '../types'

export default {
  title: '交班条',
  category: 'manage',
  scene: '值班交接',
  caption: '从事件簿勾选事项，生成下一班的交接条',
  kind: 'component',
  styleFamilies: ['print'],
  interactionPatterns: ['live-preview'],
  styles: ['连续打印纸', '复写印章'],
  keywords: ['工作交接', '值班', '工单', '摘要', 'Markdown', 'handoff'],
} satisfies DesignMeta

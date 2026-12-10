import type { DesignMeta } from '../types'

export default {
  title: '页边有据',
  englishTitle: 'Marginalia',
  category: 'browse',
  scene: '引文溯源',
  caption: '从一条结论翻到支持它的那行原文',
  kind: 'page',
  styleFamilies: ['print', 'typography'],
  interactionPatterns: ['source-locate'],
  styles: ['线装书', '群青印刷'],
  keywords: ['引用', '出处', '脚注', '证据', '阅读器', 'citation'],
  related: [
    { id: 'frame-ledger', reason: '对照如何从结论或事件定位到原始片段' },
  ],
} satisfies DesignMeta

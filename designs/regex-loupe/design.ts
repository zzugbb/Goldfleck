import type { DesignMeta } from '../types'

export default {
  title: '拾则',
  englishTitle: 'Regex Loupe',
  category: 'inspect',
  scene: '正则试写',
  caption: '在原文命中位置与捕获记录间定位',
  kind: 'component',
  styleFamilies: ['object', 'print'],
  interactionPatterns: ['source-locate'],
  styles: ['光学校阅台', '朱砂标线'],
  keywords: ['正则表达式', '捕获组', '匹配', '高亮', 'regex', 'regexp'],
  related: [
    { id: 'digest-press', reason: '对照文本命中和文件摘要怎样标示差异' },
  ],
} satisfies DesignMeta

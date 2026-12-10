import type { DesignMeta } from '../types'

export default {
  title: '印证',
  category: 'inspect',
  scene: '文件校验',
  caption: '分组核对文件摘要，定位第一处差异',
  kind: 'page',
  styleFamilies: ['object', 'image'],
  styles: ['工业摄影', '金属钢印'],
  keywords: ['哈希', '摘要', '散列', '指纹', 'hash', 'SHA-256'],
  interactionPatterns: ['compare', 'part-locate'],
  related: [
    { id: 'regex-loupe', reason: '从分组对读切换到在原文中高亮命中位置' },
  ],
} satisfies DesignMeta

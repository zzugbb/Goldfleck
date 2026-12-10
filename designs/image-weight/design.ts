import type { DesignMeta } from '../types'

export default {
  title: '轻片',
  category: 'create',
  scene: '图片压缩',
  caption: '拖动分界线，比较压缩前后的细节',
  kind: 'page',
  styleFamilies: ['image'],
  interactionPatterns: ['compare'],
  styles: ['运动色彩'],
  keywords: ['图片优化', '体积', 'JPEG', 'WebP', '滑块', '对比'],
  related: [
    { id: 'frame-room', reason: '从压缩对照切换到同素材的多画幅预览' },
    { id: 'motion-press', reason: '对照如何用一个操作参数同时驱动两组比较结果' },
  ],
} satisfies DesignMeta

import type { DesignMeta } from '../types'

export default {
  title: '留景',
  englishTitle: 'Frame Room',
  category: 'create',
  scene: '封面裁切',
  caption: '拖动照片焦点，同时看三种画幅',
  kind: 'page',
  styleFamilies: ['image'],
  interactionPatterns: ['live-preview'],
  styles: ['摄影暗房', '接触印样'],
  keywords: ['裁剪', '构图', '头像', '多尺寸', 'crop', 'JPEG'],
  related: [
    { id: 'image-weight', reason: '对照图片处理时多画幅预览与局部前后对比' },
    { id: 'chroma-still', reason: '用同一类照片素材从裁切延伸到配色' },
  ],
} satisfies DesignMeta

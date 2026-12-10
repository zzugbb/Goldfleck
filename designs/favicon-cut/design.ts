import type { DesignMeta } from '../types'

export default {
  title: '微标',
  englishTitle: 'Favicon Cut',
  category: 'create',
  scene: '图标制作',
  caption: '改动一枚图标，在浏览器标签里验看',
  kind: 'component',
  styleFamilies: ['graphic'],
  interactionPatterns: ['live-preview'],
  styles: ['像素活字', '彩色桌面出版'],
  keywords: ['网站图标', '像素', '品牌', 'favicon', 'ICO', 'SVG'],
  related: [
    { id: 'frame-room', reason: '对照同一素材如何适应不同尺寸与画幅' },
    { id: 'chroma-still', reason: '从照片直接提取可用于图标的色票' },
  ],
} satisfies DesignMeta

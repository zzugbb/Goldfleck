import type { DesignMeta } from '../types'

export default {
  title: '取色标本',
  englishTitle: 'Chroma Still',
  category: 'create',
  scene: '界面配色',
  caption: '在照片上移动取色针，调出一组色票',
  kind: 'page',
  styleFamilies: ['image', 'print'],
  styles: ['静物摄影', '色谱排印'],
  keywords: ['取色器', '调色板', '图片', 'palette', 'HEX', 'CSS'],
  interactionPatterns: ['live-preview'],
  related: [
    { id: 'favicon-cut', reason: '用选出的配色制作图标，查看缩到标签页后的辨识度' },
    { id: 'shadow-cast', reason: '对照一组视觉参数怎样在纸样上即时呈现' },
  ],
} satisfies DesignMeta

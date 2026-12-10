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
    { id: 'frame-room', reason: '从照片取色延伸到控制多种画幅的裁切' },
    { id: 'shadow-cast', reason: '对照一组视觉参数怎样在纸样上即时呈现' },
  ],
} satisfies DesignMeta

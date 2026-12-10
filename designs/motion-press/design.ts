import type { DesignMeta } from '../types'

export default {
  title: '落点',
  englishTitle: 'Split Time',
  category: 'inspect',
  scene: '动效对照',
  caption: '拖动时间，比较两条跑道走过的距离',
  kind: 'component',
  styleFamilies: ['print', 'image'],
  styles: ['运动海报', '荧光丝印'],
  keywords: ['动画', '缓动', '贝塞尔', 'easing', 'cubic-bezier', 'CSS'],
  interactionPatterns: ['compare', 'live-preview'],
  related: [
    { id: 'image-weight', reason: '对照如何让用户拖动控件观察两组结果' },
    { id: 'shadow-cast', reason: '从调动效曲线切换到调多层阴影' },
  ],
} satisfies DesignMeta

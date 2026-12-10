import type { DesignMeta } from '../types'

export default {
  title: '时格',
  englishTitle: 'Cron Calendar',
  category: 'manage',
  scene: '定时任务预览',
  caption: '在月历上核对定时任务的触发日期',
  kind: 'page',
  styleFamilies: ['print', 'typography'],
  interactionPatterns: ['live-preview'],
  styles: ['瑞士平面设计', '撕页月历'],
  keywords: ['定时器', '调度', '日历', 'cron', 'scheduler'],
  related: [
    { id: 'epoch-desk', reason: '对照同一时间配置在多个时区的表示' },
    { id: 'shift-slip', reason: '从按时间排布的任务切换到按班次整理记录' },
  ],
} satisfies DesignMeta

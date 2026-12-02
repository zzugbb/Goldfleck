export const categories = {
  visual: { label: '视觉与图形', description: '图像处理、配色与界面动效' },
  reading: { label: '阅读与叙事', description: '引文溯源与对白排演' },
  play: { label: '声音与游戏', description: '环境声、音乐编排与空间解谜' },
  operations: { label: '设备与运维', description: '机房巡检、事件回放与值班交接' },
  development: { label: '开发与调试', description: '定时任务、日志与数据校验' },
} as const

export type Category = keyof typeof categories

/** 每件作品在 design.ts 中登记的展示资料。 */
export type DesignMeta = {
  title: string
  category: Category
  scene: string
  caption?: string
  kind: 'page' | 'component'
  styles?: readonly string[]
  keywords?: readonly string[]
}

export const categories = {
  browse: { label: '浏览与发现', description: '查找内容、定位线索与阅读原文' },
  create: { label: '编辑与创作', description: '编写内容、处理素材与制作界面' },
  inspect: { label: '分析与核对', description: '比较结果、检查数据与定位问题' },
  manage: { label: '管理与协作', description: '安排任务、分配资源与交接工作' },
  experience: { label: '沉浸式体验', description: '聆听声音、游玩与探索场景' },
  account: { label: '账号与设置', description: '登录注册、个人资料与偏好设置' },
  trade: { label: '交易与服务', description: '选购商品、预约服务与结算订单' },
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

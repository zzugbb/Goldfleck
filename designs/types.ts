export const kindLabels = { page: '页面', component: '组件' } as const

export const categories = {
  browse: { label: '浏览与发现', description: '查找内容、定位线索与阅读原文' },
  showcase: { label: '展示与介绍', description: '了解项目、认识产品与查看功能演示' },
  create: { label: '编辑与创作', description: '编写内容、处理素材与制作界面' },
  inspect: { label: '分析与核对', description: '比较结果、检查数据与定位问题' },
  manage: { label: '管理与协作', description: '安排任务、分配资源与交接工作' },
  experience: { label: '沉浸式体验', description: '聆听声音、游玩与探索场景' },
  account: { label: '账号与设置', description: '登录注册、个人资料与偏好设置' },
  trade: { label: '交易与服务', description: '选购商品、预约服务与结算订单' },
} as const

export type Category = keyof typeof categories

export const topics = {
  'topology-digital-twins': {
    label: '拓扑与数字孪生',
    description: '机柜布局、设备连接与空间状态的可视化',
    keywords: ['机柜', '机柜拓扑', '拓扑', '三维', '3D', '数字孪生', '三维数字孪生', '3D数字孪生', '三维机房', '3D机房', 'topology', 'digital twin'],
  },
} as const

export type Topic = keyof typeof topics

export const styleFamilies = {
  print: { label: '印刷与纸感', description: '书页、纸带、海报与油墨印痕' },
  object: { label: '机械与器物', description: '翻牌、机械装置与实体控制面板' },
  image: { label: '摄影与电影', description: '静物、暗房与电影取景' },
  diagram: { label: '图纸与仪表', description: '工程剖面、刻度与信号波形' },
  stage: { label: '舞台与造景', description: '剧场光影、布景与分层景片' },
  typography: { label: '字体与编排', description: '字号对比、分栏节奏与文字网格' },
  graphic: { label: '几何与拼贴', description: '像素网格、几何形与撞色色块' },
} as const

export type StyleFamily = keyof typeof styleFamilies

export const interactionPatterns = {
  compare: '前后对照',
  'live-preview': '联动预览',
  'source-locate': '来源定位',
} as const

export type InteractionPattern = keyof typeof interactionPatterns

/** 每件作品在 design.ts 中登记的展示资料。 */
export type DesignMeta = {
  title: string
  category: Category
  topics?: readonly Topic[]
  scene: string
  caption?: string
  kind: keyof typeof kindLabels
  styleFamilies?: readonly StyleFamily[]
  interactionPatterns?: readonly InteractionPattern[]
  styles?: readonly string[]
  keywords?: readonly string[]
}

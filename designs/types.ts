export const kindLabels = { page: '页面', component: '组件' } as const
export const modelAssetLabel = '可下载 GLB'

export const categories = {
  browse: { label: '浏览与发现', description: '查找内容、定位线索与阅读原文' },
  showcase: { label: '展示与介绍', description: '了解项目、认识产品与查看功能演示' },
  create: { label: '编辑与创作', description: '编写内容、处理素材与制作界面' },
  inspect: { label: '分析与核对', description: '比较结果、检查数据与定位问题' },
  manage: { label: '管理与协作', description: '安排任务、分配资源与交接工作' },
  'topology-digital-twins': {
    label: '拓扑与数字孪生',
    description: '找机柜、机房系统与园区设施的空间参考',
    keywords: ['拓扑', '数字孪生', '三维数字孪生', '3D数字孪生', 'topology', 'digital twin'],
  },
  experience: { label: '沉浸式体验', description: '聆听声音、游玩与探索场景' },
  account: { label: '账号与设置', description: '登录注册、个人资料与偏好设置' },
  trade: { label: '交易与服务', description: '选购商品、预约服务与结算订单' },
} as const

export type Category = keyof typeof categories

export const topologyScenes = {
  'racks-network': '机柜与布线',
  'room-cooling': '机房与液冷',
  hvac: '暖通与散热',
  power: '供配电',
  campus: '园区与室外设备',
  maintenance: '检修与周转',
  handling: '进场与搬运',
} as const

export type TopologyScene = keyof typeof topologyScenes

export const styleFamilies = {
  print: { label: '印刷与纸感', description: '书页、纸带、海报与油墨印痕' },
  object: { label: '机械与器物', description: '翻牌、纸带机械与实体操作面板' },
  industrial: { label: '工业写实', description: '设备比例、材质和零件装配' },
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
  'part-locate': '局部定位',
  'route-trace': '路径追踪',
  'section-view': '剖面查看',
  clearance: '净空核对',
} as const

export type InteractionPattern = keyof typeof interactionPatterns

export type ModelForm = 'unit' | 'part' | 'scene'

/** 每件作品在 design.ts 中登记的展示资料。 */
export type DesignMeta = {
  title: string
  englishTitle?: string
  scene: string
  caption?: string
  kind: keyof typeof kindLabels
  styleFamilies?: readonly StyleFamily[]
  interactionPatterns?: readonly InteractionPattern[]
  styles?: readonly string[]
  keywords?: readonly string[]
  modelAsset?: {
    form: ModelForm | Readonly<Record<string, ModelForm>>
    anchor: `#${string}`
    contents: string
  }
  related?: readonly { id: string; reason: string }[]
} & (
  | { category: 'topology-digital-twins'; topologyScene: TopologyScene }
  | { category: Exclude<Category, 'topology-digital-twins'>; topologyScene?: never }
)

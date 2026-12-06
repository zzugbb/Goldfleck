import type { DesignMeta } from '../types'

export default {
  title: '接线簿',
  category: 'topology-digital-twins',
  scene: '三维机柜接线核对',
  caption: '点选网线核对两端，转到背面追踪供电路径',
  kind: 'page',
  styleFamilies: ['object', 'diagram'],
  interactionPatterns: ['live-preview', 'source-locate'],
  styles: ['工业设备', '接线台账'],
  keywords: ['GB300', 'NVL72', '液冷机柜', '布线', '跳线', '端口', '连接线', '计算网络', '带外管理', 'BMC', 'ConnectX', 'BlueField', '供电', '电源线', '电源层架', '直流母排', 'cabling'],
} satisfies DesignMeta

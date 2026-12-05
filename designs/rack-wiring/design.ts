import type { DesignMeta } from '../types'

export default {
  title: '接线簿',
  category: 'topology-digital-twins',
  scene: '三维机柜接线核对',
  caption: '选中机柜上的线缆，在端口台账中对读两端',
  kind: 'page',
  styleFamilies: ['object', 'diagram'],
  interactionPatterns: ['live-preview', 'source-locate'],
  styles: ['工业设备', '接线台账'],
  keywords: ['GB300', 'NVL72', '液冷机柜', '布线', '跳线', '端口', '连接线', '计算网络', '带外管理', 'BMC', 'ConnectX', 'BlueField', 'cabling'],
} satisfies DesignMeta

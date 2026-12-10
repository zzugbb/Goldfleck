import type { DesignMeta } from '../types'

export default {
  title: '接线簿',
  englishTitle: 'Cable Register',
  category: 'topology-digital-twins',
  topologyScene: 'racks-network',
  scene: '机柜接线核对',
  caption: '点选网线定位两端，再转到机柜背面追查供电路径',
  kind: 'page',
  styleFamilies: ['industrial', 'diagram'],
  interactionPatterns: ['route-trace', 'part-locate', 'live-preview'],
  styles: ['端口近景', '线束走向', '接线台账'],
  keywords: ['GB300', 'NVL72', '液冷机柜', '布线', '跳线', '端口', '连接线', '计算网络', '带外管理', 'BMC', 'ConnectX', 'BlueField', '供电', '电源线', '电源层架', '直流母排', 'cabling', '机柜拓扑', '理线', '网络接线'],
  related: [
    { id: 'liquid-rack', reason: '先认清裸柜层位和接口，再回来看线束' },
    { id: 'uplink', reason: '沿柜顶桥架继续查机柜外的连接' },
  ],
} satisfies DesignMeta

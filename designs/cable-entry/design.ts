import type { DesignMeta } from '../types'

export default {
  title: '入线',
  englishTitle: 'Cable Entry',
  category: 'topology-digital-twins',
  topologyScene: 'campus',
  scene: '园区备用电源地下接入核对',
  caption: '沿一条电缆从柴发出线口找到电缆井与外墙接线盒，剖开看两端怎么接',
  kind: 'page',
  styleFamilies: ['industrial', 'diagram'],
  styles: ['三维剖视', '引线标注', '纸色工作台'],
  interactionPatterns: ['part-locate', 'section-view', 'route-trace'],
  keywords: ['园区', '柴油发电机', '柴发', '地下电缆', '穿线井', '拉线井', '手孔井', '电气套管', '端子', '接线盒', '入楼', 'GLB'],
  modelAsset: {
    form: 'scene',
    anchor: '#download',
    contents: '柴发出线端、电缆井与入楼接口',
  },
  related: [
    { id: 'standby-power', reason: '回到柴发整机，核对电气端检修门和设备朝向' },
    { id: 'utility-cut', reason: '对照道路施工中的通信井、雨水井和入楼管口' },
  ],
} satisfies DesignMeta

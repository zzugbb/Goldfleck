import type { DesignMeta } from '../types'

export default {
  title: '导向',
  englishTitle: 'Wayfinding',
  category: 'topology-digital-twins',
  topologyScene: 'campus',
  scene: '园区人行与设备入口导视',
  caption: '沿停车区岔口找到两处入口，近看牌面和背部固定，独立下载四件导视。',
  kind: 'page',
  styleFamilies: ['industrial', 'stage'],
  styles: ['铝制导视', '园区沙盘', '中文标牌'],
  interactionPatterns: ['part-locate', 'route-trace'],
  keywords: ['园区', '导向', '室外导视', '指路牌', '楼栋编号', '门牌', '路牌', '人行入口', '设备入口', 'wayfinding', 'GLB', 'Blender'],
  modelAsset: {
    form: {
      'wayfinding.glb': 'scene',
      'building-id.glb': 'part',
      'direction-post.glb': 'part',
      'pedestrian-plaque.glb': 'part',
      'equipment-plaque.glb': 'part',
    },
    anchor: '#assets',
    contents: '楼栋号牌、立柱指向牌、两款门牌及园区沙盘',
  },
  related: [
    { id: 'roadside', reason: '把实体门牌放回停车区与人行步道的衔接处' },
    { id: 'site-access', reason: '沿设备入口的方向继续布置园区车行和卸货路线' },
  ],
} satisfies DesignMeta

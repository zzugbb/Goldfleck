import type { DesignMeta } from '../types'

export default {
  title: '路侧',
  englishTitle: 'Roadside',
  category: 'topology-digital-twins',
  topologyScene: 'campus',
  scene: '园区道路与室外陈设组合',
  caption: '从停车区走到楼栋入口，近看路缘、绿化和灯杆，单件或整段下载。',
  kind: 'page',
  styleFamilies: ['industrial', 'stage'],
  styles: ['园区沙盘', '铺装与绿化', '金属固定件'],
  interactionPatterns: ['part-locate'],
  modelAsset: {
    form: {
      'roadside.glb': 'scene',
      'sidewalk.glb': 'part',
      'curb-straight.glb': 'part',
      'curb-corner.glb': 'part',
      'tree.glb': 'part',
      'tree-lite.glb': 'part',
      'shrub.glb': 'part',
      'lamp.glb': 'part',
      'bollard.glb': 'part',
    },
    anchor: '#assets',
    contents: '园区沙盘、步道、直线与转角路缘、精细与轻量乔木、灌木、路灯和护柱',
  },
  keywords: ['园区', '沙盘', '园区资产', '室外摆件', '停车区', '人行道', '路缘石', '转角', '乔木', '灌木', '路灯', '护柱', '停车位', 'GLB', 'Blender'],
  related: [
    { id: 'campus-section', reason: '把室外构件放到可分层查看的办公楼周边' },
    { id: 'site-access', reason: '从步行入口布置延伸到园区车行道和装卸区' },
  ],
} satisfies DesignMeta

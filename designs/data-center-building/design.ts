import type { DesignMeta } from '../types'

export default {
  title: '机房楼',
  englishTitle: 'Data Center Building',
  category: 'topology-digital-twins',
  topologyScene: 'campus',
  scene: '数据中心楼栋在园区总览中落位',
  caption: '转看完整机房楼，定位人行和设备入口，下载可分楼层的整栋模型。',
  kind: 'page',
  styleFamilies: ['industrial', 'stage'],
  styles: ['建筑模型', '金属围护', '园区沙盘'],
  interactionPatterns: ['part-locate', 'section-view'],
  keywords: ['楼栋', '园区模型', '数据中心', '机房建筑', '机房主楼', '建筑外壳', '楼层', '屋面', '设备门', '人行入口', 'GLB', 'Blender'],
  modelAsset: {
    form: 'scene',
    anchor: '#model-download',
    contents: '含独立楼层、屋面与双入口基准的整栋机房楼',
  },
  related: [
    { id: 'wayfinding', reason: '把楼号与入口门牌接到步道和设备路线' },
    { id: 'roadside', reason: '用步道、路缘、树木和灯杆布置机房楼周边' },
  ],
} satisfies DesignMeta

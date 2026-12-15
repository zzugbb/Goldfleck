import type { DesignMeta } from '../types'

export default {
  title: '层见',
  englishTitle: 'Campus Section',
  category: 'topology-digital-twins',
  topologyScene: 'campus',
  scene: '园区建筑楼层查看',
  caption: '逐层揭开楼栋，查看机房和楼层关系，下载可分层控制的模型',
  kind: 'component',
  styleFamilies: ['diagram'],
  interactionPatterns: ['section-view'],
  styles: ['建筑模型', '材质分层'],
  keywords: ['园区模型', '三维园区', '建筑建模', '楼层切换', '楼层剖切', '园区办公楼', 'Blender', 'glTF', 'GLB', '楼栋剖面'],
  modelAsset: {
    form: 'scene',
    anchor: '#model-download',
    contents: '可分层查看的园区办公楼',
  },
  related: [
    { id: 'asset-locator', reason: '看同一个柜号如何在不同楼栋间精确定位' },
    { id: 'utility-cut', reason: '从楼栋切换到道路以下的井室与入楼连接' },
  ],
} satisfies DesignMeta

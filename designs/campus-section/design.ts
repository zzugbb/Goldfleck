import type { DesignMeta } from '../types'

export default {
  title: '层见',
  category: 'topology-digital-twins',
  scene: '三维园区楼层查看',
  caption: '按层揭开楼栋，下载可单独控制每一层的园区模型',
  kind: 'component',
  styleFamilies: ['diagram', 'object'],
  interactionPatterns: ['live-preview'],
  styles: ['建筑模型', '材质分层'],
  keywords: ['园区模型', '三维园区', '建筑建模', '楼层切换', '楼层剖切', '园区办公楼', 'Blender', 'glTF', 'GLB'],
} satisfies DesignMeta

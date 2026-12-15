import type { DesignMeta } from '../types'

export default {
  title: '围板箱',
  englishTitle: 'Pallet Collar',
  category: 'topology-digital-twins',
  topologyScene: 'maintenance',
  scene: '在园区收货区布置周转箱',
  caption: '取下两层围板，转看四向进叉的底托，再放大箱角核对铰链和叠放定位片。',
  kind: 'page',
  styleFamilies: ['industrial', 'object'],
  styles: ['木作细部', '镀锌五金', '实物近景'],
  interactionPatterns: ['part-locate', 'compare'],
  keywords: ['周转箱', '木箱', '欧式托盘', '围板', '货叉', '货物', '收货区', '维护场坪', '装卸', '仓储', '园区摆件', 'GLB'],
  modelAsset: {
    form: 'unit',
    anchor: '#model-download',
    contents: '四向进叉底托与两层可单独取用的围板',
  },
  related: [
    { id: 'pallet-jack', reason: '把围板箱放上搬运车，比较货叉和托盘的位置' },
    { id: 'data-center-building', reason: '把箱体放入设备门外的收货区，核对占地和周转位置' },
  ],
} satisfies DesignMeta

import type { DesignMeta } from '../types'

export default {
  title: '干冷',
  englishTitle: 'Dry Cooler',
  category: 'topology-digital-twins',
  topologyScene: 'hvac',
  scene: '室外干式冷却器巡检',
  caption: '从接管端找到两台风机和设施水进出口，核对它们在机组上的位置',
  kind: 'page',
  styleFamilies: ['industrial'],
  interactionPatterns: ['part-locate'],
  styles: ['部件定位', '工业设备'],
  keywords: ['Dry Cooler', 'Liebert DSO225A', 'Vertiv', '干式冷却器', '干冷器', '室外排热', '双风机', '巡检工单', '设施水', '进出水口', 'CDU'],
  related: [
    { id: 'heat-rejection', reason: '追踪干冷器接口接入机房后对应的制冷支路' },
    { id: 'cooling-yard', reason: '回到散热场坪，核对机组移出基础时的通行空间' },
  ],
} satisfies DesignMeta

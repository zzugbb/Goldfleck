import { filterVentBase, pumpHeaderVentBase } from '../filter-access/data'

export const manual = 'https://www.vertiv.com/49bfb5/globalassets/shared/vertiv-coolchip-cdu2300_installation-commissioning-and-maintenance_gl-english_sl-80095_rev0625.pdf'

export type Point = readonly [number, number, number]
export type View = 'detail' | 'overview'

export const spots = {
  'filter-left': {
    number: '01', name: '左滤筒排气阀', side: '柜前', height: '滤筒层', mount: '左滤筒顶部',
    base: filterVentBase(-1), eye: [.81, .19, 1], page: 62,
    note: '换滤芯后，重新充入滤筒的液体会把筒内空气推向顶部的自动排气阀。',
  },
  'filter-right': {
    number: '02', name: '右滤筒排气阀', side: '柜前', height: '滤筒层', mount: '右滤筒顶部',
    base: filterVentBase(1), eye: [-.81, .19, 1], page: 62,
    note: '这只阀对应右侧滤筒。左右以面向柜前为准，两只阀分别服务各自的滤筒。',
  },
  'pump-header': {
    number: '03', name: '泵入口集管排气阀', side: '柜后', height: '底部管路层', mount: '泵入口集管上方',
    base: pumpHeaderVentBase, eye: [.48, .53, -1], page: 69,
    note: '从柜后看，排气阀竖装在低处的横向集管上方。充液调试时，残余空气可经自动排气点排出。',
  },
} as const satisfies Record<string, {
  number: string; name: string; side: string; height: string; mount: string; base: Point; eye: Point; page: number; note: string
}>

export type Spot = keyof typeof spots
export const firstSpot: Spot = 'filter-left'
export const spotIds = Object.keys(spots) as Spot[]
export const cabinetSide = (spot: Spot) => spots[spot].side === '柜前' ? 1 : -1

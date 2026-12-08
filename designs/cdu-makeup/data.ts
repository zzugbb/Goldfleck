export type Point = readonly [number, number, number]
export type Route = 'intake' | 'makeup'
export type Component = 'port' | 'p5' | 'tank' | 'level' | 'p4' | 'outlet'
export type Level = 'high' | 'low' | 'empty'
export type Reading = 'upper' | 'middle' | 'lower'
export type Selection = { part: Component; reading?: Reading }
export type State = { route:Route; level:Level; arrows:boolean; scope:'overview'|'bay'; selection:Selection|null }

export const source = 'https://www.vertiv.com/49c664/globalassets/shared/vertiv-coolchip-cdu2300_installation-commissioning-and-maintenance_gl-english_sl-80095_rev0625.pdf'
export const components = {
  port: { name: '自封式补液口', tag: 'P5 入口', note: '外部吸液枪经软管插接到 P5 的自封快接。快接只在这一条罐外补液路径上。', page: 50 },
  p5: { name: '储液罐补液泵', tag: 'P5', note: '入口接补液快接，出口经止回阀进储液罐。达到高液位时，储液罐补液泵停用。', page: 50 },
  tank: { name: '不锈钢储液罐', tag: '约 20 L', note: 'P5 向罐内补液，P4 从罐底取液。顶部设有呼吸口。', page: 51 },
  level: { name: '罐侧液位测点', tag: '3 个点位', note: '三个开关给出浸没或干露状态，可逐个定位。剖看显示相对液位。', page: 51 },
  p4: { name: '系统补液泵', tag: 'P4', note: '从储液罐底部取液，经止回阀补入二次侧。极低液位时，系统补液泵被禁止。', page: 50 },
  outlet: { name: '二次侧并入口', tag: 'TCS', note: 'P4 支路接入设备冷却侧。这里展示管路的汇入关系，现场接点以设备图纸为准。', page: 72 },
} as const

export const routes = {
  intake: { id:'P5', name:'向储液罐补液', start:'外部容器', end:'储液罐', points:['port','p5','tank','level'] },
  makeup: { id:'P4', name:'向二次侧补液', start:'储液罐底部', end:'二次侧回路', points:['tank','level','p4','outlet'] },
} as const satisfies Record<Route,{ id:string; name:string; start:string; end:string; points:readonly Component[] }>

export const readings = {
  upper: { name:'高位开关', height:.565 },
  middle: { name:'低位开关', height:.405 },
  lower: { name:'极低位开关', height:.28 },
} as const

export const levels = {
  high: { name:'高液位', surface:.59, headline:'储液罐已达高位', note:'P5 因高位停止。P4 仍受二次侧压力及两泵互锁约束。', p5:'高位停止', p4:'由系统压力决定', reading:'upper', inhibited:'intake' },
  low: { name:'低液位', surface:.343, headline:'储液罐液位偏低', note:'低位开关已干露，极低位开关仍浸没。点测点查看它在罐体上的位置。', p5:'储液罐需补液', p4:'未触发极低位禁止', reading:'middle', inhibited:null },
  empty: { name:'极低液位', surface:.248, headline:'系统补液泵 P4 被禁止', note:'极低位开关干露，储液罐内液位不足。P5 对应外部容器至储液罐的路径。', p5:'储液罐需补液', p4:'极低位禁止', reading:'lower', inhibited:'makeup' },
} as const satisfies Record<Level,{ name:string; surface:number; headline:string; note:string; p5:string; p4:string; reading:Reading; inhibited:Route|null }>

export const initialState:State={
  route:'intake',level:'low',arrows:true,scope:'bay',selection:{part:'level',reading:levels.low.reading},
}

export function isWet(level:Level, reading:Reading) {
  return levels[level].surface >= readings[reading].height
}

export function showFlowMarks({scope, route, level, arrows}:State) {
  return scope==='bay'&&arrows&&levels[level].inhibited!==route
}

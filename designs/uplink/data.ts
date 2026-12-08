export type Point = [number, number, number]
export const cabinetIds = ['R01','R02','N01','N02'] as const
export type Cabinet = typeof cabinetIds[number]
export type Compute = 'R01' | 'R02'
export type Section = 'T-01' | 'T-02'
export type LinkId = 'F01' | 'F02' | 'F03' | 'F04'
export type End = 'source' | 'target'
export type Endpoint = { cabinet: Cabinet; port: number }
export type Link = { id: LinkId; source: Endpoint; target: Endpoint; section: Section; lane: number }
export const computeIds: Compute[] = ['R01','R02']
export const cabinets = {
  R01:{ x:-3.09, name:'LEAF-01', u:37 }, R02:{ x:-1.03, name:'LEAF-02', u:37 },
  N01:{ x:1.03, name:'SPINE-01', u:37 }, N02:{ x:3.09, name:'SPINE-02', u:37 },
}
export const sectionIds: Section[] = ['T-01','T-02']
export const sections = {
  'T-01':{ label:'共用桥架段', y:3.10, z:-.48, from:-.67, to:.53 },
  'T-02':{ label:'备用桥架段', y:3.34, z:-1.46, from:-.56, to:.64 },
}
export const rackZ = .72
export const rackHeight = 2.111
export const railFace = 1.258
export const pitch = .04445
export const rackBase = .125
export const bridgeStart = -3.78
export const bridgeEnd = 3.78
export const trayWidth = .24
export const supportY = 3.78
export const fiberRadius = .0015
export const plugExit = .068
export const frontClearance = .172
export const bend = .105
export const links: Link[] = [
  {id:'F01', source:{cabinet:'R01',port:29}, target:{cabinet:'N01',port:1}, section:'T-01', lane:-1},
  {id:'F02', source:{cabinet:'R01',port:32}, target:{cabinet:'N02',port:1}, section:'T-01', lane:1},
  {id:'F03', source:{cabinet:'R02',port:29}, target:{cabinet:'N01',port:4}, section:'T-01', lane:0},
  {id:'F04', source:{cabinet:'R02',port:32}, target:{cabinet:'N02',port:4}, section:'T-02', lane:0},
]
export const unknownLink: LinkId = 'F04'
export const padPort = (port: number) => String(port).padStart(2,'0')
export function switchY(cabinet: Cabinet) { return rackBase+(cabinets[cabinet].u-.5)*pitch }

export function portPoint({cabinet,port}: Endpoint): Point {
  const top = port%2===1
  return [cabinets[cabinet].x-.174+Math.floor((port-1)/2)*.0218,switchY(cabinet)+(top?.0094:-.0094),railFace]
}

export function managerX({cabinet,port}: Endpoint) {
  const leaf = cabinet.startsWith('R')
  const offset = leaf ? (port===29?.278:.355) : (port===1?-.344:-.268)
  return cabinets[cabinet].x+offset
}

export function bridgeEntry(endpoint: Endpoint,link: Link) {
  const section = sections[link.section]
  return {
    x:managerX(endpoint),
    level:section.y-.0095+link.lane*.0004,
    crest:section.y+.145+link.lane*.014,
    lane:section.z+link.lane*.047,
    front:railFace+frontClearance+link.lane*.033,
  }
}

function leg(endpoint: Endpoint, link: Link): Point[] {
  const [x,y,z] = portPoint(endpoint)
  const entry = bridgeEntry(endpoint,link)
  // Cross above the continuous side rail, then turn down inside the tray.
  return [
    [x,y,z+plugExit],
    [x,y,entry.front],
    [entry.x,y,entry.front],
    [entry.x,entry.crest,entry.front],
    [entry.x,entry.crest,entry.lane],
    [entry.x,entry.level,entry.lane],
  ]
}

export function fiberPath(link: Link): Point[] {
  return [...leg(link.source,link),...leg(link.target,link).reverse()]
}

export type LinkState = 'survives' | 'affected' | 'unknown'
export function linkState(link: Link, section: Section|null, missing: boolean): LinkState {
  if (missing && link.id===unknownLink) return 'unknown'
  return section===link.section ? 'affected' : 'survives'
}

export function cabinetImpact(cabinet: Compute, section: Section|null, missing: boolean) {
  const states = links.filter(link=>link.source.cabinet===cabinet).map(link=>linkState(link,section,missing))
  const retained = states.filter(state=>state==='survives').length
  const unknown = states.filter(state=>state==='unknown').length
  const affected = states.filter(state=>state==='affected').length
  return {
    retained, unknown, affected,
    state: retained ? 'survives' : unknown ? 'unknown' : 'affected',
    label: retained ? `保留 ${retained} 条` : unknown ? '走线待核实' : '两路均受影响',
    description: [affected ? `${affected} 条经过检修段` : '',unknown ? `${unknown} 条待核实` : ''].filter(Boolean).join(' · '),
  } as const
}

export const stateLabels = { survives:'可保留', affected:'经过检修段', unknown:'走线待核实' }
export const stateColors = { survives:'#80e1d0', affected:'#ff9d78', unknown:'#e7c98c' }

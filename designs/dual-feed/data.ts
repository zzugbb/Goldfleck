export type Point = readonly [number, number, number]
export type View = 'iso' | 'plan' | 'rear'

export const room = { width:10.6, depth:6.6, height:3.92 }
export const colors = { a:'#d49856', b:'#56bdb8', outage:'#ff796e' }

export const boards = {
  a:{ code:'配电 A', x:-4.06, z:-1.87, width:.94, depth:.75, height:2.16 },
  b:{ code:'配电 B', x:-2.73, z:-1.87, width:.94, depth:.75, height:2.16 },
} as const

export const racks = {
  r01:{ code:'R01', name:'计算柜', x:-.68,z:-.48,width:.81,depth:1.18,height:2.07, inputs:['a01','b01'] },
  r02:{ code:'R02', name:'网络柜', x:.79,z:-.48,width:.81,depth:1.18,height:2.07, inputs:['a01'] },
  r03:{ code:'R03', name:'计算柜', x:2.26,z:-.48,width:.81,depth:1.18,height:2.07, inputs:['a02','b01'] },
} as const

export const branches = {
  a01:{ code:'A-01', board:'a',kind:'busway', y:3.08,z:.77, inletX:-4.29,end:1.03 },
  a02:{ code:'A-02', board:'a',kind:'conduit', y:2.76,z:1.16,inletX:-3.83 },
  b01:{ code:'B-01', board:'b',kind:'busway', y:3.48,z:1.57,inletX:-2.73,end:2.78 },
} as const

export type RackId = keyof typeof racks
export type BranchId = keyof typeof branches
export type BoardId = keyof typeof boards
export type Focus = { kind:'rack'; id:RackId } | { kind:'branch'; id:BranchId }
export type Status = 'normal' | 'degraded' | 'offline'
export const rackIds=Object.keys(racks) as RackId[]
export const branchIds=Object.keys(branches) as BranchId[]
export const boardIds=Object.keys(boards) as BoardId[]

export function rackInputs(id:RackId):readonly BranchId[] {
  return racks[id].inputs
}

export function branchRacks(id:BranchId) {
  return rackIds.filter(rack=>rackInputs(rack).includes(id))
}

export function outcome(id:RackId, failed:BranchId|null) {
  const inputs=rackInputs(id)
  const live=inputs.filter(source=>source!==failed)
  const status:Status=live.length===0?'offline':live.length<inputs.length?'degraded':'normal'
  const path=live.length===1?branches[live[0]].board.toUpperCase():''
  const title=status==='offline'?'失电':status==='degraded'?`仅 ${path} 路供电`:live.length===2?'双路可用':`单 ${path} 路供电`
  return {status,title,live}
}

export function inlet(id:BranchId):Point {
  const branch=branches[id], board=boards[branch.board]
  return [branch.inletX,board.height+.062,board.z]
}

const hardware = {
  compute:{width:.444,depth:.960,height:.169,rear:.422,positions:[1.71,1.49,1.25,1.02,.79,.56]},
  network:{width:.438,depth:.635,height:.086,rear:.098,positions:[1.61,1.33,1.04,.77]},
} as const

export function rackHardware(id:RackId) {
  return id==='r02'?hardware.network:hardware.compute
}

export function rackPort(id:RackId, branch:BranchId):Point {
  const rack=racks[id], side=branches[branch].board==='a'?-1:1
  return [rack.x+side*.326,rack.height+.029,rack.z+.451]
}

export function mainRun(id:BranchId):Point[] {
  const branch=branches[id]
  const {inletX,y,z}=branch
  const start=inlet(id), elbow:Point=[inletX,y,z]
  if(branch.kind==='conduit'){
    const port=rackPort('r03',id)
    return [start,[inletX,y,start[2]],elbow,[port[0],y,z],[port[0],y,port[2]],port]
  }
  return [start,[inletX,y,start[2]],elbow,[branch.end,y,z]]
}

export function tapRun(id:BranchId,rack:RackId):Point[] {
  const branch=branches[id], socket=rackPort(rack,id)
  const [x,y,z]=socket
  if(branch.kind==='conduit')return []
  return [[x,branch.y,branch.z],[x,branch.y-.235,branch.z],[x,branch.y-.235,z],[x,y,z]]
}

export type Trace = { branch:BranchId; rack?:RackId; points:Point[] }

export function displayRuns(focus:Focus|null):Trace[] {
  return branchIds.flatMap(branch=>{
    if(focus?.kind==='branch'&&focus.id!==branch)return []
    const targets=branchRacks(branch).filter(rack=>focus?.kind!=='rack'||focus.id===rack)
    if(!targets.length)return []
    const shared=mainRun(branch)
    if(focus?.kind==='rack'&&branches[branch].kind==='busway'){
      const tapX=rackPort(focus.id,branch)[0]
      shared[shared.length-1]=[tapX,branches[branch].y,branches[branch].z]
    }
    return [
      {branch,points:shared},
      ...targets.flatMap(rack=>{
        const points=tapRun(branch,rack)
        return points.length?[{branch,rack,points}]:[]
      }),
    ]
  })
}

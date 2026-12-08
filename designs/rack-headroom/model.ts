import {
  BoxGeometry, CylinderGeometry, Group, InstancedMesh, Mesh, MeshStandardMaterial, Object3D,
} from 'three'
import { makeTube } from '../hybrid-room/routes.ts'
import {
  cduHeight, cdus, cduZ, panelHeight, panels, panelZ, pitch, rackBase, rackDepth, rackHeight, rackIds, racks,
  rackSize, rackZ, routes, slotState, type Point,
} from './data.ts'

const material = (color: string, metalness = 0, roughness = .66) =>
  new MeshStandardMaterial({ color, metalness, roughness })
const frame = material('#34424b',.51)
const skin = material('#46545d',.40)
const dark = material('#192229',.22)
const tray = material('#657680',.39)
const blank = material('#364048',.26)
const port = material('#19232a',.16)
const rail = material('#8698a3',.67,.41)
const steel = material('#84999c',.77,.34)
const matt = material('#394d53',.23)
const violet = material('#6c7ca7',.46)
const amber = material('#b58e5b',.43)
const airMetal = material('#58686a',.5)
const seal = material('#32404a',.24)
const screen = new MeshStandardMaterial({ color:'#416968', emissive:'#3f8279', emissiveIntensity:.53, roughness:.5 })
const foot = material('#252d34',.32)
const floor = material('#526269',.06,.84)
const seam = material('#44545c',0,.91)
const concrete = material('#374950',.04,.89)
const marking = material('#bcae86',.05,.78)
const tubeSkin = material('#72868c',.67,.35)

const boxes = new Map<string, BoxGeometry>()
function box(parent: Group, size: Point, position: Point, surface: MeshStandardMaterial, name = '') {
  const key = size.join(',')
  let geometry = boxes.get(key)
  if (!geometry) {
    geometry = new BoxGeometry(...size)
    boxes.set(key, geometry)
  }
  const item = new Mesh(geometry, surface)
  item.name = name
  item.position.set(...position)
  parent.add(item)
  return item
}
function group(parent: Group, name: string, position: Point = [0,0,0]) {
  const node = new Group()
  node.name = name
  node.position.set(...position)
  parent.add(node)
  return node
}
function cylinder(parent: Group, radius: number, height: number, position: Point, surface: MeshStandardMaterial, sides = 18) {
  const item = new Mesh(new CylinderGeometry(radius,radius,height,sides),surface)
  item.position.set(...position)
  parent.add(item)
  return item
}
function repeated(parent: Group, size: Point, positions: Point[], surface: MeshStandardMaterial) {
  const mesh = new InstancedMesh(new BoxGeometry(...size), surface, positions.length)
  const dummy = new Object3D()
  positions.forEach((point,index) => {
    dummy.position.set(...point)
    dummy.updateMatrix()
    mesh.setMatrixAt(index,dummy.matrix)
  })
  parent.add(mesh)
}

function cabinet(parent: Group, id: typeof rackIds[number]) {
  const rack = group(parent,'Rack_'+id,[racks[id].x,0,rackZ])
  box(rack,[.73,2.03,1.12],[0,1.071,0],dark,'Chassis')
  for (const x of [-.38,.38]) {
    box(rack,[.037,2.045,1.105],[x,1.067,0],skin,'Side_panel')
    box(rack,[.046,1.96,.048],[x,1.078,rackDepth],frame,'Front_post')
    box(rack,[.035,1.91,.026],[x*.855,1.075,rackDepth+.004],rail,'Mounting_rail')
    for (const z of [-.47,.47]) {
      cylinder(rack,.047,.047,[x*.857,.026,z],foot)
      box(rack,[.015,.044,.043],[x*1.055,1.08,z*.78],frame)
    }
  }
  box(rack,[.80,.066,1.147],[0,rackHeight-.036,.006],skin,'Roof')
  box(rack,[.78,.064,1.166],[0,.09,.003],frame,'Plinth')
  box(rack,[.72,.055,.052],[0,2.04,rackDepth],frame,'Upper_crossmember')
  const railHoles: Point[] = [], vents: Point[] = [], slots: Point[] = [], handles: Point[] = [], lamps: Point[] = []
  for (let u = 1; u <= rackSize; u++) {
    const y = rackBase + (u-.5)*pitch
    railHoles.push([-.323,y,.591],[.323,y,.591])
    const state = slotState(id,u)
    if (state === 'free') {
      box(rack,[.59,.006,.042],[0,y-pitch*.39,.548],blank,`Guide_U${u}`)
      continue
    }
    box(rack,[.601,pitch*.88,.034],[0,y,.566],state === 'reserved' ? blank : tray,`${state}_U${u}`)
    if (state === 'reserved') continue
    for (let i=0; i<15; i++) vents.push([-.243+i*.019,y,.584])
    for (const x of [.095,.146,.197]) slots.push([x,y,.584])
    handles.push([-.277,y,.588],[.266,y,.588])
    if (u%3===1) lamps.push([.233,y,.587])
  }
  repeated(rack,[.008,.008,.007],railHoles,dark)
  repeated(rack,[.011,.014,.003],vents,port)
  repeated(rack,[.037,.016,.004],slots,port)
  repeated(rack,[.024,.016,.014],handles,frame)
  repeated(rack,[.007,.006,.005],lamps,screen)
  for (const [i,x] of [-.28,.28].entries()) {
    const z = .45 + i*.25 - rackZ
    cylinder(rack,.043,.041,[x,rackHeight+.009,z],i ? amber : violet,12)
  }
  for (const x of [-.08,.08]) {
    cylinder(rack,.051,.040,[x,rackHeight+.01,-.48],steel,12)
    cylinder(rack,.043,.038,[x,rackHeight+.037,-.48],seal)
    cylinder(rack,.049,.018,[x,rackHeight+.053,-.48],steel)
  }
  for (const [x,z] of [[-.27,-.28],[.27,-.28],[-.27,.32],[.27,.32]])
    cylinder(rack,.014,.008,[x,rackHeight+.002,z],rail,8)
}

function cdu(parent: Group,id: keyof typeof cdus) {
  const unit = group(parent,id,[cdus[id].x,0,cduZ])
  box(unit,[.76,1.74,.90],[0,.936,0],skin,'Enclosure')
  box(unit,[.778,.037,.917],[0,cduHeight-.02,0],tray,'Top_service_panel')
  box(unit,[.68,1.55,.023],[0,.968,.452],frame,'Access_door')
  box(unit,[.708,.07,.932],[0,.057,0],foot,'Base')
  box(unit,[.36,.155,.025],[-.09,1.53,.469],dark,'Operator_panel')
  box(unit,[.166,.072,.008],[-.122,1.537,.484],screen)
  for (let i=0;i<3;i++) box(unit,[.017,.008,.005],[.102,1.562-i*.024,.485],rail)
  box(unit,[.03,.17,.027],[.253,1.24,.48],steel,'Latch')
  box(unit,[.55,.238,.012],[0,.413,.472],dark,'Service_grille')
  repeated(unit,[.49,.007,.017],Array.from({length:14},(_,i)=>[0,.313+i*.015,.480]),airMetal)
  for (const x of [-.13,.13]) {
    cylinder(unit,.071,.054,[x,cduHeight+.012,-.22],steel,12)
    cylinder(unit,.066,.022,[x,cduHeight+.048,-.22],seal)
    cylinder(unit,.063,.031,[x,cduHeight+.07,-.22],steel,12)
  }
  // The two facility-water stubs terminate at the rear equipment boundary.
  for (const x of [-.19,.19]) {
    const stub = cylinder(unit,.066,.071,[x,.37,-.467],steel,12)
    stub.rotation.x = Math.PI/2
    const dustCover = cylinder(unit,.053,.017,[x,.37,-.51],dark)
    dustCover.rotation.x = Math.PI/2
  }
}

function panel(parent: Group, side: keyof typeof panels) {
  const unit = group(parent,'Panel_'+side,[panels[side],0,panelZ])
  const accent = side === 'A' ? violet : amber
  box(unit,[.72,1.97,.73],[0,1.033,0],skin,'Enclosure')
  box(unit,[.72,.075,.74],[0,.044,0],foot,'Plinth')
  box(unit,[.647,1.821,.02],[0,1.055,.367],frame,'Access_door')
  box(unit,[.636,.043,.028],[0,1.913,.373],accent,'Circuit_identification')
  box(unit,[.25,.122,.029],[-.094,1.62,.384],dark,'Meter_panel')
  box(unit,[.108,.043,.013],[-.109,1.63,.403],screen)
  box(unit,[.026,.127,.031],[.245,1.16,.389],rail,'Latch')
  for (const y of [.57,1.5]) box(unit,[.026,.073,.028],[-.332,y,.37],seal)
  repeated(unit,[.032,.009,.014],Array.from({length:10},(_,i)=>[-.214+i*.047,.456,.38]),dark)
  cylinder(unit,.067,.044,[0,panelHeight+.004,.12],accent,12)
}

export function buildRoom() {
  const root = new Group()
  root.name = 'Rack_Headroom_Sample'
  const slab = group(root,'Floor')
  box(slab,[10.42,.24,5.08],[0,-.137,-.28],concrete,'Slab')
  box(slab,[10.34,.025,5],[0,-.015,-.28],floor,'Raised_floor')
  for (let x=-4.8;x<5;x+=.60) box(slab,[.012,.002,4.98],[x,-.001,-.28],seam)
  for (let z=-2.65;z<2.20;z+=.60) box(slab,[10.32,.002,.012],[0,-.001,z],seam)
  for (const x of [-.38,.38]) {
    box(slab,[.021,.004,1.16],[x,-.0005,1.61],marking)
  }
  const supports = group(root,'Overhead_supports')
  for (const x of [-4.77,4.77]) {
    box(supports,[.105,3.48,.105],[x,1.74,-.60],matt)
    box(supports,[.22,.011,.22],[x,.009,-.60],rail)
  }
  box(supports,[9.64,.077,.08],[0,3.46,-.60],matt)
  for (const x of [-4.17,-2.08,0,2.08,4.17]) {
    box(supports,[.042,.073,1.44],[x,3.46,.095],skin)
    box(supports,[.021,.255,.027],[x,3.351,.70],matt)
  }
  for (const x of [-1.52,1.50,3.40]) box(supports,[.027,.56,.025],[x,3.17,-.60],matt)
  for (const id of rackIds) cabinet(root,id)
  for (const side of ['A','B'] as const) panel(root,side)
  for (const id of ['CDU-01','CDU-02'] as const) cdu(root,id)
  const utilities = group(root,'Utilities')
  for (const run of routes) {
    const {geometry} = makeTube(run.points,run.radius,.12)
    const conduit = new Mesh(geometry,run.mode === 'power' ? matt : tubeSkin)
    utilities.add(conduit)
  }
  // Retain clear separations between the visually parallel electrical and liquid runs.
  const supportsCooling = group(root,'Pipe_hangers')
  for (const [x,y,z] of [[-1.52,2.51,-1.18],[1.50,2.51,-1.18],[3.40,2.91,-.62]]) {
    box(supportsCooling,[.023,3.45-y,.024],[x,(3.45+y)/2,z],matt)
  }
  return root
}

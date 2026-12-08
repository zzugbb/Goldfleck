import {
  BoxGeometry, CylinderGeometry, ExtrudeGeometry, Group, InstancedMesh, Mesh, MeshStandardMaterial, Object3D,
  Path, Shape, TorusGeometry, type BufferGeometry,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { makeTube } from '../hybrid-room/routes.ts'
import {
  beamY, busY, cduHeight, cdus, cduZ, circuit, faceWidth, faceZ, liquidLine, panelHeight, panels, panelZ,
  pitch, rackBase, rackDepth, rackHeight, rackIds, racks, rackSize, rackPipeZ, rackZ, railCenter,
  sides, slotState, water, type CduId, type Point, type Side, type Water,
} from './data.ts'

const material = (color: string, metalness = 0, roughness = .66) =>
  new MeshStandardMaterial({ color, metalness, roughness })
const frame = material('#34424b',.51)
const skin = material('#46545d',.40)
const dark = material('#192229',.22)
const tray = material('#657680',.39)
const blank = material('#364048',.26)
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
const tubeSkin = material('#8a9a9c',.78,.3)
const jacket = material('#343d42',.12,.61)
const supply = material('#30796f',.29,.4)
const returning = material('#976454',.31,.42)
const labelStock = material('#c0ccca',.1)
const waterFinish = { supply, return:returning }

const boxes = new Map<string, BoxGeometry>()
function box(parent: Group, size: Point, position: Point, surface: MeshStandardMaterial, name = '') {
  const key = size.join(',')
  let geometry = boxes.get(key)
  if (!geometry) {
    geometry = Math.min(...size) >= .027 ? new RoundedBoxGeometry(...size,1,.0032) : new BoxGeometry(...size)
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
function repeated(parent: Group, size: Point | BufferGeometry, positions: Point[], surface: MeshStandardMaterial) {
  const mesh = new InstancedMesh(Array.isArray(size) ? new BoxGeometry(...size) : size, surface, positions.length)
  const dummy = new Object3D()
  positions.forEach((point,index) => {
    dummy.position.set(...point)
    dummy.updateMatrix()
    mesh.setMatrixAt(index,dummy.matrix)
  })
  parent.add(mesh)
}

function tube(parent: Group, path: Point[], radius: number, surface: MeshStandardMaterial, elbow = .12) {
  const item = new Mesh(makeTube(path,radius,elbow).geometry,surface)
  parent.add(item)
  return item
}

function fitting(parent: Group, x: number, y: number, z: number, band: MeshStandardMaterial, size = 1) {
  cylinder(parent,.061*size,.019,[x,y+.007,z],frame,12)
  cylinder(parent,.054*size,.029,[x,y+.028,z],steel,12)
  cylinder(parent,.045*size,.029,[x,y+.051,z],band)
  cylinder(parent,.049*size,.016,[x,y+.071,z],steel,12)
  cylinder(parent,.041*size,.025,[x,y+.087,z],seal)
}

function mountingRail() {
  const half = .014, bore = .0046
  const bottom = rackBase - .016, top = rackBase + rackSize * pitch + .022
  const face = new Shape().moveTo(-half,bottom).lineTo(half,bottom).lineTo(half,top).lineTo(-half,top).closePath()
  for(let u=1;u<=rackSize;u++){
    const y=rackBase+(u-.5)*pitch
    for(const offset of [-.015875,0,.015875]){
      const hole = y + offset
      face.holes.push(new Path().moveTo(-bore,hole-bore).lineTo(-bore,hole+bore)
        .lineTo(bore,hole+bore).lineTo(bore,hole-bore).closePath())
    }
  }
  return new ExtrudeGeometry(face,{depth:.002,bevelEnabled:false,curveSegments:1})
}

const mountingFace = mountingRail()

function cabinet(parent: Group, id: typeof rackIds[number]) {
  const rackX = racks[id].x
  const rack = group(parent,'Rack_'+id,[rackX,0,rackZ])
  box(rack,[.73,2.015,.033],[0,1.07,-.536],dark,'Rear_service_panel')
  for (const x of [-.38,.38]) {
    box(rack,[.037,2.045,1.105],[x,1.067,0],skin,'Side_panel')
    box(rack,[.046,1.96,.048],[x,1.078,rackDepth],frame,'Front_post')
    const sign=Math.sign(x)
    for(const [z,name] of [[faceZ-.004,'Front'],[-.331,'Rear']] as const){
      const angle=new Mesh(mountingFace,rail)
      angle.name=name+'_19in_punched_rail'
      angle.position.set(sign*railCenter,0,z)
      rack.add(angle)
      box(rack,[.002,rackSize*pitch+.038,.026],
        [sign*(railCenter+.013),rackBase+rackSize*pitch/2+.003,z+(name==='Front'?-.012:.014)],
        rail,name+'_rail_return_fold')
    }
    box(rack,[.098,1.91,.031],[x*.803,1.075,faceZ-.016],blank,'Cable_manager_cover')
    box(rack,[.009,1.97,1.025],[x*1.052,1.081,0],frame,'Flanged_side_cover')
    for (const z of [-.47,.47]) {
      cylinder(rack,.046,.051,[x*.857,.027,z],foot)
      cylinder(rack,.022,.018,[x*.857,.048,z],rail,12)
      for (const y of [.31,1.06,1.85]) {
        const bolt = cylinder(rack,.009,.008,[x*1.056,y,z*.9],steel,8)
        bolt.rotation.z = Math.PI/2
      }
    }
  }
  box(rack,[.80,.066,1.147],[0,rackHeight-.036,.006],skin,'Roof')
  box(rack,[.78,.064,1.166],[0,.09,.003],frame,'Plinth')
  box(rack,[.72,.055,.052],[0,2.04,rackDepth],frame,'Upper_crossmember')
  const ventRibs: Point[] = [], ventBars: Point[] = []
  const handles: Point[] = [], lamps: Point[] = [], screws:Point[] = []
  for (let u = 1; u <= rackSize; u++) {
    const y = rackBase+(u-.5)*pitch
    const state = slotState(id,u)
    if (state === 'free') {
      for (const x of [-.215,.215]) {
        box(rack,[.023,.003,.86],[x,y-pitch*.40,.098],rail,`Guide_U${u}`)
        box(rack,[.002,.013,.86],[x+Math.sign(x)*.011,y-pitch*.40+.005,.098],rail)
      }
      continue
    }
    const screwZ = faceZ + (state === 'reserved' ? .012 : .014)
    screws.push([-railCenter,y,screwZ],[railCenter,y,screwZ])
    if (state === 'reserved') {
      box(rack,[faceWidth,pitch*.87,.016],[0,y,faceZ+.003],blank,`Blank_U${u}`)
      continue
    }
    box(rack,[.428,pitch*.81,.73],[0,y,.16],dark,`Chassis_U${u}`)
    box(rack,[faceWidth,.007,.017],[0,y+.016,faceZ+.003],tray)
    box(rack,[faceWidth,.007,.017],[0,y-.016,faceZ+.003],tray)
    box(rack,[.033,.031,.023],[-.221,y,faceZ+.004],tray)
    box(rack,[.072,.032,.021],[.202,y,faceZ+.003],tray)
    for (let i=0; i<27; i++) ventRibs.push([-.199+i*.0138,y,faceZ+.005])
    ventBars.push([-.019,y,faceZ+.007])
    handles.push([-.213,y,faceZ+.017],[.216,y,faceZ+.017])
    lamps.push([.183,y+.006,faceZ+.015])
  }
  repeated(rack,new CylinderGeometry(.0046,.0046,.004,12).rotateX(Math.PI/2),screws,steel)
  repeated(rack,[.0034,.026,.014],ventRibs,tray)
  repeated(rack,[.365,.0032,.008],ventBars,tray)
  repeated(rack,[.013,.022,.013],handles,frame)
  repeated(rack,[.004,.004,.004],lamps,screen)

  for (const side of sides) {
    const line = circuit(side), x = line.tapX(id)-rackX, z = line.z-rackZ
    const band = side === 'A' ? violet : amber
    const entry = group(rack,`Roof_${side}_gland`)
    cylinder(entry,.039,.012,[x,rackHeight+.001,z],steel,12)
    cylinder(entry,.034,.036,[x,rackHeight+.022,z],band,8)
    cylinder(entry,.026,.017,[x,rackHeight+.047,z],jacket)
    const pdu = group(rack,`Rear_${side}_PDU`)
    box(pdu,[.055,1.65,.047],[x,1.08,-.40],frame,'Vertical_PDU_body')
    box(pdu,[.035,.056,.006],[x,1.86,-.427],band,'Feed_identification')
    tube(pdu,[[x,rackHeight,z],[x,2.025,z],[x,2.025,-.40],[x,1.903,-.40]],.012,jacket,.052)
    cylinder(pdu,.021,.017,[x,1.915,-.40],steel,12)
  }
  for (const kind of water) {
    const line = liquidLine(racks[id].cdu,kind)
    const x = line.tapX(id)-rackX, z = rackPipeZ-rackZ
    fitting(group(rack,`Rack_${kind}_union`),x,rackHeight,z,waterFinish[kind],.88)
    const manifold = group(rack,`Rear_${kind}_manifold`)
    cylinder(manifold,.024,1.92,[x,1.17,z],tubeSkin)
    for (const y of [.38,1.02,1.70]) cylinder(manifold,.032,.022,[x,y,z],rail,12)
    cylinder(manifold,.030,.022,[x,.211,z],waterFinish[kind],12)
  }
  for (const x of [-.29,.29]) for (const z of [-.29,.35])
    cylinder(rack,.013,.008,[x,rackHeight+.002,z],rail,8)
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
  for (const kind of water) {
    const x = liquidLine(id,kind).x-cdus[id].x
    fitting(group(unit,'Secondary_'+kind),x,cduHeight,-.22,waterFinish[kind],1.2)
    box(unit,[.068,.003,.031],[x,cduHeight+.002,-.122],labelStock)
    box(unit,[.052,.003,.007],[x,cduHeight+.004,-.122],waterFinish[kind])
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
  for (const id of rackIds) cabinet(root,id)
  for (const side of sides) panel(root,side)
  for (const id of ['CDU-01','CDU-02'] as const) cdu(root,id)

  const supports = group(root,'Overhead_supports')
  for (const x of [-4.76,4.76]) {
    box(supports,[.1,beamY,.1],[x,beamY/2,-.36],matt)
    box(supports,[.21,.012,.21],[x,.008,-.36],rail)
  }
  box(supports,[9.61,.082,.092],[0,beamY,-.36],matt)
  const crossbars = [-3.66,-1.72,-.49,1.41,2.68,3.70]
  for (const x of crossbars) box(supports,[.048,.068,2.43],[x,beamY,-.11],skin)
  const power = group(root,'Overhead_power')
  const waterworks = group(root,'Secondary_coolant')
  for (const side of sides) electrical(power,side,crossbars)
  for (const id of ['CDU-01','CDU-02'] as const) for (const kind of water)
    plumbing(waterworks,id,kind,crossbars)
  return root
}

function electrical(root: Group,side: Side,crossbars: number[]) {
  const {x,z,end,tapX,feeder} = circuit(side)
  const run = group(root,`Busway_${side}`)
  const band = side === 'A' ? violet : amber
  box(run,[end-x,.113,.151],[(x+end)/2,busY,z],skin,'Busbar_trunking')
  box(run,[end-x,.025,.125],[(x+end)/2,busY-.060,z],frame,'Tap_off_channel')
  for (const [at,length] of [[end,.026],[-1.1,.067],[.89,.067]])
    box(run,[length,.132,.171],[at,busY,z],rail,'Joint_cover')
  box(run,[.225,.145,.19],[x,busY,z],frame,'End_feed_unit')
  box(run,[.073,.012,.111],[x-.031,busY+.076,z],band)
  tube(run,feeder,.037,jacket,.15).name = 'Panel_feed'
  cylinder(run,.050,.038,[x,busY+.087,z],steel,12)
  for (const bar of crossbars.filter(value => value>x+.18 && value<end-.08)) {
    for (const offset of [-.105,.105]) cylinder(run,.008,beamY-busY,[bar,(beamY+busY)/2,z+offset],steel,10)
    box(run,[.045,.021,.235],[bar,busY-.082,z],rail,'Strut_hanger')
  }
  for (const id of rackIds) {
    const at = tapX(id)
    const tap = group(run,`Tap_off_${id}_${side}`)
    box(tap,[.19,.159,.217],[at,busY-.10,z],frame,'Tap_off_box')
    box(tap,[.144,.108,.015],[at,busY-.107,z+.113],skin,'Breaker_access')
    box(tap,[.053,.020,.014],[at-.036,busY-.083,z+.124],band,'Circuit_marker')
    box(tap,[.027,.036,.017],[at+.031,busY-.108,z+.124],jacket,'Breaker_handle')
    cylinder(tap,.036,.036,[at,busY-.190,z],steel,10)
    cylinder(tap,.025,.034,[at,busY-.220,z],seal,12)
    tube(tap,[[at,busY-.196,z],[at,rackHeight,z]],.018,jacket).name = 'Rack_drop'
  }
}

function plumbing(root: Group,cduId: CduId,kind: Water,crossbars: number[]) {
  const {x,y,z,end,header,ids,tapX,hose} = liquidLine(cduId,kind)
  const line = group(root,`${cduId}_${kind}`)
  const band = waterFinish[kind]
  tube(line,header,.042,tubeSkin,.14).name = 'Rigid_distribution_header'
  for (const at of [end,-.82,.87,2.35].filter(at=>at>=end-.001 && at<x-.26)) {
    const union = cylinder(line,.052,.038,[at,y,z],steel,12)
    union.rotation.z = Math.PI/2
    if (at!==end) cylinder(line,.047,.013,[at+.035,y,z],band).rotation.z = Math.PI/2
  }
  for (const bar of crossbars.filter(at=>at>=end+.20 && at<x-.19)) {
    cylinder(line,.009,beamY-y-.046,[bar,(beamY+y+.046)/2,z],steel,12)
    const clamp = new Mesh(new TorusGeometry(.045,.008,6,18),rail)
    clamp.position.set(bar,y,z)
    clamp.rotation.y = Math.PI/2
    line.add(clamp)
  }
  for (const id of ids) {
    const tap = group(line,`Branch_${id}_${kind}`)
    const at = tapX(id)
    tube(tap,hose(id),.023,jacket,.11).name = 'Flexible_hose'
    const tee = cylinder(tap,.052,.092,[at,y,z],steel,14)
    tee.rotation.z = Math.PI/2
    for (const [depth,radius,length,finish] of [[.052,.036,.067,steel],[.102,.037,.039,band],[.151,.033,.035,steel]] as const) {
      const union = cylinder(tap,radius,length,[at,y,z+depth],finish,12)
      union.rotation.x = Math.PI/2
    }
    box(tap,[.027,.018,.093],[at+.031,y+.042,z+.096],band,'Isolation_valve_lever')
    cylinder(tap,.015,.028,[at+.023,y+.021,z+.085],steel,10)
  }
}

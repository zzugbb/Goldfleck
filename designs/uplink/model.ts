import { BoxGeometry, BufferGeometry, CylinderGeometry, Float32BufferAttribute, Group, InstancedMesh, Mesh, MeshStandardMaterial, Object3D } from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { makeTube } from '../hybrid-room/routes.ts'
import { fiberGeometry } from './optics.ts'
import {
  bend, bridgeEnd, bridgeEntry, bridgeStart, cabinetIds, cabinets, fiberRadius, links, padPort,
  pitch, portPoint, rackBase, rackHeight, rackZ, railFace, sectionIds, sections, supportY, switchY, trayWidth,
  type Cabinet, type Endpoint, type Point, type Section,
} from './data.ts'

const finish = (name:string,color:string,metalness=.18,roughness=.6) => new MeshStandardMaterial({name,color,metalness,roughness})
const m = {
  graphite:finish('Powder coated charcoal','#343e46',.22,.55),
  panel:finish('Stamped steel skins','#3a444d',.41,.52),
  steel:finish('Satin galvanized steel','#9aaab0',.67,.37),
  edge:finish('Brushed machined flange','#72848d',.69,.33),
  cavity:finish('Recess','#101820',.10,.7),
  blank:finish('Blanking panel','#303940',.25,.57),
  slab:finish('Raised floor edge','#435059',.1,.83),
  tile:[finish('Access tile 1','#555c5b',.12,.74),finish('Access tile 2','#596360',.12,.74),finish('Access tile 3','#5d6461',.12,.74)],
  lining:finish('Molded cable guide','#252f34',.11,.68),
  saddle:finish('Fiber spillover saddle','#9e7650',.19,.46),
  switch:finish('Switch folded face','#55626a',.65,.43),
  cage:finish('Nickel silver port cage','#919697',.88,.35),
  cageRecess:finish('Shadowed nickel silver inside the cage','#353e42',.52,.56),
  spring:finish('Nickel plated spring fingers','#afb0aa',.86,.29),
  transceiver:finish('Die-cast transceiver shell','#afb5b5',.83,.32),
  plug:finish('MPO body','#397871',.23,.5),
  aqua:finish('Aqua multimode jacket','#318e88',.12,.52),
  ink:finish('Port legend stock','#d4dfd9',.07,.58),
  amber:finish('Panel status lens','#d09b58',.17,.43),
  green:finish('Link status lens','#86b99b',.16,.48),
}
const boxShapes = new Map<string,BoxGeometry>()
function group(parent: Group,name: string,at: Point = [0,0,0]) {
  const item = new Group()
  item.name = name
  item.position.set(...at)
  parent.add(item)
  return item
}
function box(parent: Group,size: Point,at: Point,surface: MeshStandardMaterial,name = '',bevel = 0) {
  const key = size.join(',')+'/'+bevel
  let shape = boxShapes.get(key)
  if (!shape) {
    shape = bevel ? new RoundedBoxGeometry(...size,1,bevel) : new BoxGeometry(...size)
    boxShapes.set(key,shape)
  }
  const item = new Mesh(shape,surface)
  item.position.set(...at)
  item.name = name
  parent.add(item)
  return item
}
function repeat(parent: Group,size: Point,positions: Point[],surface: MeshStandardMaterial) {
  if (!positions.length) return
  const shape = new BoxGeometry(...size)
  const item = new InstancedMesh(shape,surface,positions.length)
  const matrix = new Object3D()
  for (const [index,position] of positions.entries()) {
    matrix.position.set(...position)
    matrix.updateMatrix()
    item.setMatrixAt(index,matrix.matrix)
  }
  parent.add(item)
}
function screw(parent: Group,radius: number,height: number,at: Point,horizontal = false,surface = m.edge) {
  const mesh = new Mesh(new CylinderGeometry(radius,radius,height,8),surface)
  mesh.position.set(...at)
  if (horizontal) mesh.rotation.x = Math.PI/2
  parent.add(mesh)
}
function pipe(parent: Group,points: Point[],radius: number,surface: MeshStandardMaterial,corner = .085) {
  const item = new Mesh(makeTube(points,radius,corner).geometry,surface)
  parent.add(item)
  return item
}

const digitMap = ['abcdef','bc','abged','abgcd','fgbc','afgcd','afgecd','abc','abcdefg','abfgcd']
function portNumbers(parent: Group,cabinet: Cabinet) {
  const horizontal: Point[] = [], vertical: Point[] = []
  for (let p=1;p<=32;p++) {
    const [x,y,z] = portPoint({cabinet,port:p})
    const labelY = y+(p%2===1?.0103:-.0103)
    for (const [i,digit] of [...padPort(p)].entries()) {
      const dx = x+(i-.5)*.00235
      for (const key of digitMap[Number(digit)]) {
        const hy = key==='a' ? .00159 : key==='d' ? -.00159 : 0
        const vx = key==='b' || key==='c' ? .00088 : -.00088
        const vy = key==='b' || key==='f' ? .00078 : -.00078
        if (key==='a'||key==='d'||key==='g') horizontal.push([dx,labelY+hy,z+.0046])
        else vertical.push([dx+vx,labelY+vy,z+.0046])
      }
    }
  }
  repeat(parent,[.00156,.00025,.00032],horizontal,m.ink)
  repeat(parent,[.00024,.00139,.00032],vertical,m.ink)
}

function switchFace(root: Group,id: Cabinet) {
  const x = cabinets[id].x, y = switchY(id)
  const unit = group(root,'Switch_'+cabinets[id].name)
  box(unit,[.427,.043,.332],[x,y,railFace-.2295],m.graphite,'Switch_chassis',.002)
  const housing = group(unit,'Port_side')
  for (const lineY of [-.020,.020])
    box(housing,[.448,.0048,.022],[x,y+lineY,railFace-.008],m.switch)
  box(housing,[.36,.0032,.022],[x-.009,y,railFace-.008],m.switch)
  for (const offset of [-.222,.221]) {
    box(housing,[.036,.042,.020],[x+offset,y,railFace-.008],m.switch,'Rack_ear',.0015)
    screw(housing,.0038,.004,[x+offset,y,railFace+.004],true,m.steel)
  }
  const led: Point[] = [], springs: Point[] = []
  for (let p=1;p<=32;p++) {
    const [px,py,pz] = portPoint({cabinet:id,port:p})
    const port = group(unit,`QSFP_${id}_${padPort(p)}`,[px,py,pz])
    box(port,[.019,.0095,.006],[0,0,-.0585],m.cavity,'Cage_connector_depth')
    for (const side of [-1,1]) {
      box(port,[.0193,.0006,.050],[0,side*.00495,-.0335],m.cageRecess,'Stamped_cage_wall')
      box(port,[.00055,.0105,.050],[side*.0098,0,-.0335],m.cageRecess,'Stamped_cage_wall')
      box(port,[.0193,.0006,.0075],[0,side*.00495,-.00475],m.cage,'Cage_lead_in')
      box(port,[.00055,.0105,.0075],[side*.0098,0,-.00475],m.cage,'Cage_lead_in')
      box(port,[.020,.00125,.0024],[0,side*.00525,.0004],m.cage,'Bezel_flange',.00025)
      box(port,[.0010,.0103,.0024],[side*.00998,0,.0004],m.cage,'Bezel_flange',.0002)
      for(const offset of [-.0072,-.0036,0,.0036,.0072])
        springs.push([px+offset,py+side*.00518,pz+.0011])
    }
    if (links.some(link=>[link.source,link.target].some(end=>end.cabinet===id&&end.port===p)))
      led.push([px+.01092,py,railFace+.0014])
  }
  repeat(unit,[.00225,.00055,.00185],springs,m.spring)
  portNumbers(unit,id)
  repeat(unit,[.00084,.0019,.0015],led,m.green)
  box(unit,[.016,.006,.002],[x+.199,y+.012,railFace+.002],m.ink,'Status_legend')
  box(unit,[.0025,.0025,.002],[x+.192,y-.008,railFace+.003],m.amber,'Status_indicator')
}

function installedConnector(root: Group,end: Endpoint,id: string,name: string) {
  const connector = group(root,`Connector_${id}_${name}`,portPoint(end))
  // SFF-8661 keeps the module body below the lip and inside the host cage.
  box(connector,[.01835,.0085,.069],[0,0,-.019],m.transceiver,'QSFP28_shell',.00045)
  box(connector,[.0191,.0096,.0039],[0,0,.0168],m.cage,'QSFP_retainer_lip',.00045)
  box(connector,[.0138,.0094,.007],[0,0,.020],m.cavity,'Optical_receptacle',.0008)
  box(connector,[.0126,.0090,.019],[0,0,.029],m.plug,'MPO12_push_pull_body',.001)
  box(connector,[.0078,.0017,.013],[0,.0051,.033],m.plug,'MPO_latch',.0006)
  box(connector,[.0141,.0094,.004],[0,0,.038],m.lining,'Boot_collar',.001)
  const boot = new Mesh(new CylinderGeometry(.00185,.0046,.025,12),m.aqua)
  boot.rotation.x = Math.PI/2
  boot.position.z = .0508
  connector.add(boot)
  for (const z of [.043,.049,.055,.061])
    screw(connector,.0049-(z-.043)*.148,.0021,[0,0,z],true,m.plug)
  box(connector,[.0018,.0022,.028],[-.0089,-.00365,.031],m.edge,'QSFP_extract_tab',.00055)
  screw(connector,fiberRadius,.016,[0,0,.064],true,m.aqua)
}

function cabinet(root: Group,id: Cabinet) {
  const x = cabinets[id].x
  const body = group(root,'Cabinet_'+id,[x,0,rackZ])
  box(body,[.736,.063,1.096],[0,.09,0],m.graphite,'Base',.004)
  box(body,[.763,.051,1.108],[0,rackHeight-.03,0],m.panel,'Roof',.005)
  box(body,[.707,1.984,.030],[0,1.06,-.525],m.blank,'Rear_door',.003)
  for (const side of [-1,1]) {
    const px = side*.369
    box(body,[.034,1.996,1.06],[px,1.092,0],m.panel,'Side_skin',.003)
    box(body,[.041,1.976,.050],[px,1.088,.527],m.graphite,'Frame',.003)
    box(body,[.028,1.902,.024],[side*.233,1.072,railFace-rackZ-.008],m.edge,'Mount_angle')
    box(body,[.062,1.95,.031],[side*.294,1.075,.485],m.cavity,'Vertical_cable_manager')
    box(body,[.012,1.760,.018],[side*.317,1.095,.506],m.panel,'Manager_edge')
    for (const z of [-.44,.44]) {
      screw(body,.032,.052,[side*.304,.027,z],false,m.graphite)
      screw(body,.018,.021,[side*.304,.056,z])
    }
    for (const y of [.32,.79,1.48,1.89]) {
      box(body,[.042,.03,.009],[px,y,.558],m.panel,'Retaining_clip')
      screw(body,.010,.005,[px,y,.568],true)
    }
  }
  const slots: Point[] = [], handles: Point[] = [], edges: Point[] = []
  const front = railFace-rackZ
  for (let u=2;u<=41;u++) {
    if (u===cabinets[id].u) continue
    const y = rackBase+(u-.5)*pitch
    const populated = id.startsWith('R') ? u < 35 && u%7!==0 : u===31 || u===25 || u===13 || u===8
    if (!populated) {
      box(body,[.478,.039,.020],[0,y,front-.011],m.blank,'Reserved_fascia',.002)
      continue
    }
    box(body,[.435,.037,.619],[0,y,.192],m.cavity,'Server_chassis',.002)
    box(body,[.474,.031,.023],[0,y,front-.014],m.panel,'Server_fascia',.002)
    edges.push([0,y+.0147,front+.0003])
    for (let i=0;i<16;i++) slots.push([-.158+i*.017,y,front+.0001])
    handles.push([-.207,y,front+.005],[.206,y,front+.005])
  }
  repeat(body,[.424,.0026,.0045],edges,m.edge)
  repeat(body,[.0085,.012,.0022],slots,m.cavity)
  repeat(body,[.024,.019,.012],handles,m.graphite)
  switchFace(root,id)
}

function ladder(parent: Group,id: Section) {
  const {y,z,from,to} = sections[id]
  const tray = group(parent,'Tray_'+id)
  const len = bridgeEnd-bridgeStart
  const halfway = (bridgeStart+bridgeEnd)/2
  for (const sign of [-1,1]) {
    const side = z+sign*trayWidth/2
    box(tray,[len,.092,.014],[halfway,y+.009,side],m.edge,'Folded_side_web',.002)
    for (const height of [-.033,.053])
      box(tray,[len,.008,.024],[halfway,y+height,side+sign*.006],m.steel,'Rail_flange',.001)
    for (const at of [-2.59,-1.11,from,to,1.31,2.63]) {
      box(tray,[.134,.077,.009],[at,y+.008,side+sign*.011],m.steel,'Splice_plate',.001)
      for (const dx of [-.048,.048]) for (const dy of [-.021,.023])
        screw(tray,.0050,.007,[at+dx,y+dy,side+sign*.018],true,m.graphite)
    }
  }
  const rungs: Point[] = [], footing: Point[] = []
  for (let x=bridgeStart+.08;x<bridgeEnd;x+=.238) {
    rungs.push([x,y-.030,z])
    footing.push([x,y-.015,z])
  }
  repeat(tray,[.033,.023,trayWidth],rungs,m.steel)
  repeat(tray,[.028,.008,trayWidth-.026],footing,m.lining)
  for (const x of [-3.52,-1.79,-.39,.86,2.32,3.53]) {
    box(tray,[.044,.041,.346],[x,y-.057,z],m.edge,'Suspension_trapeze',.001)
    for (const dz of [-.158,.158]) {
      screw(tray,.008,(supportY-(y-.053)),[x,(supportY+y-.053)/2,z+dz],false,m.steel)
      screw(tray,.014,.024,[x,y-.079,z+dz])
      screw(tray,.013,.015,[x,supportY-.032,z+dz])
    }
  }
}

// Sweep the molded support under the branch curve. Its upper face follows
// the same elbow as the optical cable and leaves the front of the guide open.
function spillover(parent: Group,centerline: Point[]) {
  const {curve,geometry} = makeTube(centerline,.002,bend)
  geometry.dispose()
  const vertices: number[] = [], faces: number[] = []
  const ring = [[-.022,.0023],[.022,.0023],[.022,.010],[-.022,.010]]
  const steps = 42
  for (let step=0;step<=steps;step++) {
    const t = step/steps
    const point = curve.getPointAt(t)
    const tangent = curve.getTangentAt(t)
    const ny = -tangent.z, nz = tangent.y
    for (const [x,offset] of ring)
      vertices.push(point.x+x,point.y-ny*offset,point.z-nz*offset)
    if (!step) continue
    for (let edge=0;edge<4;edge++) {
      const a = 4*(step-1)+edge, b = 4*(step-1)+(edge+1)%4
      faces.push(a,b,a+4,b,b+4,a+4)
    }
  }
  const end = steps*ring.length
  faces.push(0,2,1,0,3,2,end,end+1,end+2,end,end+2,end+3)
  const shape = new BufferGeometry()
  shape.setAttribute('position',new Float32BufferAttribute(vertices,3))
  shape.setIndex(faces)
  shape.computeVertexNormals()
  const surface = new Mesh(shape,m.saddle)
  surface.name = 'Radiused_spillover_bed'
  parent.add(surface)
}

export function buildRoom() {
  const root = new Group()
  root.name = 'Uplink_Maintenance_Sample'
  const floor = group(root,'Raised_floor')
  box(floor,[8.65,.144,4.34],[0,-.101,-.02],m.slab,'Floor_section',.018)
  for (let i=0;i<14;i++) for (let j=0;j<7;j++)
    box(floor,[.609,.026,.606],[-4.03+i*.62,-.016,-1.89+j*.62],m.tile[(i*7+j*2+i*j)%3])
  const mounts = group(root,'Tray_support_frame')
  for (const x of [-4.06,4.06]) {
    box(mounts,[.08,supportY,.083],[x,supportY/2,-1.04],m.edge,'Floor_mounted_column',.004)
    box(mounts,[.191,.012,.193],[x,.006,-1.04],m.edge,'Column_base',.002)
    for (const dx of [-.066,.066]) for (const dz of [-.064,.064])
      screw(mounts,.013,.009,[x+dx,.017,-1.04+dz])
  }
  box(mounts,[8.21,.084,.09],[0,supportY,-1.04],m.panel,'Main_strut',.003)
  for (const x of [-3.52,-1.79,-.39,.86,2.32,3.53])
    box(mounts,[.057,.069,1.53],[x,supportY-.01,-.963],m.edge,'Cross_strut',.004)
  for (const id of sectionIds) ladder(root,id)
  for (const id of cabinetIds) cabinet(root,id)
  const cables = group(root,'Optical_fibers')
  for (const link of links) {
    const fiber = group(cables,link.id)
    const body = new Mesh(fiberGeometry(link,fiberRadius),m.aqua)
    body.name = 'OM4_jacket_'+link.id
    fiber.add(body)
    installedConnector(fiber,link.source,link.id,'source')
    installedConnector(fiber,link.target,link.id,'target')
    const section = sections[link.section]
    for (const end of [link.source,link.target]) {
      const {x,front,lane,level,crest} = bridgeEntry(end,link)
      const [,y] = portPoint(end)
      for (const height of [y+.11,rackHeight-.022]) {
        const brace = group(root,`Retention_${link.id}_${end.cabinet}`)
        box(brace,[.050,.017,.119],[x,height,(front+1.273)/2],m.lining,'Finger_loop',.003)
        box(brace,[.020,.016,.009],[x,height,front+.011],m.edge,'Loop_lip')
      }
      const guide = group(root,`Dropout_${link.id}_${end.cabinet}`)
      const railZ = section.z+trayWidth/2
      const behind = front-.028
      const mountY = section.y+.061
      pipe(guide,[[x-.025,rackHeight-.12,behind],[x-.025,crest-.022,behind],
        [x-.025,crest-.022,railZ+.064]],.012,m.edge,.105).name = 'Radius_guide_arm'
      spillover(guide,[[x,crest,railZ+.19],[x,crest,lane],[x,level,lane]])
      box(guide,[.061,.024,.048],[x,mountY,railZ+.006],m.edge,'Dropout_flange_clamp',.003)
      box(guide,[.036,crest-mountY-.011,.019],[x,(crest+mountY-.011)/2,railZ+.008],m.edge,'Saddle_pedestal',.003)
      for (const dx of [-.022,.022])
        screw(guide,.006,.008,[x+dx,mountY+.015,railZ+.011],false,m.steel)
      box(guide,[.055,.034,behind-1.229],[x-.021,rackHeight-.031,(behind+1.229)/2],m.panel,'Cabinet_support_arm',.003)
      for (const h of [rackHeight+.23,crest-.21]) {
        box(guide,[.058,.012,.039],[x-.009,h,front-.012],m.lining,'Cable_retainer')
        box(guide,[.012,.012,.015],[x+.014,h,front+.009],m.edge,'Retaining_lip')
      }
    }
  }
  return root
}

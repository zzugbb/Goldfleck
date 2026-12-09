import {
  BoxGeometry, BufferGeometry, CylinderGeometry, ExtrudeGeometry, Float32BufferAttribute, Group, Mesh,
  MeshStandardMaterial, Path, Shape, Vector3, type Material,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { makeWaterTube } from '../hybrid-room/routes.ts'
import {
  equipment, equipmentIds, front, ladders, leftWall, physical, rightWall, roomBounds, routeIds, terminals,
  type Equipment, type Point, type Route,
} from './data.ts'

type Size = readonly [number, number, number]

const metal = {
  case: new MeshStandardMaterial({ name: 'Satin graphite powder coat', color: '#303637', roughness: .56, metalness: .36 }),
  door: new MeshStandardMaterial({ name: 'Graphite door skin', color: '#22292c', roughness: .51, metalness: .38 }),
  margin: new MeshStandardMaterial({ name: 'Folded black frame and exhaust edge', color: '#485459', roughness: .49, metalness: .45 }),
  board: new MeshStandardMaterial({ name: 'Warm-gray switchgear paint', color: '#8b9491', roughness: .57, metalness: .24 }),
  panel: new MeshStandardMaterial({ name: 'Textured gray steel door', color: '#74817d', roughness: .62, metalness: .30 }),
  zinc: new MeshStandardMaterial({ name: 'Brushed zinc and swaged connectors', color: '#889597', roughness: .35, metalness: .84 }),
  steel: new MeshStandardMaterial({ name: 'Galvanized cable ladder', color: '#636d6e', roughness: .63, metalness: .74 }),
  seal: new MeshStandardMaterial({ name: 'Rubber and black recess', color: '#101619', roughness: .89 }),
  filter: new MeshStandardMaterial({ name: 'Dark air filter behind grille', color: '#252b2c', roughness: 1 }),
  screen: new MeshStandardMaterial({ name: 'Instrument face glass', color: '#183937', roughness: .18, metalness: .23 }),
  text: new MeshStandardMaterial({ name: 'LCD traces', color: '#bce0d4', emissive: '#447e73', emissiveIntensity: .5, roughness: .45 }),
  id: new MeshStandardMaterial({ name: 'Satin asset plate', color: '#b8c3b9', roughness: .57, metalness: .17 }),
  accent: new MeshStandardMaterial({ name: 'Insulated caution marker', color: '#ba9d53', roughness: .77 }),
  slab: new MeshStandardMaterial({ name: 'Exposed raised-floor slab', color: '#505b5a', roughness: .88 }),
  cement: new MeshStandardMaterial({ name: 'Electrical room floor tiles', color: '#84908a', roughness: .88 }),
  joint: new MeshStandardMaterial({ name: 'Concrete control joints', color: '#566661', roughness: .91 }),
  wall: new MeshStandardMaterial({ name: 'Gray fire-rated wall section', color: '#75827c', roughness: .84 }),
}
const boxCache = new Map<string, BufferGeometry>()
const boltHead = new CylinderGeometry(.006, .006, .0045, 6)
const screwHead = new CylinderGeometry(.0039, .0039, .0025, 12)

function mesh(parent: Group, name: string, geometry: BufferGeometry, material: Material, point: Point) {
  const part = new Mesh(geometry, material)
  part.name = name
  part.position.set(...point)
  part.castShadow = true
  part.receiveShadow = true
  parent.add(part)
  return part
}

function box(parent: Group, name: string, point: Point, size: Size, material: Material, bevel = 0) {
  const key = size.map(v => v.toFixed(6)).join(',') + '/' + bevel
  let geometry = boxCache.get(key)
  if (!geometry) {
    geometry = bevel ? new RoundedBoxGeometry(...size, 2, bevel) : new BoxGeometry(...size)
    boxCache.set(key, geometry)
  }
  return mesh(parent, name, geometry, material, point)
}

function fastener(group: Group, point: Point, axis: 'x' | 'y' | 'z', small = false) {
  const part = mesh(group, small ? 'Recessed panel screw' : 'Hex-head anchor', small ? screwHead : boltHead, metal.zinc, point)
  if (axis === 'x') part.rotation.z = Math.PI / 2
  if (axis === 'z') part.rotation.x = Math.PI / 2
  if (small && axis === 'z') {
    const recess = box(group, 'Recess in screw head', [point[0], point[1], point[2] + .0013],
      [.0043, .00075, .00038], metal.seal)
    recess.rotation.z = Math.PI / 4
  }
}

function rect(outline: Shape | Path, x: number, y: number, w: number, h: number) {
  outline.moveTo(x - w / 2, y - h / 2).lineTo(x + w / 2, y - h / 2)
    .lineTo(x + w / 2, y + h / 2).lineTo(x - w / 2, y + h / 2).closePath()
}
function hole(outline: Shape, x: number, y: number, r: number) {
  const path = new Path()
  path.absarc(x, y, r, 0, Math.PI * 2, true)
  outline.holes.push(path)
}

function punchedDoor(width: number, height: number) {
  const cols = Math.round(width / .021)
  const rows = Math.round(height / .019)
  const dx = width / cols, dy = height / rows
  const positions: number[] = []
  const halfX = dx * .353, halfY = dy * .371
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const x = -width / 2 + (i + .5) * dx
    const y = -height / 2 + (j + .5) * dy
    for (let k = 0; k < 8; k++) {
      const a = k * Math.PI / 4, b = (k + 1) * Math.PI / 4
      const outer = (angle: number) => {
        const c = Math.cos(angle), s = Math.sin(angle)
        const scale = .5 / Math.max(Math.abs(c), Math.abs(s))
        return [x + c * dx * scale, y + s * dy * scale, 0]
      }
      const inner = (angle: number, z = 0) => [x + Math.cos(angle) * halfX, y + Math.sin(angle) * halfY, z]
      positions.push(...outer(a), ...outer(b), ...inner(b), ...outer(a), ...inner(b), ...inner(a))
      positions.push(...inner(a), ...inner(b), ...inner(b, -.003), ...inner(a), ...inner(b, -.003), ...inner(a, -.003))
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.computeVertexNormals()
  const indexed = mergeVertices(geometry,.000001)
  geometry.dispose()
  return indexed
}

function louveredRoof(parent: Group, h: number, z: number) {
  const count = 13, length = .36, depth = .34
  box(parent, 'Recessed exhaust grille backing', [0, h - .053, z], [length, .012, depth], metal.filter, .002)
  for (let i = 0; i < count; i++) {
    const blade = box(parent, 'Pressed top-exhaust louver', [0, h - .007, z - .15 + i * .025],
      [length, .005, .025], metal.margin, .001)
    blade.rotation.x = -.24
  }
}

const topPorts: Record<Equipment, readonly Point[]> = {
  lv: [terminals.lvSource, terminals.lvFeed, terminals.lvCdu, terminals.lvCooling],
  bypass: [terminals.sideIn, terminals.sideOut],
  ups: [],
  battery: [],
  output: [terminals.outputIn, terminals.outputIt1, terminals.outputIt2],
}
const bottomPorts: Partial<Record<Equipment, Point>> = { battery: terminals.batteryBottom, ups: terminals.upsBottom }

function terminator(parent: Group, name: string, position: Point, radius: number, bottom = false) {
  const [x,y,z] = position
  const direction = bottom ? -1 : 1
  const outline = new Shape()
  outline.absarc(0, 0, radius + .010, 0, 2 * Math.PI, false)
  hole(outline, 0, 0, radius + .0025)
  const collar = mesh(parent, name, new ExtrudeGeometry(outline, { depth: .014, bevelEnabled: false, curveSegments: 24 }),
    metal.zinc, position)
  collar.rotation.x = bottom ? Math.PI / 2 : -Math.PI / 2
  const seat = new Shape()
  seat.absarc(0,0,radius+.014,0,Math.PI*2,false)
  hole(seat,0,0,radius+.003)
  mesh(parent, 'Gland seating washer on landing plate', new ExtrudeGeometry(seat, {
    depth: .004, bevelEnabled: false, curveSegments: 24,
  }), metal.seal, position).rotation.x = collar.rotation.x
  const nutShape = new Shape()
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3, r = radius + .013
    if (i) nutShape.lineTo(Math.cos(a) * r, Math.sin(a) * r)
    else nutShape.moveTo(Math.cos(a) * r, Math.sin(a) * r)
  }
  nutShape.closePath()
  hole(nutShape, 0, 0, radius + .0025)
  const nut = mesh(parent, 'Hexagonal compression cap on cable gland', new ExtrudeGeometry(nutShape, {
    depth: .010, bevelEnabled: true, bevelSegments: 1, bevelThickness: .0012, bevelSize: .0012, curveSegments: 24,
  }), metal.zinc, [x,y + direction*.014,z])
  nut.rotation.x = collar.rotation.x
  const insertShape = new Shape()
  insertShape.absarc(0,0,radius+.004,0,Math.PI*2,false)
  hole(insertShape,0,0,radius-.0005)
  const insert = mesh(parent, 'Elastomer compression insert fitted around cable jacket', new ExtrudeGeometry(insertShape, {
    depth: .005, bevelEnabled: false, curveSegments: 24,
  }), metal.seal, [x,y + direction*.021,z])
  insert.rotation.x = collar.rotation.x
}

function portRadius(point: Point) {
  const route = routeIds.find(id => physical[id].points[0] === point || physical[id].points.at(-1) === point)
  return route ? physical[route].radius : .021
}

function plate(parent: Group, id: Equipment, h: number, d: number, w: number) {
  const outline = new Shape()
  rect(outline, 0, d * .5, w, d)
  for (const p of topPorts[id]) hole(outline, p[0] - equipment[id].x, front - p[2], portRadius(p)+.0025)
  if (id === 'ups') {
    const vent = new Path()
    rect(vent, 0, d * .71, .372, .344)
    outline.holes.push(vent)
  }
  const cover = mesh(parent, 'Formed top plate with documented openings', new ExtrudeGeometry(outline, {
    depth: .007, bevelEnabled: false, curveSegments: 18,
  }), id === 'lv' || id === 'output' ? metal.board : metal.case, [0,h-.007,0])
  cover.rotation.x = -Math.PI / 2
  // In this plane its local positive Y maps to the cabinet depth behind the front.
  if (id === 'ups') louveredRoof(parent, h, -.71 * d)
  for (const [i, p] of topPorts[id].entries()) {
    terminator(parent, 'Top landing on AC entry plate', [p[0] - equipment[id].x, h, p[2] - front], portRadius(p))
    const x = p[0] - equipment[id].x
    const z = p[2] - front
    box(parent, 'Landing identity strip', [x, h + .0005, z + .068], [.055, .001, .020], metal.id)
    for (const sg of [-1, 1]) fastener(parent, [x + sg * .026, h + .001, z + .042], 'y', i < 4)
  }
  for (const x of [-w / 2 + .023, w / 2 - .023]) for (const z of [-.052, -d + .054]) {
    fastener(parent, [x, h + .001, z], 'y', true)
  }
}

function skid(parent: Group, w: number, d: number, fittedBottom: Point | undefined, centerX: number) {
  for (const side of [-1, 1]) {
    box(parent, 'Continuous formed floor rail', [side * (w / 2 - .021), .032, -d / 2], [.037, .064, d - .03], metal.seal, .003)
    for (const z of [-.071, -d + .082]) {
      box(parent, 'Anchor foot folded flange', [side * (w / 2 - .065), .0055, z], [.072, .011, .082], metal.steel, .003)
      fastener(parent, [side * (w / 2 - .052), .013, z - .015], 'y')
    }
  }
  if (!fittedBottom) return
  const x = fittedBottom[0] - centerX, z = fittedBottom[2] - front
  const plateOutline = new Shape()
  rect(plateOutline, x, -z, .168, .208)
  hole(plateOutline, x, -z, .025)
  const land = mesh(parent, 'Punched DC bottom landing plate', new ExtrudeGeometry(plateOutline, {
    depth: .007, bevelEnabled: false, curveSegments: 18,
  }), metal.steel, [0, .038, 0])
  land.rotation.x = -Math.PI / 2
  terminator(parent, 'DC conduit gland on bottom plate', [x, .038, z], portRadius(fittedBottom), true)
  for (const dz of [-.087,.087]) {
    box(parent, 'DC landing plate cradle spanning cabinet base rails', [0,.028,z+dz], [w-.031,.022,.038], metal.margin, .002)
    for (const dx of [-.066,.066]) fastener(parent, [x+dx,.047,z+dz], 'y')
  }
}

function frame(parent: Group, id: Equipment) {
  const { x, w, h, d } = equipment[id]
  const gray = id === 'lv' || id === 'output'
  const coat = gray ? metal.board : metal.case
  const body = new Group()
  body.name = equipment[id].code + '_' + id
  body.position.set(x, 0, front)
  parent.add(body)
  for (const side of [-1, 1]) {
    box(body, 'Folded cabinet side skin', [side * (w / 2 - .010), (.063 + h) / 2, -d / 2],
      [.020, h - .084, d - .017], coat, .004)
    box(body, 'Rigid front frame return', [side * (w / 2 - .023), (.07 + h) / 2, -.028],
      [.035, h - .07, .051], coat, .003)
  }
  box(body, 'Rear cover', [0, (.055 + h - .007) / 2, -d + .009], [w - .032, h - .062, .018], coat, .002)
  box(body, 'Lower face plinth', [0, .052, -.019], [w - .032, .056, .035], metal.seal, .002)
  box(body, 'Upper door frame header', [0, h - .022, -.022], [w - .021, .035, .039], coat, .003)
  skid(body, w, d, bottomPorts[id], x)
  plate(body, id, h, d, w)
  return body
}

function pull(group: Group, x: number, y: number, light = false) {
  const coat = light ? metal.steel : metal.margin
  box(group, 'Recessed handle escutcheon', [x,y,.001], [.044,.196,.010], metal.seal, .007)
  box(group, 'Satin pull handle', [x,y,.022], [.016,.130,.022], coat, .006)
  for (const sy of [-1,1]) box(group, 'Handle stand-off', [x,y + sy * .058,.010], [.019,.023,.026], coat, .005)
  const cylinder = mesh(group, 'Lock barrel', screwHead, metal.zinc, [x,y - .080,.011])
  cylinder.rotation.x = Math.PI / 2
}

function screen(parent: Group, x: number, y: number, w: number, h: number) {
  box(parent, 'Recessed instrument bezel', [x,y,.005], [w,h,.013], metal.seal, .007)
  box(parent, 'Smoked LCD lens', [x,y,.012], [w-.015,h-.014,.005], metal.screen, .004)
  box(parent, 'LCD status band', [x,y+h*.22,.0151], [w*.78,.004,.0007], metal.text)
  for (const [i, width] of [w*.55,w*.69,w*.40].entries()) {
    box(parent, 'LCD glyph row', [x-w*.38+width*.5,y+.009-i*.009,.0151], [width,.0015,.0007], metal.text)
  }
}

function hingedPanel(parent: Group, x: number, y: number, w: number, h: number, z: number, gray = false,
  opening?: readonly [centerX: number, centerY: number, width: number, height: number]) {
  for (const side of [-1,1]) {
    box(parent, 'Bonding gasket around service door', [x+side*(w/2-.002),y,z-.007], [.010,h+.006,.015], metal.seal, .003)
    box(parent, 'Bonding gasket around service door', [x,y+side*(h/2-.002),z-.007], [w-.010,.010,.015], metal.seal, .003)
  }
  if (opening) {
    const door = new Shape()
    rect(door,0,0,w,h)
    const cut = new Path()
    rect(cut,opening[0]-x,opening[1]-y,opening[2],opening[3])
    door.holes.push(cut)
    mesh(parent, 'Folded service door with intake cutout', new ExtrudeGeometry(door,{
      depth:.019, bevelEnabled:false,
    }), metal.door,[x,y,z-.0095])
  } else {
    box(parent, 'Folded service door', [x,y,z], [w,h,.019], gray ? metal.panel : metal.door, .004)
  }
  for (const hy of [-.33,.33]) {
    box(parent, 'Door-side concealed hinge knuckle', [x + w / 2 -.003,y+h*hy,z-.006], [.014,.078,.029], metal.margin, .004)
  }
}

function upsFace(body: Group) {
  const { w, h } = equipment.ups
  hingedPanel(body, 0, .958, w - .055, h - .205, -.026, false, [0,.945,.438,1.558])
  for (const side of [-1, 1]) {
    box(body, 'Folded vertical perimeter of the intake grille', [side * .226,.946,-.011], [.014,1.604,.008], metal.margin, .002)
    box(body, 'Folded horizontal perimeter of the intake grille', [0,.946 + side * .792,-.011], [.438,.019,.008], metal.margin, .002)
  }
  box(body, 'Recessed backing behind air-intake perforations', [0,.947,-.018], [.449,1.576,.009], metal.filter, .002)
  mesh(body, 'Punched galvanized front intake grille', punchedDoor(.438,1.558), metal.door, [0,.945,-.005])
  for (const x of [-.248,.248]) {
    box(body, 'Vertical folded edge trim', [x,.955,-.006], [.014,1.617,.014], metal.margin, .002)
    for (const y of [.181, 1.725]) fastener(body, [x,y,.003], 'z', true)
  }
  box(body, 'Panel behind display and status bars', [.004,1.448,-.0001], [.370,.137,.012], metal.case, .005)
  screen(body, .004, 1.449, .177, .096)
  const led = new MeshStandardMaterial({ name: 'Molded indicator light guide', color: '#84c5a8', emissive: '#63e8ae', emissiveIntensity: .4, roughness: .31 })
  for (const x of [-.118,.125]) {
    box(body, 'Recess for cabinet status indicator', [x,1.446,.012], [.018,.100,.005], metal.seal, .003)
    box(body, 'Cabinet status light guide', [x,1.446,.016], [.007,.079,.007], led, .002)
  }
  pull(body, -.173, 1.092)
  box(body, 'Cabinet data plate', [.14,1.676,.002], [.080,.026,.004], metal.id, .001)
}

function sidecarFace(body: Group) {
  hingedPanel(body, 0, 1.15, .256, 1.182, -.025)
  hingedPanel(body, 0, .327, .256, .432, -.025)
  pull(body, -.079, .975)
  box(body, 'External bypass cabinet identification plate', [.021,1.60,.003], [.118,.034,.004], metal.id, .002)
  box(body, 'Caution plate on deadfront', [.045,.773,.003], [.065,.037,.005], metal.accent, .002)
  for (const x of [-.114,.114]) for (const y of [.129,.516,1.716]) fastener(body, [x,y,.002], 'z', true)
}

function batteryFace(body: Group) {
  const ventWidth = .462, ventHeight = .136
  hingedPanel(body, 0, .95, .573, 1.657, -.025, false, [.031,.267,ventWidth,ventHeight])
  pull(body, -.217, .993)
  box(body, 'Identification strip above isolation enclosure', [0,1.660,.003], [.273,.045,.009], metal.id, .002)
  box(body, 'Covered DC isolation compartment', [.118,1.474,-.005], [.185,.211,.024], metal.margin, .005)
  box(body, 'Lower battery-cabinet vent backing', [.031,.267,-.012], [ventWidth+.016,ventHeight+.019,.005], metal.filter, .003)
  mesh(body, 'Small perforated cabinet inlet strip', punchedDoor(ventWidth,ventHeight), metal.margin, [.031,.267,.001])
  for (const x of [-.27,.27]) for (const y of [.136,1.751]) fastener(body, [x,y,.002], 'z', true)
  box(body, 'DC identification plate', [.137,1.489,.011], [.086,.029,.004], metal.accent, .001)
}

function boardFace(body: Group, id: 'lv' | 'output') {
  const { w, h } = equipment[id]
  const iw = w - .073
  hingedPanel(body, 0, h - .272, iw, .396, -.023, true)
  hingedPanel(body, 0, .957, iw, 1.092, -.023, true)
  hingedPanel(body, 0, .231, iw, .326, -.023, true)
  screen(body, -.109, h - .258, .104, .081)
  box(body, 'Instrument identification sleeve', [.098,h-.245,.004], [.166,.039,.006], metal.id, .002)
  for (const x of [-.045, .009, .063]) {
    const lamp = mesh(body, 'Front panel indicator lens', new CylinderGeometry(.010,.010,.006,18), metal.screen, [x,h-.357,.002])
    lamp.rotation.x = Math.PI / 2
  }
  pull(body, -iw*.37, 1.098, true)
  box(body, 'Lower recessed cable access plate', [.067,.237,-.011], [.345,.125,.010], metal.margin, .002)
  for (const x of [-.102,.230]) for (const y of [.191,.281]) fastener(body, [x,y,.002], 'z', true)
  box(body, 'Cabinet schedule plate', [.117,1.371,.003], [.174,.051,.004], metal.id, .002)
}

function floor(parent: Group) {
  const { width, depth, centerX: x, centerZ: z } = roomBounds
  const xEdges = [x - width / 2, -.92, .25, x + width / 2]
  const zEdges = [z - depth / 2, -1.25, -.63, z + depth / 2]
  for (let i = 0; i < xEdges.length - 1; i++) for (let j = 0; j < zEdges.length - 1; j++) {
    if (i === 1 && j === 1) continue
    const x0 = xEdges[i], x1 = xEdges[i+1], z0 = zEdges[j], z1 = zEdges[j+1]
    box(parent, 'Segment of raised service floor', [(x0+x1)/2,-.156,(z0+z1)/2],
      [x1-x0,.288,z1-z0], metal.slab, .005)
    box(parent, 'Service floor wearing surface', [(x0+x1)/2,-.006,(z0+z1)/2],
      [x1-x0,.012,z1-z0], metal.cement, .002)
    if (z1 > 0) for (let zLine = -.53; zLine < z1 - .10; zLine += .54) {
      box(parent, 'Floor tile control joint', [(x0+x1)/2,.0006,zLine], [x1-x0,.0012,.003], metal.joint)
    }
  }
  for (const zPos of [-.941,-.645]) {
    box(parent, 'Steel cross rail supporting cabinet feet over DC trench', [-.335,-.027,zPos], [1.20,.052,.092], metal.steel, .003)
    for (const xPos of [-.911,.235]) fastener(parent, [xPos,.003,zPos],'y')
  }
  box(parent, 'Exposed trench base', [-.335,-.304,-.94], [1.17,.032,.62], metal.slab, .005)
  box(parent, 'DC conduit channel on trench base', [-.40,-.255,-1.081], [.66,.014,.076], metal.steel, .002)
}

function cableCleat(parent: Group, id: Route, x: number, y: number, z: number, rungTop: number) {
  const { radius } = physical[id]
  const foot = y-radius-.009
  const depth = .036
  const width = (radius+.019)*2+.020
  box(parent, 'Bolted cable-cleat pedestal', [x,(rungTop+foot)/2,z], [depth,foot-rungTop,width], metal.steel, .002)
  box(parent, 'Formed cleat mounting flange', [x,foot+.004,z], [depth,.008,width], metal.zinc, .002)
  const outer = new Shape()
  outer.absarc(0,0,radius+.006,0,Math.PI*2,false)
  hole(outer,0,0,radius-.0006)
  const band = mesh(parent, 'Lined split cable cleat', new ExtrudeGeometry(outer, {
    depth, bevelEnabled: false, curveSegments: 22,
  }), metal.seal, [x-depth/2,y,z])
  band.rotation.y = Math.PI/2
  for (const side of [-1,1]) fastener(parent, [x,foot+.009,z+side*(radius+.019)], 'y', true)
}

function cableLadder(parent: Group, ladder: typeof ladders[keyof typeof ladders]) {
  const { z,y,width,start:x0,end:x1,routes } = ladder
  for (const side of [-1,1]) {
    const zz = z + side * width / 2
    box(parent, 'Formed cable-ladder side rail', [(x0+x1)/2,y,zz], [x1-x0,.092,.028], metal.steel, .004)
    box(parent, 'Returned edge on cable-ladder rail', [(x0+x1)/2,y+.043,zz-side*.016], [x1-x0,.012,.041], metal.zinc, .002)
    for (const x of [-1.6,.12,1.54]) {
      box(parent, 'Ladder splice plate', [x,y,zz + side * .017], [.176,.058,.010], metal.zinc, .002)
      for (const dx of [-.064,.064]) {
        fastener(parent, [x + dx,y,zz + side * .024], 'z')
      }
    }
  }
  const steps: number[] = []
  for (let x = x0+.062; x < x1-.06; x+=.168) {
    box(parent, 'Cable-ladder cross rung', [x,y+.012,z], [.050,.021,width], metal.steel, .003)
    steps.push(x)
  }
  for (const id of routes) {
    const { points } = physical[id]
    for (let i=1;i<points.length;i++) {
      const [ax,ay,az] = points[i-1], [bx,by,bz] = points[i]
      if (ay !== by || az !== bz || Math.abs(ax-bx) < .3) continue
      const stations = steps.filter(x => x > Math.min(ax,bx)+.15 && x < Math.max(ax,bx)-.15)
      const firstCleat = Math.floor((stations.length-1)%4/2)
      for (let j = Math.max(0,firstCleat); j < stations.length; j+=4) {
        cableCleat(parent,id,stations[j],ay,az,y+.0225)
      }
    }
  }
}

function wall(parent: Group, x: number, holes: readonly Point[]) {
  const z = -1.592, height = 2.81, y = height / 2
  const outline = new Shape()
  rect(outline, 0, 0, .875, height)
  for (const p of holes) hole(outline, z-p[2], p[1]-y, .040)
  const section = mesh(parent, 'Fire-rated cutaway around the outgoing sleeves', new ExtrudeGeometry(outline, {
    depth: .087, bevelEnabled: false, curveSegments: 20,
  }), metal.wall, [x,y,z])
  section.rotation.y = Math.PI / 2
  box(parent, 'Folded skirting on cutaway wall', [x-.006,.056,z], [.018,.112,.869], metal.steel, .002)
  for (const p of holes) {
    const sleeve = new Shape()
    sleeve.absarc(0,0,.039,0,2*Math.PI,false)
    hole(sleeve, 0, 0, .026)
    const collar = mesh(parent, 'Wall sleeve with swaged edge', new ExtrudeGeometry(sleeve, {
      depth: .109, bevelEnabled: false, curveSegments: 20,
    }), metal.zinc, [x-.013,p[1],p[2]])
    collar.rotation.y = Math.PI / 2
    const rim = new Shape()
    rim.absarc(0,0,.046,0,2*Math.PI,false)
    hole(rim,0,0,.027)
    const rimGeometry = new ExtrudeGeometry(rim, { depth:.005, bevelEnabled:false, curveSegments:24 })
    for (const offset of [-.012,.092]) {
      mesh(parent, 'Sleeve retaining flange at wall face', rimGeometry, metal.zinc, [x+offset,p[1],p[2]]).rotation.y = Math.PI/2
    }
    const pack = new Shape()
    pack.absarc(0,0,.030,0,2*Math.PI,false)
    const route = routeIds.find(id => physical[id].points.some(point => point === p))
    hole(pack, 0, 0, route ? physical[route].radius - .0005 : .017)
    const packGeometry = new ExtrudeGeometry(pack, { depth:.006, bevelEnabled:false, curveSegments:24 })
    for (const offset of [-.015,.094]) {
      mesh(parent, 'Resilient cutaway seal between cable and wall sleeve', packGeometry, metal.seal, [x+offset,p[1],p[2]]).rotation.y = Math.PI/2
    }
  }
}

function overhead(parent: Group) {
  for (const x of [-2.06,.25,2.05]) {
    box(parent, 'Galvanized floor-mounted cable-ladder post', [x,1.276,-1.93], [.062,2.552,.070], metal.steel, .004)
    box(parent, 'Ladder post anchor foot', [x,.006,-1.93], [.144,.012,.138], metal.zinc, .004)
    for (const dx of [-.052,.052]) fastener(parent, [x+dx,.014,-1.936],'y')
    for (const ladder of Object.values(ladders)) {
      const y = ladder.y-.064
      box(parent, 'Cantilevered tray support arm', [x,y,-1.566], [.067,.039,.727], metal.steel, .003)
      box(parent, 'Vertical bolted arm mounting plate', [x,y-.017,-1.883], [.091,.116,.027], metal.steel, .003)
      for (const dy of [-.037,.037]) fastener(parent, [x,y-.017+dy,-1.866], 'z')
    }
  }
  for (const ladder of Object.values(ladders)) cableLadder(parent,ladder)
  wall(parent,leftWall,[terminals.source])
  wall(parent,rightWall,[terminals.compute,terminals.network,terminals.cdu,terminals.cooling])
}

const sheath = new MeshStandardMaterial({ name: 'Graphite field cable jacket', color: '#23292b', roughness: .86, metalness: 0 })
const boot = new MeshStandardMaterial({ name: 'Crimped cable entry liner', color: '#586668', roughness: .76 })

export function routeGeometry(id: Route) {
  const route = physical[id]
  const points = route.points.map(point => [point[0], point[1], point[2]] as [number,number,number])
  const first = points[0], last = points[points.length-1]
  if (id !== 'supply') first[1] += id === 'battery' ? .035 : -.035
  if (id === 'battery' || id === 'supply' || id === 'shared' || id === 'feed') last[1] += id === 'battery' ? .035 : -.035
  return makeWaterTube(points,route.radius,id === 'battery' ? .097 : .104)
}

function fieldRoutes(parent: Group) {
  const cables = new Map<Route, Mesh<BufferGeometry,MeshStandardMaterial>>()
  for (const id of routeIds) {
    const route = physical[id]
    const { geometry, curve } = routeGeometry(id)
    const material = sheath.clone()
    const cable = new Mesh(geometry,material)
    cable.name = 'Route_' + id
    cable.castShadow = cable.receiveShadow = true
    parent.add(cable)
    cables.set(id,cable)
    for (const t of [.11,.89]) {
      const point = curve.getPointAt(t)
      const band = mesh(parent, 'Wrapped circuit identification sleeve', new CylinderGeometry(route.radius+.001,route.radius+.001,.030,24,1,true),
        id === 'battery' ? metal.accent : boot, point.toArray())
      band.quaternion.setFromUnitVectors(new Vector3(0,1,0),curve.getTangentAt(t))
    }
  }
  return cables
}

export function buildSwitchroom() {
  const root = new Group()
  root.name = 'UPS_Maintenance_Bypass_Switchroom_Metres'
  const enclosure = new Group()
  enclosure.name = 'Sample_electrical_room_cutaway'
  root.add(enclosure)
  floor(enclosure)
  const upper = new Group()
  upper.name = 'Overhead_AC_ladders_and_wall_sleeves'
  enclosure.add(upper)
  overhead(upper)
  const cabinets = new Map<Equipment,Group>()
  for (const id of equipmentIds) {
    const body = frame(root,id)
    cabinets.set(id,body)
    if (id === 'ups') upsFace(body)
    else if (id === 'bypass') sidecarFace(body)
    else if (id === 'battery') batteryFace(body)
    else boardFace(body,id)
  }
  const runs = new Group()
  runs.name = 'Field_routes_and_wall_terminations'
  root.add(runs)
  return { root, upper, cabinets, cables: fieldRoutes(runs) }
}

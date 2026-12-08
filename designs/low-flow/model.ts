import {
  BoxGeometry, ConeGeometry, CubicBezierCurve3, CurvePath, CylinderGeometry, ExtrudeGeometry, Float32BufferAttribute, Group,
  LatheGeometry, LineCurve3, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, Path, Shape, TubeGeometry,
  Vector2, Vector3, type Curve,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { buildValve, valveDimensions } from '../valve-boundary/valve-model'

export type FocusTarget = 'flow' | 'pump' | 'supply' | 'return'

const at = (x: number, y: number, z: number) => new Vector3(x, y, z)
const worldPoints = (origin: Vector3, offsets: Vector3[]) => offsets.map(offset => origin.clone().add(offset))
const up = at(0, 1, 0), across = at(1, 0, 0), forward = at(0, 0, 1)
const tubeRadius = valveDimensions.tubeRadius * 2
const port = valveDimensions.pipeEndX * 2

const steel = new MeshStandardMaterial({ color: '#939ea0', metalness: .90, roughness: .31 })
const flangeSteel = new MeshStandardMaterial({ color: '#c4cac8', metalness: .85, roughness: .25 })
const flangeEdge = new MeshStandardMaterial({ color: '#c4cac8', metalness: .85, roughness: .29, vertexColors: true })
const darkSteel = new MeshStandardMaterial({ color: '#596561', metalness: .70, roughness: .46 })
const plateFace = new MeshStandardMaterial({ color: '#8e9999', metalness: .78, roughness: .43 })
const plateEdge = new MeshStandardMaterial({ color: '#b2bcb9', metalness: .85, roughness: .34 })
const paint = new MeshStandardMaterial({ color: '#356979', metalness: .20, roughness: .62 })
const paintEdge = new MeshStandardMaterial({ color: '#56808b', metalness: .36, roughness: .48 })
const iron = new MeshStandardMaterial({ color: '#394a49', metalness: .56, roughness: .65 })
const rubber = new MeshStandardMaterial({ color: '#252d2a', roughness: .89 })
const support = new MeshStandardMaterial({ color: '#77817d', metalness: .43, roughness: .67 })
const base = new MeshStandardMaterial({ color: '#adb2a7', metalness: .29, roughness: .75 })
const seam = new MeshStandardMaterial({ color: '#596560', metalness: .67, roughness: .58 })
const signalJacket = new MeshStandardMaterial({ color: '#384f55', roughness: .73 })
const screen = new MeshPhysicalMaterial({ color: '#183231', roughness: .37, clearcoat: .52, clearcoatRoughness: .38 })
const bands = {
  supply: new MeshStandardMaterial({ color: '#287d84', metalness: .13, roughness: .62 }),
  return: new MeshStandardMaterial({ color: '#a15d3e', metalness: .13, roughness: .64 }),
}

type Metal = MeshStandardMaterial
type Profile = ReadonlyArray<readonly [height: number, radius: number]>

function box(parent: Group, material: Metal, x: number, y: number, z: number,
  width: number, height: number, depth: number, radius = .003) {
  const geometry = radius ? new RoundedBoxGeometry(width, height, depth, 2, radius) : new BoxGeometry(width, height, depth)
  const mesh = new Mesh(geometry, material)
  mesh.position.set(x, y, z)
  parent.add(mesh)
  return mesh
}

function turned(parent: Group, material: Metal, center: Vector3, axis: Vector3, profile: Profile, sides = 36) {
  const geometry = new LatheGeometry(profile.map(([height, radius]) => new Vector2(radius, height)), sides)
  const mesh = new Mesh(geometry, material)
  mesh.position.copy(center)
  mesh.quaternion.setFromUnitVectors(up, axis)
  parent.add(mesh)
  return mesh
}

function ring(parent: Group, material: Metal, center: Vector3, axis: Vector3, outer: number, inner: number, width: number) {
  const t = width / 2, bevel = Math.min(.0022, width * .23)
  return turned(parent, material, center, axis, [[-t, inner], [-t, outer - bevel], [-t + bevel, outer],
    [t - bevel, outer], [t, outer - bevel], [t, inner], [-t, inner]])
}

function bolt(parent: Group, center: Vector3, axis: Vector3, radius = .006, height = .009) {
  const piece = new Mesh(new CylinderGeometry(radius, radius, height, 6), flangeSteel)
  piece.position.copy(center)
  piece.quaternion.setFromUnitVectors(up, axis)
  parent.add(piece)
}

function flangePlate(parent: Group, center: Vector3, axis: Vector3, outer: number, inner: number, width: number) {
  const face = ring(parent, flangeEdge, center, axis, outer, inner, width)
  const points = face.geometry.attributes.position
  const tones = new Float32Array(points.count * 3)
  for (let i = 0; i < points.count; i++) {
    const depth = Math.abs(points.getY(i)), radial = Math.hypot(points.getX(i), points.getZ(i))
    const tone = radial < inner + .001 ? .60 : depth > width / 2 - .001 ? 1 : .73
    tones.fill(tone, i * 3, i * 3 + 3)
  }
  face.geometry.setAttribute('color', new Float32BufferAttribute(tones, 3))
  face.name = 'Machined flange half'
}

function flangeJoint(parent: Group, center: Vector3, axis: Vector3, outer: number, inner: number, width: number) {
  const joint = new Group()
  joint.name = 'Bolted flange pair'
  parent.add(joint)
  const sealWidth = .0028
  const plateWidth = (width - sealWidth) / 2
  for (const side of [-1, 1]) flangePlate(joint,
    center.clone().addScaledVector(axis, side * (sealWidth + plateWidth) / 2), axis, outer, inner, plateWidth)
  ring(joint, rubber, center, axis, outer - .014, inner, sealWidth).name = 'Compressed seal between flange faces'

  const right = at(1, 0, 0)
  if (Math.abs(axis.dot(right)) > .9) right.set(0, 0, 1)
  const into = at(0, 0, 0).crossVectors(axis, right).normalize()
  for (let i = 0; i < 4; i++) {
    const t = (i + .5) * Math.PI / 2
    const point = center.clone().addScaledVector(right, Math.cos(t) * (outer - .010))
      .addScaledVector(into, Math.sin(t) * (outer - .010))
    const reach = width / 2 + .007
    turned(joint, darkSteel, point, axis, [[-reach, 0], [-reach, .0035], [reach, .0035], [reach, 0]], 16)
    for (const side of [-1, 1]) {
      const seat = point.clone().addScaledVector(axis, side * (width / 2 + .0014))
      ring(joint, darkSteel, seat, axis, .0082, .00355, .0028)
      bolt(joint, point.clone().addScaledVector(axis, side * (width / 2 + .0073)), axis, .0071)
    }
  }
}

function elbowPath(points: Vector3[], radius: number) {
  const path = new CurvePath<Vector3>()
  let from = points[0]
  for (let i = 1; i < points.length - 1; i++) {
    const corner = points[i], next = points[i + 1]
    const incoming = corner.clone().sub(points[i - 1]), outgoing = next.clone().sub(corner)
    const sweep = Math.min(radius, incoming.length() * .48, outgoing.length() * .48)
    incoming.normalize(); outgoing.normalize()
    const a = corner.clone().addScaledVector(incoming, -sweep)
    const b = corner.clone().addScaledVector(outgoing, sweep)
    const handle = sweep * .55228475
    path.add(new LineCurve3(from, a))
    path.add(new CubicBezierCurve3(a, a.clone().addScaledVector(incoming, handle),
      b.clone().addScaledVector(outgoing, -handle), b))
    from = b
  }
  path.add(new LineCurve3(from, points[points.length - 1]))
  return path
}

function tube(parent: Group, path: Curve<Vector3>, radius = tubeRadius) {
  const segments = Math.max(12, Math.ceil(path.getLength() / .024))
  const mesh = new Mesh(new TubeGeometry(path, segments, radius, 28, false), steel)
  parent.add(mesh)
  return mesh
}

function traceMark(parent: Group, point: Vector3, heading: Vector3, material: Metal) {
  ring(parent, material, point, heading, tubeRadius + .0014, tubeRadius - .0005, .018)
  const arrow = new Mesh(new ConeGeometry(.0105, .047, 3), material)
  arrow.position.copy(point).y += tubeRadius + .014
  arrow.quaternion.setFromUnitVectors(up, heading)
  parent.add(arrow)
}

function buildFrame(root: Group) {
  box(root, iron, 0, .029, 0, 3.29, .050, 1.58, .016)
  box(root, base, 0, .061, 0, 3.26, .016, 1.56, .006)
  for (const x of [-1.48, 1.48]) {
    for (const z of [-.6, .59]) {
      box(root, darkSteel, x, .0125, z, .142, .025, .15, .008)
      bolt(root, at(x, .074, z), up, .012, .012)
    }
    box(root, support, x, .625, -.69, .058, 1.11, .055, .005)
    box(root, support, x, .088, -.665, .13, .035, .12, .005)
    for (const y of [.12, 1.142]) bolt(root, at(x, y, -.660), forward, .009, .010)
  }
  box(root, support, 0, 1.168, -.69, 3.015, .050, .052, .004)
  box(root, support, 0, .264, -.69, 3.02, .045, .046, .004)
  box(root, iron, 0, .077, .757, 3.13, .020, .014, .002)
}

function exchanger(root: Group, low: Vector3, high: Vector3) {
  const chassis = new Group()
  chassis.name = 'Brazed plate heat exchanger · four ports'
  root.add(chassis)
  const center = -.95, y = .665, depth = -.055
  const plateCount = 30
  for (let i = 0; i < plateCount; i++) {
    box(chassis, i % 2 ? plateEdge : seam, center, y, depth + (i - (plateCount - 1) / 2) * .0086,
      .535, .884, .0066, .00315)
  }
  box(chassis, darkSteel, center, y, -.190, .560, .906, .025, .008)
  box(chassis, plateFace, center, y, .080, .557, .896, .027, .009)
  for (const [x, portY] of [[-1.112, .393], [-1.112, .942], [low.x, low.y], [high.x, high.y]]) {
    turned(chassis, flangeSteel, at(x, portY, .092), forward, [[0, .0221], [0, .038], [.010, .038],
      [.025, .031], [.074, .030], [.088, .041], [.101, .041], [.101, .0221], [0, .0221]])
    flangeJoint(chassis, at(x, portY, .200), forward, .047, .0221, .040)
    turned(chassis, flangeSteel, at(x, portY, .219), forward, [[0, .0221], [0, .0365], [.009, .0345],
      [.023, tubeRadius], [.023, .0221], [0, .0221]])
  }
  for (const x of [-1.136, -.762]) {
    box(chassis, support, x, .085, -.062, .105, .032, .52, .006)
    box(chassis, support, x, .153, -.081, .052, .154, .308, .006)
    for (const z of [-.254, .145]) bolt(chassis, at(x, .112, z), up, .009)
  }
}

function motorFan(group: Group) {
  turned(group, paint, at(0, 0, 0), forward, [
    [-.642, .103], [-.641, .109], [-.633, .116], [-.604, .120], [-.548, .120],
    [-.548, .116], [-.607, .116], [-.631, .111], [-.639, .103], [-.642, .103],
  ]).name = 'Pressed steel motor fan shroud'
  const plate = new Shape()
  plate.absarc(0, 0, .104, 0, Math.PI * 2, false)
  for (let row = -7; row <= 7; row++) for (let column = -7; column <= 7; column++) {
    const x = (column + (row % 2) * .5) * .013, y = row * .012
    if (Math.hypot(x, y) > .086) continue
    const opening = new Path()
    opening.absarc(x, y, .0044, 0, Math.PI * 2, true)
    plate.holes.push(opening)
  }
  const grille = new Mesh(new ExtrudeGeometry(plate, { depth:.0024, bevelEnabled:false, curveSegments:8 }), paintEdge)
  grille.name = 'Perforated rear fan guard'
  grille.position.z = -.639
  group.add(grille)
  turned(group, rubber, at(0, 0, -.606), forward, [
    [-.009, 0], [-.009, .025], [.010, .025], [.010, 0],
  ]).name = 'Fan hub behind guard'
  for (let i = 0; i < 7; i++) {
    const blade = new Shape()
    blade.moveTo(.022, -.004)
    blade.quadraticCurveTo(.059, -.022, .100, -.012)
    blade.lineTo(.102, .006)
    blade.quadraticCurveTo(.067, .026, .022, .012)
    blade.closePath()
    const mesh = new Mesh(new ExtrudeGeometry(blade, { depth:.012, bevelEnabled:false, curveSegments:8 }), rubber)
    mesh.rotation.z = i * Math.PI * 2 / 7
    mesh.position.z = -.611
    mesh.name = 'Cooling fan blade'
    group.add(mesh)
  }
  for (const angle of [.5, 2.6, 4.7])
    bolt(group, at(.097 * Math.cos(angle), .097 * Math.sin(angle), -.641), forward, .004, .006)
}

function gland(group: Group, face: Vector3, axis: Vector3, scale: number) {
  const profile:Profile = [[0,.006],[0,.014],[.005,.014],[.010,.013],[.010,.006],[0,.006]]
  turned(group, darkSteel, face, axis, profile.map(([a,r]) => [a*scale,r*scale]))
  const nut = new Mesh(new CylinderGeometry(.012*scale,.012*scale,.012*scale,6), flangeSteel)
  nut.quaternion.setFromUnitVectors(up,axis)
  nut.position.copy(face).addScaledVector(axis,.015*scale)
  group.add(nut)
  turned(group, rubber, face, axis, [[.019*scale,.006*scale],[.019*scale,.010*scale],
    [.027*scale,.009*scale],[.031*scale,.007*scale],[.031*scale,.006*scale]])
  return face.clone().addScaledVector(axis,.031*scale)
}

function pump(group: Group) {
  const casing = new Shape()
  casing.moveTo(.115, .137)
  casing.bezierCurveTo(.152, .108, .168, .075, .167, .018)
  casing.bezierCurveTo(.167, -.085, .105, -.153, .004, -.157)
  casing.bezierCurveTo(-.111, -.157, -.157, -.089, -.153, .012)
  casing.bezierCurveTo(-.148, .099, -.094, .150, -.021, .161)
  casing.bezierCurveTo(.004, .167, .039, .189, .041, .198)
  casing.lineTo(.111, .198)
  casing.quadraticCurveTo(.112, .160, .115, .137)
  casing.closePath()
  const casting = new Mesh(new ExtrudeGeometry(casing, {
    depth: .104, bevelEnabled: true, bevelSize: .013, bevelThickness: .013, bevelSegments: 4, curveSegments: 22,
  }), paint)
  casting.position.z = .017
  group.add(casting)
  ring(group, paintEdge, at(0, 0, .130), forward, .137, .042, .024).name = 'Volute casing rim'
  ring(group, rubber, at(0, 0, .1427), forward, .127, .042, .0014).name = 'Recessed pump cover seal'
  turned(group, paint, at(0, 0, .1434), forward, [[0, .0275], [0, .1275], [.004, .133], [.013, .133],
    [.017, .129], [.017, .106], [.025, .096], [.039, .073], [.056, .044], [.067, .036], [.098, .036],
    [.103, .030], [.103, .0275], [0, .0275]]).name = 'Pump cover and axial suction neck'
  for (let i = 0; i < 8; i++) {
    const t = 2 * Math.PI * i / 8
    const x = .1165 * Math.cos(t), y = .1165 * Math.sin(t)
    ring(group, darkSteel, at(x, y, .1619), forward, .0096, .0043, .003).name = 'Pump cover washer'
    bolt(group, at(x, y, .1679), forward, .0068)
  }
  flangeJoint(group, at(0, 0, .256), forward, .058, .0275, .035)
  turned(group, flangeSteel, at(0, 0, .2725), forward, [[0, .0275], [0, .0365], [.018, .035],
    [.0575, tubeRadius], [.0575, .0221], [0, .0275]])
  turned(group, paint, at(.075, 0, .067), up, [[.173, .0221], [.173, .048], [.205, .040],
    [.228, .035], [.235, .035], [.235, .0221], [.173, .0221]])
  flangeJoint(group, at(.075, .248, .067), up, .055, .0221, .033)
  turned(group, flangeSteel, at(.075, 0, .067), up, [[.2635, .0221], [.2635, .033], [.267, .032],
    [.273, tubeRadius], [.273, .0221], [.2635, .0221]])

  turned(group, darkSteel, at(0, 0, 0), forward, [[-.242, .050], [-.242, .111], [-.215, .113],
    [-.177, .081], [-.154, .071], [-.124, .071], [-.061, .107], [-.008, .119], [.023, .119], [.023, .052], [-.242, .050]])
  turned(group, paint, at(0, 0, 0), forward, [[-.573, 0], [-.573, .098], [-.553, .110],
    [-.542, .107], [-.221, .107], [-.209, .111], [-.190, .108], [-.190, 0]])
  motorFan(group)
  for (let i = 0; i < 16; i++) {
    const a = 2 * Math.PI * i / 16
    const fin = box(group, paintEdge, -.108 * Math.sin(a), .108 * Math.cos(a), -.405, .008, .041, .258, .003)
    fin.rotation.z = a
  }
  box(group, iron, 0, .126, -.418, .142, .072, .178, .011)
  box(group, paintEdge, 0, .165, -.418, .150, .017, .184, .006)
  for (const x of [-.052, .052]) for (const z of [-.479, -.356]) bolt(group, at(x, .177, z), up, .005, .004)
  box(group, paint, 0, -.123, -.458, .204, .067, .124, .010)
  for (const z of [.046, -.458]) for (const x of [-.086, .086]) {
    box(group, iron, x, -.179, z, .071, .076, .126, .009)
    box(group, rubber, x, -.225, z, .081, .016, .144, .007).name = 'Pump vibration pad'
    box(group, darkSteel, x, -.237, z, .083, .008, .148, .003).name = 'Pump mounting plate'
    bolt(group, at(x, -.211, z + .059), up, .008)
  }
  return gland(group, at(.071,.127,-.418), across, 1)
}

function meter(group: Group, halfWidth: number) {
  turned(group, flangeSteel, at(0, 0, 0), across, [[-halfWidth, .0221], [-halfWidth, tubeRadius],
    [-.062, tubeRadius], [-.044, .043], [-.032, .051], [.032, .051], [.044, .043], [.062, tubeRadius],
    [halfWidth, tubeRadius], [halfWidth, .0221], [-halfWidth, .0221]])
  for (const x of [-.064, .064]) ring(group, darkSteel, at(x, 0, 0), across, .033, .0221, .009)
  turned(group, darkSteel, at(0, 0, 0), up, [[.038, .013], [.038, .029], [.064, .029], [.072, .023], [.072, .013], [.038, .013]])
  box(group, iron, 0, .103, .003, .083, .072, .077, .010)
  box(group, flangeSteel, 0, .103, .042, .076, .064, .011, .005)
  box(group, screen, 0, .105, .049, .060, .048, .006, .004)
  for (const x of [-.030, .030]) bolt(group, at(x, .128, .052), forward, .0027, .0027)
  const rear = forward.clone().negate()
  const entry = at(0,.098,-.0355)
  turned(group, flangeSteel, entry, rear, [[0,0],[0,.008],[.006,.008],[.010,.007],[.015,.007],[.015,0]])
    .name = 'M12 coupling nut'
  turned(group, rubber, entry, rear, [[.012,0],[.012,.0072],[.017,.0072],[.018,.006],[.026,.0038],[.028,.0035],[.028,0]])
    .name = 'M12 overmoulded connector'
  return entry.addScaledVector(rear,.028)
}

function instrumentWiring(root: Group, motor: Vector3, flow: Vector3) {
  const group = new Group()
  group.name = 'Power and measurement wiring'
  root.add(group)
  const runs = [
    { start:motor, radius:.006, surface:rubber, name:'Motor power lead', height:.322,
      points:[at(.435,motor.y,motor.z),at(.493,.263,motor.z),at(.493,.106,motor.z),
        at(.493,.106,-.654),at(1.48,.106,-.654),at(1.48,.251,-.654)] },
    { start:flow, radius:.0033, surface:signalJacket, name:'M12 flowmeter lead', height:.878,
      points:[at(.651,flow.y,-.245),at(.651,1.144,-.422),at(.651,1.144,-.650),
        at(1.48,1.144,-.650),at(1.48,.949,-.650)] },
  ]
  for (const run of runs) {
    const curve = elbowPath([run.start,...run.points],.054)
    const cable = new Mesh(new TubeGeometry(curve,96,run.radius,12,false),run.surface)
    cable.name = run.name
    group.add(cable)
    box(group, support, 1.48, run.height, -.655, .139, .142, .066, .007).name = 'Local wiring enclosure'
    box(group, iron, 1.48, run.height, -.618, .126, .126, .012, .005)
    const input = run.points[run.points.length-1]
    ring(group, seam, input, up, .010, run.radius - .00015, .015)
    for (const x of [1.432,1.528]) for (const y of [-.048,.048])
      bolt(group,at(x,run.height+y,-.610),forward,.003,.004)
  }
  for (const x of [.66,.94,1.22]) {
    ring(group,darkSteel,at(x,.106,-.654),across,.009,.0059,.012)
    box(group,support,x,.083,-.654,.020,.032,.028,.002)
  }
  for (const x of [.80,1.06,1.31]) {
    ring(group,darkSteel,at(x,1.144,-.650),across,.006,.0032,.011)
    box(group,support,x,1.149,-.664,.018,.013,.025,.002)
  }
}

function pipeStand(root: Group, x: number, y: number, z: number, supportZ: number) {
  const top = y - tubeRadius - .007
  box(root, support, x, (top + .068) / 2, supportZ, .038, top - .068, .038, .005)
  box(root, support, x, .0825, supportZ, .101, .027, .093, .006).name = 'Pipe stand mounting plate'
  if (Math.abs(z - supportZ) > .04) box(root, support, x, top - .012, (z + supportZ) / 2,
    .037, .024, Math.abs(z - supportZ) + .047, .004)
  ring(root, rubber, at(x, y, z), across, tubeRadius + .0033, tubeRadius - .0003, .023)
  ring(root, support, at(x, y, z), across, tubeRadius + .007, tubeRadius + .0025, .018).name = 'Pipe clamp'
  box(root, support, x, top - .003, z, .026, .008, .035, .002).name = 'Pipe clamp saddle'
  for (const dx of [-.031, .031]) bolt(root, at(x + dx, .1005, supportZ), up, .007)
}

export function createModel() {
  const root = new Group()
  root.name = 'Example cabinet-side cooling circuit'
  buildFrame(root)
  const supplyY = .998, supplyZ = .047, returnY = .615, returnZ = .410
  const primaryX = -1.112
  const hxLower = at(-.787, .393, .242), hxUpper = at(-.787, .942, .242)
  exchanger(root, hxLower, hxUpper)
  for (const y of [hxLower.y, hxUpper.y]) {
    const facility = elbowPath([at(primaryX, y, .242), at(primaryX, y, .416), at(-1.590, y, .416)], .087)
    tube(root, facility)
    ring(root, flangeSteel, at(-1.590, y, .416), across, .040, .0221, .015)
  }

  const pumpBody = new Group()
  const pumpBase = at(.20, .31, -.020)
  pumpBody.position.copy(pumpBase)
  root.add(pumpBody)
  const motorLead = pump(pumpBody).add(pumpBase)
  const suctionPort = pumpBase.clone().add(at(0, 0, .330))
  const dischargePort = pumpBase.clone().add(at(.075, .273, .067))
  const pumpFeed = elbowPath([hxUpper, at(hxUpper.x, hxUpper.y, .684), at(hxUpper.x, suctionPort.y, .684),
    at(suctionPort.x, suctionPort.y, .684), suctionPort], .111)
  tube(root, pumpFeed)
  traceMark(root, at(-.31, suctionPort.y, .684), across, bands.supply)

  const supply = buildValve('open'), returning = buildValve('open')
  const supplyCenter = at(1.070, supplyY, supplyZ), returnCenter = at(.998, returnY, returnZ)
  for (const [valve, center] of [[supply, supplyCenter], [returning, returnCenter]] as const) {
    valve.group.position.copy(center)
    valve.group.scale.multiplyScalar(2)
    root.add(valve.group)
  }
  const gauge = new Group()
  const gaugeCenter = at(.651, supplyY, supplyZ), gaugeHalf = .083
  gauge.position.copy(gaugeCenter)
  const meterLead = meter(gauge, gaugeHalf).add(gaugeCenter)
  root.add(gauge)
  instrumentWiring(root,motorLead,meterLead)
  const approach = elbowPath([dischargePort, at(dischargePort.x, supplyY, supplyZ), gaugeCenter.clone().addScaledVector(across, -gaugeHalf)], .112)
  tube(root, approach)
  const metered = new LineCurve3(gaugeCenter.clone().addScaledVector(across, gaugeHalf), supplyCenter.clone().addScaledVector(across, -port))
  tube(root, metered)
  const supplyEnd = at(1.610, supplyY, supplyZ)
  const supplyOut = new LineCurve3(supplyCenter.clone().addScaledVector(across, port), supplyEnd)
  tube(root, supplyOut)
  traceMark(root, at(1.44, supplyY, supplyZ), across, bands.supply)

  const returnEnd = at(1.610, returnY, returnZ)
  const returnIn = new LineCurve3(returnEnd, returnCenter.clone().addScaledVector(across, port))
  tube(root, returnIn)
  const returnBack = elbowPath([returnCenter.clone().addScaledVector(across, -port), at(-.510, returnY, returnZ),
    at(-.510, hxLower.y, returnZ), at(hxLower.x, hxLower.y, returnZ), hxLower], .079)
  tube(root, returnBack)
  traceMark(root, at(.523, returnY, returnZ), across.clone().negate(), bands.return)

  for (const face of [supplyEnd, returnEnd]) ring(root, flangeSteel, face, across, .041, .0221, .015)
  pipeStand(root, 1.548, supplyY, supplyZ, -.037)
  pipeStand(root, 1.545, returnY, returnZ, .50)
  pipeStand(root, -.125, suctionPort.y, .684, .578)

  // Each point lands in a solid part of the model for the scene's visibility ray.
  const valveAnchors = [at(0, .022, .033), at(.192, .105, 0), at(0, .052, .006), at(-.125, .014, .052)]
  const components = {
    flow: {
      part: gauge, point: gaugeCenter.clone().add(at(0, .119, .035)),
      anchors: worldPoints(gaugeCenter, [at(0, .105, .049), at(0, .026, .035), at(-.064, .010, .027)]),
      center: gaugeCenter.clone().add(at(0, .062, .013)), size: at(.357, .268, .218), label: '流量计',
    },
    pump: {
      part: pumpBody, point: pumpBase.clone().add(at(-.021, .04, .185)),
      anchors: worldPoints(pumpBase, [at(.070, .065, .161), at(-.104, -.042, .152), at(.125, -.040, .087), at(0, .160, -.418)]),
      center: pumpBase.clone().add(at(0, .045, -.092)), size: at(.524, .647, .855), label: '循环泵',
    },
    supply: {
      part: supply.group, point: supplyCenter.clone().add(at(0, .074, .031)), anchors: worldPoints(supplyCenter, valveAnchors),
      center: supplyCenter.clone().add(at(.043, .036, 0)), size: at(.441, .237, .239), label: '供液隔离阀',
    },
    return: {
      part: returning.group, point: returnCenter.clone().add(at(0, .073, .037)), anchors: worldPoints(returnCenter, valveAnchors),
      center: returnCenter.clone().add(at(.036, .040, 0)), size: at(.455, .240, .246), label: '回液隔离阀',
    },
  } satisfies Record<FocusTarget, { part: Group; point: Vector3; anchors: Vector3[]; center: Vector3; size: Vector3; label: string }>
  for (const [target, item] of Object.entries(components)) item.part.userData.focusTarget = target

  return { root, components }
}

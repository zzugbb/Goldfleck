import {
  BackSide, BoxGeometry, BufferGeometry, CubicBezierCurve3, CurvePath, CylinderGeometry, ExtrudeGeometry,
  Float32BufferAttribute, Group, InstancedMesh, LatheGeometry, LineCurve3, Matrix4, Mesh, MeshPhysicalMaterial, MeshStandardMaterial,
  Path, Shape, TubeGeometry, Vector2, Vector3, type Curve,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'
import type { PointId } from './data'

type Side = 'cabinet' | 'facility'
type Profile = ReadonlyArray<readonly [distance: number, radius: number]>
type Target = { part: Group; anchors: Vector3[]; center: Vector3; size: Vector3; side: Side }
type PipePath = CurvePath<Vector3> | LineCurve3

const point = (x: number, y: number, z: number) => new Vector3(x, y, z)
const up = point(0, 1, 0), across = point(1, 0, 0), forward = point(0, 0, 1)
const pipeRadius = .03015
const bore = .025
const frontZ = .122
const socketStart = frontZ + .070
const socketEngagement = .010
const endCollarWidth = .021
const runZ = .435
const endX = 1.185
const deckTop = .063
const wirewayZ = .104
const wirewayEntry = .358
const wirewayHeight = .089
const junctionX = 1.07

const steel = new MeshStandardMaterial({ color: '#9ba6a9', metalness: .89, roughness: .30 })
const pipeLining = new MeshStandardMaterial({ color: '#68726f', metalness: .56, roughness: .53, side: BackSide })
const machined = new MeshStandardMaterial({ color: '#bcc4c6', metalness: .85, roughness: .23 })
const brushed = new MeshStandardMaterial({ color: '#8d9a9b', metalness: .78, roughness: .36 })
const fastener = new MeshStandardMaterial({ color: '#767f7f', metalness: .76, roughness: .36 })
const plateMetal = new MeshStandardMaterial({ color: '#a7b2b2', metalness: .81, roughness: .35 })
const plateAlternate = new MeshStandardMaterial({ color: '#839091', metalness: .73, roughness: .42 })
const enamel = new MeshStandardMaterial({ color: '#657775', metalness: .19, roughness: .50 })
const casting = new MeshStandardMaterial({ color: '#354a4b', metalness: .31, roughness: .51 })
const rail = new MeshStandardMaterial({ color: '#77847f', metalness: .49, roughness: .49 })
const deck = new MeshStandardMaterial({ color: '#b1b5aa', metalness: .25, roughness: .73 })
const seal = new MeshStandardMaterial({ color: '#262d2b', roughness: .86 })
const display = new MeshPhysicalMaterial({ color: '#20312f', roughness: .32, clearcoat: .58 })
const jacket = new MeshStandardMaterial({ color: '#283134', roughness: .74 })
const signalJacket = new MeshStandardMaterial({ color: '#45595d', roughness: .73 })
const color = {
  cabinet: new MeshStandardMaterial({ color: '#b75730', metalness: .14, roughness: .57 }),
  facility: new MeshStandardMaterial({ color: '#287373', metalness: .16, roughness: .56 }),
}

function box(parent: Group, material: MeshStandardMaterial, x: number, y: number, z: number,
  width: number, height: number, depth: number, bevel = .004) {
  const geometry = bevel ? new RoundedBoxGeometry(width, height, depth, 2, bevel) : new BoxGeometry(width, height, depth)
  const mesh = new Mesh(geometry, material)
  mesh.position.set(x, y, z)
  parent.add(mesh)
  return mesh
}

function turned(parent: Group, material: MeshStandardMaterial, center: Vector3, axis: Vector3, profile: Profile, sides = 40) {
  const geometry = new LatheGeometry(profile.map(([height, radius]) => new Vector2(radius, height)), sides)
  const mesh = new Mesh(geometry, material)
  mesh.position.copy(center)
  mesh.quaternion.setFromUnitVectors(up, axis)
  parent.add(mesh)
  return mesh
}

function ring(parent: Group, material: MeshStandardMaterial, center: Vector3, axis: Vector3,
  outer: number, inner: number, width: number) {
  const w = width / 2, bevel = Math.min(.002, w * .38)
  return turned(parent, material, center, axis, [
    [-w, inner], [-w, outer - bevel], [-w + bevel, outer], [w - bevel, outer],
    [w, outer - bevel], [w, inner], [-w, inner],
  ])
}

function fasten(parent: Group, center: Vector3, axis: Vector3, radius: number, height: number, material = fastener, sides = 6) {
  const bolt = new Mesh(new CylinderGeometry(radius, radius, height, sides), material)
  bolt.position.copy(center)
  bolt.quaternion.setFromUnitVectors(up, axis)
  parent.add(bolt)
  return bolt
}

const faceCenterY = .750
const portX = .163
const portTop = 1.070
const portBottom = .430
const carrySeatY = 1.232
const carryFlangeBottom = 1.220
const carryFlangeHalf = .0405
const carryWebHalf = .027
const guideHalf = .029
const guideY = .256
const guideHeight = .041

function outline(width: number, height: number, radius: number, pressEdges = false, railSlots = false) {
  const x = width / 2, y = height / 2
  const s = new Shape()
  s.moveTo(-x + radius, -y)
  if (railSlots) {
    const side = guideHalf + .0025, top = guideY + guideHeight / 2 + .003 - faceCenterY
    s.lineTo(-side, -y)
    s.lineTo(-side, top)
    s.lineTo(side, top)
    s.lineTo(side, -y)
  }
  s.lineTo(x - radius, -y)
  s.quadraticCurveTo(x, -y, x, -y + radius)
  if (pressEdges) {
    for (let i = 1; i < 49; i++) s.lineTo(x - (i % 2) * .0023, -y + radius + (height - 2 * radius) * i / 49)
  }
  s.lineTo(x, y - radius)
  s.quadraticCurveTo(x, y, x - radius, y)
  if (railSlots) {
    const throat = carryWebHalf + .0025, underFlange = carryFlangeHalf + .0023
    const seat = carrySeatY - faceCenterY, bottom = carryFlangeBottom - .002 - faceCenterY
    s.lineTo(throat, y)
    s.lineTo(throat, seat)
    s.lineTo(underFlange, seat)
    s.lineTo(underFlange, bottom)
    s.lineTo(-underFlange, bottom)
    s.lineTo(-underFlange, seat)
    s.lineTo(-throat, seat)
    s.lineTo(-throat, y)
  }
  s.lineTo(-x + radius, y)
  s.quadraticCurveTo(-x, y, -x, y - radius)
  if (pressEdges) {
    for (let i = 1; i < 49; i++) s.lineTo(-x + (i % 2) * .0023, y - radius - (height - 2 * radius) * i / 49)
  }
  s.lineTo(-x, -y + radius)
  s.quadraticCurveTo(-x, -y, -x + radius, -y)
  s.closePath()
  return s
}

function hole(shape: Shape, x: number, y: number, r: number) {
  const opening = new Path()
  opening.absarc(x, y, r, 0, Math.PI * 2, true)
  shape.holes.push(opening)
}

function plateGeometry(shape: Shape, width: number, bevel = 0) {
  return new ExtrudeGeometry(shape, {
    depth: width - bevel * 2, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 12,
  })
}

function drilledFlange(parent: Group, material: MeshStandardMaterial, center: Vector3, axis: Vector3,
  outer: number, width: number, boltOffset: number, boltHole: number, bevel = .0012, opening = bore) {
  const shape = new Shape()
  shape.absarc(0, 0, outer - bevel, 0, Math.PI * 2)
  hole(shape, 0, 0, opening + bevel)
  for (const x of [-boltOffset, boltOffset]) {
    for (const y of [-boltOffset, boltOffset]) hole(shape, x, y, boltHole + bevel)
  }
  const mesh = new Mesh(toCreasedNormals(plateGeometry(shape, width, bevel), Math.PI / 7), material)
  mesh.position.copy(center).addScaledVector(axis, -width / 2 + bevel)
  mesh.quaternion.setFromUnitVectors(forward, axis)
  mesh.name = 'Flange with four fastener bores'
  parent.add(mesh)
  return mesh
}

function leafGeometry(shape: Shape, depth: number) {
  const geometry = new ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 8 })
  const vertices = geometry.attributes.position
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i), y = vertices.getY(i)
    // The gasket land remains flat where the rolled outer lip changes depth.
    const rim = Math.min(1, Math.max(0, (Math.abs(x) - .231) / .008))
    vertices.setZ(i, vertices.getZ(i) + rim * .00135 * Math.sin((y * 27 + Math.abs(x) * 12) * Math.PI))
  }
  geometry.computeVertexNormals()
  return geometry
}

function carryingBar(root: Group, start: number, end: number) {
  const s = new Shape()
  s.moveTo(-carryFlangeHalf, carryFlangeBottom)
  s.lineTo(carryFlangeHalf, carryFlangeBottom)
  s.lineTo(carryFlangeHalf, carrySeatY)
  s.lineTo(carryWebHalf, carrySeatY)
  s.lineTo(carryWebHalf, 1.265)
  s.lineTo(-carryWebHalf, 1.265)
  s.lineTo(-carryWebHalf, carrySeatY)
  s.lineTo(-carryFlangeHalf, carrySeatY)
  s.closePath()
  const beam = new Mesh(plateGeometry(s, end - start), rail)
  beam.position.z = start
  beam.name = 'Upper carrying bar'
  root.add(beam)
}

function plateFrame(root: Group) {
  const frameBack = frontZ - .042, frameBevel = .004
  const pressureBack = -.2615, pressureFront = pressureBack + .043
  const rearColumnDepth = .064, rearColumnZ = -.447, rearColumnFront = rearColumnZ + rearColumnDepth / 2
  const rodRows = [.329, .572, .929, 1.168]
  const leafDepth = .0029, endSealDepth = .002, count = 38
  const front = outline(.570, 1.060, .044)
  const pressure = outline(.552, 1.033, .030, false, true)
  const pack = outline(.479, .980, .041, true, true)
  const lastLeaf = leafGeometry(outline(.479, .980, .041, true, true), leafDepth)
  for (const x of [-portX, portX]) {
    for (const y of [portBottom, portTop]) {
      hole(front, x, y - faceCenterY, bore + frameBevel)
      hole(pack, x, y - faceCenterY, bore + .004)
      for (const dx of [-.043, .043]) for (const dy of [-.043, .043]) {
        hole(front, x + dx, y + dy - faceCenterY, .0083 + frameBevel)
      }
    }
  }
  for (const x of [-.260, .260]) {
    for (const y of rodRows) {
      hole(front, x, y - faceCenterY, .008 + frameBevel)
      hole(pressure, x, y - faceCenterY, .008)
    }
  }
  const frame = new Mesh(plateGeometry(front, frontZ - frameBack, frameBevel), enamel)
  frame.name = 'Fixed frame plate with four open bores'
  frame.position.set(0, faceCenterY, frameBack + frameBevel)
  root.add(frame)

  const first = frameBack - endSealDepth - leafDepth, last = pressureFront + endSealDepth
  const pitch = (first - last) / (count - 1), channelDepth = pitch - leafDepth
  const pressed = leafGeometry(pack, leafDepth)
  const gasketOutline = outline(.458, .928, .039)
  gasketOutline.holes.push(new Path(outline(.430, .900, .034).getPoints(12).reverse()))
  const channelGasket = plateGeometry(gasketOutline, channelDepth)
  const endGasket = plateGeometry(gasketOutline, endSealDepth)
  const portGasketShape = new Shape()
  portGasketShape.absarc(0, 0, .036, 0, Math.PI * 2)
  hole(portGasketShape, 0, 0, .0289)
  const channelPortGasket = plateGeometry(portGasketShape, channelDepth)
  const alternatingPorts = new InstancedMesh(channelPortGasket, seal, (count - 1) * 2)
  alternatingPorts.name = 'Alternating port gaskets separate the two circuits'
  const portPlacement = new Matrix4()
  for (let i = 0; i < count; i++) {
    const closed = i === count - 1
    const leaf = new Mesh(closed ? lastLeaf : pressed, i % 4 === 3 ? plateAlternate : plateMetal)
    leaf.position.set(0, faceCenterY, first - i * pitch)
    if (i % 2) leaf.scale.x = -1
    leaf.name = closed ? 'Solid end plate that closes the four manifolds' : 'Pressed stainless plate'
    root.add(leaf)
    if (i > 0) {
      const edge = new Mesh(channelGasket, seal)
      edge.position.copy(leaf.position).z += leafDepth
      edge.name = 'Compressed perimeter gasket'
      root.add(edge)
      const blockedX = i % 2 ? portX : -portX
      alternatingPorts.setMatrixAt(2 * (i - 1), portPlacement.makeTranslation(blockedX, portBottom, edge.position.z))
      alternatingPorts.setMatrixAt(2 * (i - 1) + 1, portPlacement.makeTranslation(blockedX, portTop, edge.position.z))
    }
  }
  root.add(alternatingPorts)
  for (const z of [pressureFront, first + leafDepth]) {
    const edge = new Mesh(endGasket, seal)
    edge.position.set(0, faceCenterY, z)
    edge.name = 'End gasket against the frame'
    root.add(edge)
  }
  for (const x of [-portX, portX]) for (const y of [portBottom, portTop]) {
    ring(root, seal, point(x, y, frameBack - endSealDepth / 2), forward, .036, bore, endSealDepth)
  }
  const follower = new Mesh(plateGeometry(pressure, pressureFront - pressureBack), enamel)
  follower.name = 'Movable pressure plate with rail seats'
  follower.position.set(0, faceCenterY, pressureBack)
  root.add(follower)

  carryingBar(root, rearColumnFront, frameBack)
  box(root, rail, 0, guideY, (rearColumnFront + frameBack) / 2, guideHalf * 2, guideHeight,
    frameBack - rearColumnFront, 0).name = 'Lower guide bar'
  box(root, enamel, 0, .702, rearColumnZ, .105, 1.135, rearColumnDepth, .006).name = 'Rear supporting column'
  box(root, enamel, 0, deckTop + .013, rearColumnZ, .240, .026, .238, .008).name = 'Rear column foot'
  box(root, rail, 0, .121, rearColumnZ, .140, .130, .091, .008)
  for (const x of [-.075, .075]) fasten(root, point(x, deckTop + .030, -.493), up, .010, .009)

  for (const x of [-.260, .260]) {
    for (const y of rodRows) {
      fasten(root, point(x, y, -.073), forward, .007, .424, brushed, 16).name = 'Tie rod'
      for (const z of [frontZ, pressureBack]) {
        const sign = z > 0 ? 1 : -1
        ring(root, brushed, point(x, y, z + sign * .003), forward, .017, .007, .006)
        fasten(root, point(x, y, z + sign * .013), forward, .015, .014)
      }
    }
  }
  for (const x of [-.204, .204]) {
    box(root, enamel, x, .169, .061, .114, .174, .119, .011)
    box(root, rail, x, deckTop + .014, .062, .176, .028, .243, .008)
    for (const z of [-.028, .152]) fasten(root, point(x, deckTop + .033, z), up, .010, .010)
  }
}

function portConnection(root: Group, x: number, y: number, side: Side) {
  const offset = .043, clearance = .0083
  drilledFlange(root, color[side], point(x, y, frontZ + .002), forward, .071, .004, offset, clearance, .0003)
  drilledFlange(root, brushed, point(x, y, frontZ + .013), forward, .074, .018, offset, clearance)
  for (const dx of [-.043, .043]) for (const dy of [-.043, .043]) {
    const bolt = point(x + dx, y + dy, frontZ + .018)
    fasten(root, bolt.clone().addScaledVector(forward, -.00975), forward, .0075, .0585, fastener, 16).name = 'Frame port stud'
    ring(root, machined, bolt.clone().addScaledVector(forward, .006), forward, .0135, .0075, .004)
    fasten(root, bolt.clone().addScaledVector(forward, .013), forward, .0105, .010)
  }
  const flangeFace = frontZ + .022
  const shoulder = socketStart - flangeFace
  const tip = shoulder + socketEngagement
  turned(root, machined, point(x, y, flangeFace), forward, [
    [0, bore], [0, .053], [.011, .048], [.021, .038],
    [shoulder, pipeRadius], [shoulder + .001, .0287], [tip, .0287], [tip, bore], [0, bore],
  ]).name = 'Weld-neck port adapter'
  ring(root, brushed, point(x, y, socketStart), forward, pipeRadius + .0011, pipeRadius - .0003, .0036).name = 'Socket shoulder weld'
}

function linerPath(path: PipePath, entryInset: number, exitInset: number) {
  if (!entryInset && !exitInset) return path
  const sections = path instanceof LineCurve3 ? [path] : path.curves
  const liner = new CurvePath<Vector3>()
  for (const [index, section] of sections.entries()) {
    if (section instanceof LineCurve3) {
      const tangent = section.getTangent(0)
      const from = section.v1.clone().addScaledVector(tangent, index === 0 ? entryInset : 0)
      const to = section.v2.clone().addScaledVector(tangent, index === sections.length - 1 ? -exitInset : 0)
      liner.add(new LineCurve3(from, to))
    } else liner.add(section)
  }
  return liner
}

function pipe(root: Group, path: PipePath, entryInset = 0, exitInset = 0) {
  const divisions = Math.ceil(path.getLength() / .010) + 8
  const mesh = new Mesh(new TubeGeometry(path, divisions, pipeRadius, 32, false), steel)
  mesh.name = 'Stainless pipe'
  // A fitting already supplies the bore through its insertion length.
  const lining = new Mesh(new TubeGeometry(linerPath(path, entryInset, exitInset), divisions, bore, 24, false), pipeLining)
  lining.name = 'Visible wall inside pipe bore'
  root.add(mesh, lining)
}

function bentPipe(root: Group, start: Vector3, finish: Vector3, sign: number, terminal: boolean) {
  const sweep = .115, handle = .55228475 * sweep
  const incoming = point(start.x, start.y, runZ - sweep)
  const outgoing = point(start.x + sweep * sign, start.y, runZ)
  const path = new CurvePath<Vector3>()
  path.add(new LineCurve3(start, incoming))
  path.add(new CubicBezierCurve3(incoming, incoming.clone().addScaledVector(forward, handle),
    outgoing.clone().addScaledVector(across, -sign * handle), outgoing))
  path.add(new LineCurve3(outgoing, finish))
  pipe(root, path, socketEngagement, terminal ? endCollarWidth / 2 : 0)
  // Both welded seams mark the manufactured elbow ends.
  ring(root, brushed, incoming, forward, pipeRadius + .0011, pipeRadius - .0003, .0034)
  ring(root, brushed, outgoing, across, pipeRadius + .0011, pipeRadius - .0003, .0034)
}

function arrow(root: Group, position: Vector3, side: Side, sign: number) {
  // Wrap the printed arrow around the tube rather than mounting a plate above it.
  const radius = pipeRadius + .0007
  const vertices: number[] = [], indices: number[] = []
  function strip(halfWidth: number, from: number, to: (y: number) => number) {
    const first = vertices.length / 3
    for (let step = 0; step <= 8; step++) {
      const y = halfWidth * (step / 4 - 1)
      const angle = Math.PI / 4 + y / radius
      const radialY = Math.sin(angle) * radius, radialZ = Math.cos(angle) * radius
      vertices.push(from, radialY, radialZ, to(y), radialY, radialZ)
      if (step > 0) {
        const a = first + (step - 1) * 2
        indices.push(a, a + 1, a + 3, a, a + 3, a + 2)
      }
    }
  }
  strip(.010, -.041, () => .004)
  strip(.020, .004, y => .043 - 1.95 * Math.abs(y))
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  const mesh = new Mesh(geometry, color[side])
  mesh.position.copy(position)
  mesh.scale.x = sign
  root.add(mesh)
}

function pipeStandard(root: Group, sign: number) {
  const x = sign * 1.058, z = .525
  box(root, enamel, x, .574, z, .042, 1.022, .046, .006).name = 'Pipe stand'
  box(root, rail, x, deckTop + .011, z, .145, .022, .130, .006)
  for (const dx of [-.043, .043]) fasten(root, point(x + dx, deckTop + .026, z), up, .009, .008)
  for (const y of [portBottom, portTop]) {
    const supportY = y - pipeRadius - .010
    box(root, enamel, x, supportY, (z + runZ) / 2, .037, .018, z - runZ + .037, .004)
    ring(root, seal, point(x, y, runZ), across, pipeRadius + .005, pipeRadius - .001, .024)
    ring(root, rail, point(x, y, runZ), across, pipeRadius + .009, pipeRadius + .004, .018)
  }
}

function cableGland(parent: Group, base: Vector3, axis: Vector3) {
  fasten(parent, base, axis, .012, .005, seal, 20)
  fasten(parent, base.clone().addScaledVector(axis, .006), axis, .0123, .010)
  fasten(parent, base.clone().addScaledVector(axis, .015), axis, .010, .010, machined)
  ring(parent, seal, base.clone().addScaledVector(axis, .020), axis, .0075, .0044, .003)
  return base.clone().addScaledVector(axis, .021)
}

function cable(parent: Group, route: Curve<Vector3>, radius: number, surface: MeshStandardMaterial, name: string) {
  const lead = new Mesh(new TubeGeometry(route, 38, radius, 10, false), surface)
  lead.name = name
  parent.add(lead)
}

function instrumentSupports(parent: Group) {
  for (const sign of [-1, 1]) {
    const x = junctionX * sign
    box(parent, rail, x, deckTop + .008, wirewayZ, .112, .016, .091, .004)
    box(parent, enamel, x, .641, wirewayZ, .030, 1.14, .036, .003)
    box(parent, casting, x, .725, wirewayZ + .023, .081, .110, .049, .006).name = 'Local terminal enclosure'
    box(parent, rail, x, .725, wirewayZ + .050, .073, .102, .008, .003)
    for (const dx of [-.026, .026]) for (const dy of [-.040, .040])
      fasten(parent, point(x + dx, .725 + dy, wirewayZ + .055), forward, .003, .003, fastener, 8)
    for (const y of [portBottom, portTop]) {
      const lo = wirewayEntry
      const width = junctionX - lo
      const at = y + wirewayHeight
      box(parent, rail, sign * (lo + width / 2), at, wirewayZ, width, .027, .026, .002).name = 'Enclosed instrument wireway'
      box(parent, enamel, sign * (lo + width / 2), at, wirewayZ + .014, width, .025, .004, .001)
      ring(parent, seal, point(sign * lo, at, wirewayZ), across, .009, .0046, .004)
      box(parent, rail, x, at - .023, wirewayZ + .003, .067, .016, .047, .002)
    }
  }
}

function tempSensor(root: Group, wiring: Group, origin: Vector3, side: Side, sign: number): Target {
  const part = new Group()
  part.position.copy(origin)
  part.name = 'Temperature transmitter and thermowell'
  root.add(part)
  // A strapped sleeve depicts the welded branch and the immersed socket.
  ring(part, brushed, point(0, 0, 0), forward, pipeRadius + .003, pipeRadius - .0002, .054).name = 'External thermowell reinforcing sleeve'
  turned(part, brushed, point(0, 0, 0), up, [
    [-.001, .002], [-.001, .0075], [.023, .009], [.030, .019], [.038, .016], [.043, .013], [.043, 0],
  ])
  fasten(part, point(0, .044, 0), up, .016, .011, machined)
  fasten(part, point(0, .061, 0), up, .011, .027, machined, 24)
  ring(part, color[side], point(0, .068, 0), up, .0135, .0107, .007)
  turned(part, casting, point(0, 0, 0), up, [
    [.071, 0], [.071, .019], [.075, .027], [.083, .033], [.107, .035],
    [.111, .034], [.114, .030], [.114, 0],
  ])
  ring(part, fastener, point(0, .108, 0), up, .036, .031, .004)
  turned(part, enamel, point(0, 0, 0), up, [
    [.109, 0], [.109, .035], [.120, .035], [.126, .030], [.128, .023], [.128, 0],
  ])
  const socket = cableGland(part, point(sign * .033, .093, 0), point(sign, 0, 0)).add(origin)
  const entry = point(sign * wirewayEntry, origin.y + wirewayHeight, wirewayZ)
  const bend = point(sign * .309, socket.y - .031, .191)
  const drop = new CurvePath<Vector3>()
  drop.add(new CubicBezierCurve3(socket, socket.clone().add(point(sign * .045, 0, 0)),
    point(sign * .292, bend.y, .225), bend))
  drop.add(new CubicBezierCurve3(bend, point(sign * .327, bend.y, .156),
    entry.clone().add(point(-sign * .048, 0, 0)), entry.clone().add(point(sign * .002, 0, 0))))
  cable(wiring, drop, .0043, signalJacket, 'Temperature transmitter signal lead')
  return {
    part, side,
    anchors: [point(0, .111, .004), point(0, .090, .018), point(0, .046, .002)].map(offset => origin.clone().add(offset)),
    center: origin.clone().add(point(sign * .022, .044, -.033)), size: point(.407, .280, .320),
  }
}

const meterHalf = .107

function flowSensor(root: Group, wiring: Group, origin: Vector3, side: Side): Target {
  const part = new Group()
  part.position.copy(origin)
  part.name = 'Flanged inline electromagnetic flow sensor and transmitter'
  root.add(part)
  turned(part, casting, point(0, 0, 0), across, [
    [-.091, bore], [-.091, pipeRadius], [-.063, pipeRadius], [-.052, .039],
    [-.039, .052], [.039, .052], [.052, .039], [.063, pipeRadius],
    [.091, pipeRadius], [.091, bore], [-.091, bore],
  ]).name = 'Continuous flowmeter body bore'
  for (const sign of [-1, 1]) {
    drilledFlange(part, brushed, point(sign * .083, 0, 0), across, .052, .016, .027, .0055, .0012, .02925)
    ring(part, seal, point(sign * .092, 0, 0), across, .032, bore, .002)
    drilledFlange(part, machined, point(sign * .100, 0, 0), across, .053, .014, .027, .0055)
    for (const y of [-.027, .027]) for (const z of [-.027, .027]) {
      fasten(part, point(sign * .092, y, z), across, .005, .042, fastener, 16)
      for (const [washer, head] of [[.07375, .0675], [.10825, .1145]]) {
        ring(part, brushed, point(sign * washer, y, z), across, .0078, .005, .0025).name = 'Flowmeter flange washer'
        fasten(part, point(sign * head, y, z), across, .0077, .010).name = 'Seated flowmeter flange nut'
      }
    }
  }
  fasten(part, point(0, .058, 0), up, .026, .027, brushed, 20)
  box(part, casting, 0, .107, 0, .102, .072, .085, .016)
  box(part, brushed, 0, .108, .043, .084, .056, .012, .009)
  box(part, display, 0, .109, .050, .066, .029, .004, .002)
  box(part, color[side], 0, .087, .050, .051, .006, .004, .002)
  const rear = point(0, 0, -1)
  for (const [offset, surface, name] of [
    [-.022, jacket, 'Flowmeter supply lead'], [.022, signalJacket, 'Flowmeter signal lead'],
  ] as const) {
    const socket = cableGland(part, point(offset, .104, -.041), rear).add(origin)
    const entry = point(socket.x, origin.y + wirewayHeight, wirewayZ + .016)
    ring(wiring, seal, entry, forward, .009, .0046, .004)
    cable(wiring, new CubicBezierCurve3(socket, socket.clone().add(point(0, 0, -.086)),
      entry.clone().add(point(0, 0, .065)), entry.clone().add(point(0, 0, -.003))), .0043, surface, name)
  }
  return {
    part, side,
    anchors: [point(0, .109, .049), point(0, .026, .033), point(0, .127, -.015)].map(offset => origin.clone().add(offset)),
    center: origin.clone().add(point(0, .047, .003)), size: point(.432, .256, .205),
  }
}

export function createModel() {
  const root = new Group()
  root.name = 'Four-port example counterflow plate heat exchanger'
  box(root, casting, 0, .024, .079, 2.453, .048, 1.264, .018)
  box(root, deck, 0, .052, .079, 2.436, .022, 1.245, .012)
  const exchangerPart = new Group()
  exchangerPart.name = 'Plate heat exchanger frame and plate pack'
  root.add(exchangerPart)
  plateFrame(exchangerPart)
  const exchanger = { part: exchangerPart, center: point(0, .69, -.09), size: point(.75, 1.22, .61) }

  const components = {} as Record<PointId, Target>
  const wiring = new Group()
  wiring.name = 'Local instrument wiring'
  root.add(wiring)
  instrumentSupports(wiring)
  const routes = [
    { sign: 1, y: portTop, side: 'cabinet', into: true, temp: 'TT-22' },
    { sign: 1, y: portBottom, side: 'cabinet', into: false, temp: 'TT-21', meter: 'FT-21' },
    { sign: -1, y: portBottom, side: 'facility', into: true, temp: 'TT-31' },
    { sign: -1, y: portTop, side: 'facility', into: false, temp: 'TT-32', meter: 'FT-31' },
  ] as const satisfies ReadonlyArray<{ sign: 1 | -1; y: number; side: Side; into: boolean; temp: PointId; meter?: PointId }>
  for (const route of routes) {
    const { sign, y, side, into, temp } = route
    const x = portX * sign
    const meterX = .806 * sign
    const hasMeter = 'meter' in route
    const tail = point(endX * sign, y, runZ)
    portConnection(root, x, y, side)
    bentPipe(root, point(x, y, socketStart), hasMeter ? point(meterX - meterHalf * sign, y, runZ) : tail, sign, !hasMeter)
    components[temp] = tempSensor(root, wiring, point(x, y, .249), side, sign)
    if (hasMeter) {
      const center = point(meterX, y, runZ)
      components[route.meter] = flowSensor(root, wiring, center, side)
      pipe(root, new LineCurve3(point(meterX + meterHalf * sign, y, runZ), tail), 0, endCollarWidth / 2)
    }
    const stripe = point(sign * (hasMeter ? .493 : .635), y, runZ)
    ring(root, color[side], stripe, across, pipeRadius + .0017, pipeRadius - .0004, .027)
    arrow(root, stripe.clone().add(point((into ? -.072 : .054) * sign, 0, 0)), side, into ? -sign : sign)
    ring(root, machined, tail, across, .044, bore, endCollarWidth).name = 'Continuation flange'
  }
  for (const sign of [-1, 1]) pipeStandard(root, sign)
  for (const [id, { part }] of Object.entries(components)) part.userData.focusTarget = id
  return { root, components, exchanger }
}

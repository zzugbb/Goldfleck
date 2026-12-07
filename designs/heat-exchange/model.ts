import {
  BoxGeometry, BufferGeometry, CubicBezierCurve3, CurvePath, CylinderGeometry, ExtrudeGeometry,
  Float32BufferAttribute, Group, LatheGeometry, LineCurve3, Mesh, MeshPhysicalMaterial, MeshStandardMaterial,
  Path, Shape, TubeGeometry, Vector2, Vector3,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import type { PointId } from './data'

type Side = 'cabinet' | 'facility'
type Profile = ReadonlyArray<readonly [distance: number, radius: number]>
type Target = { part: Group; anchors: Vector3[]; center: Vector3; size: Vector3; side: Side }

const point = (x: number, y: number, z: number) => new Vector3(x, y, z)
const up = point(0, 1, 0), across = point(1, 0, 0), forward = point(0, 0, 1)
const pipeRadius = .03015
const bore = .025
const frontZ = .122
const runZ = .435
const endX = 1.185
const deckTop = .063

const steel = new MeshStandardMaterial({ color: '#9ba6a9', metalness: .89, roughness: .30 })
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

function outline(width: number, height: number, radius: number, pressEdges = false) {
  const x = width / 2, y = height / 2
  const s = new Shape()
  s.moveTo(-x + radius, -y)
  s.lineTo(x - radius, -y)
  s.quadraticCurveTo(x, -y, x, -y + radius)
  if (pressEdges) {
    for (let i = 1; i < 49; i++) s.lineTo(x - (i % 2) * .0023, -y + radius + (height - 2 * radius) * i / 49)
  }
  s.lineTo(x, y - radius)
  s.quadraticCurveTo(x, y, x - radius, y)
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

const faceCenterY = .750
const portX = .163
const portTop = 1.070
const portBottom = .430

function plateFrame(root: Group) {
  // An open, four-bore frame plate sits in front of the compressed plate pack.
  const front = outline(.570, 1.060, .044)
  const pack = outline(.479, .980, .041, true)
  for (const x of [-portX, portX]) {
    for (const y of [portBottom, portTop]) {
      hole(front, x, y - faceCenterY, bore)
      hole(pack, x, y - faceCenterY, bore + .004)
      for (const dx of [-.043, .043]) for (const dy of [-.043, .043]) {
        hole(front, x + dx, y + dy - faceCenterY, .008)
      }
    }
  }
  const frame = new Mesh(new ExtrudeGeometry(front, {
    depth: .034, bevelSize: .004, bevelThickness: .004, bevelSegments: 2, curveSegments: 16,
  }), enamel)
  frame.name = 'Fixed frame plate with four open bores'
  frame.position.set(0, faceCenterY, frontZ - .038)
  root.add(frame)

  const pitch = .00805, count = 38, rearZ = -.2615
  const pressed = new ExtrudeGeometry(pack, {
    depth: .0029, bevelSize: .0008, bevelThickness: .0007, bevelSegments: 1, curveSegments: 8,
  })
  const vertices = pressed.attributes.position
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i), y = vertices.getY(i)
    const lateral = Math.min(1, Math.max(0, (Math.abs(x) - .20) / .025))
    vertices.setZ(i, vertices.getZ(i) + lateral * .0015 * Math.sin((y * 27 + Math.abs(x) * 12) * Math.PI))
  }
  pressed.computeVertexNormals()
  const gasketOutline = outline(.471, .972, .038)
  gasketOutline.holes.push(new Path(outline(.451, .952, .035).getPoints(12).reverse()))
  const gasket = new ExtrudeGeometry(gasketOutline, { depth: pitch - .0018, bevelEnabled: false, curveSegments: 12 })
  for (let i = 0; i < count; i++) {
    const leaf = new Mesh(pressed, i % 4 === 3 ? plateAlternate : plateMetal)
    leaf.position.set(0, faceCenterY, .088 - (i + 1) * pitch)
    if (i % 2) leaf.scale.x = -1
    leaf.name = 'Pressed stainless plate'
    root.add(leaf)
    if (i > 0) {
      const edge = new Mesh(gasket, seal)
      edge.position.copy(leaf.position).z += .002
      root.add(edge)
    }
  }
  box(root, enamel, 0, .75, -.240, .552, 1.033, .043, .018).name = 'Movable pressure plate'
  box(root, rail, 0, 1.247, -.178, .081, .044, .575, .004).name = 'Upper carrying bar'
  box(root, rail, 0, .256, -.182, .058, .041, .570, .004).name = 'Lower guide bar'
  box(root, enamel, 0, .697, -.447, .105, 1.115, .064, .009).name = 'Rear supporting column'
  box(root, enamel, 0, deckTop + .013, -.447, .240, .026, .238, .008).name = 'Rear column foot'
  box(root, rail, 0, .121, -.447, .140, .130, .091, .008)
  for (const x of [-.075, .075]) fasten(root, point(x, deckTop + .030, -.493), up, .010, .009)

  for (const x of [-.260, .260]) {
    for (const y of [.329, .572, .929, 1.168]) {
      fasten(root, point(x, y, -.073), forward, .007, .424, brushed, 16).name = 'Tie rod'
      for (const z of [frontZ, rearZ]) {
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
  ring(root, color[side], point(x, y, frontZ + .002), forward, .071, bore, .004)
  ring(root, brushed, point(x, y, frontZ + .013), forward, .074, bore, .018)
  for (const dx of [-.043, .043]) for (const dy of [-.043, .043]) {
    const bolt = point(x + dx, y + dy, frontZ + .018)
    fasten(root, bolt, forward, .0075, .039, fastener, 16)
    ring(root, machined, bolt.clone().addScaledVector(forward, .006), forward, .0135, .0075, .004)
    fasten(root, bolt.clone().addScaledVector(forward, .013), forward, .0105, .010)
  }
  turned(root, machined, point(x, y, frontZ + .021), forward, [
    [0, bore], [0, .053], [.012, .048], [.022, .038],
    [.049, pipeRadius], [.059, pipeRadius], [.059, bore], [0, bore],
  ]).name = 'Weld-neck port adapter'
}

function pipe(root: Group, path: CurvePath<Vector3> | LineCurve3) {
  const mesh = new Mesh(new TubeGeometry(path, Math.ceil(path.getLength() / .010) + 8, pipeRadius, 32, false), steel)
  mesh.name = 'Stainless pipe'
  root.add(mesh)
}

function bentPipe(root: Group, start: Vector3, finish: Vector3, sign: number) {
  const sweep = .115, handle = .55228475 * sweep
  const incoming = point(start.x, start.y, runZ - sweep)
  const outgoing = point(start.x + sweep * sign, start.y, runZ)
  const path = new CurvePath<Vector3>()
  path.add(new LineCurve3(start, incoming))
  path.add(new CubicBezierCurve3(incoming, incoming.clone().addScaledVector(forward, handle),
    outgoing.clone().addScaledVector(across, -sign * handle), outgoing))
  path.add(new LineCurve3(outgoing, finish))
  pipe(root, path)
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

function tempSensor(root: Group, origin: Vector3, side: Side, sign: number): Target {
  const part = new Group()
  part.position.copy(origin)
  part.name = 'Temperature transmitter and thermowell'
  root.add(part)
  // A strapped sleeve depicts the welded branch and the immersed socket.
  ring(part, brushed, point(0, 0, 0), forward, pipeRadius + .003, bore, .054)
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
  const gland = point(sign * .033, .093, 0), glandAxis = point(sign, 0, 0)
  fasten(part, gland.clone().addScaledVector(glandAxis, .007), glandAxis, .012, .017, fastener)
  fasten(part, gland.clone().addScaledVector(glandAxis, .017), glandAxis, .009, .010, seal, 16)
  return {
    part, side,
    anchors: [point(0, .111, .004), point(0, .090, .018), point(0, .046, .002)].map(offset => origin.clone().add(offset)),
    center: origin.clone().add(point(sign * .022, .044, -.033)), size: point(.407, .280, .320),
  }
}

const meterHalf = .107

function flowSensor(root: Group, origin: Vector3, side: Side): Target {
  const part = new Group()
  part.position.copy(origin)
  part.name = 'Flanged inline electromagnetic flow sensor and transmitter'
  root.add(part)
  turned(part, casting, point(0, 0, 0), across, [
    [-.089, bore], [-.089, pipeRadius], [-.063, pipeRadius], [-.052, .039],
    [-.039, .052], [.039, .052], [.052, .039], [.063, pipeRadius],
    [.089, pipeRadius], [.089, bore], [-.089, bore],
  ])
  for (const sign of [-1, 1]) {
    ring(part, brushed, point(sign * .083, 0, 0), across, .052, bore, .016)
    ring(part, seal, point(sign * .092, 0, 0), across, .046, bore, .002)
    ring(part, machined, point(sign * .100, 0, 0), across, .053, bore, .014)
    for (const y of [-.027, .027]) for (const z of [-.027, .027]) {
      fasten(part, point(sign * .092, y, z), across, .005, .042, fastener, 16)
      fasten(part, point(sign * .067, y, z), across, .0077, .010)
      fasten(part, point(sign * .114, y, z), across, .0077, .010)
    }
  }
  fasten(part, point(0, .058, 0), up, .026, .027, brushed, 20)
  box(part, casting, 0, .107, 0, .102, .072, .085, .016)
  box(part, brushed, 0, .108, .043, .084, .056, .012, .009)
  box(part, display, 0, .109, .050, .066, .029, .004, .002)
  box(part, color[side], 0, .087, .050, .051, .006, .004, .002)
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
  plateFrame(root)

  const components = {} as Record<PointId, Target>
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
    bentPipe(root, point(x, y, frontZ + .070), hasMeter ? point(meterX - meterHalf * sign, y, runZ) : tail, sign)
    components[temp] = tempSensor(root, point(x, y, .249), side, sign)
    if (hasMeter) {
      const center = point(meterX, y, runZ)
      components[route.meter] = flowSensor(root, center, side)
      pipe(root, new LineCurve3(point(meterX + meterHalf * sign, y, runZ), tail))
    }
    const stripe = point(sign * (hasMeter ? .493 : .635), y, runZ)
    ring(root, color[side], stripe, across, pipeRadius + .0017, pipeRadius - .0004, .027)
    arrow(root, stripe.clone().add(point((into ? -.072 : .054) * sign, 0, 0)), side, into ? -sign : sign)
    ring(root, machined, tail, across, .044, bore, .021).name = 'Continuation flange'
  }
  for (const sign of [-1, 1]) pipeStandard(root, sign)
  for (const [id, { part }] of Object.entries(components)) part.userData.focusTarget = id
  return { root, components }
}

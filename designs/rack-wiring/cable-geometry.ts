import {
  BoxGeometry, CurvePath, CylinderGeometry, Group, LineCurve3, Mesh, MeshStandardMaterial,
  QuadraticBezierCurve3, TubeGeometry, Vector3,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { families, type Plug, type Position, type Wire } from './wiring.ts'

const plugSize = {
  osfp: [.022, .011, .049],
  qsfp: [.017, .009, .043],
  rj45: [.011, .008, .026],
} as const
const chassis = new MeshStandardMaterial({ color: '#979b9c', metalness: .7, roughness: .28 })
const boot = new MeshStandardMaterial({ color: '#252828', metalness: .12, roughness: .64 })

function connector(at: Position, type: Plug, material: MeshStandardMaterial) {
  const [width, height, depth] = plugSize[type]
  const group = new Group()
  group.position.set(...at)
  const body = new Mesh(
    new RoundedBoxGeometry(width, height, depth, 2, .0014),
    type === 'rj45' ? boot : chassis,
  )
  body.position.z = depth / 2 - .001
  group.add(body)
  const collar = new Mesh(new RoundedBoxGeometry(width * .86, height * .84, .012, 2, .0014), boot)
  collar.position.z = depth + .004
  group.add(collar)
  const collarRing = new Mesh(new BoxGeometry(width * .87, height * .85, .003), material)
  collarRing.position.z = depth + .0055
  group.add(collarRing)
  return { group, tip: new Vector3(at[0], at[1], at[2] + depth + .01) }
}

export function roundedPath(points: Vector3[], bendRadius: number) {
  const result = new CurvePath<Vector3>()
  let before = points[0]
  for (let i = 1; i < points.length - 1; i++) {
    const corner = points[i]
    const after = points[i + 1]
    const radius = Math.min(bendRadius, before.distanceTo(corner) * .45, corner.distanceTo(after) * .45)
    const entry = corner.clone().addScaledVector(before.clone().sub(corner).normalize(), radius)
    const exit = corner.clone().addScaledVector(after.clone().sub(corner).normalize(), radius)
    result.add(new LineCurve3(before, entry))
    result.add(new QuadraticBezierCurve3(entry, corner, exit))
    before = exit
  }
  result.add(new LineCurve3(before, points[points.length - 1]))
  return result
}

export function createCable(wire: Wire, layer = 0, trayHandoff?: Position) {
  const color = families[wire.family].color
  const material = new MeshStandardMaterial({ color, roughness: .49, metalness: .03 })
  const ends = new Group()
  const start = connector(wire.start, wire.plug, material)
  ends.add(start.group)

  // The sample risers sit just outside the side panels. These are illustrative
  // cable routes on top of the CAD, measured plug positions stay at the model.
  const rank = wire.end ? wire.lane + 2 : wire.lane
  const laneX = wire.side * (.346 + .013 * rank + (layer % 3) * .0062) + .026
  const turnZ = wire.end ? .792 + wire.lane * .025 : .693 + wire.lane * .014
  const laneZ = (wire.end ? .787 + wire.lane * .025 : .781 + wire.lane * .014) + Math.floor(layer / 3) * .0062
  const sweepY = start.tip.y - .039 - .004 * (wire.lane % 3) - .002 * (layer % 3)
  const points = [
    start.tip,
    new Vector3(start.tip.x, start.tip.y, turnZ),
    new Vector3(start.tip.x + (laneX - start.tip.x) * .56, sweepY, turnZ + .022),
    new Vector3(laneX, sweepY, laneZ),
    new Vector3(laneX, start.tip.y + .028, laneZ),
  ]
  let terminal: Vector3
  if (wire.end) {
    const end = connector(wire.end, wire.plug, material)
    ends.add(end.group)
    terminal = new Vector3(...wire.end)
    points.push(
      new Vector3(laneX, end.tip.y + .021, laneZ),
      new Vector3(end.tip.x, end.tip.y, laneZ),
      end.tip,
    )
  } else {
    const roof = trayHandoff ? 2.415 + wire.lane * .006 : 2.439 + wire.lane * .009 + (layer % 3) * .0062
    terminal = trayHandoff
      ? new Vector3(...trayHandoff)
      : new Vector3(wire.side * (.67 + .012 * wire.lane + Math.floor(layer / 3) * .005), roof, laneZ)
    points.push(new Vector3(laneX, roof, laneZ))
    if (trayHandoff) points.push(new Vector3(laneX, roof, terminal.z), new Vector3(terminal.x, roof, terminal.z))
    points.push(terminal)
    if (!layer && !trayHandoff) {
      const edge = new Mesh(new CylinderGeometry(.006, .006, .013, 12), boot)
      edge.rotation.z = Math.PI / 2
      edge.position.copy(terminal)
      ends.add(edge)
    }
  }
  const curve = roundedPath(points, wire.plug === 'rj45' ? .032 : .053)
  const tube = new Mesh(new TubeGeometry(curve, layer ? 66 : 96, wire.plug === 'rj45' ? .0031 : .0028, layer ? 6 : 10), material)
  const group = new Group()
  group.add(ends, tube)
  return { wire, color, group, material, terminal, samples: layer ? [] : curve.getSpacedPoints(100) }
}

export function cableSupports() {
  const support = new Group()
  const steel = new MeshStandardMaterial({ color: '#454a4a', metalness: .65, roughness: .38 })
  const add = (size: Position, at: Position, material: MeshStandardMaterial) => {
    const mesh = new Mesh(new BoxGeometry(...size), material)
    mesh.position.set(...at)
    support.add(mesh)
  }
  // One rack-top ladder section and its riser ties form the handoff to the room.
  for (const z of [.747, .905]) add([1.34, .018, .012], [.026, 2.407, z], steel)
  for (let step = -6; step <= 6; step++) {
    add([.018, .008, .151], [.026 + step * .101, 2.402, .826], steel)
  }
  for (const side of [-1, 1]) {
    add([.018, 1.86, .032], [.026 + side * .319, 1.433, .722], steel)
    for (const y of [.56, .91, 1.18, 1.52, 1.854, 2.15, 2.34]) {
      add([.132, .013, .096], [.026 + side * .374, y, .792], boot)
    }
    add([.036, .095, .098], [.026 + side * .281, 2.361, .749], steel)
  }
  return support
}

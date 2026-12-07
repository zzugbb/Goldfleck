import {
  CylinderGeometry, ExtrudeGeometry, Group, LatheGeometry, Mesh, MeshPhysicalMaterial, MeshStandardMaterial,
  Shape, SphereGeometry, Vector2,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

// Ranger WQ81F product photograph, scaled to a 1 in sanitary tube and 50.5 mm ferrule.
// The published page does not give model-specific face-to-face and handle dimensions.
export const valveDimensions = {
  faceToFace: .124,
  pipeEndX: .072,
  tubeRadius: .0127,
  boreRadius: .01105,
  ferruleRadius: .02525,
  handleReach: .145,
} as const

export type ValvePosition = 'open' | 'closed' | 'unknown'

const forged = new MeshStandardMaterial({ color: '#c4c7c6', metalness: .94, roughness: .31 })
const machined = new MeshStandardMaterial({ color: '#cdd2d3', metalness: .98, roughness: .22 })
const polished = new MeshStandardMaterial({ color: '#d9dcdd', metalness: .98, roughness: .15 })
const clampSteel = new MeshStandardMaterial({ color: '#b4b9bc', metalness: .88, roughness: .32 })
const seal = new MeshStandardMaterial({ color: '#333735', roughness: .88 })
const seat = new MeshStandardMaterial({ color: '#d3d0c0', roughness: .59 })
const gripMaterial = new MeshPhysicalMaterial({ color: '#1662b8', roughness: .38, clearcoat: .13, clearcoatRoughness: .42 })

type Profile = ReadonlyArray<readonly [axis: number, radius: number]>

function turned(parent: Group, material: MeshStandardMaterial, profile: Profile,
  axis: 'x' | 'y' = 'x', from = 0, span = Math.PI * 2) {
  const mesh = new Mesh(new LatheGeometry(profile.map(([axial, radial]) => new Vector2(radial, axial)), 64, from, span), material)
  if (axis === 'x') mesh.rotation.z = -Math.PI / 2
  parent.add(mesh)
  return mesh
}

function block(parent: Group, material: MeshStandardMaterial, x: number, y: number, z: number,
  width: number, height: number, depth: number, bevel: number) {
  const mesh = new Mesh(new RoundedBoxGeometry(width, height, depth, 3, bevel), material)
  mesh.position.set(x, y, z)
  parent.add(mesh)
  return mesh
}

function pin(parent: Group, material: MeshStandardMaterial, x: number, y: number, z: number,
  radius: number, height: number, sides = 24) {
  const mesh = new Mesh(new CylinderGeometry(radius, radius, height, sides), material)
  mesh.position.set(x, y, z)
  parent.add(mesh)
  return mesh
}

function plate(parent: Group, shape: Shape, material: MeshStandardMaterial, y: number, thickness: number, bevel: number) {
  const mesh = new Mesh(new ExtrudeGeometry(shape, {
    depth: thickness, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 12,
  }), material)
  mesh.rotation.x = -Math.PI / 2
  mesh.position.y = y
  parent.add(mesh)
  return mesh
}

function buildBody(body: Group) {
  const { faceToFace, tubeRadius, ferruleRadius, boreRadius } = valveDimensions
  const face = faceToFace / 2
  const core = turned(body, forged, [
    [-face, .0247], [-.06148, ferruleRadius], [-.0591, ferruleRadius], [-.05855, .0245],
    [-.05375, .0141], [-.0522, tubeRadius], [-.0340, tubeRadius],
    [-.0316, .0133], [-.0302, .01495], [-.0252, .01585], [-.0228, .01585],
    [-.02075, .0201], [-.01865, .02175], [-.0158, .02205], [.0186, .02205],
    [.02035, .0215], [.02265, .0197], [.02265, boreRadius], [.0162, boreRadius],
    [.0126, .0124], [.0083, .0174], [-.0085, .0174], [-.0135, .0124],
    [-.0167, boreRadius], [-face, boreRadius], [-face, .0247],
  ])
  core.name = 'Forged valve body and fixed inlet'
  const collar = turned(body, machined, [
    [.02295, .0197], [.02345, .02015], [.026, .02015], [.027, .01925],
    [.0286, .0163], [.0306, .0146], [.0324, tubeRadius], [.0523, tubeRadius],
    [.0538, .01395], [.0585, .0245], [.0591, ferruleRadius], [.06148, ferruleRadius],
    [face, .0247], [face, boreRadius], [.02295, boreRadius], [.02295, .0197],
  ])
  collar.name = 'Removable valve end cap'
  turned(body, seal, [[.02255, .01873], [.02305, .01873], [.02305, boreRadius],
    [.02255, boreRadius], [.02255, .01873]])

  for (const side of [-1, 1]) {
    const packing = new Group()
    if (side < 0) packing.rotation.y = Math.PI
    body.add(packing)
    turned(packing, seat, [[.0109, boreRadius], [.0113, .013], [.01285, .0134],
      [.0159, .0125], [.0159, boreRadius], [.0109, boreRadius]])
  }
}

function buildBall(rotor: Group) {
  const radius = .0161
  const bore = valveDimensions.boreRadius
  const halfBoreLength = Math.sqrt(radius * radius - bore * bore)
  const outer: [number, number][] = []
  for (let i = 0; i <= 32; i++) {
    const x = (i / 16 - 1) * halfBoreLength
    outer.push([x, Math.sqrt(radius * radius - x * x)])
  }
  // Return along the open cylindrical passage instead of closing the ends.
  outer.push([-halfBoreLength, bore])
  turned(rotor, polished, outer).name = 'Quarter-turn ball and full bore'
}

function buildClamp(body: Group, side: number) {
  const joint = new Group()
  joint.name = side < 0 ? 'Inlet clamp and mating ferrule' : 'Outlet clamp and mating ferrule'
  if (side < 0) joint.rotation.y = Math.PI
  body.add(joint)
  const { faceToFace, pipeEndX, boreRadius, tubeRadius, ferruleRadius } = valveDimensions
  const face = faceToFace / 2
  turned(joint, machined, [[face + .00055, .02465], [face + .0011, ferruleRadius],
    [face + .0031, ferruleRadius], [face + .00365, .0246], [face + .00835, .01365],
    [face + .0092, tubeRadius], [pipeEndX, tubeRadius], [pipeEndX, boreRadius],
    [face + .00055, boreRadius], [face + .00055, .02465]])
  turned(joint, seal, [[face, .0243], [face + .00055, .0243], [face + .00055, boreRadius],
    [face, boreRadius], [face, .0243]])

  const hinge = new Group()
  hinge.position.x = face + .00027
  hinge.rotation.x = side < 0 ? .45 : -.44
  joint.add(hinge)
  const band: Profile = [[-.0057, .0259], [-.0045, .02775], [-.00265, .02865], [.00265, .02865],
    [.0045, .02775], [.0057, .0259], [.00455, .02335], [.00236, .02525],
    [-.00236, .02525], [-.00455, .02335], [-.0057, .0259]]
  for (const offset of [0, Math.PI]) turned(hinge, clampSteel, band, 'x', offset + .084, Math.PI - .168)
  for (const y of [-.00435, .00435]) {
    block(hinge, clampSteel, 0, y, .0281, .012, .0073, .0105, .00155)
    block(hinge, clampSteel, 0, y, -.0279, .012, .0061, .0089, .0014)
  }
  pin(hinge, machined, 0, 0, -.0291, .0032, .0148)
  pin(hinge, polished, 0, .0077, -.0291, .00345, .00135)
  pin(hinge, machined, 0, .0033, .03035, .00234, .0175)
  pin(hinge, machined, 0, .0107, .03035, .00435, .0034)
  const wings = new Shape()
  wings.moveTo(-.01005, -.00215)
  wings.quadraticCurveTo(-.0104, -.0003, -.0085, .00225)
  wings.quadraticCurveTo(0, .004, .0085, .00225)
  wings.quadraticCurveTo(.0104, -.0003, .01005, -.00215)
  wings.quadraticCurveTo(0, -.0034, -.01005, -.00215)
  wings.closePath()
  plate(hinge, wings, machined, .0101, .0029, .00052).position.z = .03035
}

function buildLever(body: Group, handle: Group) {
  turned(body, machined, [[.0155, 0], [.0155, .0095], [.018, .0119], [.0202, .0124],
    [.02225, .0119], [.0235, .0105], [.0306, .0105], [.0317, .01085], [.0333, .0105],
    [.034, .0084], [.034, 0]], 'y')

  // The moving tab clears the two ends of the fixed stop throughout its sweep.
  turned(body, clampSteel, [[.03135, .01035], [.03135, .01135], [.03245, .01135],
    [.03245, .01035], [.03135, .01035]], 'y')
  for (const angle of [Math.PI / 11, -Math.PI / 2 - Math.PI / 11]) {
    const stop = new Group()
    stop.rotation.y = angle
    body.add(stop)
    block(stop, clampSteel, .0107, .03245, 0, .00355, .0041, .0021, .00052)
  }
  pin(handle, machined, 0, .0361, 0, .0102, .0028)
  block(handle, clampSteel, .0107, .0346, 0, .0031, .00425, .0029, .00044)

  const stamped = new Shape()
  stamped.moveTo(-.0102, .03568)
  stamped.lineTo(.0095, .03568)
  stamped.quadraticCurveTo(.01125, .0357, .0132, .03655)
  stamped.lineTo(.0429, .04915)
  stamped.quadraticCurveTo(.0447, .0499, .0466, .04992)
  stamped.lineTo(.093, .04992)
  stamped.lineTo(.093, .0529)
  stamped.lineTo(.0458, .0529)
  stamped.quadraticCurveTo(.0431, .05282, .04145, .052)
  stamped.lineTo(.01135, .0391)
  stamped.quadraticCurveTo(.0099, .03857, .0079, .03855)
  stamped.lineTo(-.0102, .03855)
  stamped.closePath()
  const steel = new Mesh(new ExtrudeGeometry(stamped, {
    depth: .0125, bevelSize: .00034, bevelThickness: .00034, bevelSegments: 2,
  }), machined)
  steel.position.z = -.00625
  handle.add(steel)

  const grip = new Shape()
  grip.moveTo(.0368, -.0058)
  grip.quadraticCurveTo(.0396, -.00715, .0436, -.00738)
  grip.lineTo(.135, -.0074)
  grip.quadraticCurveTo(.14375, -.00725, .14375, 0)
  grip.quadraticCurveTo(.14375, .00725, .135, .0074)
  grip.lineTo(.0436, .00738)
  grip.quadraticCurveTo(.0396, .00715, .0368, .0058)
  grip.closePath()
  plate(handle, grip, gripMaterial, .05015, .00445, .00125).name = 'Blue dip-coated steel lever'
  pin(handle, clampSteel, 0, .03975, 0, .00923, .00122)
  pin(handle, machined, 0, .04455, 0, .0079, .00815, 6)
  const cap = new Mesh(new SphereGeometry(.0069, 32, 12, 0, 2 * Math.PI, 0, Math.PI / 2), polished)
  cap.position.y = .0486
  cap.scale.y = .8
  handle.add(cap)
}

export function buildValve(position: ValvePosition = 'open') {
  const group = new Group()
  group.name = 'WQ81F sanitary two-piece branch valve'
  const body = new Group(), handle = new Group(), ball = new Group()
  handle.name = 'Valve lever, local +X when open'
  group.add(body, handle, ball)
  buildBody(body)
  buildClamp(body, -1)
  buildClamp(body, 1)
  buildLever(body, handle)
  buildBall(ball)

  function setPosition(next: ValvePosition) {
    if (next === 'unknown') return
    const angle = next === 'open' ? 0 : -Math.PI / 2
    handle.rotation.y = ball.rotation.y = angle
  }
  setPosition(position)
  return { group, handle, setPosition }
}

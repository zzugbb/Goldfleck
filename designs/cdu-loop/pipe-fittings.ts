import {
  BufferGeometry, CylinderGeometry, ExtrudeGeometry, Float32BufferAttribute, Group,
  LatheGeometry, Mesh, MeshStandardMaterial, Path, Shape, Vector2, Vector3,
} from 'three'

export const pipeRadius = .08415
// Danfoss EHW194 DN25 hose reference: OD 36.5 mm.
export const hoseRadius = .01825
export const steelPipe = new MeshStandardMaterial({ color: '#8a9194', metalness: .78, roughness: .37 })
export const rubberHose = new MeshStandardMaterial({ color: '#303336', roughness: .82 })

const machinedSteel = new MeshStandardMaterial({ color: '#aeb2b2', metalness: .86, roughness: .29 })
const collarSteel = new MeshStandardMaterial({ color: '#888e90', metalness: .81, roughness: .37 })
const seal = new MeshStandardMaterial({ color: '#252a2c', roughness: .76 })
const up = new Vector3(0, 1, 0)
const flangeDepth = .023
const flangeRadius = .1397
const boltCircle = .12065
const boltPositions = Array.from({ length: 8 }, (_, index) => {
  const angle = index * Math.PI / 4
  return new Vector2(Math.cos(angle) * boltCircle, Math.sin(angle) * boltCircle)
})

function ringGeometry(outside: number, inside: number, depth: number) {
  return lathe([
    [inside, 0], [outside - .001, 0], [outside, .001],
    [outside, depth - .001], [outside - .001, depth], [inside, depth], [inside, 0],
  ])
}

function lathe(profile: readonly (readonly [number, number])[], segments = 48) {
  return new LatheGeometry(profile.map(([r, y]) => new Vector2(r, y)), segments)
}

function fitting(parent: Group, geometry: BufferGeometry, material: MeshStandardMaterial, point: Vector3, axis = up) {
  const mesh = new Mesh(geometry, material)
  mesh.position.copy(point)
  mesh.quaternion.setFromUnitVectors(up, axis)
  parent.add(mesh)
  return mesh
}

function perforatedFlange() {
  const shape = new Shape()
  shape.absarc(0, 0, flangeRadius, 0, Math.PI * 2, false)
  for (const [center, diameter] of [[new Vector2(), .162], ...boltPositions.map(p => [p, .022] as const)] as const) {
    const hole = new Path()
    hole.absarc(center.x, center.y, diameter / 2, 0, Math.PI * 2, true)
    shape.holes.push(hole)
  }
  return new ExtrudeGeometry(shape, {
    depth: flangeDepth, curveSegments: 22, bevelEnabled: true,
    bevelSize: .0012, bevelThickness: .001, bevelSegments: 1,
  }).rotateX(-Math.PI / 2)
}

const flange = perforatedFlange()
const flangeSeal = ringGeometry(.108, .081, .003)
const flangeNeck = lathe([
  [.078, 0], [.103, 0], [.103, .008], [.101, .012],
  [.090, .031], [pipeRadius, .053], [pipeRadius, .059], [.078, .059], [.078, 0],
])
const washer = ringGeometry(.017, .010, .003)
const hexBolt = new CylinderGeometry(.015, .015, .012, 6)

// The mating bolt circle and raised face were measured on the four original
// AC00014 risers. The equipment-side flanges remain in the Vertiv GLB.
export function mountCduFlange(parent: Group, face: Vector3) {
  const neck = face.clone().addScaledVector(up, flangeDepth + .004)
  fitting(parent, flangeSeal, seal, face)
  fitting(parent, flange, collarSteel, face.clone().addScaledVector(up, .004))
  fitting(parent, flangeNeck, collarSteel, neck)
  for (const bolt of boltPositions) {
    const seat = neck.clone().add(new Vector3(bolt.x, 0, bolt.y))
    fitting(parent, washer, machinedSteel, seat)
    fitting(parent, hexBolt, machinedSteel, seat.addScaledVector(up, .009))
  }
  return neck.addScaledVector(up, .057)
}

const openStub = lathe([
  [.076, 0], [.099, 0], [.105, .003], [.105, .015], [.099, .020],
  [.086, .027], [pipeRadius, .049], [pipeRadius, .052], [.076, .052], [.076, 0],
])

export function mountFacilityEnd(parent: Group, face: Vector3, axis: Vector3, radius = pipeRadius) {
  const scale = radius / pipeRadius
  fitting(parent, openStub, machinedSteel, face, axis).scale.setScalar(scale)
  return face.clone().addScaledVector(axis, .051 * scale)
}

const endCap = lathe([
  [pipeRadius - .003, 0], [pipeRadius, 0], [pipeRadius, .006],
  [.080, .017], [.062, .024], [.036, .028], [0, .030],
  [0, .026], [.036, .024], [.062, .020], [.078, .015], [pipeRadius - .003, 0],
])

export function closeHeaderEnd(parent: Group, face: Vector3, axis: Vector3, radius = pipeRadius) {
  fitting(parent, endCap, steelPipe, face, axis).scale.setScalar(radius / pipeRadius)
}

// Branch takeoff with the top cut to the cylindrical header. The visible
// junction has a saddle rather than an encircling flange or a closed disc.
const takeoff = (() => {
  const segments = 44
  const positions = []
  const indices = []
  for (const [radius, y] of [[.051, -.132], [.051, -.118], [.058, -.100], [.059, 0]]) {
    for (let i = 0; i <= segments; i++) {
      const angle = i / segments * Math.PI * 2
      const z = radius * Math.sin(angle)
      positions.push(radius * Math.cos(angle), y || -Math.sqrt(pipeRadius ** 2 - z ** 2) + .001, z)
    }
  }
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < segments; i++) {
      const a = row * (segments + 1) + i
      const b = a + segments + 1
      indices.push(a, b, a + 1, b, b + 1, a + 1)
    }
  }
  const mesh = new BufferGeometry().setAttribute('position', new Float32BufferAttribute(positions, 3))
  mesh.setIndex(indices)
  mesh.computeVertexNormals()
  return mesh
})()

export function mountTakeoff(parent: Group, center: Vector3, axis = up, radius = pipeRadius) {
  const scale = radius / pipeRadius
  fitting(parent, takeoff, steelPipe, center, axis).scale.setScalar(scale)
  return center.clone().addScaledVector(axis, -.131 * scale)
}

const reducerHeight = .098
const branchReducer = lathe([
  [.014, -reducerHeight], [.026, -reducerHeight], [.032, -.090],
  [.032, -.075], [.041, -.068], [.049, -.038], [.051, -.031],
  [.051, -.007], [.049, 0], [.044, 0], [.044, -.028], [.014, -.075], [.014, -reducerHeight],
])
const sleeve = lathe([
  [.0179, 0], [.023, 0], [.024, .003], [.024, .021], [.0235, .022],
  [.0235, .023], [.024, .024], [.024, .026], [.023, .031],
  [.022, .032], [.0179, .032], [.0179, 0],
])

export function mountReducer(parent: Group, point: Vector3) {
  fitting(parent, branchReducer, collarSteel, point)
  const mouth = point.clone().addScaledVector(up, -reducerHeight)
  fitting(parent, sleeve, machinedSteel, mouth, new Vector3(0, -1, 0))
  return mouth.addScaledVector(up, -.027)
}

const terminalBody = lathe([
  [.014, 0], [.025, 0], [.0272, .003], [.0272, .014], [.0305, .017],
  [.0305, .020], [.026, .025], [.022, .032], [.022, .051], [.0203, .055], [.014, .055], [.014, 0],
])
// 1-inch BSPP hose-side adapter class. The original mating half is part of the rack mesh.
const wrenchFlats = lathe([
  [.0188, 0], [.0237, 0], [.0237, .013], [.0188, .013], [.0188, 0],
], 6)

export function mountHoseEnd(parent: Group, face: Vector3) {
  fitting(parent, terminalBody, collarSteel, face)
  fitting(parent, wrenchFlats, machinedSteel, face.clone().addScaledVector(up, .033))
  fitting(parent, sleeve, machinedSteel, face.clone().addScaledVector(up, .053))
  return face.clone().addScaledVector(up, .080)
}

import {
  BufferGeometry, CatmullRomCurve3, CylinderGeometry, DoubleSide, Float32BufferAttribute, Group,
  LatheGeometry, Mesh, MeshStandardMaterial, Vector2, Vector3,
} from 'three'

export const circuits = {
  supply: {
    name: '供液', color: '#86c8f1', polymer: '#193e83', plug: 'UQD04D46006BLU', socket: 'UQD04D17006LBLU',
    from: '柜后供液歧管', to: '计算节点供液口',
  },
  return: {
    name: '回液', color: '#eda693', polymer: '#8c2a23', plug: 'UQD04D46006RED', socket: 'UQD04D17006LRED',
    from: '计算节点回液口', to: '柜后回液歧管',
  },
} as const

export type Circuit = keyof typeof circuits
export const plugLength = .0454
export const socketLength = .0715
export const coupledSocketX = -.0257
export const nodeMountX = -.0353
export const hoseSeatX = .0493

const steel = new MeshStandardMaterial({ name: 'Passivated stainless steel', color: '#adb4b7', metalness: .90, roughness: .31 })
const polished = new MeshStandardMaterial({ name: 'Turned stainless steel', color: '#c9cccd', metalness: .93, roughness: .22 })
const darkMetal = new MeshStandardMaterial({ name: 'Recessed metal', color: '#676e71', metalness: .80, roughness: .37 })
const recessMetal = new MeshStandardMaterial({ name: 'Locking pocket walls', color: '#42484d', metalness: .80, roughness: .43, side: DoubleSide })
const seal = new MeshStandardMaterial({ name: 'Dark seal', color: '#1b1f22', roughness: .69 })
const mm = .001
const tau = Math.PI * 2

type Profile = readonly (readonly [radius: number, axis: number])[]

// Draw radial/axial sections in millimeters. Turn them around the X axis.
function turned(parent: Group, name: string, profile: Profile, material = steel, arc = tau) {
  const geometry = new LatheGeometry(profile.map(([radius, x]) => new Vector2(radius * mm, x * mm)),
    64, Math.PI * 1.5 - arc / 2, arc)
  geometry.rotateZ(-Math.PI / 2)
  const mesh = new Mesh(geometry, material)
  mesh.name = name
  parent.add(mesh)
  return mesh
}

function surface(parent: Group, name: string, points: number[], faces: number[], material: MeshStandardMaterial) {
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(points, 3))
  geometry.setIndex(faces)
  geometry.computeVertexNormals()
  const mesh = new Mesh(geometry, material)
  mesh.name = name
  parent.add(mesh)
}

function threadCrest(parent: Group) {
  const points: number[] = [], faces: number[] = []
  // Rounded lead-in and runout around a truncated 60° thread ridge.
  const section = [[-.38, 0], [-.11, .52], [.11, .52], [.38, 0]]
  const length = 8.55, pitch = 25.4 / 18, segments = 252
  for (let i = 0; i <= segments; i++) {
    const advance = length * i / segments
    const angle = advance / pitch * tau
    const taper = Math.min(1, advance / .75, (length - advance) / .65)
    for (const [offset, height] of section) {
      const radius = (6.60 + height * taper) * mm
      points.push((-44.64 + advance + offset) * mm, radius * Math.cos(angle), radius * Math.sin(angle))
    }
    if (i === segments) continue
    for (let j = 0; j < section.length - 1; j++) {
      const a = i * section.length + j, b = a + section.length
      faces.push(a, b, a + 1, a + 1, b, b + 1)
    }
  }
  surface(parent, '9/16-18 machined thread ridge', points, faces, polished)
}

function plugPart(circuit: Circuit) {
  const plug = new Group()
  plug.name = circuits[circuit].plug
  turned(plug, 'Mating stem and locking groove', [
    [0, -26.5], [7.25, -26.5], [7.7, -26.1], [7.7, -22.0], [7.4, -21.55],
    [6.3, -21.1], [5.52, -20.6], [5.52, -17.1], [5.535, -16.7], [5.535, -1.15],
    [5.43, -.48], [5.12, 0], [3.62, 0], [3.62, -2.0], [0, -2.0],
  ], polished)
  turned(plug, 'Visible valve face', [[0, -1.2], [2.96, -1.2], [3.16, -.92], [3.10, -.66], [0, -.66]], darkMetal)
  const hex = new Mesh(new CylinderGeometry(.01075, .01075, .0075, 6), steel)
  hex.rotation.z = -Math.PI / 2
  hex.position.x = -.03155
  hex.name = 'Wrench flats'
  plug.add(hex)
  turned(plug, 'Threaded SAE-6 tail', [
    [4.6, -45.4], [6.33, -45.4], [6.62, -44.8], [6.62, -36.3], [7.0, -35.8], [7.3, -35.3], [0, -35.3],
  ])
  turned(plug, 'Recessed threaded-end bore', [[0, -38], [4.25, -38], [4.25, -45.0], [4.6, -45.4]], darkMetal)
  threadCrest(plug)
  turned(plug, 'SAE shoulder seal', [[7.0, -36.6], [7.75, -36.55], [8.1, -36.25], [8.18, -35.85], [7.88, -35.45], [7.20, -35.34], [7, -36.6]], seal)
  return plug
}

function latchPart(parent: Group, polymer: MeshStandardMaterial) {
  // x, upper contour and half-width of the molded thumb pad.
  const outline = new CatmullRomCurve3([
    new Vector3(3.3, 10.3, .1), new Vector3(4.6, 13.0, 5.4),
    new Vector3(7.1, 14.2, 7.8), new Vector3(11.8, 16.6, 9.1),
    new Vector3(16.8, 17.6, 9.1), new Vector3(21.3, 17.1, 7.4),
    new Vector3(23.7, 14.2, 4.6), new Vector3(25.4, 10.9, .1),
  ])
  const points: number[] = [], faces: number[] = []
  const sides = 36, stations = outline.getPoints(46)
  for (const [i, { x, y: crown, z: halfWidth }] of stations.entries()) {
    const base = 9.5 - 2.1 * Math.sin(i * Math.PI / (stations.length - 1))
    for (let segment = 0; segment < sides; segment++) {
      const angle = segment / sides * Math.PI * 2
      const upper = (1 + Math.cos(angle)) / 2
      const z = Math.sin(angle) * halfWidth
      const dish = Math.max(0, 1 - ((x - 17.6) / 6.5) ** 2 - (z / 6.1) ** 2)
      const y = base + (crown - base) * upper - 2.8 * dish ** 2 * upper ** 4
      points.push(x * mm, y * mm, z * mm)
      if (i === stations.length - 1) continue
      const a = i * sides + segment, b = i * sides + (segment + 1) % sides
      faces.push(a, b, a + sides, b, b + sides, a + sides)
    }
  }
  surface(parent, 'Recessed thumb pad', points, faces, polymer)
  turned(parent, 'Latch wrap entering the socket pocket', [
    [8.35, 4.10], [11.85, 4.10], [12.28, 4.8], [12.32, 8.4], [12.03, 10.5],
    [11.60, 11.20], [8.9, 11.2], [8.24, 7.4], [8.35, 4.1],
  ], polymer, 1.87)
  turned(parent, 'Locking insert visible inside the mouth', [
    [7.84, 2.55], [8.25, 2.55], [8.30, 3.10], [8.25, 7.6], [6.2, 10.7],
    [5.56, 10.7], [5.56, 8.4], [6.64, 6.7], [7.73, 4.0], [7.84, 2.55],
  ], polymer)
}

function lockingPocket(parent: Group) {
  const points: number[] = [], faces: number[] = []
  const edges: number[][] = [[], []], wallFaces: number[] = []
  const stations = 34, sides = 64
  for (let i = 0; i <= stations; i++) {
    const t = i / stations
    const x = (2.9 + 13.0 * t) * mm
    const radius = (12.1 - .33 * t ** 3) * mm
    const cut = 1.06 * Math.sqrt(1 - (2 * t - 1) ** 8)
    for (let segment = 0; segment <= sides; segment++) {
      const angle = cut + (tau - 2 * cut) * segment / sides
      points.push(x, radius * Math.cos(angle), radius * Math.sin(angle))
      if (i === stations || segment === sides) continue
      const a = i * (sides + 1) + segment, b = a + sides + 1
      faces.push(a, a + 1, b, a + 1, b + 1, b)
    }
    for (const [edge, sign] of [[edges[0], 1], [edges[1], -1]] as const) {
      const y = Math.cos(cut), z = sign * Math.sin(cut)
      const inset = radius - .0024 * Math.max(.04, Math.min(1, 10 * t, 10 * (1 - t)))
      edge.push(x, y * radius, z * radius, x, y * inset, z * inset)
    }
    if (i !== stations) {
      const a = i * 2
      wallFaces.push(a, a + 2, a + 1, a + 1, a + 2, a + 3)
    }
  }
  surface(parent, 'Collar cut around the thumb latch', points, faces, steel)
  for (const edge of edges) surface(parent, 'Machined pocket edge', edge, wallFaces, recessMetal)
}

function socketPart(circuit: Circuit) {
  const socket = new Group()
  socket.name = circuits[circuit].socket
  const polymer = new MeshStandardMaterial({ name: `${circuit} thumb latch`, color: circuits[circuit].polymer, roughness: .37, metalness: .04 })
  // In this profile the mouth is at zero and the hose tail extends toward +X.
  turned(socket, 'Socket lip and inner bore', [
    [0, 28.5], [3.57, 28.5], [3.57, 27.1], [5.575, 25.9], [5.575, 8.1], [7.83, 4.7],
    [7.83, 0], [10.7, 0], [11.27, .12], [11.86, .8], [12.1, 2.25], [12.1, 2.9],
  ])
  lockingPocket(socket)
  turned(socket, 'Formed stainless shell', [
    [11.77, 15.9], [12.00, 17.6], [12.30, 19.5], [11.94, 22.0], [10.85, 25.2],
    [10.0, 28.6], [9.85, 30.9], [10.01, 32.8], [10.25, 35.4], [10.25, 39.15],
    [10.17, 39.35], [10.17, 39.55], [10.23, 39.73], [10.20, 39.93], [10.15, 47.48],
    [9.70, 48.62], [9.0, 49.3], [0, 49.3],
  ])
  turned(socket, 'Machined opening bevel', [[7.83, 0], [8.43, 0], [8.11, .35], [7.832, .92], [7.83, 0]], polished)
  turned(socket, 'Hose-barb termination', [
    [0, 48.85], [5.4, 48.85], [5.5, 51.3], [5.0, 54.10], [5.5, 54.5], [5.0, 57.4],
    [5.5, 57.8], [5.0, 60.7], [5.5, 61.1], [5.0, 64.0], [5.5, 64.4], [5.0, 67.3],
    [5.5, 67.7], [5.0, 70.6], [4.7, 71.5], [3.60, 71.5], [3.50, 70.9], [3.50, 65.2], [0, 65.2],
  ], polished)
  turned(socket, 'Visible shut-off face', [[0, 26.4], [3.0, 26.4], [3.27, 26.7], [3.0, 27.05], [0, 27.05]], darkMetal)
  latchPart(socket, polymer)
  return socket
}

export function createCoupling(circuit: Circuit) {
  const root = new Group()
  root.name = circuit === 'supply' ? 'Supply coupling' : 'Return coupling'
  const plug = plugPart(circuit)
  const socket = socketPart(circuit)
  socket.position.x = coupledSocketX
  for (const [part, name, x] of [
    [plug, 'Node mounting face', nodeMountX], [plug, 'Node threaded end', -plugLength],
    [socket, 'Hose seat', hoseSeatX], [socket, 'Hose barb end', socketLength],
  ] as const) {
    const anchor = new Group()
    anchor.name = name
    anchor.position.x = x
    part.add(anchor)
  }
  root.add(plug, socket)
  return { root, plug, socket }
}

export function createAsset() {
  const root = new Group()
  root.name = 'CPC Everis UQD04 — visual reconstruction'
  for (const circuit of ['supply', 'return'] as const) {
    const coupling = createCoupling(circuit).root
    coupling.position.y = circuit === 'supply' ? .030 : -.030
    root.add(coupling)
  }
  return root
}

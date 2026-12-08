import {
  BufferGeometry, CatmullRomCurve3, Curve, CylinderGeometry, Float32BufferAttribute, Group, LatheGeometry,
  Mesh, MeshStandardMaterial, TubeGeometry, Vector2, Vector3,
} from 'three'

export const circuits = {
  supply: {
    name: '供液', color: '#86c8f1', polymer: '#235494', plug: 'UQD04D46006BLU', socket: 'UQD04D17006LBLU',
    from: '柜后供液歧管', to: '计算节点供液口',
  },
  return: {
    name: '回液', color: '#eda693', polymer: '#9e3329', plug: 'UQD04D46006RED', socket: 'UQD04D17006LRED',
    from: '计算节点回液口', to: '柜后回液歧管',
  },
} as const

export type Circuit = keyof typeof circuits
export const plugLength = .0454
export const socketLength = .0715
export const coupledSocketX = -.0257

const steel = new MeshStandardMaterial({ name: 'Passivated stainless steel', color: '#adb4b7', metalness: .90, roughness: .31 })
const polished = new MeshStandardMaterial({ name: 'Turned stainless steel', color: '#c9cccd', metalness: .93, roughness: .22 })
const darkMetal = new MeshStandardMaterial({ name: 'Recessed metal', color: '#676e71', metalness: .80, roughness: .37 })
const seal = new MeshStandardMaterial({ name: 'Dark seal', color: '#1b1f22', roughness: .69 })
const mm = .001

type Profile = readonly (readonly [radius: number, axis: number])[]

// Draw radial/axial sections in millimeters. Turn them around the X axis.
function turned(parent: Group, name: string, profile: Profile, material = steel) {
  const geometry = new LatheGeometry(profile.map(([radius, x]) => new Vector2(radius * mm, x * mm)), 64)
  geometry.rotateZ(-Math.PI / 2)
  const mesh = new Mesh(geometry, material)
  mesh.name = name
  parent.add(mesh)
  return mesh
}

class Thread extends Curve<Vector3> {
  constructor() {
    super()
  }

  override getPoint(t: number, point = new Vector3()) {
    const start = -44.7, length = 8.4, pitch = 25.4 / 18
    const angle = t * length / pitch * Math.PI * 2
    return point.set((start + t * length) * mm, 6.67 * mm * Math.cos(angle), 6.67 * mm * Math.sin(angle))
  }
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
  turned(plug, 'Threaded SAE-6 tail', [[0, -35.3], [7.3, -35.3], [7.0, -35.8], [6.62, -36.3], [6.62, -44.8], [6.33, -45.4], [4.6, -45.4], [4.25, -45.0], [4.25, -40.6], [0, -40.6]])
  const thread = new Mesh(new TubeGeometry(new Thread(), 184, .00042, 8, false), polished)
  thread.name = '9/16-18 thread crest'
  plug.add(thread)
  turned(plug, 'SAE shoulder seal', [[7.0, -36.6], [7.75, -36.55], [8.1, -36.25], [8.18, -35.85], [7.88, -35.45], [7.20, -35.34], [7, -36.6]], seal)
  return plug
}

function latchPart(parent: Group, polymer: MeshStandardMaterial) {
  // x, upper contour and half-width of the molded thumb pad.
  const outline = new CatmullRomCurve3([
    new Vector3(3.3, 9.6, .1), new Vector3(4.5, 12.9, 4.0),
    new Vector3(7.6, 15.5, 7.1), new Vector3(12.8, 16.9, 8.3),
    new Vector3(18.1, 16.65, 8.0), new Vector3(23.2, 14.8, 6.5),
    new Vector3(26.8, 11.9, 3.2), new Vector3(27.6, 9.3, .1),
  ])
  const points: number[] = [], faces: number[] = []
  const sides = 36, stations = outline.getPoints(46)
  for (const [i, { x, y: crown, z: halfWidth }] of stations.entries()) {
    const base = 9.3 - 3.1 * Math.sin(i * Math.PI / (stations.length - 1))
    for (let segment = 0; segment < sides; segment++) {
      const angle = segment / sides * Math.PI * 2
      const upper = (1 + Math.cos(angle)) / 2
      const z = Math.sin(angle) * halfWidth
      const dish = Math.max(0, 1 - ((x - 18.9) / 6.1) ** 2 - (z / 5.0) ** 2)
      const y = base + (crown - base) * upper - 1.9 * dish ** 2 * upper ** 4
      points.push(x * mm, y * mm, z * mm)
      if (i === stations.length - 1) continue
      const a = i * sides + segment, b = i * sides + (segment + 1) % sides
      faces.push(a, b, a + sides, b, b + sides, a + sides)
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(points, 3))
  geometry.setIndex(faces)
  geometry.computeVertexNormals()
  const mesh = new Mesh(geometry, polymer)
  mesh.name = 'Thumb latch'
  parent.add(mesh)
  turned(parent, 'Locking insert visible inside the mouth', [
    [7.84, 2.55], [8.25, 2.55], [8.30, 3.10], [8.25, 7.6], [6.2, 10.7],
    [5.56, 10.7], [5.56, 8.4], [6.64, 6.7], [7.73, 4.0], [7.84, 2.55],
  ], polymer)
}

function socketPart(circuit: Circuit) {
  const socket = new Group()
  socket.name = circuits[circuit].socket
  const polymer = new MeshStandardMaterial({ name: `${circuit} thumb latch`, color: circuits[circuit].polymer, roughness: .32, metalness: .04 })
  // In this profile the mouth is at zero and the hose tail extends toward +X.
  const shell: Profile = [
    [7.83, 0], [7.83, 4.7], [5.575, 8.1], [5.575, 25.9], [3.57, 27.1], [3.57, 28.5],
    [0, 28.5], [0, 49.3], [9.0, 49.3], [9.70, 48.62], [10.15, 47.48], [10.20, 39.8],
    [10.22, 39.5], [10.25, 39.20], [10.25, 35.4], [10.01, 32.8], [9.85, 30.9], [10.0, 28.6],
    [10.85, 25.2], [11.94, 22.0], [12.30, 19.5], [12.00, 17.6], [11.75, 15.6],
    [11.92, 13.2], [12.1, 11], [12.1, 2.25], [11.86, .8], [11.27, .12], [10.7, 0], [7.83, 0],
  ]
  turned(socket, 'Socket lip and formed stainless shell', [...shell].reverse())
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
  const node = new Group(), hose = new Group()
  node.name = 'Node threaded end'
  node.position.x = -plugLength
  hose.name = 'Hose barb end'
  hose.position.x = socketLength
  plug.add(node)
  socket.add(hose)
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

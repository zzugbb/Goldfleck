import { BackSide, CubicBezierCurve3, CurvePath, CylinderGeometry, Group, LatheGeometry, LineCurve3, Mesh, MeshStandardMaterial, TorusGeometry, TubeGeometry, Vector2, Vector3 } from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { circuits, coupledSocketX, createCoupling, hoseSeatX, nodeMountX, type Circuit } from './model'

export type Focus = 'node' | 'manifold' | 'plug' | 'socket'
export type Pick = { circuit: Circuit; focus?: Focus }

const v = (x: number, y: number, z: number) => new Vector3(x, y, z)
const finish = new MeshStandardMaterial({ color: '#545c63', metalness: .46, roughness: .55 })
const folded = new MeshStandardMaterial({ color: '#252e37', metalness: .44, roughness: .56 })
const fastener = new MeshStandardMaterial({ color: '#8d969e', metalness: .77, roughness: .42 })
const stainless = new MeshStandardMaterial({ color: '#a7aeb0', metalness: .86, roughness: .29 })
const rubber = new MeshStandardMaterial({ color: '#222a30', roughness: .88 })
const hoseLiner = new MeshStandardMaterial({ color: '#22282b', roughness: .88, side: BackSide })
const up = v(0, 1, 0), along = v(1, 0, 0)
const headerRadius = .0142
const turnedEdge = new MeshStandardMaterial({ color: '#8e969b', metalness: .88, roughness: .34 })
const couplingX = -.091

function plate(parent: Group, name: string, center: Vector3, size: Vector3, material: MeshStandardMaterial) {
  const result = new Mesh(new RoundedBoxGeometry(size.x, size.y, size.z, 2, .0016), material)
  result.name = name
  result.position.copy(center)
  parent.add(result)
  return result
}

function cylinder(parent: Group, name: string, center: Vector3, direction: Vector3, radius: number, length: number, material: MeshStandardMaterial, sides = 36) {
  const mesh = new Mesh(new CylinderGeometry(radius, radius, length, sides), material)
  mesh.name = name
  mesh.position.copy(center)
  mesh.quaternion.setFromUnitVectors(up, direction)
  parent.add(mesh)
  return mesh
}

function turned(parent: Group, name: string, center: Vector3, axis: Vector3,
  section: readonly (readonly [number, number])[], finish: MeshStandardMaterial,
) {
  const mesh = new Mesh(new LatheGeometry(section.map(([r, offset]) => new Vector2(r, offset)), 56), finish)
  mesh.name = name
  mesh.position.copy(center)
  mesh.quaternion.setFromUnitVectors(up, axis)
  parent.add(mesh)
}

function branchWeld(parent: Group, x: number, y: number, z: number) {
  const geometry = new TorusGeometry(.0101, .00092, 9, 62).rotateY(Math.PI / 2)
  const position = geometry.attributes.position
  for (let i = 0; i < position.count; i++) {
    const sampleZ = position.getZ(i)
    position.setX(i, position.getX(i) - Math.sqrt(headerRadius ** 2 - sampleZ ** 2) - .0002)
  }
  geometry.computeVertexNormals()
  const weld = new Mesh(geometry, turnedEdge)
  weld.name = 'Weld around the branch takeoff'
  weld.position.set(x, y, z)
  parent.add(weld)
}

function crimp(parent: Group, end: Vector3, axis: Vector3, bore: number, radius: number, length: number) {
  turned(parent, 'Formed stainless hose crimp sleeve', end, axis, [
    [bore, 0], [radius - .0006, 0], [radius, .0012], [radius, length - .0033],
    [radius - .0007, length - .0028], [radius - .0007, length - .0015], [radius, length - .0011],
    [radius - .0005, length], [bore, length], [bore, 0],
  ], turnedEdge)
}

function trunk(parent: Group, x: number, z: number, mark: MeshStandardMaterial, hose: MeshStandardMaterial) {
  turned(parent, 'Machined manifold end reducer', v(x, .126, z), up, [
    [.009, -.004], [.0142, -.004], [.0142, .002], [.0156, .0035], [.0156, .0065],
    [.0134, .009], [.0106, .015], [.009, .015], [.009, -.004],
  ], stainless)
  cylinder(parent, 'Supply or return swivel nut', v(x, .145, z), up, .013, .012, fastener, 6)
  cylinder(parent, 'Main hose nipple', v(x, .155, z), up, .0102, .012, stainless)
  crimp(parent, v(x, .154, z), up, .0105, .0122, .018)

  const a = v(x, .154, z), b = v(x, .194, z)
  const c = v(x, .234, z - .040), end = v(x, .234, z - .085)
  const path = new CurvePath<Vector3>()
  path.add(new LineCurve3(a, b))
  path.add(new CubicBezierCurve3(b, v(x, .216, z), v(x, .234, z - .018), c))
  path.add(new LineCurve3(c, end))
  for (const [radius, finish, name] of [
    [.0106, hose, 'Coolant main towards the CDU'],
    [.0076, hoseLiner, 'Main hose liner'],
  ] as const) {
    const line = new Mesh(new TubeGeometry(path, 50, radius, 32, false), finish)
    line.name = name
    parent.add(line)
  }
  // Leave a visible bore where the hose exits this local cabinet view.
  turned(parent, 'Open hose section at the view boundary', end, v(0, 0, -1), [
    [.0076, 0], [.0106, 0], [.0106, -.0005], [.0076, 0],
  ], rubber)
  cylinder(parent, 'Main hose circuit band', path.getPointAt(.69), path.getTangentAt(.69), .0109, .008, mark)
}

function tag(part: Group, pick: Pick) {
  part.userData.pick = pick
}

function branch(parent: Group, circuit: Circuit) {
  const isSupply = circuit === 'supply'
  const y = isSupply ? .055 : -.048
  const headerX = isSupply ? .139 : .208
  const headerZ = isSupply ? -.023 : .024
  const node = v(couplingX - .033, y, .026)
  const manifold = v(headerX - .020, y, headerZ + .007)
  const root = new Group()
  parent.add(root)
  tag(root, { circuit })

  const coupling = createCoupling(circuit)
  coupling.root.position.set(couplingX, y, .020)
  root.add(coupling.root)
  tag(coupling.root, { circuit, focus: 'node' })

  const header = new Group()
  root.add(header)
  tag(header, { circuit, focus: 'manifold' })
  cylinder(header, 'Stainless rack manifold', v(headerX, .012, headerZ), up, headerRadius, .232, stainless, 56)
  turned(header, 'Welded lower end cap', v(headerX, -.104, headerZ), up, [
    [0, -.006], [.0127, -.006], [.0147, -.0037], [.0147, .0015], [headerRadius, .003], [0, .003],
  ], turnedEdge)
  for (const bracketY of [-.090, .111]) {
    const rear = -.043, saddle = headerZ - .010
    plate(header, 'Manifold saddle bracket', v(headerX, bracketY, (rear + saddle) / 2),
      v(.040, .012, saddle - rear), finish)
    turned(header, 'Stainless manifold saddle clamp', v(headerX, bracketY, headerZ), up, [
      [headerRadius, -.0048], [.0154, -.0048], [.016, -.0036], [.016, .0036],
      [.0154, .0048], [headerRadius, .0048], [headerRadius, -.0048],
    ], turnedEdge)
    for (const dx of [-.015, .015]) cylinder(header, 'Saddle fastener',
      v(headerX + dx, bracketY + .007, headerZ - .012), up, .0027, .003, fastener, 6)
  }
  cylinder(header, 'Welded branch boss', v(headerX - .012, y, headerZ), along, .0103, .011, stainless)
  branchWeld(header, headerX, y, headerZ)
  cylinder(header, 'Hose adapter flats', v(headerX - .021, y, headerZ), along, .0094, .009, fastener, 6)

  const start = v(couplingX + coupledSocketX + hoseSeatX, y, .020)
  const end = v(headerX - .024, y, headerZ)
  const lead = start.clone().add(v(.040, 0, 0)), tail = end.clone().add(v(-.034, 0, 0))
  const middle = v((lead.x + tail.x) / 2, y + (isSupply ? -.025 : .028), isSupply ? -.001 : .052)
  const reach = v((tail.x - lead.x) * .16, 0, 0)
  const path = new CurvePath<Vector3>()
  path.add(new LineCurve3(start, lead))
  path.add(new CubicBezierCurve3(lead, lead.clone().add(reach), middle.clone().sub(reach), middle))
  path.add(new CubicBezierCurve3(middle, middle.clone().add(reach), tail.clone().sub(reach), tail))
  path.add(new LineCurve3(tail, end))
  const hoseMaterial = rubber.clone()
  const hose = new Mesh(new TubeGeometry(path, 80, .0070, 28, false), hoseMaterial)
  hose.name = 'Coolant hose'
  root.add(hose)
  // The straight hose lands fully over the CPC barb before turning towards the manifold.
  crimp(root, start.clone().add(v(.003, 0, 0)), along, .0069, .0084, .016)
  crimp(header, v(headerX - .044, y, headerZ), along, .0069, .0084, .019)
  const mark = new MeshStandardMaterial({ color: circuits[circuit].polymer, roughness: .59 })
  trunk(header, headerX, headerZ, mark, hoseMaterial)
  for (const t of [.21, .79]) {
    cylinder(root, 'Hose identification sleeve', path.getPointAt(t), path.getTangentAt(t), .00725, .012, mark)
  }

  return { node, manifold, hose: hoseMaterial, mark }
}

export function createOverview() {
  const root = new Group()
  root.name = 'Rear connection bay — illustrative installation'
  plate(root, 'Node rear housing', v(-.203, .013, -.010), v(.120, .208, .110), finish)
  plate(root, 'Node lid with folded edge', v(-.204, .119, -.0075), v(.124, .005, .118), folded)
  for (const x of [-.169, -.245]) {
    cylinder(root, 'Lid screw', v(x, .122, .032), up, .0025, .0014, fastener)
  }
  plate(root, 'Node rear cover', v(couplingX + nodeMountX - .011, .013, .014), v(.022, .168, .072), folded)
  for (const y of [-.064, .090]) {
    for (const z of [-.013, .042]) {
      cylinder(root, 'Rear cover captive screw', v(-.1259, y, z), v(1, 0, 0), .0034, .0018, fastener)
    }
  }
  plate(root, 'Manifold support plate', v(.173, .010, -.052), v(.140, .259, .012), folded)
  for (const y of [-.090, .111]) {
    plate(root, 'Manifold mounting rail', v(.173, y, -.043), v(.136, .012, .012), finish)
  }
  return { root, branches: { supply: branch(root, 'supply'), return: branch(root, 'return') } }
}

export function createDetail(circuit: Circuit) {
  const model = createCoupling(circuit)
  tag(model.plug, { circuit, focus: 'plug' })
  tag(model.socket, { circuit, focus: 'socket' })
  return model
}

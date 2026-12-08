import { CubicBezierCurve3, CurvePath, CylinderGeometry, Group, LineCurve3, Mesh, MeshStandardMaterial, TubeGeometry, Vector3 } from 'three'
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
const up = v(0, 1, 0)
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

function tag(part: Group, pick: Pick) {
  part.userData.pick = pick
}

function branch(parent: Group, circuit: Circuit) {
  const isSupply = circuit === 'supply'
  const y = isSupply ? .055 : -.048
  const headerX = isSupply ? .139 : .208
  const headerZ = isSupply ? -.023 : .024
  const node = v(couplingX - .033, y, .026)
  const manifold = v(headerX - .021, y, headerZ + .006)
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
  cylinder(header, 'Stainless rack manifold', v(headerX, .012, headerZ), up, .0142, .238, stainless, 48)
  for (const end of [-.108, .132]) {
    cylinder(header, 'Manifold end closure', v(headerX, end, headerZ), up, .0152, .007, fastener)
  }
  for (const bracketY of [-.090, .111]) {
    const rear = -.040
    plate(header, 'Manifold saddle bracket', v(headerX, bracketY, (rear + headerZ) / 2),
      v(.025, .012, headerZ - rear), finish)
    cylinder(header, 'Manifold saddle band', v(headerX, bracketY, headerZ), up, .0154, .009, fastener)
  }
  cylinder(header, 'Welded branch boss', v(headerX - .013, y, headerZ), v(1, 0, 0), .0105, .010, stainless)
  cylinder(header, 'Hose adapter flats', v(headerX - .020, y, headerZ), v(1, 0, 0), .009, .010, fastener, 6)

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
  const hose = new Mesh(new TubeGeometry(path, 64, .0070, 24, false), hoseMaterial)
  hose.name = 'Coolant hose'
  root.add(hose)
  cylinder(header, 'Swaged hose ferrule', v(headerX - .033, y, headerZ), v(1, 0, 0), .0079, .015, stainless)
  const mark = new MeshStandardMaterial({ color: circuits[circuit].polymer, roughness: .59 })
  for (const t of [.19, .82]) {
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

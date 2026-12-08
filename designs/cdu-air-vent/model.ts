import {
  BoxGeometry, BufferGeometry, CylinderGeometry, DataTexture, Group, InstancedMesh, LatheGeometry,
  LinearFilter, LinearMipmapLinearFilter, Mesh, MeshStandardMaterial, RepeatWrapping,
  TorusGeometry, TubeGeometry, CatmullRomCurve3, Vector2, Vector3, Object3D,
} from 'three'
import { spotIds, spots, type Spot } from './data'

const v = (x: number, y: number, z: number) => new Vector3(x, y, z)
const up = v(0, 1, 0), side = v(1, 0, 0), front = v(0, 0, 1)

function machinedGrain() {
  const width = 32, height = 256, data = new Uint8Array(width * height * 4)
  for (let y = 0; y < height; y++) {
    const band = Math.sin(y * 4.27) * 6 + Math.sin(y * 1.49) * 4
    for (let x = 0; x < width; x++) {
      const index = 4 * (y * width + x)
      const value = 221 + band + ((x * 37 + y * 61) % 17)
      data.fill(value, index, index + 3)
      data[index + 3] = 255
    }
  }
  const texture = new DataTexture(data, width, height)
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.magFilter = LinearFilter
  texture.minFilter = LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.needsUpdate = true
  return texture
}
const grain = machinedGrain()
const shell = new MeshStandardMaterial({
  name: 'Satin stainless steel', color: '#77858b', metalness: .92, roughness: .40,
  roughnessMap: grain, bumpMap: grain, bumpScale: .000075,
})
const rim = new MeshStandardMaterial({ name: 'Machined stainless steel', color: '#b3bfc3', metalness: .89, roughness: .23 })
const edge = new MeshStandardMaterial({ name: 'Untreated metal and welds', color: '#737c7d', metalness: .82, roughness: .43 })
const nickel = new MeshStandardMaterial({
  name: 'Satin nickel plated brass', color: '#aca395', metalness: .90, roughness: .30,
  roughnessMap: grain, bumpMap: grain, bumpScale: .000035,
})
const dark = new MeshStandardMaterial({ name: 'Black vent cap', color: '#252926', roughness: .59 })
const gasket = new MeshStandardMaterial({ name: 'EPDM gasket', color: '#25292a', roughness: .86 })
const casting = new MeshStandardMaterial({ name: 'Coated pump casting', color: '#424c51', metalness: .38, roughness: .49 })
const support = new MeshStandardMaterial({ name: 'Folded cabinet steel', color: '#3c484d', metalness: .48, roughness: .52 })

function mesh(parent: Group, name: string, geometry: BufferGeometry, material: MeshStandardMaterial) {
  const object = new Mesh(geometry, material)
  object.name = name
  parent.add(object)
  return object
}
function turn(parent: Group, name: string, section: readonly (readonly [number, number])[], material: MeshStandardMaterial) {
  return mesh(parent, name, new LatheGeometry(section.map(([r, y]) => new Vector2(r, y)), 80), material)
}
function cylinder(parent: Group, name: string, p: Vector3, axis: Vector3, r: number, length: number, material: MeshStandardMaterial, faces = 56) {
  const object = mesh(parent, name, new CylinderGeometry(r, r, length, faces), material)
  object.position.copy(p)
  object.quaternion.setFromUnitVectors(up, axis)
  return object
}
function circle(parent: Group, name: string, p: Vector3, axis: Vector3, r: number, width: number, material: MeshStandardMaterial) {
  const object = mesh(parent, name, new TorusGeometry(r, width, 10, 80), material)
  object.position.copy(p)
  object.quaternion.setFromUnitVectors(front, axis)
  return object
}
function tube(parent: Group, name: string, points: Vector3[], radius: number) {
  return mesh(parent, name, new TubeGeometry(new CatmullRomCurve3(points), 48, radius, 32, false), shell)
}
function box(parent: Group, name: string, p: Vector3, size: Vector3, material: MeshStandardMaterial) {
  const object = mesh(parent, name, new BoxGeometry(size.x, size.y, size.z), material)
  object.position.copy(p)
  return object
}

function knurl(root: Group, name: string, geometry: BufferGeometry, material: MeshStandardMaterial, count: number, r: number, y: number) {
  const ring = new InstancedMesh(geometry, material, count)
  ring.name = name
  const tooth = new Object3D()
  for (let i = 0; i < count; i++) {
    const a = i * 2 * Math.PI / count
    tooth.position.set(r * Math.cos(a), y, r * Math.sin(a))
    tooth.rotation.y = -a
    tooth.updateMatrix()
    ring.setMatrixAt(i, tooth.matrix)
  }
  root.add(ring)
}

function airVent(id: Spot) {
  const root = new Group()
  root.name = id
  const [x, y, z] = spots[id].base
  root.position.set(x, y, z)
  // The base is the pipe saddle. The male stem seats inside the upright boss.
  turn(root, 'Welded threaded boss', [[0,-.006],[.018,-.006],[.018,.005],[.016,.009],[.016,.020],[.014,.024],[.009,.024],[.009,.004],[0,.004]], shell)
  circle(root, 'Boss perimeter weld', v(0, .001, 0), up, .018, .0015, edge)
  cylinder(root, 'Inlet hex fitting', v(0,.031,0), up, .016, .017, nickel, 6)
  circle(root, 'Body seal', v(0,.043,0), up, .0165, .0015, gasket)
  turn(root, 'Plated float chamber', [[0,.035],[.012,.035],[.016,.040],[.017,.045],[.026,.051],[.029,.058],[.029,.088],[.028,.092],[.026,.094],[0,.094]], nickel)
  turn(root, 'Machined top cover', [[0,.092],[.027,.092],[.030,.094],[.030,.102],[.028,.105],[.022,.108],[.011,.109],[0,.109]], nickel)
  circle(root, 'Cover joint', v(0,.094,0), up, .0287, .00075, edge)
  knurl(root, 'Cover knurl', new CylinderGeometry(.00070, .00070, .006, 6), nickel, 64, .0297, .098)
  turn(root, 'Air release neck', [[0,.106],[.009,.106],[.009,.114],[.0065,.116],[.0065,.125],[0,.125]], nickel)
  turn(root, 'Bleed screw cap', [[0,.116],[.009,.116],[.0094,.118],[.0094,.127],[.0079,.130],[.002,.130],[.002,.126],[0,.126]], dark)
  knurl(root, 'Cap grip', new BoxGeometry(.0011, .007, .0017), dark, 24, .0093, .122)
  const anchor = new Object3D()
  anchor.name = id + '-anchor'
  anchor.position.y = .130
  root.add(anchor)
  return { root, anchor }
}

function filter(parent: Group, id: 'filter-left' | 'filter-right') {
  const [x, y, z] = spots[id].base
  const axisY = y - .114
  const housing = new Group()
  housing.name = 'Secondary filter housing'
  housing.position.set(x, axisY, 0)
  parent.add(housing)
  const body = turn(housing, 'Welded filter shell', [[0,-.198],[.091,-.198],[.106,-.181],[.113,-.157],[.114,-.118],[.114,.411],[.118,.425],[.125,.438],[.124,.460],[0,.460]], shell)
  body.rotation.x = Math.PI / 2
  for (const depth of [-.117, .421]) circle(housing, 'Circumferential weld', v(0,0,depth), front, .114, .0019, edge)
  cylinder(housing, 'End cover', v(0,0,.461), front, .119, .019, rim)
  circle(housing, 'End cover gasket', v(0,0,.459), front, .122, .0022, gasket)
  const clamp = turn(housing, 'Rolled clamp band', [[.121,-.014],[.132,-.014],[.135,-.009],[.135,.009],[.132,.014],[.121,.014],[.121,-.014]], shell)
  clamp.rotation.x = Math.PI / 2
  clamp.position.z = .451
  for (const depth of [.441,.461]) circle(housing, 'Clamp lip', v(0,0,depth), front, .132, .0022, rim)
  for (const offset of [-1,1]) {
    box(housing, 'Clamp lug', v(offset*.137,.007,.451), v(.036,.036,.026), rim)
    cylinder(housing, 'Clamp retaining nut', v(offset*.150,.025,.451), up, .012, .016, edge, 6)
  }
  cylinder(housing, 'Cover handle socket', v(0,0,.477), front, .024,.025, edge, 6)
  cylinder(housing, 'Cover handle stem', v(0,0,.503), front, .008,.054, rim)
  cylinder(housing, 'Cover grip', v(0,0,.529), side, .010,.103, rim)
  cylinder(housing, 'Filter outlet neck', v(0,.146,-.057), up, .047,.113, shell)
  for (const h of [.164,.181]) {
    cylinder(housing, 'Outlet joint collar', v(0,h,-.057), up, .062,.014, rim)
    circle(housing, 'Outlet collar edge', v(0,h+.005,-.057), up, .059,.0015, edge)
  }
  circle(housing, 'Vent takeoff weld seat', v(0,.113,z), up, .021,.0016, edge)
}

function bentManifolds(parent: Group) {
  const filterY = 1.497, upperY = 1.785, upperZ = -.057, pumpY = .970
  cylinder(parent, 'Common filter outlet manifold', v(0,upperY,upperZ), side, .075,.909, shell)
  for (const x of [-.450,.450]) cylinder(parent, 'Upper header pressed end cap', v(x,upperY,upperZ), side, .0755,.016, rim)
  for (const x of [-.245,.245]) {
    cylinder(parent, 'Filter manifold takeoff', v(x,1.687,upperZ), up, .047,.089, shell)
    tube(parent, 'Pump discharge to filter', [
      v(x,filterY,-.17), v(x,filterY,-.28), v(x,1.43,-.337), v(x,1.30,-.337),
      v(x,1.219,-.276), v(x,1.191,-.195), v(x,1.134,-.134), v(x,1.080,-.134),
    ], .049)
    for (const y of [1.32,1.342]) cylinder(parent,'Discharge coupling rim',v(x,y,-.337),up,.065,.011,rim)
    cylinder(parent, 'Discharge flange', v(x,1.101,-.134), up, .064,.021, edge)
  }

  const [, y, z] = spots['pump-header'].base
  const headerY = y - .090
  cylinder(parent, 'Pump inlet lower manifold', v(0,headerY,z), side, .090,.858, shell)
  for (const x of [-.429,.429]) {
    cylinder(parent, 'Lower header pressed end cap', v(x,headerY,z), side, .091,.017, rim)
    circle(parent, 'Lower header seam', v(x*.95,headerY,z), side, .090,.0024, edge)
  }
  for (const x of [-.245,.245]) {
    tube(parent, 'Pump inlet branch', [
      v(x,headerY+.066,z), v(x,.65,z), v(x,.86,z), v(x,.935,-.403),
      v(x,pumpY,-.335), v(x,pumpY,-.217),
    ], .052)
    for (const y of [.555,.581]) cylinder(parent, 'Inlet branch collar', v(x,y,z), up, .064,.012, rim)
    cylinder(parent, 'Pump suction coupling', v(x,pumpY,-.230), front, .076,.026, rim)
    cylinder(parent, 'Pump volute', v(x,pumpY,-.143), front, .127,.152, casting)
    cylinder(parent, 'Pump rear flange', v(x,pumpY,-.216), front, .130,.020, edge)
    for (let i=0; i<8; i++) {
      const a=i*Math.PI/4
      cylinder(parent, 'Pump flange fastener', v(x+.104*Math.cos(a),pumpY+.104*Math.sin(a),-.224), front, .009,.012, rim, 6)
    }
    cylinder(parent, 'Pump motor body', v(x,pumpY,.077), front, .113,.300, casting)
    cylinder(parent, 'Pump motor end cover', v(x,pumpY,.227), front, .118,.023, casting)
    for (let i=0; i<24; i++) {
      const a=i*Math.PI/12
      const fin=box(parent,'Motor cooling rib',v(x+.115*Math.cos(a),pumpY+.115*Math.sin(a),.075),v(.016,.010,.266),casting)
      fin.rotation.z=a
    }
    for (const dx of [-.077,.077]) box(parent,'Motor foot',v(x+dx,.834,.096),v(.053,.045,.192),casting)
  }
}

export function createModel() {
  const root = new Group(), assembly = new Group()
  root.name = 'XDU2300 air vent inspection'
  assembly.name = 'Reconstructed fittings and connections'
  root.add(assembly)
  filter(assembly, 'filter-left')
  filter(assembly, 'filter-right')
  bentManifolds(assembly)
  box(assembly, 'Filter support shelf', v(0,1.321,.19), v(1.05,.022,.627), support)
  box(assembly, 'Pump support shelf', v(0,.806,.036), v(1.08,.022,.575), support)
  for (const z of [-.559,.549]) box(assembly, 'Upper cabinet crossmember', v(0,2.223,z), v(1.102,.071,.054), support)
  const vents = new Map<Spot, ReturnType<typeof airVent>>()
  for (const id of spotIds) {
    const vent = airVent(id)
    assembly.add(vent.root)
    vents.set(id, vent)
  }
  return { root, vents }
}

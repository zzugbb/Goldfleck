import {
  BoxGeometry, BufferGeometry, CylinderGeometry, DataTexture, Group, InstancedMesh, LatheGeometry,
  LinearFilter, LinearMipmapLinearFilter, Mesh, MeshStandardMaterial, RepeatWrapping,
  TorusGeometry, TubeGeometry, CatmullRomCurve3, Vector2, Vector3, Object3D,
} from 'three'
import { spotIds, spots, type Spot } from './data'

const v = (x: number, y: number, z: number) => new Vector3(x, y, z)
const up = v(0, 1, 0), side = v(1, 0, 0), front = v(0, 0, 1)

function metalGrain(turned: boolean) {
  const width = 32, height = 256, data = new Uint8Array(width * height * 4)
  for (let y = 0; y < height; y++) {
    const band = turned ? Math.sin(y * 4.27) * 6 + Math.sin(y * 1.49) * 4 : 0
    for (let x = 0; x < width; x++) {
      const index = 4 * (y * width + x)
      const grain = ((Math.imul(x + 91, 15485863) ^ Math.imul(y + 19, 32452843)) >>> 11) % 27
      const value = 215 + band + grain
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
const grain = metalGrain(true)
const castGrain = metalGrain(false)
const shell = new MeshStandardMaterial({
  name: 'Satin stainless steel', color: '#77858b', metalness: .92, roughness: .40,
  roughnessMap: grain, bumpMap: grain, bumpScale: .000075,
})
const rim = new MeshStandardMaterial({ name: 'Machined stainless steel', color: '#b3bfc3', metalness: .89, roughness: .23 })
const edge = new MeshStandardMaterial({ name: 'Untreated metal and welds', color: '#737c7d', metalness: .82, roughness: .43 })
const nickel = new MeshStandardMaterial({
  name: 'Cast nickel-plated brass', color: '#a6adb0', metalness: .89, roughness: .42,
  roughnessMap: castGrain, bumpMap: castGrain, bumpScale: .00010,
})
const nickelMachined = new MeshStandardMaterial({
  name: 'Machined nickel-plated brass', color: '#c0c6c9', metalness: .94, roughness: .27,
  roughnessMap: grain, bumpMap: grain, bumpScale: .00004,
})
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

function saddleWeld(parent: Group, acrossPipe: 'x' | 'z', pipeRadius: number) {
  const geometry = new TorusGeometry(.0176, .00165, 12, 96).rotateX(Math.PI / 2)
  const vertices = geometry.attributes.position
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i), z = vertices.getZ(i)
    const offset = acrossPipe === 'x' ? x : z
    const tubeSurface = Math.sqrt(pipeRadius ** 2 - offset ** 2) - pipeRadius
    const beadHeight = .00066 + .00026 * Math.sin(25 * Math.atan2(z, x))
    vertices.setY(i, vertices.getY(i) + tubeSurface + beadHeight)
  }
  geometry.computeVertexNormals()
  mesh(parent, 'Weld bead following the pipe saddle', geometry, edge)
}

function exposedThread(parent: Group) {
  const pitch = .00135, turns = 5
  const path = new CatmullRomCurve3(Array.from({ length: 81 }, (_, i) => {
    const fraction = i / 80, a = fraction * turns * Math.PI * 2
    return v(.0081 * Math.cos(a), .029 + fraction * pitch * turns, .0081 * Math.sin(a))
  }))
  mesh(parent, 'Visible thread crest', new TubeGeometry(path, 112, .00048, 6, false), nickelMachined)
}

function airVent(id: Spot) {
  const root = new Group()
  root.name = id
  const [x, y, z] = spots[id].base
  root.position.set(x, y, z)
  turn(root, 'Welded threaded boss', [[0,-.005],[.017,-.005],[.017,.002],[.015,.006],[.014,.018],[.012,.021],[.009,.021],[.009,-.005],[0,-.005]], shell)
  if (id === 'pump-header') saddleWeld(root, 'z', .090)
  else saddleWeld(root, 'x', .114)
  cylinder(root, 'Hex socket adapter', v(0,.025,0), up, .0145,.009, nickelMachined, 6)
  cylinder(root, 'Valve stem', v(0,.034,0), up, .0079,.016, nickelMachined)
  exposedThread(root)

  turn(root, 'Cast float chamber', [[0,.037],[.009,.037],[.012,.038],[.019,.039],[.022,.042],[.0235,.047],[.0237,.087],[.024,.091],[0,.091]], nickel)
  turn(root, 'Flat machined cover', [[0,.088],[.024,.088],[.026,.090],[.0275,.092],[.0275,.101],[.0264,.103],[0,.103]], nickelMachined)
  circle(root, 'Cover joint', v(0,.0895,0), up, .0247,.00048, edge)
  knurl(root, 'Cover knurl', new CylinderGeometry(.00057,.00057,.008,6), nickelMachined, 76,.02735,.0966)

  // The reference cap sits off centre and has a plated hex and knurled shoulder.
  const release = new Group()
  release.name = 'Offset metallic air release cap'
  release.position.set(-.011,.103,.003)
  root.add(release)
  turn(release, 'Air release base', [[0,0],[.007,0],[.007,.002],[.0053,.004],[.0046,.010],[0,.010]], nickelMachined)
  cylinder(release, 'Cap stem wrench flats', v(0,.013,0), up, .00565,.007, nickelMachined, 6)
  circle(release, 'Cap neck joint', v(0,.018,0), up, .0043,.00055, edge)
  turn(release, 'Machined cap crown', [[0,.017],[.0046,.017],[.0054,.019],[.0054,.025],[.00465,.027],[0,.027]], nickelMachined)
  knurl(release, 'Cap grip', new CylinderGeometry(.00049,.00049,.005,6), nickelMachined, 28,.00528,.022)
  const anchor = new Object3D()
  anchor.name = id + '-anchor'
  anchor.position.y = .027
  release.add(anchor)
  return { root, anchor }
}

function filterClamp(housing: Group) {
  const depth = .451, gap = .041, span = Math.PI - 2 * gap
  const profile = [
    [.121,-.014],[.132,-.014],[.135,-.009],[.135,.009],[.132,.014],[.121,.014],[.121,-.014],
  ].map(([r, z]) => new Vector2(r, z))
  for (const half of [0, Math.PI]) {
    const band = mesh(housing, 'Split V-band clamp', new LatheGeometry(profile, 56, half - Math.PI / 2 + gap, span), shell)
    band.rotation.x = Math.PI / 2
    band.position.z = depth
    for (const z of [.441,.461]) {
      const lip = mesh(housing, 'Rolled clamp edge', new TorusGeometry(.132,.0022,8,52,span), rim)
      lip.rotation.z = half + gap
      lip.position.z = z
    }
  }
  for (const y of [-.017,.017]) {
    box(housing, 'Clamp hinge leaf', v(.135,y,depth), v(.028,.016,.025), rim)
    box(housing, 'Swing bolt ear', v(-.137,y,depth), v(.031,.014,.024), rim)
  }
  cylinder(housing, 'Hinge knuckle', v(.145,0,depth), front, .009,.032, edge, 28)
  cylinder(housing, 'Hinge pin', v(.145,0,depth), front, .0055,.041, rim, 24)
  cylinder(housing, 'Swing pivot pin', v(-.148,-.019,depth), front, .006,.033, edge, 24)
  cylinder(housing, 'Swing bolt stem', v(-.148,.005,depth), up, .0046,.044, edge, 24)
  cylinder(housing, 'Latch washer', v(-.148,.026,depth), up, .010,.003, rim, 28)
  cylinder(housing, 'Latch hex nut', v(-.148,.033,depth), up, .009,.010, nickelMachined, 6)
}

function filter(parent: Group, id: 'filter-left' | 'filter-right') {
  const [x, y] = spots[id].base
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
  filterClamp(housing)
  cylinder(housing, 'Cover handle socket', v(0,0,.477), front, .024,.025, edge, 6)
  cylinder(housing, 'Cover handle stem', v(0,0,.503), front, .008,.054, rim)
  cylinder(housing, 'Cover grip', v(0,0,.529), side, .010,.103, rim)
  cylinder(housing, 'Filter outlet neck', v(0,.146,-.057), up, .047,.113, shell)
  for (const h of [.164,.181]) {
    cylinder(housing, 'Outlet joint collar', v(0,h,-.057), up, .062,.014, rim)
    circle(housing, 'Outlet collar edge', v(0,h+.005,-.057), up, .059,.0015, edge)
  }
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

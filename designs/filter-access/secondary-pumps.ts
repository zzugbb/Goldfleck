import {
  BufferGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial,
  TorusGeometry, TubeGeometry, CatmullRomCurve3, Vector3,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { axis, pumpHeaderRadius, pumpHeaderVentBase, rearIsolationFace } from './data'

const v = (x: number, y: number, z: number) => new Vector3(x, y, z)
const up = v(0, 1, 0), side = v(1, 0, 0), front = v(0, 0, 1)

const shell = new MeshStandardMaterial({
  name: 'Satin stainless steel', color: '#77858b', metalness: .92, roughness: .34,
})
const rim = new MeshStandardMaterial({ name: 'Machined stainless steel', color: '#b3bfc3', metalness: .89, roughness: .23 })
const edge = new MeshStandardMaterial({ name: 'Untreated metal and welds', color: '#737c7d', metalness: .82, roughness: .43 })
const casting = new MeshStandardMaterial({ name: 'Coated pump casting', color: '#424c51', metalness: .38, roughness: .49 })
const support = new MeshStandardMaterial({ name: 'Folded cabinet steel', color: '#3c484d', metalness: .48, roughness: .52 })

function mesh(parent: Group, name: string, geometry: BufferGeometry, material: MeshStandardMaterial) {
  const object = new Mesh(geometry, material)
  object.name = name
  parent.add(object)
  return object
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
  const object = mesh(parent, name, new RoundedBoxGeometry(size.x, size.y, size.z, 2, .002), material)
  object.position.copy(p)
  return object
}

export function mountSecondaryPumps(parent: Group) {
  const filterY = axis[1], pumpY = .970
  for (const x of [-axis[0], axis[0]]) {
    cylinder(parent, 'Rear filter mating collar', v(x,filterY,rearIsolationFace-.006), front, .072,.014, rim)
    tube(parent, 'Pump discharge to filter', [
      v(x,filterY,rearIsolationFace-.009), v(x,filterY,-.28), v(x,1.43,-.337), v(x,1.30,-.337),
      v(x,1.219,-.276), v(x,1.191,-.195), v(x,1.134,-.134), v(x,1.080,-.134),
    ], .049)
    for (const y of [1.32,1.342]) cylinder(parent,'Discharge coupling rim',v(x,y,-.337),up,.065,.011,rim)
    cylinder(parent, 'Discharge flange', v(x,1.101,-.134), up, .064,.021, edge)
  }

  const [, y, z] = pumpHeaderVentBase
  const headerY = y - pumpHeaderRadius
  cylinder(parent, 'Pump inlet lower manifold', v(0,headerY,z), side, pumpHeaderRadius,.858, shell)
  for (const x of [-.429,.429]) {
    cylinder(parent, 'Lower header pressed end cap', v(x,headerY,z), side, .091,.017, rim)
    circle(parent, 'Lower header seam', v(x*.95,headerY,z), side, pumpHeaderRadius,.0024, edge)
  }
  for (const x of [-axis[0], axis[0]]) {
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
    cylinder(parent, 'Motor to volute adapter', v(x,pumpY,-.045), front, .106,.068, edge)
    cylinder(parent, 'Pump motor body', v(x,pumpY,.160), front, .137,.364, casting)
    cylinder(parent, 'Pump motor end cover', v(x,pumpY,.352), front, .141,.026, casting)
    circle(parent, 'Motor end cover seam', v(x,pumpY,.355), front, .133,.0017, edge)
    cylinder(parent, 'Recessed motor end cap', v(x,pumpY,.369), front, .119,.011, support)
    for (let i=0; i<24; i++) {
      const a=i*Math.PI/12
      const fin=box(parent,'Cast motor cooling rib',v(x+.137*Math.cos(a),pumpY+.137*Math.sin(a),.150),v(.019,.009,.306),casting)
      fin.rotation.z=a
    }
    for (const dx of [-.080,.080]) {
      box(parent,'Motor foot',v(x+dx,.834,.145),v(.070,.042,.218),casting)
      for (const z of [.057,.231]) cylinder(parent,'Motor foot fastener',v(x+dx,.858,z),up,.008,.009,rim,6)
    }
    box(parent,'Motor terminal box',v(x,pumpY+.137,.113),v(.132,.053,.129),casting)
    box(parent,'Terminal box gasket',v(x,pumpY+.164,.113),v(.127,.004,.126),edge)
    box(parent,'Terminal box cover',v(x,pumpY+.171,.113),v(.137,.012,.136),support)
    for (const dx of [-.052,.052]) for (const z of [.060,.166]) {
      cylinder(parent,'Terminal cover fastener',v(x+dx,pumpY+.179,z),up,.004,.004,rim,6)
    }
  }
  box(parent, 'Pump support shelf', v(0,.806,.036), v(1.08,.022,.746), support)
}

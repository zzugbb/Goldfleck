import {
  BufferGeometry, CylinderGeometry, DataTexture, Group, InstancedMesh, LatheGeometry,
  LinearFilter, LinearMipmapLinearFilter, Mesh, MeshStandardMaterial, RepeatWrapping,
  TorusGeometry, TubeGeometry, CatmullRomCurve3, Vector2, Vector3, Object3D,
} from 'three'
import type { Position } from '../filter-access/data'

const v = (x: number, y: number, z: number) => new Vector3(x, y, z)
const up = v(0, 1, 0), front = v(0, 0, 1)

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
  name: 'Satin stainless steel', color: '#77858b', metalness: .92, roughness: .34,
})
const edge = new MeshStandardMaterial({ name: 'Untreated metal and welds', color: '#737c7d', metalness: .82, roughness: .43 })
const nickel = new MeshStandardMaterial({
  name: 'Cast nickel-plated brass', color: '#a6adb0', metalness: .89, roughness: .42,
  roughnessMap: castGrain, bumpMap: castGrain, bumpScale: .00010,
})
const nickelMachined = new MeshStandardMaterial({
  name: 'Machined nickel-plated brass', color: '#c0c6c9', metalness: .94, roughness: .27,
  roughnessMap: grain, bumpMap: grain, bumpScale: .00004,
})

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

export function createAirVent(id: string, base: Position, acrossPipe: 'x' | 'z', pipeRadius: number) {
  const root = new Group()
  root.name = id
  root.position.set(...base)
  turn(root, 'Welded threaded boss', [[0,-.005],[.017,-.005],[.017,.002],[.015,.006],[.014,.018],[.012,.021],[.009,.021],[.009,-.005],[0,-.005]], shell)
  saddleWeld(root, acrossPipe, pipeRadius)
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

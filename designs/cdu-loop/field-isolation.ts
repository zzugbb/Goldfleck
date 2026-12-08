import {
  CurvePath, CylinderGeometry, Group, LatheGeometry, LineCurve3,
  Matrix4, Mesh, MeshStandardMaterial, Vector2, Vector3, type BufferGeometry,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

const cast = new MeshStandardMaterial({
  name: 'Butterfly valve / epoxy-coated casting', color: '#384042', metalness: .43, roughness: .62,
})
const collar = new MeshStandardMaterial({
  name: 'Butterfly valve / grooved couplings', color: '#727f80', metalness: .72, roughness: .33,
})
const zinc = new MeshStandardMaterial({
  name: 'Butterfly valve / plated stem and lever', color: '#a2acac', metalness: .76, roughness: .37,
})
const grip = new MeshStandardMaterial({
  name: 'Butterfly valve / dipped handle grip', color: '#98533b', metalness: .12, roughness: .61,
})

export function mountFieldIsolation(parent: Group, path: CurvePath<Vector3>, name: string,
  center: Vector3, direction: Vector3, radius: number, stem: Vector3,
) {
  const depth = radius * 1.9
  const halfLength = depth / 2 + .021
  const before = center.clone().addScaledVector(direction, -halfLength)
  const after = center.clone().addScaledVector(direction, halfLength)
  const index = path.curves.findIndex(segment => {
    if (!(segment instanceof LineCurve3)) return false
    const axis = segment.v2.clone().sub(segment.v1).normalize()
    const offset = center.clone().sub(segment.v1)
    return axis.dot(direction) > .9999 && offset.clone().cross(axis).length() < .0001
      && offset.dot(axis) > halfLength && segment.v2.clone().sub(after).dot(axis) > 0
  })
  const span = path.curves[index]
  if (!(span instanceof LineCurve3)) throw new Error('Isolation valve does not fit its straight spool: ' + name)

  const valve = new Group()
  valve.name = name
  valve.position.copy(center)
  const cross = new Vector3().crossVectors(direction, stem)
  valve.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(cross, direction, stem))
  parent.add(valve)

  function place(geometry: BufferGeometry, material: MeshStandardMaterial, x = 0, y = 0, z = 0) {
    const mesh = new Mesh(geometry, material)
    mesh.position.set(x, y, z)
    valve.add(mesh)
    return mesh
  }
  function turned(profile: number[][], material: MeshStandardMaterial) {
    place(new LatheGeometry(profile.map(([r, y]) => new Vector2(r, y)), 48), material)
  }
  turned([
    [radius - .003, -depth / 2], [radius * 1.44, -depth / 2], [radius * 1.54, -depth * .32],
    [radius * 1.54, depth * .32], [radius * 1.44, depth / 2], [radius - .003, depth / 2],
    [radius - .003, -depth / 2],
  ], cast)
  for (const sign of [-1, 1]) {
    const y = sign * (depth / 2 + .011)
    turned([
      [radius - .003, y - .012], [radius * 1.20, y - .012], [radius * 1.25, y - .008],
      [radius * 1.25, y + .008], [radius * 1.20, y + .012], [radius - .003, y + .012],
      [radius - .003, y - .012],
    ], collar)
    for (const side of [-1, 1]) {
      place(new RoundedBoxGeometry(.028, .020, .022, 1, .003), collar, side * radius * 1.21, y)
      place(new CylinderGeometry(.0075, .0075, .013, 6).rotateX(Math.PI / 2),
        zinc, side * radius * 1.31, y, .017)
    }
  }

  place(new RoundedBoxGeometry(.048, .051, .028, 1, .006), cast, 0, 0, radius * 1.47)
  const leverZ = radius * 1.96
  const stemBase = radius * 1.55
  const stemLength = leverZ - stemBase + .007
  place(new CylinderGeometry(.018, .018, stemLength, 16).rotateX(Math.PI / 2),
    zinc, 0, 0, stemBase + stemLength / 2)
  const reach = .125 + (radius - .05) * 2
  place(new RoundedBoxGeometry(.020, reach + .035, .008, 1, .002), zinc, 0, reach / 2, leverZ)
  place(new RoundedBoxGeometry(.028, .077, .014, 1, .004), grip, 0, reach, leverZ)
  place(new CylinderGeometry(.009, .009, .012, 6).rotateX(Math.PI / 2), zinc, 0, 0, leverZ + .007)

  const approach = new CurvePath<Vector3>(), depart = new CurvePath<Vector3>()
  for (const piece of path.curves.slice(0, index)) approach.add(piece)
  approach.add(new LineCurve3(span.v1, before))
  depart.add(new LineCurve3(after, span.v2))
  for (const piece of path.curves.slice(index + 1)) depart.add(piece)
  return [approach, depart] as const
}

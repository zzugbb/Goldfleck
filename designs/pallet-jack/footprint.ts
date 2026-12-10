import { Mesh, Vector3 } from 'three'
import type { Object3D } from 'three'
import { convexHull } from './turn.ts'
import type { Point } from './turn.ts'

export function projectModel(root: Object3D): Point[] {
  root.updateWorldMatrix(true, true)
  const point = new Vector3()
  const hulls: Point[] = []
  root.traverse(object => {
    if (!(object instanceof Mesh)) return
    const position = object.geometry.getAttribute('position')
    const points: Point[] = []
    for (let index = 0; index < position.count; index++) {
      point.fromBufferAttribute(position, index).applyMatrix4(object.matrixWorld)
      points.push([point.x, point.z])
    }
    hulls.push(...convexHull(points))
  })
  return convexHull(hulls)
}

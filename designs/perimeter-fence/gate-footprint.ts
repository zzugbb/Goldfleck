import { Box3, Mesh, Vector3 } from 'three'
import type { Object3D } from 'three'
import { convexHull } from './clearance.ts'
import type { GateFootprint, Point } from './clearance.ts'

export function readGateFootprint(model: Object3D): GateFootprint {
  model.updateWorldMatrix(true,true)
  const hinge = model.getObjectByName('GATE_HINGE_PIVOT')
  const hingeLower = model.getObjectByName('FIXED_HINGE_LOWER')
  const hingeUpper = model.getObjectByName('FIXED_HINGE_UPPER')
  const latch = model.getObjectByName('ADJUSTABLE_SLAM_PLATE')
  if (!hinge || !hingeLower || !hingeUpper || !latch) throw Error('Incomplete gate assembly')
  const pivot = hinge.getWorldPosition(new Vector3())
  const points: Point[] = []
  const vertex = new Vector3()
  hinge.traverse(object=>{
    if (!(object instanceof Mesh)) return
    const position = object.geometry.getAttribute('position')
    for(let i=0;i<position.count;i++) {
      vertex.fromBufferAttribute(position,i).applyMatrix4(object.matrixWorld)
      points.push([vertex.x-pivot.x,vertex.z-pivot.z])
    }
  })
  return {
    hull: convexHull(points),
    pivot: [pivot.x,pivot.z],
    hingeLimit: Math.max(
      new Box3().setFromObject(hingeLower,true).max.x,
      new Box3().setFromObject(hingeUpper,true).max.x,
    ),
    latchLimit: new Box3().setFromObject(latch,true).min.x,
  }
}

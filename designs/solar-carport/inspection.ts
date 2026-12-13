import { Mesh, Vector3, type Object3D } from 'three'

// The cap plate stays on its column. Its hardware spans both plate and rafter,
// so it must follow the beam when the visitor removes the roof.
export function inspection(model: Object3D) {
  const frames: Object3D[] = []
  const roof: Object3D[] = []
  const connections: Object3D[] = []
  const panels = model.getObjectByName('ARRAY')!
  model.traverse((n) => {
    if (n.name.startsWith('FRAME')) frames.push(n)
    if (/^(SLOPE|DRAIN|RISER)/.test(n.name)) roof.push(n)
    if (n.name.startsWith('BEAM')) connections.push(n)
    if (
      n.parent?.name.startsWith('CAP') &&
      (n.name.startsWith('NUT') || (n instanceof Mesh && n.material.name === 'Fixings'))
    )
      connections.push(n)
  })

  function display(covered: boolean, isolatedX?: number) {
    const selected =
      isolatedX === undefined
        ? undefined
        : frames.reduce((a, b) =>
            Math.abs(a.position.x - isolatedX) < Math.abs(b.position.x - isolatedX) ? a : b,
          )
    for (const frame of frames) frame.visible = !selected || frame === selected
    for (const n of roof) n.visible = covered && !selected
    for (const n of connections) n.visible = covered
  }
  return { panels, display }
}

// All three junction boxes are grouped with the module, including their covers
// and polarity markings. Resolve the hit in module coordinates on the pitched roof.
export function moduleHit(
  unit: Object3D,
  point: Vector3,
  ray: Vector3,
): { view: 'cable' | 'array' | 'underside'; target: Vector3 } {
  const local = unit.worldToLocal(point.clone())
  const center = unit.getWorldPosition(new Vector3())
  if (Math.abs(local.z) <= 0.028 && local.y < 0.0224 && Math.abs(local.x) <= 0.442) {
    return { view: 'cable', target: point.clone() }
  }
  const normal = new Vector3(0, 1, 0).transformDirection(unit.matrixWorld)
  return { view: ray.dot(normal) > 0 ? 'underside' : 'array', target: center }
}

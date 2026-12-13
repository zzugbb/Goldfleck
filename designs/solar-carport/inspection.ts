import { Mesh, Vector3, type Object3D } from 'three'

export const cableDirection = [-0.32, -1, -0.3] as const

// The cap plate stays on its column. Its hardware spans both plate and rafter,
// so it must follow the beam when the visitor removes the roof.
export function inspection(model: Object3D) {
  const frames: Object3D[] = []
  const accessories: Object3D[] = []
  const connections: Object3D[] = []
  const panels = model.getObjectByName('ARRAY')!
  model.traverse((n) => {
    if (n.name.startsWith('FRAME')) frames.push(n)
    if (/^(DRAIN|RISER|SEAT)/.test(n.name)) accessories.push(n)
    if (n.name.startsWith('BEAM')) connections.push(n)
    if (
      n.parent?.name.startsWith('CAP') &&
      (n.name.startsWith('NUT') || (n instanceof Mesh && n.material.name === 'Fixings'))
    )
      connections.push(n)
  })

  function display(mode: 'full' | 'open' | 'array' | { frameX: number }) {
    const selected =
      typeof mode === 'object'
        ? frames.reduce((a, b) =>
            Math.abs(a.position.x - mode.frameX) < Math.abs(b.position.x - mode.frameX) ? a : b,
          )
        : undefined
    // The outside rafters run directly under the end modules' junction boxes.
    for (const frame of frames) frame.visible = mode !== 'array' && (!selected || frame === selected)
    panels.parent!.visible = mode === 'full' || mode === 'array'
    for (const n of accessories) n.visible = mode === 'full'
    for (const n of connections) n.visible = mode !== 'open'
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

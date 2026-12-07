import { Mesh, Raycaster, Vector2, Vector3, type Object3D, type OrthographicCamera } from 'three'
import type { WiringId } from './data'

export function pickVisibleWire(camera: OrthographicCamera, cdu: Object3D, cables: Object3D,
  samples: Readonly<Record<WiringId, Vector3[]>>, x: number, y: number, width: number, height: number, tolerance: number) {
  const parts: Mesh[] = []
  const owners = new Map<Object3D, WiringId>()
  cdu.traverseVisible(node => { if (node instanceof Mesh) parts.push(node) })
  const ids = Object.keys(samples) as WiringId[]
  for (const id of ids) cables.getObjectByName(id)?.traverseVisible(node => {
    if (!(node instanceof Mesh)) return
    parts.push(node)
    owners.set(node, id)
  })
  const ray = new Raycaster()
  const pointer = new Vector2()
  const at = (px: number, py: number) => {
    ray.setFromCamera(pointer.set(px * 2 / width - 1, 1 - py * 2 / height), camera)
    return ray.intersectObjects(parts, false)[0]
  }
  const direct = at(x, y)
  const exact = direct && owners.get(direct.object)
  if (exact) return exact

  // A thin wire can be smaller than a tap. Check depth again at the nearest
  // point on each centerline before accepting any expanded hit area.
  const start = new Vector3()
  const end = new Vector3()
  const toScreen = (world: Vector3, screen: Vector3) => {
    screen.copy(world).project(camera)
    screen.x = (screen.x + 1) * width / 2
    screen.y = (1 - screen.y) * height / 2
  }
  let matched: WiringId | undefined
  let closest = tolerance ** 2
  for (const id of ids) {
    const points = samples[id]
    toScreen(points[0], start)
    for (const point of points.slice(1)) {
      toScreen(point, end)
      const dx = end.x - start.x
      const dy = end.y - start.y
      const t = Math.max(0, Math.min(1, ((x - start.x) * dx + (y - start.y) * dy) / (dx ** 2 + dy ** 2 || 1)))
      const px = start.x + t * dx
      const py = start.y + t * dy
      const distance = (x - px) ** 2 + (y - py) ** 2
      start.copy(end)
      if (distance >= closest) continue
      const hit = at(px, py)
      if (!hit || owners.get(hit.object) !== id || (direct && direct.distance < hit.distance - .002)) continue
      closest = distance
      matched = id
    }
  }
  return matched
}

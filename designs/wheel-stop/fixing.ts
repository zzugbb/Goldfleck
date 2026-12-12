import { Vector3, type OrthographicCamera, type Vector2 } from 'three'
import profile from './profile.json' with { type: 'json' }

export function pickFixingMouth(
  camera: OrthographicCamera, cursor: Vector2, viewport: { width: number; height: number },
  rayY: number, surfaceY: number | undefined, touch: boolean,
) {
  const top = rayY < 0
  const faceY = top ? 0.1 : 0
  const metres = (top ? profile.mouthRadiusMm : profile.exitRadiusMm) / 1000
  // OrbitControls keeps world Y upright. A horizontal circular mouth projects
  // as an ellipse whose vertical radius depends on the viewing angle.
  const rx = metres * viewport.width * camera.zoom / (camera.right - camera.left)
  const ry = rx * Math.abs(rayY)
  if (ry < 1e-6) return
  // Only expand a resolvable mouth over the surrounding flat rubber.
  const allowPadding = ry >= 0.5 && surfaceY !== undefined && Math.abs(surfaceY - faceY) < 1e-5
  const pad = touch ? 8 : 4
  const reachX = allowPadding ? Math.max(rx + 1, pad) : rx
  const reachY = allowPadding ? Math.max(ry + 1, Math.min(pad, ry + 2)) : ry
  const point = new Vector3()
  let closest = Infinity
  let picked: number | undefined
  for (const [index, x] of profile.fixingXMm.entries()) {
    point.set(x / 1000, faceY, 0).project(camera)
    if (point.z < -1 || point.z > 1) continue
    const dx = (point.x - cursor.x) * viewport.width / 2
    const dy = (point.y - cursor.y) * viewport.height / 2
    if (Math.hypot(dx / reachX, dy / reachY) > 1) continue
    const distance = Math.hypot(dx / rx, dy / ry)
    if (distance < closest) {
      closest = distance
      picked = index
    }
  }
  return picked
}

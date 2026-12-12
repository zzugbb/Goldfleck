import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three'
import { cableRadius, v } from './layout.ts'

// The coil needs parallel transport as it passes through horizontal turns.
// The connected cable never runs parallel to X. Projecting X onto each
// section keeps vertices on the outermost and lowest measurement lines.
export function cableGeometry(points: Vector3[], pose: 'parked' | 'connected') {
  const sides = 16
  const pos: number[] = [],
    normal: number[] = [],
    idx: number[] = []
  let u = v(1, 0, 0)
  for (let i = 0; i < points.length; i++) {
    const t = points[Math.min(i + 1, points.length - 1)]
      .clone()
      .sub(points[Math.max(i - 1, 0)])
      .normalize()
    if (pose === 'connected') u.set(1, 0, 0)
    const w = t.clone().cross(u).normalize()
    u = w.clone().cross(t).normalize()
    for (let j = 0; j < sides; j++) {
      const a = (j * 2 * Math.PI) / sides
      const n = u.clone().multiplyScalar(Math.cos(a)).addScaledVector(w, Math.sin(a))
      normal.push(...n.toArray())
      pos.push(...points[i].clone().addScaledVector(n, cableRadius).toArray())
      if (i) {
        const b = i * sides + j,
          c = i * sides + ((j + 1) % sides)
        idx.push(b - sides, c - sides, b, b, c - sides, c)
      }
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new Float32BufferAttribute(normal, 3))
  return g.setIndex(idx)
}

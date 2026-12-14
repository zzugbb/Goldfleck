import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  TorusGeometry,
  Matrix4,
  Plane,
  Vector3,
} from 'three'
import { floors, risers, roof, edgeX } from './layout.ts'

// Lightweight, independent building diagram. Keep its geometry out of the asset downloads.
export function siteModel() {
  const group = new Group()
  group.scale.setScalar(0.001)
  const box = new BoxGeometry(),
    round = new CylinderGeometry(1, 1, 1, 40)
  const material = (color: number, opacity = 1) =>
    new MeshStandardMaterial({
      color,
      roughness: 0.63,
      opacity,
      transparent: opacity < 1,
      depthWrite: opacity === 1,
    })
  const shell = material(0xdeddd4, 0.6),
    seam = material(0x526061),
    slab = material(0x9eadae, 0.46),
    hot = material(0xe14b1b)
  const louver = material(0xb9c7c6)
  const pipe = [material(0x26687a), material(0xba7638)]
  function block(m: MeshStandardMaterial, x: number, y: number, z: number, w: number, h: number, d: number) {
    const o = new Mesh(box, m)
    o.position.set(x, y, z)
    o.scale.set(w, h, d)
    group.add(o)
    return o
  }
  for (const { x, y, z, w, h, d } of floors) {
    block(shell, x, y, z + d / 2, w, h, d)
    block(seam, x, y - h * 0.31, z + d * 0.9, w * 0.89, h * 0.095, d * 0.19)
    block(seam, x, y + h / 2 - 2, z + d / 2, w, 4, d)
    // Keep the simplified envelope legible from the orthographic inspection side.
    block(seam, x, y - h / 2 + 2, z + d - 2, w, 4, 4)
    block(seam, x, y - h * 0.19, z + d - 2, w * 0.93, 3, 4)
    for (let i = 0; i < 6; i++) block(louver, x, y + h / 2 - 0.5, z + d * (0.18 + 0.12 * i), w * 0.88, 1.2, 6)
    for (const a of [-1, 1]) block(seam, x + a * (w / 2 - 2), y, z + d - 2, 4, h, 4)
  }
  block(slab, 3520, 4950, -7560, 3650, 100, 1630)
  block(slab, 3520, roof - 55, -8950, 3650, 110, 3720)
  const axis = new Vector3(0, 1, 0)
  // At the shortest inlet (115 mm), leave a straight lead before the bend.
  const radius = 90
  const elbows = risers(0, 0).map(({ r }) => new TorusGeometry(radius, r, 40, 24, Math.PI / 2))
  const runs = [0, 1].flatMap((level) =>
    risers(level, 0).map(({ path }, i) => {
      const collar = new Mesh(round, seam)
      const foot = level === 0 ? new Mesh(round, seam) : null
      if (foot) group.add(foot)
      group.add(collar)
      const links = path.slice(1).map((_, j) => {
        const tube = new Mesh(round, pipe[i])
        const bend = j < path.length - 2 ? new Mesh(elbows[i], pipe[i]) : null
        group.add(tube)
        if (bend) group.add(bend)
        return { tube, bend }
      })
      return (move: number) => {
        const { path, r, x, z } = risers(level, move)[i]
        const points = path.map((p) => new Vector3(...p))
        collar.position.copy(points.at(-1)!).addScaledVector(axis, 5)
        collar.scale.set(r + 18, 10, r + 18)
        if (foot) {
          foot.position.set(x, 5005, z)
          foot.scale.set(r + 18, 10, r + 18)
        }
        const directions = points.slice(1).map((p, j) => p.clone().sub(points[j]).normalize())
        links.forEach(({ tube, bend }, j) => {
          const u = directions[j]
          const a = points[j].clone().addScaledVector(u, j ? radius : 0)
          const b = points[j + 1].clone().addScaledVector(u, bend ? -radius : 0)
          tube.position.lerpVectors(a, b, 0.5)
          tube.scale.set(r, a.distanceTo(b), r)
          tube.quaternion.setFromUnitVectors(axis, u)
          if (!bend) return
          const v = directions[j + 1]
          bend.position.copy(b).addScaledVector(v, radius)
          // Arc starts at -v with tangent u and ends at u with tangent v.
          const first = v.clone().negate()
          bend.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(first, u, first.clone().cross(u)))
        })
      }
    }),
  )
  hot.emissive.setHex(0xb53008)
  hot.clippingPlanes = [new Plane(new Vector3(-1, 0, 0), edgeX / 1000)]
  const contact = new Mesh(round, hot)
  contact.material.transparent = true
  contact.renderOrder = 2
  group.add(contact)
  const f = floors[1]
  function set(move: number) {
    runs.forEach((fn) => fn(move))
    const l = risers(0, move)[1]
    contact.visible = l.gap < 0
    contact.position.set(l.x, f.y, l.z)
    contact.scale.set(l.r + 0.2, f.h, l.r + 0.2)
  }
  return { group, set }
}

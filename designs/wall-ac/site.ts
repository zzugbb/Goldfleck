import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  Vector3,
} from 'three'
import { floors, risers, roof } from './layout.ts'

// Lightweight, independent building diagram. Keep its geometry out of the asset downloads.
export function siteModel() {
  const group = new Group()
  group.scale.setScalar(0.001)
  const box = new BoxGeometry(),
    round = new CylinderGeometry(1, 1, 1, 40),
    elbow = new SphereGeometry(1, 32, 16)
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
    block(seam, x, y - h * 0.31, z + d * 0.91, w * 0.89, h * 0.095, d * 0.19)
    block(seam, x, y + h / 2, z + d / 2, w, 4, d)
    for (const a of [-1, 1]) block(seam, x + a * (w / 2 - 2), y, z + d - 2, 4, h, 4)
  }
  block(slab, 3520, 4950, -7560, 3650, 100, 1630)
  block(slab, 3520, roof - 55, -8950, 3650, 110, 3720)
  const axis = new Vector3(0, 1, 0)
  const runs = [0, 1].flatMap((level) =>
    risers(level, 0).map(({ path }, i) => {
      const collar = new Mesh(round, seam)
      group.add(collar)
      const links = path.slice(1).map(() => {
        const tube = new Mesh(round, pipe[i]),
          ball = new Mesh(elbow, pipe[i])
        group.add(tube, ball)
        return { tube, ball }
      })
      return (move: number) => {
        const { path, r } = risers(level, move)[i]
        collar.position.set(path.at(-1)![0], roof + 5, -10510)
        collar.scale.set(r + 18, 10, r + 18)
        links.forEach(({ tube, ball }, j) => {
          const a = new Vector3(...path[j]),
            b = new Vector3(...path[j + 1])
          const dir = b.clone().sub(a)
          tube.position.lerpVectors(a, b, 0.5)
          tube.scale.set(r, dir.length(), r)
          tube.quaternion.setFromUnitVectors(axis, dir.normalize())
          ball.visible = j < links.length - 1
          ball.position.copy(b)
          ball.scale.setScalar(r)
        })
      }
    }),
  )
  hot.emissive.setHex(0xb53008)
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

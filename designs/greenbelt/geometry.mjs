import {
  BufferGeometry,
  Float32BufferAttribute,
  Color,
  Mesh,
  MeshStandardMaterial,
  Group,
  Vector3,
  InstancedMesh,
  Object3D,
  DoubleSide,
  FrontSide,
} from 'three'
export const v = (...p) => new Vector3(...p)
export const polar = (a, r, y) => v(Math.cos(a) * r, y, Math.sin(a) * r)
export const add = (p, d) => p.clone().add(d)
export const mix = (a, b, t) => a.clone().lerp(b, t)
export const gold = Math.PI * (3 - Math.sqrt(5))
export const rng = (seed) => () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
export const shade = (hex, level = 1) => new Color(hex).multiplyScalar(level)
export const group = (parent, name, x = 0, y = 0, z = 0) => {
  const o = new Group()
  o.name = name
  o.position.set(x, y, z)
  parent?.add(o)
  return o
}
export const mat = (name, color = 0xffffff, leaves = false) =>
  new MeshStandardMaterial({
    name,
    color,
    vertexColors: leaves,
    side: leaves ? DoubleSide : FrontSide,
    roughness: 0.89,
  })
// Indexed geometry, colours in linear light. Branch sections share a transported frame.
export class Surface {
  p = []
  c = []
  uv = []
  idx = []
  vertex(p, c, u = 0, w = 0) {
    const i = this.p.length / 3
    this.p.push(p.x, p.y, p.z)
    this.c.push(Math.min(1, c.r), Math.min(1, c.g), Math.min(1, c.b))
    this.uv.push(u, w)
    return i
  }
  tri(a, b, c) {
    this.idx.push(a, b, c)
  }
  strip(i, j) {
    this.idx.push(i, i + 1, j, j, i + 1, j + 1)
  }
  branch(points, radii, c, n = 6) {
    let frame = v(0.75, 0, 0.66),
      dist = 0
    const start = this.p.length / 3
    points.forEach((p, i) => {
      const axis = points[Math.min(i + 1, points.length - 1)]
        .clone()
        .sub(points[Math.max(i - 1, 0)])
        .normalize()
      if (Math.abs(axis.dot(frame)) > 0.98) frame = v(0, 1, 0)
      frame.addScaledVector(axis, -frame.dot(axis)).normalize()
      const side = axis.clone().cross(frame)
      if (i) dist += p.distanceTo(points[i - 1])
      const row = this.p.length / 3
      for (let j = 0; j < n; j++) {
        const a = (2 * j * Math.PI) / n,
          r = radii[i] * (1 + 0.067 * Math.sin(j * 4))
        this.vertex(
          p
            .clone()
            .addScaledVector(frame, r * Math.cos(a))
            .addScaledVector(side, r * Math.sin(a)),
          c,
          j / n,
          dist,
        )
        if (i) {
          const a = row + j,
            b = row + ((j + 1) % n)
          this.tri(a - n, b - n, a)
          this.tri(a, b - n, b)
        }
      }
    })
    const end = this.p.length / 3 - n
    for (let i = 1; i < n - 1; i++) {
      this.tri(start, start + i + 1, start + i)
      this.tri(end, end + i, end + i + 1)
    }
  }
  geo(uv = false) {
    const g = new BufferGeometry()
    g.setAttribute('position', new Float32BufferAttribute(this.p, 3))
    g.setAttribute('color', new Float32BufferAttribute(this.c, 3))
    if (uv) g.setAttribute('uv', new Float32BufferAttribute(this.uv, 2))
    g.setIndex(this.idx)
    g.computeVertexNormals()
    return g
  }
  mesh(parent, name, material, uv = false) {
    const o = new Mesh(this.geo(uv), material)
    o.name = name
    parent.add(o)
    return o
  }
}
// One draw call per reusable spray, clump or stone type. Edges and trunks remain separate.
export class Copies {
  constructor(geo, material) {
    this.geo = geo
    this.material = material
    this.items = []
  }
  place(position, yaw, size, color = shade(0xffffff), lean = 0) {
    const o = new Object3D()
    o.position.copy(position)
    o.rotation.set(0, yaw, lean, 'YXZ')
    if (typeof size === 'number') o.scale.setScalar(size)
    else o.scale.copy(size)
    o.updateMatrix()
    this.items.push([o.matrix, color.clone().multiplyScalar(1 / Math.max(1, color.r, color.g, color.b))])
  }
  flush(parent, name) {
    if (!this.items.length) return
    const mesh = new InstancedMesh(this.geo, this.material, this.items.length)
    mesh.name = name
    this.items.forEach(([m, c], i) => {
      mesh.setMatrixAt(i, m)
      mesh.setColorAt(i, c)
    })
    parent.add(mesh)
    this.items = []
  }
}

import { Box3, Mesh, Vector3, type Object3D } from 'three'
import { convexHull, type Point } from '../perimeter-fence/clearance.ts'

export type Placement = 'wall' | 'service'
export type BayReading = {
  goal: number
  stoppedAt: number
  limit: number
  clearance: number
  contactPart: string | null
  contact: Vector3 | null
  measureFrom: Vector3
  measureTo: Vector3
}

// The inner edge of the stripe marks the opposite edge of the aisle.
export const aisleEdgeZ = 1.65
export const doorTravel = 90
const degrees = 180 / Math.PI

export function cartPosition(bounds: Box3, mode: Placement) {
  const handleX = mode === 'wall' ? -.15 : .28
  const wallSideZ = mode === 'wall' ? -.47 : .39
  return new Vector3(handleX - bounds.max.x, -bounds.min.y, wallSideZ - bounds.min.z)
}

type DoorPrism = {
  outline: Point[]
  bottom: number
  top: number
  radius: number
  minX: number
  minZ: number
}

function readDoor(door: Object3D) {
  const prisms: DoorPrism[] = []
  const point = new Vector3()
  door.updateWorldMatrix(true, true)
  door.traverse(node => {
    if (!(node instanceof Mesh)) return
    const positions = node.geometry.getAttribute('position')
    const points: Point[] = []
    let bottom = Infinity, top = -Infinity, radius = 0
    for (let i = 0; i < positions.count; i++) {
      point.fromBufferAttribute(positions, i).applyMatrix4(node.matrixWorld)
      bottom = Math.min(bottom, point.y)
      top = Math.max(top, point.y)
      radius = Math.max(radius, Math.hypot(point.x, point.z))
      points.push([point.x, point.z])
    }
    const outline = convexHull(points)
    // x cos(a) - z sin(a) and x sin(a) + z cos(a), for 0 <= a <= 90°.
    const left = Math.min(0, ...outline.map(([x]) => x))
    const minX = left - Math.max(0, ...outline.map(([, z]) => z))
    const minZ = left + Math.min(0, ...outline.map(([, z]) => z))
    prisms.push({ outline, bottom, top, radius, minX, minZ })
  })
  return prisms
}

function clipHeight(points: Vector3[], y: number, keepAbove: boolean) {
  const clipped: Vector3[] = []
  for (let i = 0; i < points.length; i++) {
    const p = points[i], q = points[(i + 1) % points.length]
    const pInside = keepAbove ? p.y >= y : p.y <= y
    const qInside = keepAbove ? q.y >= y : q.y <= y
    if (pInside) clipped.push(p)
    if (pInside !== qInside) clipped.push(p.clone().lerp(q, (y - p.y) / (q.y - p.y)))
  }
  return clipped
}

// A rotating vertex reaches a stationary segment at a segment/circle intersection.
// Test both roles to include contact in the middle of a tube or on a door edge.
function circleCrossings(ax: number, az: number, bx: number, bz: number, radiusSq: number, visit: (t: number) => void) {
  const dx = bx - ax, dz = bz - az
  const lengthSq = dx * dx + dz * dz
  if (lengthSq < 1e-18) return
  const dot = ax * dx + az * dz
  const disc = dot * dot - lengthSq * (ax * ax + az * az - radiusSq)
  if (disc < -1e-14) return
  const root = Math.sqrt(Math.max(0, disc))
  for (const t of [(-dot - root) / lengthSq, (-dot + root) / lengthSq]) {
    if (t >= -1e-9 && t <= 1 + 1e-9) visit(Math.min(1, Math.max(0, t)))
  }
}

function partName(mesh: Object3D) {
  for (let node: Object3D | null = mesh; node; node = node.parent) {
    if (node.name.includes('PUSH_HANDLE')) return '推把'
    if (node.name.includes('UPPER_TRAY')) return '上层托盘'
    if (node.name.includes('LOWER_TRAY')) return '下层托盘'
    if (node.name.includes('CASTER') || node.name.includes('BRAKE')) return '脚轮'
  }
  return '车架'
}

type PlacementGeometry = Omit<BayReading, 'stoppedAt' | 'goal'>

export function readPlacement(cart: Object3D, closedDoor: Object3D): PlacementGeometry {
  cart.updateWorldMatrix(true, true)
  const prisms = readDoor(closedDoor)
  let first = Infinity
  let contact: Vector3 | null = null
  let contactPart: string | null = null
  const rear = new Vector3(0, 0, -Infinity)
  const point = new Vector3()

  cart.traverse(mesh => {
    if (!(mesh instanceof Mesh)) return
    const geometry = mesh.geometry
    const positions = geometry.getAttribute('position')
    if (!geometry.boundingBox) geometry.computeBoundingBox()
    const bounds = geometry.boundingBox!.clone().applyMatrix4(mesh.matrixWorld)
    const nearX = Math.max(0, bounds.min.x, -bounds.max.x)
    const nearZ = Math.max(0, bounds.min.z, -bounds.max.z)
    const nearRadius = Math.hypot(nearX, nearZ)
    const relevant = prisms.filter(p =>
      bounds.min.y <= p.top && bounds.max.y >= p.bottom && nearRadius <= p.radius
      && bounds.max.x >= p.minX && bounds.max.z >= p.minZ)
    if (!relevant.length && bounds.max.z < rear.z) return
    const vertices: Vector3[] = []
    for (let i = 0; i < positions.count; i++) {
      point.fromBufferAttribute(positions, i).applyMatrix4(mesh.matrixWorld)
      if (point.z > rear.z) rear.copy(point)
      if (relevant.length) vertices.push(point.clone())
    }
    if (!relevant.length) return
    const index = geometry.index
    const count = index?.count ?? positions.count
    const vertex = (i: number) => vertices[index ? index.getX(i) : i]

    function consider(ax: number, az: number, bx: number, by: number, bz: number) {
      const cross = ax * bz - az * bx, dot = ax * bx + az * bz
      if (cross < -1e-10 || dot < -1e-10) return
      const angle = Math.atan2(Math.max(0, cross), Math.max(0, dot))
      if (angle < first) {
        first = angle
        contact = new Vector3(bx, by, bz)
        contactPart = partName(mesh)
      }
    }

    for (const prism of relevant) {
      for (let i = 0; i < count; i += 3) {
        const a = vertex(i), b = vertex(i + 1), c = vertex(i + 2)
        const lowY = Math.min(a.y, b.y, c.y), highY = Math.max(a.y, b.y, c.y)
        if (lowY > prism.top || highY < prism.bottom
          || Math.max(a.x, b.x, c.x) < prism.minX || Math.max(a.z, b.z, c.z) < prism.minZ) continue
        let polygon = [a, b, c]
        if (lowY < prism.bottom) polygon = clipHeight(polygon, prism.bottom, true)
        if (highY > prism.top) polygon = clipHeight(polygon, prism.top, false)
        for (let j = 0; j < polygon.length; j++) {
          const p = polygon[j]
          const q = polygon[(j + 1) % polygon.length]
          for (let k = 0; k < prism.outline.length; k++) {
            const [ax, az] = prism.outline[k]
            const [bx, bz] = prism.outline[(k + 1) % prism.outline.length]
            // Rotate a point on door edge AB up to cart vertex P.
            circleCrossings(ax, az, bx, bz, p.x * p.x + p.z * p.z, t =>
              consider(ax + (bx - ax) * t, az + (bz - az) * t, p.x, p.y, p.z))
            // Rotate door vertex A up to a point on cart edge PQ at its actual height.
            circleCrossings(p.x, p.z, q.x, q.z, ax * ax + az * az, t =>
              consider(ax, az, p.x + (q.x - p.x) * t, p.y + (q.y - p.y) * t, p.z + (q.z - p.z) * t))
          }
        }
      }
    }
  })
  return {
    limit: Math.min(doorTravel, first * degrees), contact, contactPart,
    clearance: aisleEdgeZ - rear.z,
    // Match the swing trace just above the 2 mm painted stripe.
    measureFrom: new Vector3(rear.x, .003, rear.z),
    measureTo: new Vector3(rear.x, .003, aisleEdgeZ),
  }
}

export function atAngle(placement: PlacementGeometry, requested: number): BayReading {
  const goal = Math.max(0, Math.min(doorTravel, requested))
  const touches = goal >= placement.limit
  return {
    ...placement,
    goal,
    stoppedAt: Math.min(goal, placement.limit),
    contact: touches ? placement.contact : null,
    contactPart: touches ? placement.contactPart : null,
  }
}

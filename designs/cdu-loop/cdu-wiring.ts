import {
  Box3, CurvePath, CylinderGeometry, Group, LatheGeometry, LineCurve3, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, QuadraticBezierCurve3, TubeGeometry,
  Vector2, Vector3, type Object3D,
} from 'three'
import { cduWires, type WiringId } from './data'

interface WiringConnection {
  entry: Vector3
  endpoint: Vector3
}

const ids = ['power-a', 'eth-a', 'rs485'] as const satisfies readonly WiringId[]
const roofY = 2.29968
const up = new Vector3(0, 1, 0)
const rubber = new MeshStandardMaterial({ color: '#373d41', roughness: .84 })

// These are original CAD covers over through-holes in the rear roof panel.
// SL-80095 describes entry through that panel but does not assign each hole.
// Use one large opening for the supply example, two small ones for signals.
const entries = {
  'power-a': { cap: 'tn__10149910_15_1_', radius: .015, sealRadius: .0219 },
  'eth-a': { cap: 'tn__10077920_16_', radius: .0038, sealRadius: .0144 },
  rs485: { cap: 'tn__10077920_16_1_', radius: .0035, sealRadius: .0144 },
} satisfies Record<WiringId, { cap: string; radius: number; sealRadius: number }>

function roundedLead(points: Vector3[], bend: number) {
  const lead = new CurvePath<Vector3>()
  let start = points[0]
  for (let i = 1; i < points.length - 1; i++) {
    const corner = points[i]
    const next = points[i + 1]
    const trim = Math.min(bend, corner.distanceTo(start) * .78, corner.distanceTo(next) * .47)
    const inlet = corner.clone().lerp(start, trim / corner.distanceTo(start))
    const outlet = corner.clone().lerp(next, trim / corner.distanceTo(next))
    lead.add(new LineCurve3(start, inlet))
    lead.add(new QuadraticBezierCurve3(inlet, corner, outlet))
    start = outlet
  }
  lead.add(new LineCurve3(start, points[points.length - 1]))
  return lead
}

function leadPoints(id: WiringId, entry: Vector3) {
  const { x, z } = entry
  const start = new Vector3(x, roofY - .003, z)
  if (id === 'power-a') {
    // Clear the adjacent facility-water riser before heading rearward.
    return [start, new Vector3(x, 2.55, z), new Vector3(.77, 2.55, z),
      new Vector3(.77, 2.55, -.72), new Vector3(.77, 2.72, -.72)]
  }
  const rise = id === 'eth-a' ? 2.55 : 2.45
  return [start, new Vector3(x, rise, z), new Vector3(x, rise, -.66), new Vector3(x, rise + .12, -.66)]
}

function makeSeal(outside: number, inside: number) {
  const rim = outside - .0014
  const profile = [
    [inside, -.0034], [rim, -.0034], [rim, -.0003], [outside, .0006],
    [outside, .0023], [rim, .003], [inside, .003], [inside, -.0034],
  ]
  return new LatheGeometry(profile.map(([r, y]) => new Vector2(r, y)), 40)
}

function makeBand(path: CurvePath<Vector3>, radius: number, color: string, offset: number) {
  const width = radius > .01 ? .016 : .010
  const mesh = new Mesh(new CylinderGeometry(radius + .0006, radius + .0006, width, 20),
    new MeshBasicMaterial({ color, toneMapped: false }))
  mesh.position.copy(path.getPointAt(offset))
  mesh.quaternion.setFromUnitVectors(up, path.getTangentAt(offset).normalize())
  return mesh
}

export function buildCduWiring(cdu: Object3D) {
  cdu.updateWorldMatrix(true, true)
  const group = new Group()
  group.name = 'CDU Field Wiring'
  const routes = ids.map(id => {
    const { cap, radius, sealRadius } = entries[id]
    const { color } = cduWires[id]
    const cover = cdu.getObjectByName(cap)
    if (!cover) throw new Error(`未找到 CDU 原厂屋顶盲盖 ${cap}`)
    const localEntry = cdu.worldToLocal(new Box3().setFromObject(cover, true).getCenter(new Vector3()))
    localEntry.y = roofY
    const points = leadPoints(id, localEntry).map(point => cdu.localToWorld(point))
    const entry = cdu.localToWorld(localEntry)
    const endpoint = points[points.length - 1].clone()
    const path = roundedLead(points, id === 'power-a' ? .12 : .075)
    const jacket = new MeshStandardMaterial({ color: '#373d41', roughness: .77 })
    const cable = new Mesh(new TubeGeometry(path, 96, radius, 20), jacket)
    const grommet = new Mesh(makeSeal(sealRadius, radius), rubber)
    grommet.position.copy(entry)
    grommet.quaternion.setFromUnitVectors(up, up.clone().transformDirection(cdu.matrixWorld))
    const band = makeBand(path, radius, color, .055)
    const tailBand = makeBand(path, radius, color, .94)
    const lead = new Group()
    lead.name = id
    lead.add(cable, grommet, band, tailBand)
    group.add(lead)
    // A terminal lies under the cover in the installation drawings. The
    // downloadable CAD does not provide its mesh or exact coordinates.
    const connection: WiringConnection = { entry, endpoint }
    return { id, connection, cover, covered: cover.visible, jacket, band, tailBand, samples: path.getSpacedPoints(72) }
  })
  const connections = Object.fromEntries(routes.map(route => [route.id, route.connection])) as Record<WiringId, WiringConnection>
  const samples = Object.fromEntries(routes.map(route => [route.id, route.samples])) as Record<WiringId, Vector3[]>
  group.visible = false

  return {
    group,
    connections,
    samples,
    setVisible(visible: boolean) {
      group.visible = visible
      for (const route of routes) route.cover.visible = route.covered && !visible
    },
    select(id: WiringId) {
      for (const route of routes) {
        const active = route.id === id
        route.jacket.color.set(active ? id === 'power-a' ? '#4e575d' : '#656c70' : '#363b3d')
        route.band.visible = route.tailBand.visible = active
      }
    },
  }
}

import {
  BoxGeometry, BufferGeometry, CubicBezierCurve3, Curve, CurvePath, CylinderGeometry, DoubleSide, ExtrudeGeometry,
  Float32BufferAttribute, Group, LatheGeometry, LineCurve3, Mesh, MeshStandardMaterial, Path, Shape, ShapeGeometry, Vector2, Vector3,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { elevation, grateY, outletY, profile, slopeAt, type Condition, type Point } from './data'

const v = (x: number, y: number, z = 0) => new Vector3(x, y, z)
const graphite = new MeshStandardMaterial({ color: '#35414a', metalness: .42, roughness: .62 })
const folded = new MeshStandardMaterial({ color: '#59656b', metalness: .63, roughness: .47 })
const zinc = new MeshStandardMaterial({ color: '#adb7b5', metalness: .66, roughness: .39 })
const steel = new MeshStandardMaterial({ color: '#bbc1bd', metalness: .77, roughness: .33 })
const tread = new MeshStandardMaterial({ color: '#71817e', roughness: .95 })
const floor = new MeshStandardMaterial({ color: '#626e72', roughness: .88 })
const seam = new MeshStandardMaterial({ color: '#313c44', roughness: .92 })
const copper = new MeshStandardMaterial({ color: '#a8714e', metalness: .74, roughness: .33 })
const copperEdge = new MeshStandardMaterial({ color: '#d3a682', metalness: .68, roughness: .36 })
const brass = new MeshStandardMaterial({ color: '#a99565', metalness: .66, roughness: .38 })
const rubber = new MeshStandardMaterial({ color: '#333b40', roughness: .80 })
const molded = new MeshStandardMaterial({ color: '#7e9297', roughness: .49, metalness: .12 })
const moldedEdge = new MeshStandardMaterial({ color: '#bdc7bb', roughness: .57 })
const barbFinish = new MeshStandardMaterial({ color: '#565e5d', roughness: .54, metalness: .08 })
const hoseCut = new MeshStandardMaterial({ color: '#b9b8a8', roughness: .73 })
const water = new MeshStandardMaterial({ color: '#318ea6', emissive: '#0d4956', emissiveIntensity: .43, roughness: .42, side: DoubleSide })
const trapped = new MeshStandardMaterial({ color: '#bd8051', emissive: '#5b3019', emissiveIntensity: .27, roughness: .54, side: DoubleSide })
const up = v(0, 1)
const cabinetBase = .423
const inletX = -.666
const trapEnd = v(-.421, .247)
const runStart = v(profile.start, profile.startY)
const runEnd = v(profile.end, elevation(1, 'grade'))
const outletX = .597
const outletMouth = v(outletX,outletY)
const kappa = .55228475

function solid(parent: Group, name: string, center: Vector3, dimensions: Vector3, material: MeshStandardMaterial, bevel = .003) {
  const geometry = bevel ? new RoundedBoxGeometry(dimensions.x, dimensions.y, dimensions.z, 2, bevel)
    : new BoxGeometry(dimensions.x, dimensions.y, dimensions.z)
  const mesh = new Mesh(geometry, material)
  mesh.name = name
  mesh.position.copy(center)
  parent.add(mesh)
  return mesh
}

function round(parent: Group, name: string, center: Vector3, axis: Vector3, r: number, h: number, material: MeshStandardMaterial, segments = 32) {
  const mesh = new Mesh(new CylinderGeometry(r, r, h, segments), material)
  mesh.position.copy(center)
  mesh.quaternion.setFromUnitVectors(up, axis)
  mesh.name = name
  parent.add(mesh)
}

function ring(parent: Group, name: string, center: Vector3, axis: Vector3, outer: number, bore: number, length: number, material: MeshStandardMaterial) {
  const path = new LineCurve3(center.clone().addScaledVector(axis, -length / 2), center.clone().addScaledVector(axis, length / 2))
  pipe(parent, name, path, outer, bore, false, material, material, 3)
}

function pipe(parent: Group, name: string, path: Curve<Vector3>, outer: number, inner: number, section: boolean,
  material: MeshStandardMaterial, cut: MeshStandardMaterial, steps = 56) {
  const sides = section ? 24 : 48
  const positions: number[] = [], faces: number[] = [], cuts: number[] = []
  const stride = sides + 1, vertices = (steps + 1) * stride
  for (const radius of [outer, inner]) {
    for (let i = 0; i <= steps; i++) {
      const p = path.getPointAt(i / steps), t = path.getTangentAt(i / steps)
      const n = v(-t.y, t.x).normalize()
      const b = t.clone().cross(n).normalize()
      for (let j = 0; j <= sides; j++) {
        const angle = (section ? Math.PI : 0) + (section ? Math.PI : 2 * Math.PI) * j / sides
        const at = p.clone().addScaledVector(n, radius * Math.cos(angle)).addScaledVector(b, radius * Math.sin(angle))
        positions.push(at.x, at.y, at.z)
      }
    }
  }
  for (let i = 0; i <= steps; i++) {
    for (let j = 0; j < sides; j++) {
      const a = i * stride + j, b = a + stride, c = vertices + a, d = c + stride
      if (i < steps) faces.push(a, a + 1, b, a + 1, b + 1, b, c, d, c + 1, c + 1, d, d + 1)
      if (i === 0) cuts.push(a, c, a + 1, a + 1, c, c + 1)
      if (i === steps) cuts.push(a, a + 1, c, a + 1, c + 1, c)
    }
    if (section && i < steps) {
      const a = i * stride, b = a + stride, c = a + vertices, d = b + vertices
      cuts.push(a, b, c, b, d, c, a + sides, c + sides, b + sides, b + sides, c + sides, d + sides)
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setIndex([...faces, ...cuts])
  geometry.addGroup(0, faces.length, 0)
  geometry.addGroup(faces.length, cuts.length, 1)
  geometry.computeVertexNormals()
  const mesh = new Mesh(geometry, [material, cut])
  mesh.name = name
  parent.add(mesh)
  return mesh
}

function line(path: CurvePath<Vector3>, a: Vector3, b: Vector3) {
  path.add(new LineCurve3(a, b))
}

function bend(path: CurvePath<Vector3>, a: Vector3, b: Vector3, inDirection: Vector3, outDirection: Vector3, radius: number) {
  path.add(new CubicBezierCurve3(a, a.clone().addScaledVector(inDirection, radius * kappa),
    b.clone().addScaledVector(outDirection, -radius * kappa), b))
}

export function trapPath() {
  const path = new CurvePath<Vector3>()
  const down = v(0, -1), right = v(1, 0)
  line(path, v(inletX, cabinetBase + .018), v(inletX, .204))
  bend(path, v(inletX, .204), v(-.603, .141), down, right, .063)
  bend(path, v(-.603, .141), v(-.540, .204), right, up, .063)
  line(path, v(-.540, .204), v(-.540, .280))
  bend(path, v(-.540, .280), v(-.4805, .3395), up, right, .0595)
  bend(path, v(-.4805, .3395), v(-.421, .280), right, down, .0595)
  line(path, v(-.421, .280), trapEnd)
  return path
}

class DrainRun extends Curve<Vector3> {
  constructor(private readonly condition: Condition) { super() }
  override getPoint(t: number, out = new Vector3()) {
    return out.set(profile.start + (profile.end - profile.start) * t, elevation(t, this.condition), 0)
  }
  override getTangent(t: number, out = new Vector3()) {
    return out.set(1, slopeAt(t, this.condition), 0).normalize()
  }
}

// The crown line in the cutaway is level. Clip the inside walls to that line.
function retainedWater(parent: Group, name: string, path: Curve<Vector3>, inner: number, level: number,
  from: number, to: number, material: MeshStandardMaterial) {
  const upper: Vector2[] = [], lower: Vector2[] = []
  for (let i = 0; i <= 220; i++) {
    const t = from + (to - from) * i / 220
    const p = path.getPointAt(t), d = path.getTangentAt(t)
    upper.push(new Vector2(p.x - d.y * inner, p.y + d.x * inner))
    lower.push(new Vector2(p.x + d.y * inner, p.y - d.x * inner))
  }
  const outline = [...upper, ...lower.reverse()]
  const clipped: Vector2[] = []
  for (const [i, a] of outline.entries()) {
    const b = outline[(i + 1) % outline.length]
    if (a.y <= level) clipped.push(a)
    if ((a.y <= level) !== (b.y <= level)) clipped.push(a.clone().lerp(b, (level - a.y) / (b.y - a.y)))
  }
  const mesh = new Mesh(new ShapeGeometry(new Shape(clipped)), material)
  mesh.name = name
  mesh.position.z = -.00065
  mesh.raycast = () => {}
  parent.add(mesh)
}

function base(parent: Group) {
  const outline = new Shape().moveTo(-1, -.326).lineTo(.80, -.326).lineTo(.80, .364).lineTo(-1, .364).closePath()
  outline.holes.push(new Path().absarc(outletX, 0, .079, 0, Math.PI * 2, true))
  const slab = new Mesh(new ExtrudeGeometry(outline, { depth: .09, bevelEnabled: false, curveSegments: 24 }), floor)
  slab.name = 'Lower concrete slab with drain opening'
  slab.rotation.x = -Math.PI / 2
  slab.position.y = -.091
  parent.add(slab)
  solid(parent, 'Raised tile behind opened service bay', v(-.671, .347, -.173), v(.508, .051, .300), tread)
  solid(parent, 'Raised tile cut edge', v(-.810, .347, .055), v(.225, .051, .202), tread)
  for (const [x, z] of [[-.895, .073], [-.756, .073], [-.887, -.231], [-.510, -.231], [-.510, -.075]]) {
    solid(parent, 'Pedestal base plate', v(x, .004, z), v(.073, .010, .069), folded)
    round(parent, 'Raised floor pedestal upright', v(x, .162, z), up, .012, .309, zinc)
    solid(parent, 'Pedestal head plate', v(x, .320, z), v(.075, .012, .067), steel)
    round(parent, 'Pedestal adjustment nut', v(x,.300,z), up, .017, .013, steel, 6)
  }
  for (const z of [-.250, -.062]) solid(parent, 'Cold-formed raised floor edge', v(-.666, .318, z), v(.465, .025, .013), folded)
}

function cabinet(parent: Group, pan: Group) {
  const center = -.663
  solid(parent, 'Lower cabinet rear skin', v(center, .623, -.185), v(.305, .40, .014), graphite)
  solid(parent, 'Folded casing side', v(-.821, .622, -.082), v(.009, .397, .213), graphite)
  solid(parent, 'Open cabinet rail', v(-.506, .623, -.146), v(.029, .397, .040), folded)
  solid(parent, 'Upper edge of cabinet crop', v(center, .822, -.124), v(.337, .012, .137), folded)
  for (const x of [-.813, -.510]) {
    solid(parent, 'Bottom chassis beam', v(x, .415, -.078), v(.035, .050, .258), folded)
    for (const z of [-.169, -.054]) {
      round(parent, 'Leveling foot pad', v(x, .3775, z), up, .024, .010, graphite)
      round(parent, 'Leveling foot stem', v(x, .395, z), up, .008, .026, steel)
      round(parent, 'Leveling foot locknut', v(x, .403, z), up, .013, .008, zinc, 6)
    }
    for (const y of [.468, .638, .789]) round(parent, 'Frame fastener', v(x, y, -.121), v(0, 0, 1), .0055, .003, zinc)
  }
  const shape = new Shape().moveTo(-.789, -.150).lineTo(-.535, -.150).lineTo(-.535, .035).lineTo(-.789, .035).closePath()
  shape.holes.push(new Path().absarc(inletX, 0, .027, 0, Math.PI * 2, true))
  const plate = new Mesh(new ShapeGeometry(shape), new MeshStandardMaterial({ color: '#a2aaa6', metalness: .60, roughness: .56, side: DoubleSide }))
  plate.name = 'Bottom access plate with an open knockout'
  plate.rotation.x = -Math.PI / 2
  plate.position.y = cabinetBase
  parent.add(plate)
  ring(pan, 'Bottom plate bushing', v(inletX, cabinetBase), up, .030, .0172, .013, rubber)
  const panY = .666
  const panShape = new Shape().moveTo(-.797,-.042).lineTo(-.535,-.042).lineTo(-.535,.130).lineTo(-.797,.130).closePath()
  panShape.holes.push(new Path().absarc(-.758,0,.012,0,Math.PI*2,true))
  const tray = new Mesh(new ExtrudeGeometry(panShape,{depth:.011,bevelEnabled:false,curveSegments:16}),zinc)
  tray.name = 'Stamped collection pan with outlet'
  tray.rotation.x = -Math.PI / 2
  tray.position.y = panY-.005
  pan.add(tray)
  for (const x of [-.796, -.536]) solid(pan, 'Folded collection pan side', v(x, panY + .020, -.044), v(.010, .038, .172), steel)
  for (const z of [-.127, .042]) solid(pan, 'Folded pan lip', v(-.666, panY + .020, z), v(.260, .040, .010), steel)
  const trayOutlet = -.758, hoseJointY = .604
  ring(pan, 'Drain strainer flange on the pan floor', v(trayOutlet, panY + .008, 0), up, .0163, .0118, .0035, steel)
  ring(pan, 'Pan spigot below the tray', v(trayOutlet, panY - .008), up, .0178, .0112, .018, steel)

  const hoseFromPan = new CurvePath<Vector3>()
  line(hoseFromPan, v(trayOutlet, panY - .008), v(trayOutlet, hoseJointY + .023))
  bend(hoseFromPan, v(trayOutlet, hoseJointY + .023), v(-.735, hoseJointY), v(0, -1), v(1, 0), .023)
  line(hoseFromPan, v(-.735, hoseJointY), v(-.719, hoseJointY))
  pipe(pan, 'Drain hose from the pan', hoseFromPan, .0168, .0116, false, rubber, hoseCut)

  const elbow = new CurvePath<Vector3>()
  line(elbow, v(-.734, hoseJointY), v(-.710, hoseJointY))
  bend(elbow, v(-.710, hoseJointY), v(inletX, hoseJointY - .044), v(1, 0), v(0, -1), .044)
  line(elbow, v(inletX, hoseJointY - .044), v(inletX, .535))
  pipe(pan, 'Molded 90 degree hose-barb elbow', elbow, .0127, .0104, false, barbFinish, hoseCut)
  ring(pan, 'Horizontal barb insertion stop', v(-.718, hoseJointY), v(1, 0), .0155, .0122, .004, barbFinish)
  ring(pan, 'Vertical barb insertion stop', v(inletX, .553), up, .0155, .0122, .004, barbFinish)

  const drop = new LineCurve3(v(inletX, .553), v(inletX, cabinetBase + .027))
  pipe(pan, 'Hose between elbow and water seal inlet', drop, .0168, .0121, false, rubber, hoseCut)
  for (const y of [.544, .457]) {
    ring(pan, 'Stainless hose clamp band', v(inletX, y), up, .0176, .0167, .008, steel)
    solid(pan, 'Formed crimp ear', v(inletX + .001, y, .0177), v(.006, .008, .0044), steel, .0011)
  }
  ring(pan, 'Horizontal hose clamp band', v(-.726, hoseJointY), v(1, 0), .0176, .0167, .007, steel)
  solid(pan, 'Formed crimp ear', v(-.726, hoseJointY + .0177), v(.007, .0044, .006), steel, .0011)
}

function inletJunction(parent: Group, trap: Group) {
  const first = new CurvePath<Vector3>()
  line(first, trapEnd, v(-.421, .241))
  bend(first, v(-.421, .241), v(-.400, .220), v(0,-1), v(1,0), .021)
  line(first, v(-.400, .220), runStart)
  pipe(parent, 'Field adapter and elbow', first, .017, .012, false, copper, copperEdge)
  ring(trap, 'Water seal outlet union', v(-.421, .249), up, .024, .0125, .018, brass)
}

function externalPipe(parent: Group, condition: Condition) {
  const path = new DrainRun(condition)
  for (const t of [.035,.965]) {
    const p = path.getPoint(t)
    solid(parent, 'Drain support bottom plate', v(p.x,.004,-.044), v(.069,.009,.079), folded)
    solid(parent, 'Drain support pedestal', v(p.x,(p.y-.014)/2,-.044), v(.022,p.y-.014,.026), zinc)
    solid(parent, 'Drain support saddle', v(p.x,p.y-.020,-.015), v(.044,.012,.085), folded)
    ring(parent, 'Drain pipe support clamp', p, path.getTangent(t), .0215, .0172, .013, steel)
  }
  if (condition === 'sag') {
    for (const t of [.007,.993]) ring(parent, 'Flexible span adapter', path.getPoint(t), path.getTangent(t), .0218, .0159, .023, brass)
  }
  const outer = new Group(), section = new Group()
  const material = condition === 'grade' ? copper : rubber
  const split = condition === 'grade' ? copperEdge : hoseCut
  pipe(outer, 'External drainage span', path, .017, .012, false, material, split)
  pipe(section, 'Longitudinal cut of external drainage span', path, .017, .012, true, material, split)
  if (condition === 'sag') retainedWater(section, 'Standing water at the accidental low point', path, .0118, .176, .04, .92, trapped)
  parent.add(outer, section)
  return { outer, section }
}

function drain(parent: Group) {
  const last = new CurvePath<Vector3>()
  const tangent = v(1,-profile.slope).normalize()
  const elbowStart = v(.563,runEnd.y-.053*profile.slope), elbowEnd = v(outletX,runEnd.y-.036)
  line(last, runEnd, elbowStart)
  bend(last, elbowStart, elbowEnd, tangent, v(0,-1), .034)
  line(last, elbowEnd, outletMouth)
  pipe(parent, 'Open copper discharge above grate', last, .017, .012, false, copper, copperEdge)
  ring(parent, 'Discharge end coupling', v(outletX, .119), up, .0203, .0158, .012, copper)
  const x = outletX, z = 0
  const bowl = new Mesh(new LatheGeometry([
    new Vector2(0,-.064), new Vector2(.034,-.064), new Vector2(.077,-.002),
    new Vector2(.071,-.002), new Vector2(.028,-.056), new Vector2(0,-.056),
  ], 64), seam)
  bowl.name = 'Recessed drain sump'
  bowl.position.set(x,0,z)
  parent.add(bowl)
  ring(parent, 'Stainless grate rim', v(x,grateY-.005,z), up, .080, .067, .010, steel)
  for (const offset of [-.052,-.035,-.0175,0,.0175,.035,.052]) {
    const span = 2 * Math.sqrt(.067 ** 2 - offset ** 2)
    solid(parent, 'Grate bar', v(x+offset,grateY-.0028,z), v(.0065,.0056,span), steel, .001)
  }
  for (const xOffset of [-.073,.073]) round(parent, 'Grate screw', v(x+xOffset,grateY,z), up, .004, .002, brass)
}

export function createModel() {
  const root = new Group()
  const parts = { pan: new Group(), trap: new Group(), run: new Group(), drain: new Group() }
  for (const [id, part] of Object.entries(parts)) {
    part.name = id
    part.userData.point = id
    root.add(part)
  }
  base(root)
  cabinet(root, parts.pan)
  const path = trapPath(), outer = new Group(), section = new Group()
  pipe(outer, 'Factory U trap and return elbow', path, .017, .012, false, molded, moldedEdge, 106)
  pipe(section, 'Cutaway of the U water seal', path, .017, .012, true, molded, moldedEdge, 106)
  retainedWater(section, 'Water retained in the U bend', path, .0118, .261, .073, .722, water)
  parts.trap.add(outer, section)
  // Separate the full-size molded outlet from the smaller tail inside the soft hose.
  ring(parts.pan, 'Molded inlet socket shoulder', v(inletX, cabinetBase+.018), up, .0183, .0111, .013, barbFinish)
  ring(parts.pan, 'Water seal tail inside the hose', v(inletX, cabinetBase+.033), up, .0124, .0109, .023, barbFinish)
  inletJunction(parts.run, parts.trap)
  const steady = new Group(), sagging = new Group()
  const runs = { grade: { group: steady, ...externalPipe(steady,'grade') }, sag: { group: sagging, ...externalPipe(sagging,'sag') } }
  parts.run.add(steady,sagging)
  drain(parts.drain)
  const anchors: Record<Point, Vector3> = { pan: v(-.758,.671,0), trap: v(-.59,.154,-.007), run: v(.08,.215), drain: v(outletX,grateY+.002,.025) }
  return { root, parts, trap: { outer, section }, runs, anchors, clearance: { mouth: outletMouth, grate: v(outletX,grateY) } }
}

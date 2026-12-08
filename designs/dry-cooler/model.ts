import {
  Box3, BoxGeometry, BufferGeometry, CatmullRomCurve3, CylinderGeometry, DataTexture, ExtrudeGeometry, Float32BufferAttribute,
  Group, InstancedMesh, LatheGeometry, LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh, MeshStandardMaterial,
  Path, RepeatWrapping, Shape, TorusGeometry,
  TubeGeometry, Vector2, Vector3,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'
import type { PartId } from './data'

type Target = { part: Group; anchors: Vector3[]; center: Vector3; size: Vector3; inspectionBounds: Box3 }
type Profile = ReadonlyArray<readonly [height: number, radius: number]>

const vec = (x: number, y: number, z: number) => new Vector3(x, y, z)
const up = vec(0, 1, 0), along = vec(1, 0, 0), front = vec(0, 0, 1)

// DPN000274 gives the standard two-fan envelope and four-foot anchor pattern.
const length = 2.324
const width = 1.107
const roof = .962
const underside = .457
const guardHeight = 1.095
const connectionEnd = -length / 2
// DPN000274 shows the pipes beyond the far corner of the disconnect end.
const pipeSide = -width / 2
const pipeTip = pipeSide - .121
const pipeRadius = .0269875
const pipeX = connectionEnd + .100
const inletY = .663
const outletY = .561
const inward = vec(0, 0, 1)

function rollingGrain() {
  const w = 128, h = 256, pixels = new Uint8Array(w * h * 4)
  let state = 19663
  const random = () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 2 ** 32)
  for (let y = 0; y < h; y++) {
    const grain = (random() - .5) * 13 + Math.sin(y / h * Math.PI * 20) * 2
    const shift = random() * Math.PI * 2
    for (let x = 0; x < w; x++) {
      const value = Math.round(246 + grain + (random() - .5) * 2 + Math.cos(x / w * Math.PI * 4 + shift))
      const offset = (y * w + x) * 4
      pixels.set([value, value, value, 255], offset)
    }
  }
  const texture = new DataTexture(pixels, w, h)
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.repeat.set(1.1, .84)
  texture.generateMipmaps = true
  texture.magFilter = LinearFilter
  texture.minFilter = LinearMipmapLinearFilter
  texture.needsUpdate = true
  return texture
}

const brushedSheet = rollingGrain()
const aluminium = new MeshStandardMaterial({ color: '#b8c3c3', metalness: .72, roughness: .51, map: brushedSheet })
const roofAluminium = new MeshStandardMaterial({ color: '#c7d0ce', metalness: .73, roughness: .45, map: brushedSheet })
const foldedEdge = new MeshStandardMaterial({ color: '#9cabac', metalness: .69, roughness: .48, map: brushedSheet })
const galvanized = new MeshStandardMaterial({ color: '#869494', metalness: .68, roughness: .49 })
const steel = new MeshStandardMaterial({ color: '#81908f', metalness: .80, roughness: .36 })
const fastener = new MeshStandardMaterial({ color: '#657273', metalness: .71, roughness: .4 })
const finAluminium = new MeshStandardMaterial({ color: '#84908d', metalness: .72, roughness: .5 })
const coilShade = new MeshStandardMaterial({ color: '#647271', metalness: .43, roughness: .60 })
const bladeAluminium = new MeshStandardMaterial({ color: '#bfcac8', metalness: .70, roughness: .36 })
const guardPaint = new MeshStandardMaterial({ color: '#263337', metalness: .25, roughness: .45 })
const motorPaint = new MeshStandardMaterial({ color: '#435558', metalness: .30, roughness: .54 })
const rubber = new MeshStandardMaterial({ color: '#272e2f', roughness: .82 })
const copper = new MeshStandardMaterial({ color: '#ab6b4d', metalness: .73, roughness: .36 })

function box(parent: Group, material: MeshStandardMaterial, x: number, y: number, z: number,
  sx: number, sy: number, sz: number, bevel = .002) {
  const geometry = bevel ? new RoundedBoxGeometry(sx, sy, sz, 2, bevel) : new BoxGeometry(sx, sy, sz)
  const mesh = new Mesh(geometry, material)
  mesh.position.set(x, y, z)
  parent.add(mesh)
  return mesh
}

function turn(parent: Group, material: MeshStandardMaterial, center: Vector3, axis: Vector3,
  profile: Profile, sides = 48) {
  const mesh = new Mesh(new LatheGeometry(profile.map(([h, r]) => new Vector2(r, h)), sides), material)
  mesh.position.copy(center)
  mesh.quaternion.setFromUnitVectors(up, axis)
  parent.add(mesh)
  return mesh
}

function cylinder(parent: Group, material: MeshStandardMaterial, center: Vector3, axis: Vector3,
  radius: number, height: number, sides = 24) {
  const mesh = new Mesh(new CylinderGeometry(radius, radius, height, sides), material)
  mesh.position.copy(center)
  mesh.quaternion.setFromUnitVectors(up, axis)
  parent.add(mesh)
  return mesh
}

function ovalPlate(w: number, h: number, r: number) {
  const x = w / 2, y = h / 2, s = new Shape()
  s.moveTo(-x + r, -y)
  s.lineTo(x - r, -y)
  s.quadraticCurveTo(x, -y, x, -y + r)
  s.lineTo(x, y - r)
  s.quadraticCurveTo(x, y, x - r, y)
  s.lineTo(-x + r, y)
  s.quadraticCurveTo(-x, y, -x, y - r)
  s.lineTo(-x, -y + r)
  s.quadraticCurveTo(-x, -y, -x + r, -y)
  s.closePath()
  return s
}

function hole(shape: Shape, x: number, y: number, radius: number) {
  const punch = new Path()
  punch.absarc(x, y, radius, 0, Math.PI * 2, true)
  shape.holes.push(punch)
}

function sheet(parent: Group, shape: Shape, thickness: number, material: MeshStandardMaterial, center: Vector3) {
  const geometry = new ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false, curveSegments: 26 })
  const part = new Mesh(toCreasedNormals(geometry, Math.PI / 6), material)
  part.position.copy(center)
  parent.add(part)
  return part
}

function skin(root: Group) {
  const endH = roof - underside - .007
  const midY = underside + endH / 2
  for (const sign of [-1, 1]) {
    const x = sign * (length / 2 - .0032)
    if (sign < 0) {
      const seamY = .575
      const access = sheet(root, ovalPlate(width - .006, roof - .007 - seamY - .002, .008),
        .0032, aluminium, vec(x, (roof - .007 + seamY + .002) / 2, 0))
      access.rotation.y = -Math.PI / 2
      access.name = 'Solid short-end electrical access cover'
      const apron = sheet(root, ovalPlate(width - .006, seamY - underside, .006),
        .0032, foldedEdge, vec(x + .001, (seamY + underside) / 2, 0))
      apron.rotation.y = -Math.PI / 2
    } else {
      const end = sheet(root, ovalPlate(width - .006, endH, .009), .0032, aluminium, vec(x, midY, 0))
      end.rotation.y = Math.PI / 2
      end.name = 'Closed rear end panel'
    }
    for (const h of [.475, .927]) for (const z of [-.490, .490]) {
      cylinder(root, fastener, vec(sign * (length / 2 + .0016), h, z), along, .0045, .004, 12)
    }
  }

  for (const sign of [-1, 1]) {
    for (const x of [-length / 4, length / 4]) {
      if (sign < 0 && x < 0) {
        const panel = ovalPlate(length / 2 - .004, endH, .006)
        hole(panel, x - pipeX, inletY - midY, .0314)
        hole(panel, x - pipeX, outletY - midY, .0314)
        const tubeSheet = sheet(root, panel, .0042, aluminium, vec(x, midY, pipeSide + .0042))
        tubeSheet.rotation.y = Math.PI
        tubeSheet.name = 'Long-side tube sheet with two relieved openings'
      } else {
        box(root, aluminium, x, midY, sign * (width / 2 - .0021), length / 2 - .004, endH, .0042, .002)
      }
      box(root, foldedEdge, x, underside + .018, sign * (width / 2 - .013), length / 2 - .003, .027, .025, .003)
      box(root, foldedEdge, x, roof - .013, sign * (width / 2 - .007), length / 2 - .003, .024, .019, .003)
    }
    box(root, coilShade, 0, .697, sign * (width / 2 - .005), .021, .489, .004, .001)
    for (const x of [-1.127, -.773, -.389, -.023, .025, .389, .773, 1.127]) {
      for (const y of [.480, .922]) cylinder(root, fastener, vec(x, y, sign * (width / 2 + .0009)), front, .0045, .003, 12)
    }
  }

  box(root, galvanized, 0, .746, 0, .010, .398, 1.061, .002).name = 'Full-width division between the fan chambers'
  // The disconnect is on the connection-end door shown in DPN000274.
  const controlX = connectionEnd - .001
  const switchZ = .431
  cylinder(root, fastener, vec(controlX, .768, switchZ), along, .032, .010)
  cylinder(root, rubber, vec(controlX - .006, .768, switchZ), along, .024, .015)
  const handle = box(root, guardPaint, controlX - .016, .768, switchZ, .014, .018, .038, .004)
  handle.name = 'Short-end electrical disconnect handle'
  handle.rotation.x = .38
}

function electricalPanel(root: Group, installed: boolean) {
  const plateY = underside - .003
  const centerX = connectionEnd + .085
  const entries = { power: vec(centerX, plateY, .359), control: vec(centerX, plateY, -.335) }
  const base = ovalPlate(.167, 1.005, .008)
  for (const point of Object.values(entries)) hole(base, point.x - centerX, -point.z, .011)
  const panel = sheet(root, base, .003, foldedEdge, vec(centerX, plateY, 0))
  panel.rotation.x = -Math.PI / 2
  panel.name = 'Electrical box bottom plate with two factory entries'
  for (const point of Object.values(entries)) {
    cylinder(root, coilShade, point.clone().add(vec(0, .022, 0)), up, .016, .007)
    if (!installed) {
      const plug = cylinder(root, galvanized, point.clone().add(vec(0, -.0008, 0)), up, .013, .004)
      plug.name = 'Closed electrical knockout'
    }
  }
  return entries
}

function fanDeck(root: Group, x: number) {
  const mid = Math.sign(x) * length / 4
  const shape = ovalPlate(length / 2 - .005, width - .002, .011)
  hole(shape, x - mid, 0, .350)
  const top = sheet(root, shape, .0054, roofAluminium, vec(mid, roof - .0054, 0))
  top.rotation.x = -Math.PI / 2
  top.name = 'Formed aluminium fan deck with round throat'
  for (const z of [-.520, .520]) for (const offset of [-.537, -.359, 0, .359, .537]) {
    cylinder(root, steel, vec(mid + offset, roof + .0019, z), up, .0053, .0038, 10)
  }
}

function supportLegs(root: Group) {
  const wing = .108, flange = .048, skin = .004
  const heelX = 2.083 / 2 + .044, heelZ = .957 / 2 + .044
  const bottom = .005, top = .544, midY = (bottom + top) / 2
  const anchors: Vector3[] = []
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = sx * heelX, z = sz * heelZ
    const base = new Shape()
    base.moveTo(0, 0)
    for (const [u, v] of [[wing, 0], [wing, flange], [flange, flange], [flange, wing], [0, wing]]) {
      base.lineTo(-sx * u, sz * v)
    }
    base.closePath()
    for (const [u, v] of [[-.044 * sx, .015 * sz], [-.015 * sx, .044 * sz]]) {
      hole(base, u, v, .007)
      anchors.push(vec(x + u, bottom, z - v))
    }
    const foot = sheet(root, base, bottom, aluminium, vec(x, 0, z))
    foot.rotation.x = -Math.PI / 2
    foot.name = 'Equal-arm L-shaped foot with two 14 mm anchor holes'

    const column = ovalPlate(wing, top - bottom, .005)
    hole(column, 0, .393 - midY, .013)
    const xWing = sheet(root, column, skin, foldedEdge, vec(x - wing / 2 * sx, midY, z - (sz > 0 ? skin : 0)))
    xWing.name = 'Long wing of folded leg with lifting hole'
    const zWing = sheet(root, column, skin, foldedEdge, vec(x - (sx > 0 ? skin : 0), midY, z - wing / 2 * sz))
    zWing.rotation.y = Math.PI / 2
    zWing.name = 'Short wing of folded leg with lifting hole'
    box(root, galvanized, x - .046 * sx, .504, .521 * sz, .116, .083, .063, .003).name = 'Leg seat at the base rail'
    for (const h of [.476, .524]) {
      cylinder(root, fastener, vec(x - .073 * sx, h, z + .0023 * sz), front, .0067, .005, 6)
      cylinder(root, steel, vec(x + .0023 * sx, h, z - .073 * sz), along, .0067, .005, 6)
    }
  }
  return anchors
}

function coil(root: Group) {
  // Aluminium fin sheets sit across the copper tube axes in the bottom air intake.
  const finX = 1.055, finWidth = .908
  const finPositions: number[] = [], finIndices: number[] = []
  const segments = 28
  for (let i = 0; i <= segments; i++) {
    const z = (i / segments - .5) * finWidth
    const waviness = Math.cos(i * Math.PI) * .0014
    finPositions.push(-.0006, .471, z, waviness, .577, z, .0006, .471, z, waviness + .0012, .577, z)
    if (i > 0) {
      const s = (i - 1) * 4
      finIndices.push(s, s + 4, s + 1, s + 1, s + 4, s + 5,
        s + 2, s + 3, s + 6, s + 3, s + 7, s + 6,
        s, s + 2, s + 4, s + 2, s + 6, s + 4,
        s + 1, s + 5, s + 3, s + 3, s + 5, s + 7)
    }
  }
  finIndices.push(0, 1, 2, 1, 3, 2, segments * 4, segments * 4 + 2, segments * 4 + 1,
    segments * 4 + 2, segments * 4 + 3, segments * 4 + 1)
  const finShape = new BufferGeometry()
  finShape.setAttribute('position', new Float32BufferAttribute(finPositions, 3))
  finShape.setIndex(finIndices)
  finShape.computeVertexNormals()
  const count = 256, bridgeHalf = .034
  const place = new Matrix4()
  for (const side of [-1, 1]) {
    const fins = new InstancedMesh(finShape, finAluminium, count)
    for (let index = 0; index < count; index++) {
      const x = bridgeHalf + index / (count - 1) * (finX - bridgeHalf)
      fins.setMatrixAt(index, place.makeTranslation(side * x, 0, 0))
    }
    fins.name = 'Corrugated aluminium fins in one of the two intake openings'
    root.add(fins)
  }

  const span = 2 * finX + .016
  for (let row = 0; row < 3; row++) for (let i = 0; i < 18; i++) {
    const z = -.420 + i * .048 + (row % 2) * .013
    cylinder(root, copper, vec(0, .490 + row * .031, z), along, .0083, span, 12)
  }
  for (const x of [-1.072, 1.072]) box(root, galvanized, x, .530, 0, .024, .135, .960, .003)
  for (const z of [-.462, .462]) box(root, galvanized, 0, .477, z, 2.157, .035, .024, .003)
  box(root, galvanized, 0, .492, 0, .072, .069, .947, .004).name = 'Centre member dividing the two bottom air-intake openings'
}

function fanBlade() {
  const positions: number[] = [], indices: number[] = []
  const radialSegments = 18, chordSegments = 8
  const layerSize = (radialSegments + 1) * (chordSegments + 1)
  for (const layer of [-1, 1]) for (let i = 0; i <= radialSegments; i++) {
    const span = i / radialSegments
    for (let j = 0; j <= chordSegments; j++) {
      const chord = j / chordSegments
      const tipRelief = .016 * (2 * chord - 1) ** 2 * span ** 6
      const r = .058 + .271 * span - tipRelief
      const sweep = .29 * span ** 1.35
      const chordAngle = .12 + .46 * Math.sin(Math.PI * (.88 * span + .11))
      const theta = sweep + (chord - .43) * chordAngle
      const rise = (chord - .5) * (.040 - span * .009) + Math.sin(Math.PI * chord) * .007
      positions.push(r * Math.cos(theta), -.049 + rise + layer * .00115, r * Math.sin(theta))
    }
  }
  const row = chordSegments + 1
  for (let i = 0; i < radialSegments; i++) for (let j = 0; j < chordSegments; j++) {
    const a = i * row + j, b = a + row
    indices.push(a, b, a + 1, b, b + 1, a + 1)
    const c = a + layerSize, d = b + layerSize
    indices.push(c, c + 1, d, d, c + 1, d + 1)
  }
  function join(a: number, b: number) {
    indices.push(a, b, a + layerSize, b, b + layerSize, a + layerSize)
  }
  for (let i = 0; i < radialSegments; i++) {
    const a = i * row
    join(a + row, a)
    join(a + chordSegments, a + row + chordSegments)
  }
  for (let j = 0; j < chordSegments; j++) {
    join(j, j + 1)
    const a = radialSegments * row + j
    join(a + 1, a)
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

function wireHeight(r: number) {
  const slope = Math.max(0, (r - .321) / .068)
  return .1308 - .0105 * (r / .389) ** 2 - .103 * slope ** 1.15
}

function guardGeometry() {
  const wires: BufferGeometry[] = []
  const radii = Array.from({ length: 26 }, (_, i) => .048 + i * .0109)
  for (let i = 1; i <= 10; i++) radii.push(.321 + i * .0068)
  for (const r of radii) {
    const wire = new TorusGeometry(r, .0019, 7, 112).rotateX(-Math.PI / 2)
    wire.translate(0, wireHeight(r), 0)
    wires.push(wire)
  }
  for (let i = 0; i < 8; i++) {
    const theta = i * Math.PI / 4 + Math.PI / 8
    const tip = i % 2 ? .392 : .405
    const ridge = new CatmullRomCurve3([.025, .129, .250, .314, .340, .371, .389, tip].map(r =>
      vec(r * Math.cos(theta), r > .389 ? .0052 : Math.min(.130, wireHeight(r) + .0011), r * Math.sin(theta))))
    wires.push(new TubeGeometry(ridge, 26, .00275, 8, false))
  }
  const welded = mergeGeometries(wires)!
  for (const wire of wires) wire.dispose()
  return welded
}

function fan(root: Group, x: number, guard: BufferGeometry, blade: BufferGeometry): Target {
  fanDeck(root, x)
  const part = new Group()
  part.position.set(x, roof, 0)
  part.name = 'Axial fan assembly with formed throat, motor, propeller and wire guard'
  root.add(part)

  turn(part, foldedEdge, vec(0, 0, 0), up, [
    [-.103, .341], [-.047, .340], [-.018, .342], [-.003, .351], [.003, .365],
    [.007, .389], [.003, .396], [-.002, .396], [-.003, .365], [-.017, .348], [-.048, .344],
    [-.103, .345], [-.103, .341],
  ]).name = 'Rolled inlet collar around fan throat'

  const cover = new Mesh(guard, guardPaint)
  cover.name = 'Welded close-mesh concentric steel wire safety grille'
  part.add(cover)
  turn(part, guardPaint, vec(0, 0, 0), up, [
    [.127, 0], [.127, .046], [.130, .047], [guardHeight - roof, .043], [guardHeight - roof, 0],
  ])
  for (let i = 0; i < 4; i++) {
    const theta = i * Math.PI / 2 + Math.PI / 8, x = Math.cos(theta) * .405, z = Math.sin(theta) * .405
    const tab = box(part, guardPaint, x, .005, z, .036, .007, .024, .003)
    tab.rotation.y = -theta
    cylinder(part, steel, vec(x, .010, z), up, .0057, .005, 6)
  }

  const baySpan = length / 2 - .005
  box(part, galvanized, 0, -.199, 0, .041, .024, width - .005, .004).name = 'Motor crossmember secured to side folds'
  box(part, galvanized, Math.sign(x) * length / 4 - x, -.200, 0, baySpan, .026, .038, .004).name = 'Motor support between end panel and divider'
  const shaft = turn(part, motorPaint, vec(0, 0, 0), up, [
    [-.207, 0], [-.207, .075], [-.199, .081], [-.163, .081], [-.156, .073],
    [-.112, .073], [-.101, .066], [-.098, .055], [-.098, 0],
  ])
  shaft.name = 'Air-over fan motor and rain shield'
  for (let i = 0; i < 12; i++) {
    const theta = i * Math.PI / 6
    const rib = box(part, motorPaint, Math.cos(theta) * .074, -.143, Math.sin(theta) * .074, .017, .048, .008, .002)
    rib.rotation.y = -theta
  }
  cylinder(part, fastener, vec(0, -.085, 0), up, .016, .040, 24)
  turn(part, steel, vec(0, 0, 0), up, [
    [-.072, 0], [-.072, .071], [-.063, .074], [-.034, .074], [-.026, .059], [-.025, 0],
  ]).name = 'Steel propeller hub'
  for (let i = 0; i < 5; i++) {
    const rotor = new Mesh(blade, bladeAluminium)
    rotor.rotation.y = i * Math.PI * 2 / 5 + (x < 0 ? .17 : .37)
    rotor.name = 'Formed aluminium propeller blade'
    part.add(rotor)
  }
  const near = x < 0 ? -.34 : .34
  return {
    part,
    anchors: [vec(x, 1.093, 0), vec(x, .970, -.374), vec(x, .918, -.145)],
    center: vec(near, .965, -.008), size: vec(1.345, .51, .96),
    inspectionBounds: new Box3(vec(x - .416, roof - .072, -.416), vec(x + .416, guardHeight, .416)),
  }
}

function connection(root: Group, y: number): Target {
  const part = new Group()
  part.position.set(pipeX, y, pipeTip)
  part.name = y === inletY ? 'Upper header copper inlet, OD 2⅛ inches' : 'Lower header copper outlet, OD 2⅛ inches'
  root.add(part)
  const wall = .0028, lengthAtPanel = pipeSide - pipeTip
  const stem = turn(part, copper, vec(0, 0, 0), inward, [
    [0, 0], [0, .004], [.004, .0105], [.010, .0194], [.018, .0245], [.030, pipeRadius],
    [lengthAtPanel + .029, pipeRadius], [lengthAtPanel + .029, pipeRadius - wall],
    [.030, pipeRadius - wall], [.018, .0212], [.009, .013], [.005, 0], [0, 0],
  ])
  stem.name = 'Factory spun-shut copper connection'
  const points = stem.geometry.attributes.position
  for (let i = 0; i < points.count; i++) {
    const h = points.getY(i)
    if (h < .031) points.setZ(i, points.getZ(i) * (.59 + .41 * h / .031))
  }
  stem.geometry.computeVertexNormals()
  if (y === inletY) {
    const chargeTap = vec(0, pipeRadius + .0045, .083)
    cylinder(part, copper, chargeTap, up, .0082, .014)
    cylinder(part, steel, chargeTap.clone().addScaledVector(up, .0115), up, .0058, .010, 6).name = 'Capped factory charge valve'
  }
  turn(root, foldedEdge, vec(pipeX, y, pipeSide - .0014), inward, [
    [0, .0298], [0, .0317], [.0022, .033], [.005, .0314], [.005, .0298], [0, .0298],
  ]).name = 'Formed relief edge in the tube sheet'
  return {
    part,
    anchors: [vec(pipeX, y + .014, pipeTip + .049), vec(pipeX - .005, y, pipeTip + .003), vec(pipeX + .022, y - .012, pipeTip + .087)],
    center: vec(pipeX + .026, (inletY + outletY) / 2, pipeSide - .041), size: vec(.32, .31, .38),
    inspectionBounds: new Box3(vec(pipeX - pipeRadius, y - pipeRadius, pipeTip),
      vec(pipeX + pipeRadius, y + (y === inletY ? .048 : pipeRadius), pipeSide)),
  }
}

export function createModel({ installed = false } = {}) {
  const root = new Group()
  root.name = 'Vertiv Liebert DSO225A drycooler inspection reference'
  skin(root)
  const electrical = electricalPanel(root, installed)
  const anchors = supportLegs(root)
  coil(root)
  const guard = guardGeometry(), blade = fanBlade()
  const components = {
    'fan-1': fan(root, -.508, guard, blade),
    'fan-2': fan(root, .508, guard, blade),
    inlet: connection(root, inletY),
    outlet: connection(root, outletY),
  } satisfies Record<PartId, Target>
  for (const [id, item] of Object.entries(components)) item.part.userData.focusTarget = id
  return { root, components, electrical, anchors }
}

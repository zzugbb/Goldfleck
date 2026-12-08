import {
  BoxGeometry, BufferGeometry, CatmullRomCurve3, CylinderGeometry, DataTexture, ExtrudeGeometry, Float32BufferAttribute,
  Group, InstancedMesh, LatheGeometry, LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh, MeshStandardMaterial,
  Path, RepeatWrapping, Shape, TorusGeometry,
  TubeGeometry, Vector2, Vector3,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'
import type { PartId } from './data'

type Target = { part: Group; anchors: Vector3[]; center: Vector3; size: Vector3 }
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
const pipeTip = connectionEnd - .121
const pipeRadius = .0269875
const pipeZ = -.438
const inletY = .663
const outletY = .561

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
const machinedCopper = new MeshStandardMaterial({ color: '#bc7c5c', metalness: .74, roughness: .32 })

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
    const shape = ovalPlate(width - .006, endH, .009)
    if (sign === -1) {
      hole(shape, pipeZ, inletY - midY, .0314)
      hole(shape, pipeZ, outletY - midY, .0314)
    }
    const end = sheet(root, shape, .0032, aluminium, vec(sign * (length / 2 - .0032), midY, 0))
    end.rotation.y = sign * Math.PI / 2
    end.name = sign < 0 ? 'Connection-end skin with two relieved tube holes' : 'Closed rear end panel'
    for (const h of [.475, .927]) for (const z of [-.490, .490]) {
      cylinder(root, fastener, vec(sign * (length / 2 + .0016), h, z), along, .0045, .004, 12)
    }
  }

  for (const sign of [-1, 1]) {
    const apronTop = .575
    for (const x of [-length / 4, length / 4]) {
      box(root, aluminium, x, (roof - .007 + apronTop) / 2, sign * (width / 2 - .0021),
        length / 2 - .004, roof - .007 - apronTop, .0042, .002)
      box(root, foldedEdge, x, (underside + apronTop) / 2, sign * (width / 2 - .0008),
        length / 2 - .004, apronTop - underside, .004, .002)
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
  cylinder(root, fastener, vec(controlX, .768, .431), along, .032, .010)
  cylinder(root, rubber, vec(controlX - .006, .768, .431), along, .024, .015)
  const handle = box(root, guardPaint, controlX - .016, .768, .431, .014, .018, .038, .004)
  handle.rotation.x = -.38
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
  const anchorX = 2.083 / 2
  const anchorZ = .957 / 2
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = sx * anchorX, z = sz * anchorZ
    const base = ovalPlate(.108, .092, .008)
    hole(base, -.028 * sx, 0, .007)
    hole(base, .027 * sx, .025 * sz, .007)
    const foot = sheet(root, base, .005, aluminium, vec(x, 0, z))
    foot.rotation.x = -Math.PI / 2
    foot.name = 'DPN000274-style anchor foot with real bolt holes'

    const column = ovalPlate(.094, .535, .008)
    hole(column, 0, .200, .011)
    const web = sheet(root, column, .005, galvanized, vec(x, .2725, z + .036 * sz))
    if (sz > 0) web.rotateY(Math.PI)
    box(root, foldedEdge, x + .042 * sx, .2725, z + .016 * sz, .006, .535, .048, .003)
    box(root, foldedEdge, x, .499, z, .098, .111, .030, .003)
    for (const h of [.476, .524]) {
      cylinder(root, fastener, vec(x + .023 * sx, h, z + .046 * sz), front, .0081, .007, 6)
      cylinder(root, steel, vec(x - .025 * sx, h, z + .046 * sz), front, .007, .005, 6)
    }
  }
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
        s, s + 2, s + 4, s + 2, s + 6, s + 4)
    }
  }
  finIndices.push(0, 1, 2, 1, 3, 2, segments * 4, segments * 4 + 2, segments * 4 + 1,
    segments * 4 + 2, segments * 4 + 3, segments * 4 + 1)
  const finShape = new BufferGeometry()
  finShape.setAttribute('position', new Float32BufferAttribute(finPositions, 3))
  finShape.setIndex(finIndices)
  finShape.computeVertexNormals()
  const count = 245
  const fins = new InstancedMesh(finShape, finAluminium, count)
  const place = new Matrix4()
  for (let index = 0; index < count; index++) {
    fins.setMatrixAt(index, place.makeTranslation((index / (count - 1) * 2 - 1) * finX, 0, 0))
  }
  fins.name = 'Corrugated aluminium fin bank at bottom air intake'
  root.add(fins)

  const span = 2 * finX + .016
  for (let row = 0; row < 3; row++) for (let i = 0; i < 18; i++) {
    const z = -.420 + i * .048 + (row % 2) * .013
    cylinder(root, copper, vec(0, .490 + row * .031, z), along, .0083, span, 12)
  }
  for (const x of [-1.072, 1.072]) box(root, galvanized, x, .530, 0, .024, .135, .960, .003)
  for (const z of [-.462, .462]) box(root, galvanized, 0, .477, z, 2.157, .035, .024, .003)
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
    indices.push(a, a + layerSize, b, b, a + layerSize, b + layerSize)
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
    const ridge = new CatmullRomCurve3([.025, .129, .250, .314, .340, .371, .389, .405].map(r =>
      vec(r * Math.cos(theta), r > .389 ? .006 : Math.min(.130, wireHeight(r) + .0011), r * Math.sin(theta))))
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
    anchors: [vec(x, 1.093, 0), vec(x, .970, .374), vec(x, .918, .145)],
    center: vec(near, .965, .008), size: vec(1.345, .51, .96),
  }
}

function connection(root: Group, y: number): Target {
  const part = new Group()
  part.position.set(pipeTip, y, pipeZ)
  part.name = y === inletY ? 'Upper header copper inlet, OD 2⅛ inches' : 'Lower header copper outlet, OD 2⅛ inches'
  root.add(part)
  const wall = .0028, lengthAtPanel = connectionEnd - pipeTip
  turn(part, copper, vec(0, 0, 0), along, [
    [0, pipeRadius - wall], [0, pipeRadius - .00065], [.0011, pipeRadius], [lengthAtPanel + .029, pipeRadius],
    [lengthAtPanel + .029, pipeRadius - wall], [0, pipeRadius - wall],
  ])
  turn(part, machinedCopper, vec(0, 0, 0), along, [
    [.008, pipeRadius - .0002], [.008, pipeRadius + .00028], [.033, pipeRadius + .00028],
    [.035, pipeRadius - .0002], [.008, pipeRadius - .0002],
  ])
  if (y === inletY) {
    const chargeTap = vec(.083, pipeRadius + .0045, 0)
    cylinder(part, copper, chargeTap, up, .0082, .014)
    cylinder(part, steel, chargeTap.clone().addScaledVector(up, .0115), up, .0058, .010, 6).name = 'Capped factory charge valve'
  }
  turn(root, galvanized, vec(connectionEnd - .004, y, pipeZ), along, [
    [0, .0298], [0, .0354], [.004, .0354], [.008, .0306], [.008, .0298], [0, .0298],
  ]).name = 'Formed relief edge in the tube sheet'
  return {
    part,
    anchors: [vec(pipeTip + .049, y + .014, pipeZ), vec(pipeTip + .003, y, pipeZ + .026), vec(pipeTip + .087, y - .012, pipeZ - .022)],
    center: vec(connectionEnd - .003, (inletY + outletY) / 2, pipeZ + .026),
    size: vec(.45, .31, .40),
  }
}

export function createModel() {
  const root = new Group()
  root.name = 'Vertiv Liebert DSO225A drycooler inspection reference'
  skin(root)
  supportLegs(root)
  coil(root)
  const guard = guardGeometry(), blade = fanBlade()
  const components = {
    'fan-1': fan(root, -.508, guard, blade),
    'fan-2': fan(root, .508, guard, blade),
    inlet: connection(root, inletY),
    outlet: connection(root, outletY),
  } satisfies Record<PartId, Target>
  for (const [id, item] of Object.entries(components)) item.part.userData.focusTarget = id
  return { root, components }
}

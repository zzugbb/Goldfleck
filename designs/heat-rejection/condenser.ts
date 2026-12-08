import {
  BoxGeometry, BufferGeometry, CatmullRomCurve3, CylinderGeometry, ExtrudeGeometry, Group, InstancedMesh,
  LatheGeometry, Matrix4, Mesh, MeshStandardMaterial, Path, Shape, TorusGeometry, TubeGeometry, Vector2, Vector3,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

export type CondenserPort = 'hot-gas-in' | 'liquid-out'

const left = -1.337, deckEnd = 1.163, enclosureEnd = 1.337
const depth = 1.168, roof = .803, base = .457, guardTop = 1.006
const panelX = (deckEnd + enclosureEnd) / 2 - .007
const panelBottom = .4915
const aluminium = new MeshStandardMaterial({ color: '#b2bdbe', metalness: .68, roughness: .47 })
const bright = new MeshStandardMaterial({ color: '#c8ced0', metalness: .74, roughness: .37 })
const zinc = new MeshStandardMaterial({ color: '#879798', metalness: .62, roughness: .49 })
const fastener = new MeshStandardMaterial({ color: '#657275', metalness: .73, roughness: .37 })
const grille = new MeshStandardMaterial({ color: '#242e32', metalness: .26, roughness: .42 })
const propeller = new MeshStandardMaterial({ color: '#38434a', metalness: .30, roughness: .49 })
const copper = new MeshStandardMaterial({ color: '#ac7050', metalness: .74, roughness: .36 })
const pos = (x: number, y: number, z: number) => new Vector3(x, y, z)

function plate(parent: Group, name: string, material: MeshStandardMaterial, center: Vector3, size: Vector3, edge = .002) {
  const geometry = edge ? new RoundedBoxGeometry(size.x, size.y, size.z, 2, edge) : new BoxGeometry(size.x, size.y, size.z)
  const mesh = new Mesh(geometry, material)
  mesh.name = name
  mesh.position.copy(center)
  parent.add(mesh)
  return mesh
}

function rectangle(w: number, h: number) {
  const shape = new Shape()
  shape.moveTo(-w / 2, -h / 2)
  shape.lineTo(w / 2, -h / 2)
  shape.lineTo(w / 2, h / 2)
  shape.lineTo(-w / 2, h / 2)
  shape.closePath()
  return shape
}

function punch(shape: Shape, x: number, y: number, radius: number) {
  const opening = new Path()
  opening.absarc(x, y, radius, 0, Math.PI * 2, true)
  shape.holes.push(opening)
}

function slot(shape: Shape, x: number, y: number, angle: number) {
  const opening = new Path()
  const radius = .0065, span = .006
  const dx = Math.cos(angle), dy = Math.sin(angle)
  const [ax, ay, bx, by] = [x - span * dx, y - span * dy, x + span * dx, y + span * dy]
  opening.moveTo(ax - radius * dy, ay + radius * dx)
  opening.lineTo(bx - radius * dy, by + radius * dx)
  opening.absarc(bx, by, radius, angle + Math.PI / 2, angle - Math.PI / 2, true)
  opening.lineTo(ax + radius * dy, ay - radius * dx)
  opening.absarc(ax, ay, radius, angle - Math.PI / 2, angle + Math.PI / 2, true)
  opening.closePath()
  shape.holes.push(opening)
}

function sheet(parent: Group, name: string, shape: Shape, depth: number, material: MeshStandardMaterial, center: Vector3) {
  const panel = new Mesh(new ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 32 }), material)
  panel.name = name
  panel.position.copy(center)
  parent.add(panel)
  return panel
}

function screw(parent: Group, center: Vector3, side = false) {
  const mesh = new Mesh(new CylinderGeometry(.0047, .0047, .0029, 12), fastener)
  mesh.position.copy(center)
  if (side) mesh.rotation.x = Math.PI / 2
  parent.add(mesh)
}

function cabinet(root: Group) {
  const bayLength = (deckEnd - left) / 2
  for (const [n, x] of [-.699, .525].entries()) {
    const middle = left + bayLength * (.5 + n)
    const deck = rectangle(bayLength - .004, depth - .010)
    punch(deck, x - middle, 0, .370)
    const panel = sheet(root, 'Removable fan deck', deck, .004, bright, pos(middle, roof - .004, 0))
    panel.rotation.x = -Math.PI / 2
    for (const z of [-.548, .548]) for (const dx of [-.584, -.289, .289, .584]) screw(root, pos(middle + dx, roof + .001, z))
  }

  for (const side of [-1, 1]) {
    const z = side * (depth / 2 - .004)
    plate(root, 'Folded long side panel', aluminium, pos((left + deckEnd) / 2, (roof + base) / 2, z), pos(deckEnd - left, roof - base - .006, .008))
    plate(root, 'Galvanized base rail', zinc, pos((left + deckEnd) / 2, base + .019, z), pos(deckEnd - left, .036, .020))
    for (const x of [-.71, .53]) {
      plate(root, 'Inset rectangular service panel', zinc, pos(x, .619, z + side * .005), pos(.431, .126, .002), .0006)
      plate(root, 'Service panel face', aluminium, pos(x, .619, z + side * .006), pos(.424, .120, .002), .0006)
    }
    for (const x of [-1.295, -.79, -.13, .575, 1.125]) for (const y of [.485, .777]) screw(root, pos(x, y, z + side * .004), true)
  }
  plate(root, 'Blind end panel', aluminium, pos(left + .004, (roof + base) / 2, 0), pos(.008, roof - base - .006, depth - .012))
  plate(root, 'Service end backing', zinc, pos(deckEnd - .004, .639, 0), pos(.009, .285, depth - .012))
  const electrical = { power: pos(panelX, panelBottom, -.419), control: pos(panelX, panelBottom, .240) }
  plate(root, 'Weatherproof electrical cabinet', aluminium, pos(panelX, .648, -.130), pos(enclosureEnd - deckEnd - .014, .261, .874), .008)
  const panelBase = rectangle(enclosureEnd - deckEnd - .014, .874)
  for (const entry of Object.values(electrical)) punch(panelBase, 0, -(entry.z + .130), .0111)
  const bottom = sheet(root, 'Electrical enclosure bottom with separate power and control entries', panelBase, .003, zinc, pos(panelX, panelBottom, -.130))
  bottom.rotation.x = -Math.PI / 2
  plate(root, 'Electrical box raised front cover', bright, pos(enclosureEnd - .004, .636, -.130), pos(.008, .273, .862), .003)
  plate(root, 'Disconnect handle', grille, pos(enclosureEnd + .006, .696, -.445), pos(.017, .028, .046), .004)
  for (const z of [-.547, .276]) {
    plate(root, 'Folded service edge', zinc, pos(deckEnd + .063, .641, z), pos(.133, .295, .012))
  }
  plate(root, 'End piping bay top fold', bright, pos(deckEnd + .060, .782, .439), pos(.130, .015, .291))
  return electrical
}

function supports(root: Group) {
  const anchors: Vector3[] = []
  for (const x of [-1.198, 1.199]) for (const z of [-.4995, .4995]) {
    const side = Math.sign(z)
    const vertical = rectangle(.093, .530)
    slot(vertical, 0, .126, Math.PI / 2)
    sheet(root, 'Slotted folded leg upright', vertical, .004, zinc, pos(x, .267, z + side * .035))
    plate(root, 'Folded leg return', zinc, pos(x + .043, .267, z + side * .003), pos(.004, .530, .069))
    const basePlate = rectangle(.093, .060)
    slot(basePlate, 0, 0, 0)
    const foot = sheet(root, 'Obround anchor slot', basePlate, .004, zinc, pos(x, 0, z))
    foot.rotation.x = -Math.PI / 2
    anchors.push(pos(x, .004, z))
    for (const t of [-.028, .028]) screw(root, pos(x + t, .503, z + side * .041), true)
  }
  return anchors
}

function fanGeometry() {
  const wires: BufferGeometry[] = []
  const crown = guardTop - roof
  const height = (r: number) => crown - .003 - .017 * (r / .400) ** 2 - .171 * Math.max(0, (r - .277) / .122) ** 1.8
  for (let i = 0; i < 29; i++) {
    const r = .057 + i * .0122
    wires.push(new TorusGeometry(r, .00205, 7, 96).rotateX(-Math.PI / 2).translate(0, height(r), 0))
  }
  for (let i = 0; i < 8; i++) {
    const angle = i * Math.PI / 4 + Math.PI / 8
    const foot = i % 2 === 0 ? .445 : .414
    const curve = new CatmullRomCurve3([.04, .18, .29, .35, .39, .408, foot].map(r =>
      pos(r * Math.cos(angle), r > .4 ? .005 : height(r), r * Math.sin(angle))))
    wires.push(new TubeGeometry(curve, 16, .0035, 8, false))
  }
  const guard = mergeGeometries(wires)!
  for (const wire of wires) wire.dispose()

  const outline = new Shape()
  outline.moveTo(.055, -.038)
  outline.bezierCurveTo(.165, -.088, .299, -.064, .353, -.008)
  outline.bezierCurveTo(.37, .043, .322, .108, .278, .115)
  outline.bezierCurveTo(.168, .120, .077, .050, .055, .028)
  outline.closePath()
  const blade = new ExtrudeGeometry(outline, { depth: .0038, bevelEnabled: true, bevelSize: .0013, bevelThickness: .001, bevelSegments: 1, curveSegments: 11 })
  blade.rotateX(-Math.PI / 2)
  const vertices = blade.attributes.position
  for (let i = 0; i < vertices.count; i++) vertices.setY(i, vertices.getY(i) + vertices.getZ(i) * .21)
  blade.computeVertexNormals()
  return { guard, blade }
}

function fans(root: Group) {
  const { guard, blade } = fanGeometry()
  for (const x of [-.699, .525]) {
    const assembly = new Group()
    assembly.position.set(x, roof, 0)
    assembly.name = 'Direct-drive EC fan'
    root.add(assembly)
    const ring = new Mesh(new LatheGeometry([[.367, -.033], [.369, 0], [.380, .005], [.402, .005], [.405, 0], [.371, -.034], [.367, -.033]].map(([r, y]) => new Vector2(r, y)), 96), zinc)
    assembly.add(ring)
    const cage = new Mesh(guard, grille)
    cage.name = 'Raised steel-wire fan guard'
    assembly.add(cage)
    for (let i = 0; i < 4; i++) {
      const angle = i * Math.PI / 2 + Math.PI / 8
      const mounting = pos(.445 * Math.cos(angle), .003, .445 * Math.sin(angle))
      const tab = plate(assembly, 'Fan guard mounting tab', grille, mounting, pos(.032, .006, .019), .003)
      tab.rotation.y = -angle
      screw(assembly, mounting.clone().add(pos(0, .004, 0)))
    }
    const center = new Mesh(new CylinderGeometry(.057, .058, .007, 42), grille)
    center.position.y = guardTop - roof - .0035
    assembly.add(center)
    const motor = new Mesh(new CylinderGeometry(.078, .082, .085, 30), grille)
    motor.position.y = -.011
    assembly.add(motor)
    for (let i = 0; i < 5; i++) {
      const rotor = new Mesh(blade, propeller)
      rotor.position.y = .015
      rotor.rotation.y = i * Math.PI * 2 / 5 + .13
      assembly.add(rotor)
    }
  }
}

function microchannel(root: Group) {
  const fins = new InstancedMesh(new BoxGeometry(.0015, .061, .945), zinc, 198)
  const transform = new Matrix4()
  for (let i = 0; i < fins.count; i++) fins.setMatrixAt(i, transform.makeTranslation(-1.252 + i / (fins.count - 1) * 2.324, .51, 0))
  fins.name = 'Aluminium microchannel coil fin field'
  root.add(fins)
  for (const z of [-.478, .478]) plate(root, 'Coil frame', aluminium, pos(-.09, .49, z), pos(2.362, .035, .027))
}

export function createCondenser() {
  const root = new Group()
  root.name = 'Liebert MC MCM080 / single circuit / 18 in legs'
  const electrical = cabinet(root)
  const anchors = supports(root)
  fans(root)
  microchannel(root)
  const ports = {
    'hot-gas-in': { position: pos(1.262, .458, .388), direction: pos(0, -1, 0), diameter: .028575 },
    'liquid-out': { position: pos(1.291, .503, .489), direction: pos(0, -1, 0), diameter: .022225 },
  } satisfies Record<CondenserPort, { position: Vector3; direction: Vector3; diameter: number }>
  for (const [id, { position, diameter }] of Object.entries(ports)) {
    const radius = diameter / 2
    const curve = new CatmullRomCurve3([position.clone(), position.clone().add(pos(0, .148, 0)),
      position.clone().add(pos(-.024, .208, 0)), pos(deckEnd - .005, .727, position.z)])
    const pipe = new Mesh(new TubeGeometry(curve, 30, radius, 20, false), copper)
    pipe.name = id
    root.add(pipe)
  }
  return { root, ports, electrical, anchors }
}

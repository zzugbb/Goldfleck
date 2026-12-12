import {
  Box3, BoxGeometry, BufferGeometry, CylinderGeometry, DataTexture, Float32BufferAttribute,
  Group, Line, LineBasicMaterial, LineDashedMaterial, LineSegments, LinearFilter, LinearMipmapLinearFilter,
  Mesh, MeshStandardMaterial, SRGBColorSpace,
  type Object3D,
} from 'three'
import { aisleEdgeZ, atAngle, cartPosition, readPlacement, type Placement } from './layout.ts'

function finish(color: string, roughness: number, metalness = 0) {
  return new MeshStandardMaterial({ color, roughness, metalness })
}

function block(parent: Group, name: string, material: MeshStandardMaterial,
  x: number, y: number, z: number, width: number, height: number, depth: number) {
  const part = new Mesh(new BoxGeometry(width, height, depth), material)
  part.position.set(x, y, z)
  part.name = name
  part.castShadow = part.receiveShadow = true
  parent.add(part)
  return part
}

function pin(parent: Group, name: string, material: MeshStandardMaterial,
  x: number, y: number, z: number, radius: number, height: number) {
  const part = new Mesh(new CylinderGeometry(radius, radius, height, 18), material)
  part.name = name
  part.position.set(x, y, z)
  part.castShadow = part.receiveShadow = true
  parent.add(part)
  return part
}

const doorWidth = .855

function cabinet(group: Group) {
  const shell = finish('#929d9a', .44, .31)
  const doorPaint = finish('#b5bcb5', .42, .35)
  const interior = finish('#a5aaa4', .58, .16)
  const steel = finish('#9a9e9b', .34, .78)
  const seal = finish('#353e40', .86)
  const base = finish('#575f5c', .66, .22)
  const rubber = finish('#414b4c', .72)
  // A hollow service cupboard with folded front edges, a recessed plinth and two shelves.
  block(group, 'PLINTH', base, .42, .052, -.272, .835, .104, .449)
  block(group, 'CASE_LEFT', shell, -.025, .829, -.282, .024, 1.454, .49)
  block(group, 'CASE_RIGHT', shell, .867, .829, -.282, .024, 1.454, .49)
  block(group, 'CASE_BACK', interior, .421, .829, -.521, .87, 1.446, .017)
  block(group, 'CASE_ROOF', shell, .421, 1.555, -.278, .922, .023, .509)
  block(group, 'CASE_FLOOR', shell, .421, .131, -.278, .913, .058, .50)
  for (const x of [-.010, .852]) {
    block(group, 'FRAME_JAMB', shell, x, .847, -.043, .043, 1.39, .030)
    block(group, 'JAMB_GASKET', seal, x + (x < 0 ? .014 : -.014), .847, -.024, .010, 1.356, .008)
    for (const y of [.566, .974]) {
      block(group, 'SHELF_RUNNER', steel, x + (x < 0 ? .031 : -.031), y - .010, -.29, .035, .023, .387)
    }
  }
  for (const y of [.566, .974]) {
    block(group, 'SHELF_DECK', interior, .421, y, -.288, .839, .006, .399)
    block(group, 'FOLDED_SHELF_EDGE', shell, .421, y - .010, -.089, .839, .025, .008)
  }
  for (const y of [.166, 1.526]) {
    block(group, 'FRAME_CROSSPIECE', shell, .421, y, -.042, .882, .035, .032)
    block(group, 'FRAME_GASKET', seal, .421, y, -.024, .850, .011, .008)
  }

  const door = new Group()
  door.name = 'HINGE_AXIS'
  group.add(door)
  // The Y-extruded door profiles also describe the physical collision surfaces.
  const left = .004, right = doorWidth
  const bottom = .158, top = 1.546
  const height = top - bottom, midY = (top + bottom) / 2
  const width = right - left, midX = (left + right) / 2
  block(door, 'DOOR_FACE', doorPaint, midX, midY, .017, width, height, .003)
  for (const x of [left + .0015, right - .0015]) {
    block(door, 'FOLDED_STILE', doorPaint, x, midY, -.001, .003, height, .036)
  }
  for (const y of [bottom + .0015, top - .0015]) {
    block(door, 'FOLDED_RAIL', doorPaint, midX, y, -.001, width, .003, .036)
  }
  for (const y of [.414, 1.307]) {
    block(group, 'HINGE_STANDOFF', shell, -.025, y, -.020, .024, .094, .030)
    block(door, 'HINGE_LEAF_RETURN', steel, .006, y, .011, .006, .033, .018)
    block(group, 'HINGE_FIXED_LEAF', steel, -.020, y, -.004, .034, .094, .006)
    block(door, 'HINGE_MOVING_LEAF', steel, .021, y, .020, .034, .092, .006)
    for (const dy of [-.033, .033]) {
      pin(group, 'HINGE_FIXED_KNUCKLE', steel, 0, y + dy, 0, .009, .030)
      const fixedScrew = pin(group, 'FIXED_HINGE_SCREW', steel, -.025, y + dy, -.0004, .0045, .002)
      fixedScrew.rotation.x = Math.PI / 2
      const screw = pin(door, 'HINGE_SCREW', steel, .025, y + dy, .0245, .0045, .003)
      screw.rotation.x = Math.PI / 2
    }
    pin(group, 'HINGE_SPINDLE', steel, 0, y, 0, .005, .100)
    pin(door, 'HINGE_MOVING_KNUCKLE', steel, 0, y, 0, .009, .033)
  }
  // Keeper on the jamb, cam on the door, and an external grab handle on two stand-offs.
  const lockX = .783, lockY = 1.115
  block(group, 'LATCH_KEEPER', steel, .843, lockY, -.053, .022, .036, .024)
  block(door, 'LATCH_CAM', steel, lockX, lockY - .030, -.047, .014, .078, .006)
  const barrel = pin(door, 'LATCH_BARREL', steel, lockX, lockY, -.009, .009, .081)
  barrel.rotation.x = Math.PI / 2
  const face = pin(door, 'QUARTER_TURN_BEZEL', steel, lockX, lockY, .022, .014, .008)
  face.rotation.x = Math.PI / 2
  block(door, 'KEY_SLOT', seal, lockX, lockY, .0263, .0024, .011, .001)
  const gripX = .734
  for (const y of [1.030, 1.160]) {
    block(door, 'PULL_SHOE', rubber, gripX, y, .023, .033, .029, .010)
    block(door, 'PULL_STANDOFF', base, gripX, y, .049, .018, .021, .048)
  }
  block(door, 'CABINET_PULL', rubber, gripX, 1.095, .074, .022, .151, .022)
  return door
}

function concreteFloor() {
  const size = 256
  const pixels = new Uint8Array(size * size * 4)
  let seed = 15733
  function noise() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296 - .5
  }
  // Smooth variation in finishing pressure under a much finer aggregate grain.
  const field = Array.from({ length: 17 * 17 }, noise)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const ix = x >> 4, iy = y >> 4
      const u = (x % 16) / 16, v = (y % 16) / 16
      const left = field[iy * 17 + ix] * (1 - v) + field[(iy + 1) * 17 + ix] * v
      const right = field[iy * 17 + ix + 1] * (1 - v) + field[(iy + 1) * 17 + ix + 1] * v
      const grain = (left * (1 - u) + right * u) * 8 + noise() * 5
      const index = 4 * (y * size + x)
      pixels[index] = 182 + grain
      pixels[index + 1] = 178 + grain
      pixels[index + 2] = 166 + grain
      pixels[index + 3] = 255
    }
  }
  const surface = new DataTexture(pixels, size, size)
  surface.colorSpace = SRGBColorSpace
  surface.minFilter = LinearMipmapLinearFilter
  surface.magFilter = LinearFilter
  surface.generateMipmaps = true
  surface.needsUpdate = true
  return new MeshStandardMaterial({ map: surface, roughness: .86 })
}

function buildFloor(group: Group) {
  const slab = concreteFloor()
  const wall = finish('#d3cfc1', .93)
  const kerb = finish('#848783', .78)
  const paint = finish('#d4ae63', .78)
  block(group, 'FLOOR', slab, -.25, -.036, .59, 2.70, .072, 2.42)
  block(group, 'BACK_WALL', wall, -.25, .25, -.586, 2.70, .50, .068)
  block(group, 'SKIRTING', kerb, -.25, .052, -.545, 2.70, .104, .014)
  block(group, 'AISLE_EDGE', paint, -.25, .001, aisleEdgeZ + .018, 2.70, .002, .036)
  const reached = new Line(new BufferGeometry(), new LineBasicMaterial({ color: '#837451' }))
  const blocked = new Line(new BufferGeometry(), new LineDashedMaterial({
    color: '#a69a7c', dashSize: .023, gapSize: .016,
  }))
  reached.name = 'DOOR_SWING'
  blocked.name = 'BLOCKED_SWING'
  group.add(reached, blocked)
  const samples = 48
  const distances = new Float32BufferAttribute(new Float32Array(samples + 1), 1)
  blocked.geometry.setAttribute('lineDistance', distances)
  for (const arc of [reached, blocked]) {
    arc.geometry.setAttribute('position', new Float32BufferAttribute(new Float32Array((samples + 1) * 3), 3))
    arc.frustumCulled = false
  }
  return (actual: number, goal: number) => {
    for (const arc of [reached, blocked]) {
      const from = arc === reached ? 0 : actual
      const to = arc === reached ? actual : goal
      arc.visible = to > from
      const points = arc.geometry.getAttribute('position')
      const chord = 2 * doorWidth * Math.sin((to - from) * Math.PI / (360 * samples))
      for (let i = 0; i <= samples; i++) {
        const angle = (from + (to - from) * i / samples) * Math.PI / 180
        points.setXYZ(i, doorWidth * Math.cos(angle), .003, doorWidth * Math.sin(angle))
        if (arc === blocked) distances.setX(i, i * chord)
      }
      points.needsUpdate = true
      if (arc === blocked) distances.needsUpdate = true
    }
  }
}

export function buildWorkbay(source: Object3D) {
  const group = new Group()
  group.name = 'WORKBAY'
  const drawSwing = buildFloor(group)
  const door = cabinet(group)
  const cart = source.clone(true)
  const carriage = new Group()
  carriage.add(cart)
  group.add(carriage)
  const bounds = new Box3().setFromObject(cart, true)
  const placements = new Map<Placement, ReturnType<typeof readPlacement>>()
  for (const mode of ['wall', 'service'] as const) {
    carriage.position.copy(cartPosition(bounds, mode))
    placements.set(mode, readPlacement(cart, door))
  }
  const dimensionShape = new BufferGeometry()
  const lineVertices = new Float32BufferAttribute(new Float32Array(18), 3)
  dimensionShape.setAttribute('position', lineVertices)
  const dimension = new LineSegments(dimensionShape, new LineBasicMaterial({ color: '#504d40' }))
  dimension.name = 'AISLE_DIMENSION'
  dimension.frustumCulled = false
  group.add(dimension)
  function setPlacement(mode: Placement, goal = 90) {
    const reading = atAngle(placements.get(mode)!, goal)
    carriage.position.copy(cartPosition(bounds, mode))
    door.rotation.y = -reading.stoppedAt * Math.PI / 180
    drawSwing(reading.stoppedAt, reading.goal)
    const { measureFrom: a, measureTo: b } = reading
    lineVertices.setXYZ(0, a.x, a.y, a.z)
    lineVertices.setXYZ(1, b.x, b.y, b.z)
    lineVertices.setXYZ(2, a.x - .036, a.y, a.z)
    lineVertices.setXYZ(3, a.x + .036, a.y, a.z)
    lineVertices.setXYZ(4, b.x - .036, b.y, b.z)
    lineVertices.setXYZ(5, b.x + .036, b.y, b.z)
    lineVertices.needsUpdate = true
    dimensionShape.computeBoundingSphere()
    group.updateMatrixWorld(true)
    return reading
  }
  setPlacement('wall')
  return {group, cart, door, setPlacement}
}

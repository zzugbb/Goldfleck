import {
  BoxGeometry, CylinderGeometry, Group, InstancedMesh, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  Vector3, type BufferGeometry, type Material,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import {
  aisleEdge, aisleWidth, bays, endX, missingBay, openTravel, pitch, roofGap, roofY,
  type Condition, type Issue, type Point,
} from './data.ts'

const finish = {
  frame: new MeshStandardMaterial({ name: 'Graphite powder-coated steel', color: '#303e41', metalness: .5, roughness: .47 }),
  edge: new MeshStandardMaterial({ name: 'Anodized frame and cut edges', color: '#526264', metalness: .66, roughness: .41 }),
  track: new MeshStandardMaterial({ name: 'Galvanized track and fasteners', color: '#869698', metalness: .74, roughness: .36 }),
  seal: new MeshStandardMaterial({ name: 'Dark compression gasket', color: '#141e20', roughness: .92 }),
  glass: new MeshStandardMaterial({
    name: 'Clear door panels', color: '#b7ddd4', roughness: .17, transparent: true, opacity: .18, depthWrite: false,
  }),
  roof: new MeshStandardMaterial({
    name: 'Translucent twin-wall polycarbonate', color: '#aed4cc', roughness: .24, transparent: true, opacity: .33, depthWrite: false,
  }),
  ribs: new MeshStandardMaterial({
    name: 'Polycarbonate twin-wall ribs', color: '#c2e3da', roughness: .35, transparent: true, opacity: .29, depthWrite: false,
  }),
  panel: new MeshStandardMaterial({ name: 'Folded sheet steel', color: '#59686a', metalness: .45, roughness: .57 }),
  floor: new MeshStandardMaterial({ name: 'Steel-backed raised floor tiles', color: '#747f7b', metalness: .1, roughness: .91 }),
  floorEdge: new MeshStandardMaterial({ name: 'Cutaway floor slab', color: '#3d4b4c', metalness: .16, roughness: .8 }),
  grate: new MeshStandardMaterial({ name: 'Die-cast floor grille', color: '#5d7173', metalness: .65, roughness: .44 }),
}
type Size = readonly [number, number, number]
const profiles = new Map<string, BufferGeometry>()
const boltGeometry = new CylinderGeometry(.0051, .0051, .004, 6)

function box(group: Group, name: string, point: Point, size: Size, material: Material, edge = 0) {
  const key = size.map(value => value.toFixed(6)).join(',') + '/' + edge
  let geometry = profiles.get(key)
  if (!geometry) {
    geometry = edge ? new RoundedBoxGeometry(...size, 2, edge) : new BoxGeometry(...size)
    profiles.set(key, geometry)
  }
  const mesh = new Mesh(geometry, material)
  mesh.name = name
  mesh.position.set(...point)
  mesh.castShadow = !material.transparent
  mesh.receiveShadow = true
  group.add(mesh)
  return mesh
}

function bolt(group: Group, point: Point, axis: 'x' | 'y' | 'z') {
  const mesh = new Mesh(boltGeometry, finish.track)
  mesh.name = 'Hex-head fastening bolt'
  mesh.position.set(...point)
  if (axis === 'x') mesh.rotation.z = Math.PI / 2
  if (axis === 'z') mesh.rotation.x = Math.PI / 2
  group.add(mesh)
}

const doorWidth = aisleEdge
const doorHeight = 2.37
const floorClearance = .012
const leafY = doorHeight / 2 + floorClearance
const fullSealHeight = doorHeight + floorClearance
const leafX = -.04
const leafDepth = .053
const wheelRadius = .018
const railTop = 2.407
const doorHeader = 2.47
const roofBeam = roofY - .017
const roofSealBottom = roofBeam - .061
const cabinetSealTop = roofSealBottom - roofGap
// A vertical ray over the retained NVIDIA roof skin reads 2.328–2.330 m.
const equipmentRoof = 2.329
const equipmentFrontSetback = .111
const roofBay = bays[1]
const railHalfWidth = 1.80
const hangerWheel = new CylinderGeometry(wheelRadius, wheelRadius, .016, 24)
const bottomRoller = new CylinderGeometry(.014, .014, .026, 20)

function frameInDoorPlane(parent: Group, name: string, y: number, z: number, width: number, height: number, fixed = false) {
  const panel = new Group()
  panel.name = name
  panel.position.set(0, y, z)
  parent.add(panel)
  const stile = fixed ? .048 : .038
  const bottom = fixed ? .051 : .082
  for (const side of [-1, 1]) {
    const edgeZ = side * (width - stile) / 2
    box(panel, 'Extruded vertical stile', [0, 0, edgeZ], [.053, height, stile], finish.frame, .003)
    box(panel, 'Glazing gasket at stile', [.004, .01, edgeZ - side * (.5 * stile + .002)], [.022, height - .12, .005], finish.seal)
  }
  box(panel, 'Top rail', [0, (height - .037) / 2, 0], [.053, .037, width - 2 * stile], finish.frame, .003)
  box(panel, 'Bottom rail and kick plate', [0, -(height - bottom) / 2, 0], [.053, bottom, width - 2 * stile], finish.frame, .004)
  const field = box(panel, 'Glazing with visible edge thickness', [.002, (bottom - .037) / 2, 0],
    [.009, height - bottom - .034, width - 2 * stile], finish.glass)
  field.renderOrder = 4
  return panel
}

function endDoor(parent: Group, side: -1 | 1) {
  const end = new Group()
  end.name = side === -1 ? 'Entrance_double_sliding_door' : 'Far_end_double_sliding_door'
  end.position.x = side * (endX + .058)
  if (side === 1) end.rotation.y = Math.PI
  parent.add(end)
  box(end, 'Header top flange', [-.031, 2.524, 0], [.154, .026, 2 * railHalfWidth], finish.frame, .004)
  box(end, 'Header back and mounting web', [.040, doorHeader, 0], [.023, .115, 2 * railHalfWidth], finish.frame, .004)
  box(end, 'Outer load-bearing web between head and runner', [-.094, 2.458, 0],
    [.016, .114, 2 * railHalfWidth - .076], finish.frame, .002)
  box(end, 'Removable aluminum track fascia', [-.104, doorHeader + .0045, 0],
    [.012, .095, 2 * railHalfWidth - .032], finish.edge, .002)
  box(end, 'Continuous runner under hanger wheels', [-.067, railTop - .005, 0],
    [.057, .010, 2 * railHalfWidth - .076], finish.track, .001)
  box(end, 'Continuous upper brush against the moving door leaves', [.008, 2.382, 0],
    [.045, .017, 2 * aisleEdge + .015], finish.seal, .002)
  for (const z of [-1.64, -.82, -.41, 0, .41, .82, 1.64]) bolt(end, [-.113, doorHeader - .026, z], 'x')
  const leaves = [-1, 1].map(direction => {
    const sideZ = direction * (railHalfWidth - .036)
    box(end, 'Floor-mounted door jamb', [.058, doorHeader / 2, sideZ], [.132, doorHeader, .071], finish.frame, .005)
    box(end, 'Jamb anchor plate', [.058, .008, sideZ], [.169, .016, .116], finish.edge, .003)
    for (const x of [.001, .112]) bolt(end, [x, .018, sideZ], 'y')
    frameInDoorPlane(end, 'Fixed glazed sidelight', leafY, direction * (aisleEdge + (railHalfWidth - aisleEdge) / 2),
      railHalfWidth - aisleEdge - .069, doorHeight, true).position.x = .085
    box(end, 'Center opening jamb', [.060, leafY, direction * (aisleEdge + .014)], [.091, doorHeight, .044], finish.edge, .004)
    box(end, 'Continuous side brush between jamb and sliding leaf', [.0005, fullSealHeight / 2, direction * (aisleEdge - .003)],
      [.030, fullSealHeight, .016], finish.seal, .0015)
    const guideZ = direction * (aisleEdge - .046)
    box(end, 'Anchor plate under the two bottom guide rollers', [leafX, .0025, guideZ],
      [.116, .005, .074], finish.track, .002)
    for (const xSide of [-1, 1]) {
      const roller = new Mesh(bottomRoller, finish.seal)
      roller.name = 'Bottom guide roller alongside the leaf'
      roller.position.set(leafX + xSide * (leafDepth / 2 + .0145), .019, guideZ)
      end.add(roller)
      bolt(end, [roller.position.x, .033, guideZ], 'y')
    }

    const leaf = frameInDoorPlane(end, direction < 0 ? 'Sliding_leaf_left' : 'Sliding_leaf_right',
      leafY, direction * doorWidth / 2, doorWidth, doorHeight)
    leaf.position.x = leafX
    const meeting = -direction * (doorWidth / 2 - .004)
    box(leaf, 'Meeting-stile compression seal', [0, -floorClearance / 2, meeting],
      [.034, fullSealHeight, .008], finish.seal)
    const gripZ = meeting + direction * .065
    for (const x of [-.054, .054]) {
      box(leaf, 'Anodized pull handle', [x, -.107, gripZ], [.021, .274, .023], finish.track, .008)
      for (const y of [-.21, -.004]) box(leaf, 'Pull handle mounting block', [x / 2, y, gripZ],
        [.054, .026, .025], finish.edge, .004)
    }
    box(leaf, 'Bottom brush carrier recessed into the kick plate', [0, -doorHeight / 2 + .011, 0],
      [.040, .021, doorWidth - .009], finish.edge, .002)
    box(leaf, 'Bottom sweep against the floor', [0, -doorHeight / 2 - .003, 0],
      [.019, 2 * (floorClearance - .003), doorWidth - .006], finish.seal, .002)
    for (const z of [-.29, .29]) {
      const wheelY = railTop + wheelRadius - leafY
      const wheel = new Mesh(hangerWheel, finish.seal)
      wheel.name = 'Suspension wheel seated on the runner'
      wheel.rotation.z = Math.PI / 2
      wheel.position.set(-.023, wheelY, z)
      leaf.add(wheel)
      box(leaf, 'Hanger strap between wheel and leaf', [.013, (doorHeight / 2 + wheelY) / 2, z],
        [.010, wheelY - doorHeight / 2 + .012, .038], finish.track, .002)
      box(leaf, 'Wheel axle through the hanger', [-.009, wheelY, z],
        [.046, .009, .009], finish.track, .003)
    }
    return { leaf, direction }
  })
  // The header fills the transom between the leaf and the roof glazing.
  box(end, 'Gasketed transom closure', [.068, 2.428, 0], [.075, .165, aisleWidth], finish.frame, .004)
  return leaves
}

function infillFrame(parent: Group, name: string, x: number, z: number, y: number, w: number, h: number) {
  const root = new Group()
  root.name = name
  root.position.set(x, y, z)
  parent.add(root)
  const frame = .024
  for (const side of [-1, 1]) {
    box(root, 'Folded panel return, vertical', [side * (w - frame) / 2, 0, 0], [frame, h, .039], finish.edge, .002)
    box(root, 'Folded panel return, horizontal', [0, side * (h - frame) / 2, 0], [w - frame * 2, frame, .039], finish.edge, .002)
    box(root, 'Compression seal at horizontal edge', [0, side * (h - .004) / 2, 0], [w - .013, .008, .035], finish.seal)
  }
  box(root, 'Recessed powder-coated infill skin', [0, 0, -.006], [w - frame * 2, h - frame * 2, .011], finish.panel, .003)
  for (const end of [-1, 1]) for (const height of [-1, 1]) {
    const point: Point = [end * (w / 2 - .013), height * Math.max(.015, h / 2 - .035), .022]
    bolt(root, point, 'z')
  }
  return root
}

export function buildContainment() {
  const root = new Group()
  root.name = 'Cold_aisle_containment_metres'
  const roof = new Group()
  roof.name = 'Roof_rails_and_twinwall_panels'
  root.add(roof)
  const nearRowTrim = new Group()
  nearRowTrim.name = 'B_row_infill_and_seals'
  root.add(nearRowTrim)
  for (const side of [-1, 1]) {
    const trim = side === 1 ? nearRowTrim : root
    const z = side * aisleEdge
    box(roof, 'Continuous longitudinal header rail', [0, roofBeam, z], [2 * endX + .14, .070, .075], finish.frame, .004)
    const beamUnderside = roofBeam - .035
    box(roof, 'Folded carrier connecting the lower gasket to the roof rail',
      [0, (beamUnderside + roofSealBottom) / 2, z],
      [2 * endX + .14, beamUnderside - roofSealBottom + .004, .043], finish.frame, .002)
    box(roof, 'Continuous lower roof gasket', [0, roofSealBottom, z], [2 * endX, .012, .027], finish.seal)
    box(roof, 'Inset longitudinal trim', [0, roofBeam + .025, z], [2 * endX + .14, .012, .043], finish.edge, .002)
    for (const x of [-endX, endX]) {
      box(root, 'Anchored upright under longitudinal rail', [x, roofBeam / 2, z + side * .046],
        [.067, roofBeam, .066], finish.frame, .004)
      box(root, 'Upright base plate', [x, .007, z + side * .046], [.125, .014, .113], finish.edge, .003)
      for (const offset of [-.040, .040]) bolt(root, [x + offset, .016, z + side * .046], 'y')
    }
    for (const edge of [-endX, endX]) {
      box(trim, 'Door-to-rack return flashing', [edge, cabinetSealTop / 2, z + side * .065],
        [.124, cabinetSealTop, .139], finish.frame, .003)
    }
    for (const border of [-pitch, 0, pitch]) {
      // Each infill cassette has installation clearance. A fixed backing splice covers the joint.
      box(trim, 'Gasketed backing splice at height-adapter joint',
        [border, (equipmentRoof + roofSealBottom) / 2, z - side * .025],
        [.021, roofSealBottom - equipmentRoof + .009, .037], finish.frame, .002)
      if (side < 0 && border >= 0) continue
      box(trim, 'Vertical brush carrier between racks', [border, equipmentRoof / 2, z + side * .065],
        [.024, equipmentRoof, .136], finish.frame, .002)
      box(trim, 'Flexible side seals against both rack rails', [border, equipmentRoof / 2, z + side * equipmentFrontSetback],
        [.037, equipmentRoof, .038], finish.seal, .002)
    }
    for (const x of bays) {
      const empty = side < 0 && x === missingBay
      if (!empty) {
        box(trim, 'Brush skirt closes the caster gap at floor level', [x, .061, z + side * equipmentFrontSetback],
          [pitch - .004, .124, .024], finish.seal, .0015)
        box(trim, 'Under-rack brush retainer', [x, .123, z + side * equipmentFrontSetback],
          [pitch - .009, .024, .026], finish.frame, .002)
        box(trim, 'Folded rack-top flashing, horizontal return', [x, equipmentRoof + .009, z + side * .091],
          [pitch - .004, .010, .190], finish.panel, .0015)
        box(trim, 'Roof contact gasket at return flange', [x, equipmentRoof + .0005, z + side * .148],
          [pitch - .024, .008, .037], finish.seal, .002)
        box(trim, 'Folded upstand under the height adapter', [x, (equipmentRoof + cabinetSealTop) / 2, z],
          [pitch - .004, cabinetSealTop - equipmentRoof, .025], finish.panel, .002)
      }
      box(roof, 'Seal carrier at top of rack face', [x, cabinetSealTop - .016, z], [pitch - .008, .032, .038], finish.frame, .002)
      box(roof, 'Rack-top brush seal', [x, cabinetSealTop, z], [pitch - .008, .008, .028], finish.seal)
      if (side === 1 && x === roofBay) continue
      infillFrame(trim, 'Fixed height-adaptor panel', x, z, (roofSealBottom + cabinetSealTop) / 2, pitch - .008, roofGap)
    }
  }
  const crossMembers = [-endX, -pitch, 0, pitch, endX]
  const railWidth = .046
  for (const x of crossMembers) {
    box(roof, 'Cross-member with supported glazing edges', [x, roofY, 0], [railWidth, .041, aisleWidth], finish.frame, .003)
    for (const z of [-.853, .853]) bolt(roof, [x, roofY + .022, z], 'y')
  }
  for (let index = 1; index < crossMembers.length; index++) {
    // Size each cassette from the two bearing rails. The end bays are wider than the rack pitch.
    const start = crossMembers[index - 1]
    const end = crossMembers[index]
    const seat = .004
    const width = end - start - railWidth + 2 * seat
    const tile = new Group()
    tile.name = 'Twin-wall translucent roof cassette'
    tile.position.set((start + end) / 2, roofY, 0)
    roof.add(tile)
    for (const y of [-.007, .007]) {
      const skin = box(tile, 'Polycarbonate skin', [0, y, 0], [width, .0035, aisleWidth - .069], finish.roof)
      skin.renderOrder = 3
    }
    const flutes = Math.floor((width / 2 - .015) / .026)
    for (let i = -flutes; i <= flutes; i++) box(tile, 'Internal polycarbonate flute wall', [i * .026, 0, 0],
      [.0015, .014, aisleWidth - .070], finish.ribs).renderOrder = 2
    for (const side of [-1, 1]) {
      box(tile, 'Compressed glazing tape on bearing rail', [side * (width / 2 - .002), -.012, 0],
        [.012, .007, aisleWidth - .065], finish.seal, .001)
      box(tile, 'Cassette end cap', [0, 0, side * .859], [width, .022, .025], finish.edge, .002)
    }
  }
  const doors = endDoor(root, -1)
  endDoor(root, 1)
  const bayHeight = cabinetSealTop - .023
  const bay = infillFrame(root, 'A03_removable_rack_bay_blanking_panel', missingBay, -aisleEdge, bayHeight / 2 + .008,
    pitch - .029, bayHeight)
  box(bay, 'Floor contact sweep of the removable panel', [0, -bayHeight / 2 + .003, 0],
    [pitch - .036, .022, .027], finish.seal, .002)
  for (const x of [missingBay - pitch / 2, missingBay + pitch / 2]) {
    const jambHeight = cabinetSealTop + .004
    box(root, 'Full-height jamb for empty-bay closure', [x, jambHeight / 2, -aisleEdge - .064],
      [.025, jambHeight, .160], finish.edge, .002)
    box(root, 'Lateral compression seal for blanking panel', [x + Math.sign(missingBay - x) * .011, jambHeight / 2, -aisleEdge],
      [.007, jambHeight, .041], finish.seal)
    box(root, 'Flexible edge against adjacent rack rail', [x, bayHeight / 2, -aisleEdge - equipmentFrontSetback],
      [.038, bayHeight, .040], finish.seal, .002)
  }
  const head = infillFrame(nearRowTrim, 'B02_removable_roof_height_adapter', roofBay, aisleEdge,
    (roofSealBottom + cabinetSealTop) / 2, pitch - .008, roofGap)
  const setCondition = (condition: Condition) => {
    const repaired = condition === 'repaired'
    for (const { leaf, direction } of doors) leaf.position.z = direction * (doorWidth / 2 + (repaired ? 0 : openTravel))
    bay.visible = head.visible = repaired
  }
  setCondition('repaired')
  return {
    root, setCondition,
    setCutaway(cutaway: boolean) { nearRowTrim.visible = !cutaway },
  }
}

const supplyX = [-.68, 0, .68]
export function buildFloor() {
  const root = new Group()
  root.name = 'Raised floor sample with open service edges'
  box(root, 'Shadowed raised-floor substructure', [0, -.091, 0], [4.81, .162, 5.29], finish.floorEdge, .008)
  const tiles = new InstancedMesh(new BoxGeometry(.676, .024, .654), finish.floor, 9 * 7 - supplyX.length)
  const cursor = new Mesh()
  let index = 0
  for (let y = -4; y <= 4; y++) for (let x = -3; x <= 3; x++) {
    if (y === 0 && Math.abs(x) <= 1) continue
    cursor.position.set(x * .68, -.012, y * .59)
    cursor.scale.z = .897
    cursor.updateMatrix()
    tiles.setMatrixAt(index++, cursor.matrix)
  }
  tiles.count = index
  tiles.receiveShadow = true
  root.add(tiles)
  for (const x of supplyX) {
    box(root, 'Open recess beneath supply grille', [x, -.015, 0], [.652, .015, .564], finish.seal)
    for (const z of [-.284, .284]) box(root, 'Grille face perimeter', [x, -.007, z], [.671, .014, .018], finish.grate, .002)
    for (const offset of [-.324, .324]) box(root, 'Grille face perimeter', [x + offset, -.007, 0], [.018, .014, .55], finish.grate, .002)
    for (let i = -10; i <= 10; i++) box(root, 'Grille louver', [x + i * .029, -.007, 0],
      [.013, .016, .55], finish.grate, .002).rotation.z = .24
  }
  return root
}

function strip(parent: Group, start: Point, end: Point, material: Material, width: number) {
  const from = new Vector3(...start), to = new Vector3(...end)
  const length = from.distanceTo(to)
  const midpoint = from.clone().lerp(to, .5)
  const mesh = box(parent, 'Inspection outline', midpoint.toArray(), [width, length, width], material)
  mesh.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), to.sub(from).normalize())
  mesh.castShadow = false
}

export function buildGuides() {
  const material = new MeshBasicMaterial({ color: '#ffc17d' })
  const door = new Group(), bay = new Group(), roof = new Group()
  const doorGap = new Group()
  const doorSeam = new Group()
  door.add(doorGap, doorSeam)
  const a = -endX - .124
  const z = openTravel
  const h = 2.39
  for (const edge of [-z, z]) strip(doorGap, [a,.019,edge], [a,h,edge], material, .009)
  for (const y of [.019,h]) strip(doorGap, [a,y,-z], [a,y,z], material, .009)

  strip(doorSeam, [a,.034,0], [a,h - .018,0], material, .007)

  function xy(group: Group, x: number, height: number, z: number, width: number, bottom: number, stroke: number) {
    for (const offset of [-width / 2, width / 2]) strip(group, [x + offset,bottom,z], [x + offset,height,z], material, stroke)
    for (const y of [bottom,height]) strip(group, [x - width / 2,y,z], [x + width / 2,y,z], material, stroke)
  }
  xy(bay, missingBay, cabinetSealTop - .026, -aisleEdge + .028, pitch - .031, .023, .006)
  xy(roof, roofBay, roofSealBottom, aisleEdge + .024, pitch - .011, cabinetSealTop, .004)
  const groups = { door, bay, roof } satisfies Record<Issue, Group>
  return {
    groups,
    setCondition(condition: Condition) {
      doorGap.visible = condition === 'survey'
      doorSeam.visible = !doorGap.visible
      material.color.set(doorGap.visible ? '#ffc17d' : '#99e8c8')
    },
  }
}

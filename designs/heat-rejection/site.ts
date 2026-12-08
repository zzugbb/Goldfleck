import {
  BackSide, BoxGeometry, Curve, CurvePath, CylinderGeometry, DoubleSide, ExtrudeGeometry, Group, LatheGeometry, LineCurve3, Matrix4, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, Path, QuadraticBezierCurve3, Shape, ShapeGeometry, TubeGeometry, Vector2, Vector3,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { createModel as createDryCooler } from '../dry-cooler/model'
import { createCondenser } from './condenser'
import { routes, type RouteId, type Selection, type SystemId } from './data'

const v = (x: number, y: number, z: number) => new Vector3(x, y, z)
const up = v(0, 1, 0), forward = v(0, 0, 1)
const copper = new MeshStandardMaterial({ color: '#ac775b', metalness: .71, roughness: .31 })
const exposedCopper = new MeshStandardMaterial({ color: '#ae7857', metalness: .70, roughness: .35 })
const insulation = new MeshStandardMaterial({ color: '#303c3e', roughness: .80 })
const fittings = new MeshStandardMaterial({ color: '#9eaaa7', metalness: .58, roughness: .39 })
const fastener = new MeshStandardMaterial({ color: '#687674', metalness: .74, roughness: .42 })
const seal = new MeshStandardMaterial({ color: '#474e4c', roughness: .90 })
const conduit = new MeshStandardMaterial({ color: '#829293', metalness: .66, roughness: .40 })
const controlConduit = new MeshStandardMaterial({ color: '#4b5b61', roughness: .67, metalness: .13 })
const seam = new MeshStandardMaterial({ color: '#886252', metalness: .68, roughness: .45 })
const pad = new MeshStandardMaterial({ color: '#909285', roughness: .87 })
const paving = new MeshStandardMaterial({ color: '#6d7a72', roughness: .94 })
const wallMaterial = new MeshStandardMaterial({ color: '#999d92', roughness: .93 })
const wallThickness = .18
const wallFront = -1.71
const wallBack = wallFront - wallThickness
const sleeveClearance = .012
const dryCopperRadius = .0269875

function rounded(parent: Group, name: string, center: Vector3, size: Vector3, bevel: number, material: MeshStandardMaterial) {
  const mesh = new Mesh(new RoundedBoxGeometry(size.x, size.y, size.z, 2, bevel), material)
  mesh.name = name
  mesh.position.copy(center)
  mesh.receiveShadow = true
  parent.add(mesh)
  return mesh
}

function cylinder(parent: Group, name: string, center: Vector3, direction: Vector3, radius: number, length: number, material: MeshStandardMaterial, sides = 24) {
  const piece = new Mesh(new CylinderGeometry(radius, radius, length, sides), material)
  piece.name = name
  piece.position.copy(center)
  piece.quaternion.setFromUnitVectors(up, direction)
  piece.castShadow = true
  parent.add(piece)
}

function circularOpening(x: number, y: number, radius: number) {
  return new Path().absarc(x, y, radius, 0, Math.PI * 2, true)
}

function ring(parent: Group, name: string, center: Vector3, outer: number, inner: number, depth: number, material: MeshStandardMaterial) {
  const shape = new Shape().absarc(0, 0, outer, 0, Math.PI * 2, false)
  shape.holes.push(circularOpening(0, 0, inner))
  const mesh = new Mesh(new ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 24 }), material)
  mesh.name = name
  mesh.position.copy(center)
  mesh.receiveShadow = true
  parent.add(mesh)
}

function roundedPath(points: Vector3[], bend: number) {
  const path = new CurvePath<Vector3>()
  let last = points[0]
  for (let i = 1; i < points.length - 1; i++) {
    const pivot = points[i]
    const before = points[i - 1].clone().sub(pivot)
    const after = points[i + 1].clone().sub(pivot)
    const reach = Math.min(bend, before.length() * .42, after.length() * .42)
    before.setLength(reach).add(pivot)
    after.setLength(reach).add(pivot)
    path.add(new LineCurve3(last, before))
    path.add(new QuadraticBezierCurve3(before, pivot, after))
    last = after
  }
  path.add(new LineCurve3(last, points.at(-1)!))
  return path
}

function arrowShape() {
  const outline = new Shape()
  outline.moveTo(-.012, -.058)
  outline.lineTo(.012, -.058)
  outline.lineTo(.012, .006)
  outline.lineTo(.033, .006)
  outline.lineTo(0, .062)
  outline.lineTo(-.033, .006)
  outline.lineTo(-.012, .006)
  outline.closePath()
  return new ShapeGeometry(outline)
}

// Keep all concentric layers and surface markings on the same rounded centerline.
class PipeSpan extends Curve<Vector3> {
  constructor(private readonly path: CurvePath<Vector3>, private readonly start: number, private readonly end: number) {
    super()
  }

  override getPoint(t: number, target = new Vector3()) {
    return target.copy(this.path.getPoint(this.start + (this.end - this.start) * t))
  }

  override getTangent(t: number, target = new Vector3()) {
    return this.path.getTangent(this.start + (this.end - this.start) * t, target)
  }
}

function trace(id: RouteId, points: Vector3[], radius: number, casing: MeshStandardMaterial) {
  const root = new Group()
  root.name = id
  root.userData.selection = { system: routes[id].system, route: id } satisfies Selection
  const path = roundedPath(points, .115)
  const material = casing.clone()
  const insulated = casing === insulation
  const end = points.at(-1)!
  const length = path.getLength()
  const jacket = insulated ? new PipeSpan(path, .081 / length, 1 - .014 / length) : path
  const tube = new Mesh(new TubeGeometry(jacket, 130, radius, 24, false), material)
  tube.castShadow = true
  tube.receiveShadow = true
  root.add(tube)
  if (insulated) {
    const core = new Mesh(new TubeGeometry(path, 130, dryCopperRadius, 24, false), exposedCopper)
    core.name = 'Continuous copper pipe beneath insulation'
    core.castShadow = core.receiveShadow = true
    root.add(core)
    ring(root, 'Closed-cell insulation termination at coupling', jacket.getPoint(0), radius, dryCopperRadius - .0003, .003, insulation)
    ring(root, 'Closed-cell insulation termination at wall end', jacket.getPoint(1), radius, dryCopperRadius - .0003, .003, insulation)
  }
  const sleeveOuter = radius + sleeveClearance - .0005
  const sleeveInner = radius + .004
  ring(root, 'Through-wall sleeve', v(end.x, end.y, wallBack - .009),
    sleeveOuter, sleeveInner, wallThickness + .018, fittings)
  for (const z of [wallBack - .008, wallFront]) {
    ring(root, 'Sleeve collar', v(end.x, end.y, z), radius + .022, sleeveInner, .008, fittings)
    ring(root, 'Flexible gasket between sleeve and pipe', v(end.x, end.y, z + .0005), sleeveInner + .002, radius - .0002, .006, seal)
  }
  const pipeRadius = insulated ? dryCopperRadius : radius
  const linerRadius = pipeRadius - .0015
  const copperFinish = insulated ? exposedCopper : casing
  ring(root, 'Open pipe end', end, pipeRadius, linerRadius, .004, copperFinish)
  // Carry the visible inside wall past the first elbow so the pipe reads as hollow from the sleeve.
  const boreLength = path.curves.slice(-2).reduce((total, section) => total + section.getLength(), .025)
  const bore = new PipeSpan(path, Math.max(0, 1 - boreLength / length), 1)
  const lining = copperFinish.clone()
  lining.side = BackSide
  lining.color.multiplyScalar(.69)
  const innerWall = new Mesh(new TubeGeometry(bore, Math.ceil(boreLength / .026) + 12, linerRadius, 24, false), lining)
  innerWall.name = 'Visible copper bore at the wall end'
  innerWall.receiveShadow = true
  root.add(innerWall)

  const arrowGeometry = arrowShape()
  const color = new MeshBasicMaterial({ color: routes[id].color, side: DoubleSide, toneMapped: false })
  const arrows = [.29, .58, .83].map(t => {
    const point = path.getPointAt(t)
    const tangent = path.getTangentAt(t).normalize()
    const arrow = new Mesh(arrowGeometry, color)
    arrow.raycast = () => {}
    const offset = up.clone().addScaledVector(tangent, -tangent.y)
    if (offset.lengthSq() < .1) offset.copy(forward).addScaledVector(tangent, -tangent.z)
    offset.normalize()
    arrow.position.copy(point).addScaledVector(offset, radius + .025)
    // This trace is constructed from equipment toward the wall.
    tangent.multiplyScalar(routes[id].outward ? -1 : 1)
    arrow.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(new Vector3().crossVectors(tangent, offset), tangent, offset))
    root.add(arrow)
    return arrow
  })
  const band = new MeshStandardMaterial({ color: routes[id].color, roughness: .53 })
  for (const t of [.18, .81]) {
    const halfWidth = .0265 / length
    const tape = new Mesh(new TubeGeometry(new PipeSpan(path, t - halfWidth, t + halfWidth), 12, radius + .0008, 24, false), band)
    tape.name = 'Trace identification band'
    root.add(tape)
  }
  return { root, path, arrows, band, material, end, radius }
}

function pipeStand(root: Group, x: number, y: number, z: number, radius: number) {
  const stand = new Group()
  stand.name = 'Anchored two-piece pipe clamp'
  stand.position.set(x, 0, z)
  root.add(stand)
  const padTop = .012, width = .033
  const thick = .003, linedRadius = radius + .002
  const top = y - linedRadius - thick
  rounded(stand, 'Galvanized anchor plate', v(0, padTop / 2, 0), v(.122, padTop, .092), .003, fittings)
  rounded(stand, 'Galvanized support post', v(0, (padTop + top) / 2, 0), v(.032, top - padTop, .036), .002, fittings)
  for (const a of [-.043, .043]) {
    cylinder(stand, 'Washer on concrete anchor', v(a, padTop + .0018, 0), up, .008, .004, fittings, 12)
    cylinder(stand, 'Concrete anchor hex nut', v(a, padTop + .006, 0), up, .0057, .006, fastener, 6)
  }
  ring(stand, 'Isolation liner', v(0, y, -width / 2 - .0015), linedRadius + .001, radius - .0003, width + .003, seal)
  const profile = [[linedRadius, -width / 2], [linedRadius + thick, -width / 2], [linedRadius + thick, width / 2],
    [linedRadius, width / 2], [linedRadius, -width / 2]].map(([r, h]) => new Vector2(r, h))
  for (const side of [0, 1]) {
    const shell = new Mesh(new LatheGeometry(profile, 24, Math.PI / 2 + side * Math.PI + .022, Math.PI - .044), fittings)
    shell.name = 'Split clamp shell'
    shell.rotation.x = Math.PI / 2
    shell.position.y = y
    shell.castShadow = true
    stand.add(shell)
  }
  for (const side of [-1, 1]) {
    const ear = side * (linedRadius + .010)
    for (const h of [-.004, .004]) rounded(stand, 'Clamp fastening ear', v(ear, y + h, 0), v(.019, .004, width), .0015, fittings)
    cylinder(stand, 'Clamp screw and nut', v(ear, y, 0), up, .0032, .018, fastener, 12)
    cylinder(stand, 'Clamp hex head', v(ear, y + .009, 0), up, .0054, .004, fastener, 6)
  }
}

function serviceConduit(parent: Group, kind: 'power' | 'control', entry: Vector3, outletX: number, outletY: number) {
  const power = kind === 'power'
  const root = new Group()
  root.name = power ? 'Mains feed in separate weatherproof conduit' : 'Interlock and control conduit'
  parent.add(root)
  const radius = power ? .012 : .0095
  const surface = power ? conduit : controlConduit
  const conduitY = power ? .081 : .144
  const boxZ = wallFront + .041
  const mouth = entry.clone().add(v(0, -.139, 0))
  const capture = v(outletX, outletY - .065, boxZ)
  const route = roundedPath([mouth, v(entry.x, conduitY, entry.z), v(outletX, conduitY, entry.z),
    v(outletX, conduitY, boxZ), capture], .069)
  const run = new Mesh(new TubeGeometry(route, 90, radius, 18, false), surface)
  run.name = 'Outdoor conduit from equipment to enclosure'
  run.castShadow = run.receiveShadow = true
  root.add(run)
  const flexRadius = radius + .001
  cylinder(root, 'Liquid-tight flexible whip', entry.clone().lerp(mouth, .5), up, flexRadius, .139, controlConduit)
  for (let i = 1; i <= 13; i++)
    cylinder(root, 'Flexible conduit corrugation', entry.clone().add(v(0, -.023 - i * .0073, 0)), up, flexRadius + .0008, .0023, controlConduit, 14)
  for (const end of [entry, mouth, capture]) {
    cylinder(root, 'Sealing washer at gland face', end, up, radius + .006, .003, seal)
    cylinder(root, 'Weatherproof gland body', end.clone().add(v(0, -.008, 0)), up, radius + .003, .016, fittings)
    cylinder(root, 'Hex compression nut', end.clone().add(v(0, -.014, 0)), up, radius + .0045, .006, fastener, 6)
  }
  for (const t of [.36, .66]) {
    const center = route.getPointAt(t)
    if (center.y > conduitY + .001) continue
    const tangent = route.getTangentAt(t)
    const horizontal = new Vector3().crossVectors(tangent, up).normalize()
    rounded(root, 'Conduit clip foot', center.clone().setY(.007), v(.077, .014, .074), .003, fittings)
    rounded(root, 'Conduit clip stand-off', center.clone().setY((center.y - radius) / 2), v(.028, center.y - radius, .027), .002, fittings)
    cylinder(root, 'Conduit saddle band', center, tangent, radius + .0017, .013, fittings)
    for (const side of [-1, 1]) cylinder(root, 'Saddle anchor screw', center.clone().addScaledVector(horizontal, side * .025).setY(.015), up, .004, .006, fastener, 6)
  }
  rounded(root, 'Surface-mounted weatherproof junction enclosure', v(outletX, outletY, wallFront + .035), v(.121, .130, .075), .008, fittings)
  rounded(root, 'Weatherproof cover gasket', v(outletX, outletY, wallFront + .076), v(.114, .120, .004), .003, seal)
  rounded(root, 'Screw-fastened enclosure cover', v(outletX, outletY, wallFront + .082), v(.118, .124, .009), .006, fittings)
  for (const dx of [-.042, .042]) for (const dy of [-.043, .043])
    cylinder(root, 'Junction cover screw', v(outletX + dx, outletY + dy, wallFront + .087), forward, .0033, .003, fastener, 10)
  const back = v(outletX, outletY, wallBack - .020)
  ring(root, 'Electrical wall sleeve', back, radius + .003, radius - .001, wallThickness + .025, surface)
  ring(root, 'Conduit firestop at sleeve mouth', back.clone().setZ(wallBack - .003), radius + .006, radius + .002, .005, seal)
  return { center: back, radius: radius + .006 }
}

export function createSite() {
  const root = new Group()
  root.name = 'Outdoor heat rejection service area'
  rounded(root, 'Concrete service island', v(0, -.105, .11), v(7.35, .21, 4.10), .018, pad)
  const ground = new Mesh(new BoxGeometry(11.6, .08, 7.6), paving)
  ground.position.set(0, -.25, .18)
  ground.receiveShadow = true
  root.add(ground)
  for (const x of [-2.48, 0, 2.48]) rounded(root, 'Concrete joint', v(x, .001, .11), v(.012, .003, 4.062), .001, paving)
  for (const x of [-2.38, 0, 2.38]) rounded(root, 'Wall movement joint', v(x, .633, wallFront + .003), v(.012, 1.26, .006), .001, paving)

  const condenser = createCondenser()
  condenser.root.position.set(-1.81, 0, .62)
  const dry = createDryCooler({ installed: true })
  dry.root.position.set(1.83, 0, .62)
  const equipment = { condenser: condenser.root, 'dry-cooler': dry.root }
  for (const unit of [condenser, dry]) for (const anchor of unit.anchors) {
    cylinder(unit.root, 'Equipment anchor washer', anchor.clone().add(v(0, .0018, 0)), up, .0112, .0038, fittings)
    cylinder(unit.root, 'Equipment anchor nut', anchor.clone().add(v(0, .0073, 0)), up, .0084, .008, fastener, 6)
    cylinder(unit.root, 'Exposed anchor stud', anchor.clone().add(v(0, .009, 0)), up, .0055, .010, fittings, 12)
  }
  for (const id of Object.keys(equipment) as SystemId[]) {
    const unit = equipment[id]
    unit.userData.selection = { system: id } satisfies Selection
    unit.traverse(node => {
      if (!(node instanceof Mesh)) return
      node.castShadow = !/guard|fins|coil fin/i.test(node.name)
      node.receiveShadow = true
    })
    root.add(unit)
  }

  const gas = condenser.ports['hot-gas-in'].position.clone().add(condenser.root.position)
  const liquid = condenser.ports['liquid-out'].position.clone().add(condenser.root.position)

  function installedWaterPort(id: 'inlet' | 'outlet') {
    // This view shows the installed joint. The standalone dry-cooler keeps its factory seal.
    const part = dry.components[id].part
    part.getObjectByName('Factory spun-shut copper connection')?.removeFromParent()
    const joint = part.position.clone().add(dry.root.position)
    joint.z += .031
    cylinder(part, 'Trimmed copper stub', v(0, 0, .089), forward, dryCopperRadius, .116, exposedCopper)
    cylinder(part, 'Site piping joint', v(0, 0, .031), forward, .030, .018, exposedCopper)
    return joint
  }

  const ret = installedWaterPort('inlet')
  const sup = installedWaterPort('outlet')
  const wallEnd = (x: number, y: number) => v(x, y, wallBack - .033)
  const lines = {
    'hot-gas': trace('hot-gas', [gas, v(gas.x, .205, gas.z), v(-.345, .205, gas.z), v(-.345, .205, -1.30), v(-.345, .85, -1.30), wallEnd(-.345, .85)], condenser.ports['hot-gas-in'].diameter / 2, copper),
    liquid: trace('liquid', [liquid, v(liquid.x, .101, liquid.z), v(-.145, .101, liquid.z), v(-.145, .101, -1.44), v(-.145, 1.033, -1.44), wallEnd(-.145, 1.033)], condenser.ports['liquid-out'].diameter / 2, copper),
    return: trace('return', [ret, v(ret.x, ret.y, -.52), v(1.119, ret.y, -.52), wallEnd(1.119, ret.y)], .037, insulation),
    supply: trace('supply', [sup, v(sup.x, sup.y, -.31), v(1.385, sup.y, -.31), wallEnd(1.385, sup.y)], .037, insulation),
  }
  for (const line of Object.values(lines)) root.add(line.root)
  const service = new Group()
  service.name = 'Outdoor power and control services'
  root.add(service)
  const serviceGroups = { condenser: new Group(), 'dry-cooler': new Group() }
  for (const [id, group] of Object.entries(serviceGroups)) {
    group.name = id + ' field wiring'
    group.userData.selection = { system: id }
    service.add(group)
  }
  const serviceEntries = {
    condenser: {
      power: condenser.root.localToWorld(condenser.electrical.power.clone()),
      control: condenser.root.localToWorld(condenser.electrical.control.clone()),
    },
    'dry-cooler': {
      power: dry.root.localToWorld(dry.electrical.power.clone()),
      control: dry.root.localToWorld(dry.electrical.control.clone()),
    },
  }
  const penetrations = [
    serviceConduit(serviceGroups.condenser, 'power', serviceEntries.condenser.power, -2.67, .44),
    serviceConduit(serviceGroups.condenser, 'control', serviceEntries.condenser.control, -.91, .38),
    serviceConduit(serviceGroups['dry-cooler'], 'power', serviceEntries['dry-cooler'].power, 2.76, .44),
    serviceConduit(serviceGroups['dry-cooler'], 'control', serviceEntries['dry-cooler'].control, .36, .38),
  ]
  const wallOutline = new Shape()
  wallOutline.moveTo(-3.565, -.009).lineTo(3.565, -.009).lineTo(3.565, 1.283).lineTo(-3.565, 1.283).closePath()
  for (const { end, radius } of Object.values(lines)) {
    wallOutline.holes.push(circularOpening(end.x, end.y, radius + sleeveClearance))
  }
  for (const { center, radius } of penetrations) wallOutline.holes.push(circularOpening(center.x, center.y, radius))
  const wall = new Mesh(new ExtrudeGeometry(wallOutline, { depth: wallThickness, bevelEnabled: false, curveSegments: 24 }), wallMaterial)
  wall.name = 'Wall cutaway at service penetrations'
  wall.position.z = wallBack
  wall.castShadow = wall.receiveShadow = true
  root.add(wall)
  for (const [id, port, diameter] of [['hot-gas', gas, condenser.ports['hot-gas-in'].diameter],
    ['liquid', liquid, condenser.ports['liquid-out'].diameter]] as const) {
    const radius = diameter / 2
    cylinder(lines[id].root, 'Field copper coupling', port, up, radius + .0028, .038, copper)
    for (const offset of [-.018, .018]) cylinder(lines[id].root, 'Brazed coupling edge', port.clone().add(v(0, offset, 0)), up, radius + .0029, .004, seam)
  }
  for (const [x, y, z, radius] of [
    [-.345, .205, .08, lines['hot-gas'].radius], [-.145, .101, .08, lines.liquid.radius],
    [-.345, .205, -.88, lines['hot-gas'].radius], [-.145, .101, -.88, lines.liquid.radius],
    [1.119, ret.y, -1.01, lines.return.radius], [1.385, sup.y, -1.01, lines.supply.radius],
  ]) pipeStand(root, x, y, z, radius)
  function wallMarkers(a: RouteId, b: RouteId) {
    const center = lines[a].end.clone().lerp(lines[b].end, .5)
    return {
      wallFront: center.clone().setZ(wallFront + .012),
      wallBack: center.setZ(wallBack - .012),
    }
  }

  return {
    root, wall, equipment, lines, serviceEntries, serviceGroups,
    markers: {
      condenser: { body: v(-2.509, 1.009, .62), ...wallMarkers('hot-gas', 'liquid') },
      'dry-cooler': { body: v(2.338, 1.096, .62), ...wallMarkers('return', 'supply') },
    },
  }
}

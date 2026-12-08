import {
  BoxGeometry, CurvePath, CylinderGeometry, DoubleSide, ExtrudeGeometry, Group, LineCurve3, Matrix4, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, Path, QuadraticBezierCurve3, Shape, ShapeGeometry, TubeGeometry, Vector3,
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
const seam = new MeshStandardMaterial({ color: '#886252', metalness: .68, roughness: .45 })
const pad = new MeshStandardMaterial({ color: '#909285', roughness: .87 })
const paving = new MeshStandardMaterial({ color: '#6d7a72', roughness: .94 })
const wallMaterial = new MeshStandardMaterial({ color: '#999d92', roughness: .93 })
const wallThickness = .18
const wallFront = -1.71
const wallBack = wallFront - wallThickness
const sleeveClearance = .012

function rounded(parent: Group, name: string, center: Vector3, size: Vector3, bevel: number, material: MeshStandardMaterial) {
  const mesh = new Mesh(new RoundedBoxGeometry(size.x, size.y, size.z, 2, bevel), material)
  mesh.name = name
  mesh.position.copy(center)
  mesh.receiveShadow = true
  parent.add(mesh)
  return mesh
}

function cylinder(parent: Group, name: string, center: Vector3, direction: Vector3, radius: number, length: number, material: MeshStandardMaterial) {
  const piece = new Mesh(new CylinderGeometry(radius, radius, length, 24), material)
  piece.name = name
  piece.position.copy(center)
  piece.quaternion.setFromUnitVectors(up, direction)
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

function trace(id: RouteId, points: Vector3[], radius: number, casing: MeshStandardMaterial) {
  const root = new Group()
  root.name = id
  root.userData.selection = { system: routes[id].system, route: id } satisfies Selection
  const path = roundedPath(points, .115)
  const material = casing.clone()
  const tube = new Mesh(new TubeGeometry(path, 130, radius, 18, false), material)
  tube.castShadow = true
  tube.receiveShadow = true
  root.add(tube)
  const end = points.at(-1)!
  const sleeveOuter = radius + sleeveClearance - .0005
  const sleeveInner = radius + .004
  ring(root, 'Through-wall sleeve', v(end.x, end.y, wallBack - .009),
    sleeveOuter, sleeveInner, wallThickness + .018, fittings)
  for (const z of [wallBack - .008, wallFront]) {
    ring(root, 'Sleeve collar', v(end.x, end.y, z), radius + .022, sleeveInner, .008, fittings)
  }
  const pipeRadius = casing === insulation ? .0269875 : radius
  ring(root, 'Open pipe end', end, pipeRadius, pipeRadius - .0015, .004, casing === insulation ? exposedCopper : casing)
  if (casing === insulation) ring(root, 'Exposed insulation end', end, radius, pipeRadius, .004, insulation)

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
  for (const t of [.18, .81]) cylinder(root, 'Trace identification band', path.getPointAt(t), path.getTangentAt(t).normalize(), radius + .003, .053, band)
  return { root, path, arrows, band, material, end, radius }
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
  const dry = createDryCooler()
  dry.root.position.set(1.83, 0, .62)
  const equipment = { condenser: condenser.root, 'dry-cooler': dry.root }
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
    cylinder(part, 'Trimmed copper stub', v(0, 0, .089), forward, .0269875, .116, exposedCopper)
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
  const wallOutline = new Shape()
  wallOutline.moveTo(-3.565, -.009).lineTo(3.565, -.009).lineTo(3.565, 1.283).lineTo(-3.565, 1.283).closePath()
  for (const { end, radius } of Object.values(lines)) {
    wallOutline.holes.push(circularOpening(end.x, end.y, radius + sleeveClearance))
  }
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
  for (const [id, joint] of [['return', ret], ['supply', sup]] as const) {
    cylinder(lines[id].root, 'Insulation end finish', joint.clone().add(v(0, 0, -.010)), forward, .039, .019, insulation)
  }

  for (const [x, y, z, radius] of [
    [-.345, .205, .08, .015], [-.145, .101, .08, .012], [-.345, .205, -.88, .015], [-.145, .101, -.88, .012],
    [1.119, ret.y, -1.01, .039], [1.385, sup.y, -1.01, .039],
  ]) {
    rounded(root, 'Pipe support base', v(x, .034, z), v(.124, .068, .095), .005, fittings)
    rounded(root, 'Pipe support stand', v(x, (y - radius) / 2, z), v(.035, y - radius, .038), .003, fittings)
    cylinder(root, 'Pipe support collar', v(x, y, z), forward, radius + .0025, .031, fittings)
  }
  function wallMarkers(a: RouteId, b: RouteId) {
    const center = lines[a].end.clone().lerp(lines[b].end, .5)
    return {
      wallFront: center.clone().setZ(wallFront + .012),
      wallBack: center.setZ(wallBack - .012),
    }
  }

  return {
    root, wall, equipment, lines,
    markers: {
      condenser: { body: v(-2.509, 1.009, .62), ...wallMarkers('hot-gas', 'liquid') },
      'dry-cooler': { body: v(2.338, 1.096, .62), ...wallMarkers('return', 'supply') },
    },
  }
}

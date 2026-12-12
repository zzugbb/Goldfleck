import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { Box3, Matrix4, Mesh, Raycaster, Triangle, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { aisleEdgeZ } from './layout.ts'
import { buildWorkbay } from './workbay.ts'

globalThis.self = globalThis
globalThis.createImageBitmap = async () => ({ width: 1, height: 1 })
const file = await readFile(new URL('./service-cart.glb', import.meta.url))
const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  .parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength), '')
const bay = buildWorkbay(scene)

function near(actual, expected, tolerance = 1e-6) {
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} ≈ ${expected}`)
}

function triangles(mesh, transform, matches) {
  const geometry = mesh.geometry
  const position = geometry.getAttribute('position')
  const index = geometry.index
  const tri = new Triangle()
  for (let i = 0; i < (index?.count ?? position.count); i += 3) {
    tri.a.fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(transform)
    tri.b.fromBufferAttribute(position, index ? index.getX(i + 1) : i + 1).applyMatrix4(transform)
    tri.c.fromBufferAttribute(position, index ? index.getX(i + 2) : i + 2).applyMatrix4(transform)
    if (matches(tri)) return true
  }
  return false
}

// Independent static interference check, in the frame of each actual sheet-metal solid.
function hitsLeaf(degrees) {
  bay.door.rotation.y = -degrees * Math.PI / 180
  bay.group.updateMatrixWorld(true)
  const panels = bay.door.children.filter(part =>
    ['DOOR_FACE', 'FOLDED_RAIL', 'FOLDED_STILE'].includes(part.name))
  for (const panel of panels) {
    panel.geometry.computeBoundingBox()
    const panelBounds = panel.geometry.boundingBox
    const toLocal = panel.matrixWorld.clone().invert()
    let hit = false
    bay.cart.traverse(mesh => {
      if (hit || !(mesh instanceof Mesh)) return
      const transform = new Matrix4().multiplyMatrices(toLocal, mesh.matrixWorld)
      mesh.geometry.computeBoundingBox()
      if (!mesh.geometry.boundingBox.clone().applyMatrix4(transform).intersectsBox(panelBounds)) return
      hit = triangles(mesh, transform, tri => panelBounds.intersectsTriangle(tri))
    })
    if (hit) return true
  }
  return false
}

function onSurface(object, point) {
  let found = false
  const closest = new Vector3()
  object.traverse(mesh => {
    if (found || !(mesh instanceof Mesh)) return
    mesh.geometry.computeBoundingBox()
    if (mesh.geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld).distanceToPoint(point) > 1e-6) return
    found = triangles(mesh, mesh.matrixWorld, tri => tri.closestPointToPoint(point, closest).distanceTo(point) < 1e-6)
  })
  return found
}

test('推车停放：两种摆位从整车最外缘量至对侧标线内缘，切换保留原单件坐标', () => {
  const original = new Box3().setFromObject(scene, true)
  const stripe = new Box3().setFromObject(bay.group.getObjectByName('AISLE_EDGE'), true)
  near(stripe.min.z, aisleEdgeZ)
  const widths = []
  for (const mode of ['wall', 'service', 'wall']) {
    const reading = bay.setPlacement(mode)
    const actual = new Box3().setFromObject(bay.cart, true)
    near(reading.measureFrom.z, actual.max.z)
    near(reading.measureTo.z, stripe.min.z)
    near(reading.measureTo.x, reading.measureFrom.x)
    near(reading.measureTo.y, reading.measureFrom.y)
    near(reading.clearance, reading.measureFrom.distanceTo(reading.measureTo))
    widths.push(reading.clearance)
    const line = bay.group.getObjectByName('AISLE_DIMENSION').geometry.getAttribute('position')
    near(line.getZ(0), actual.max.z)
    near(line.getZ(1), stripe.min.z)
    const floor = new Box3().setFromObject(bay.group.getObjectByName('FLOOR'), true)
    assert.ok(line.getY(0) > floor.max.y && line.getY(0) < floor.max.y + .004)
    assert.ok(line.getY(1) >= stripe.max.y && line.getY(1) < stripe.max.y + .002)
  }
  near(widths[0], widths[2])
  assert.ok(widths[0] > widths[1] + .5)
  assert.deepEqual(new Box3().setFromObject(scene, true), original)
})

test('靠墙停放：柜门从关闭转至直角的实物抽检均与车分离', () => {
  for (const goal of [0, 30, 60, 90]) {
    const reading = bay.setPlacement('wall', goal)
    near(reading.limit, 90)
    near(reading.stoppedAt, goal)
    near(bay.door.rotation.y, -goal * Math.PI / 180)
    assert.equal(reading.contact, null)
    assert.equal(reading.contactPart, null)
    assert.equal(hitsLeaf(goal), false)
  }
})

test('柜前检修：首触点同时落在推把和柜门实体上，越过读数后网格相交', () => {
  const raised = bay.setPlacement('service', 90)
  assert.ok(raised.limit > 5 && raised.limit < 85)
  near(raised.stoppedAt, raised.limit)
  near(bay.door.rotation.y, -raised.limit * Math.PI / 180)
  assert.equal(raised.contactPart, '推把')
  const sweep = bay.group.getObjectByName('DOOR_SWING').geometry.getAttribute('position')
  near(Math.atan2(sweep.getZ(sweep.count - 1), sweep.getX(sweep.count - 1)) * 180 / Math.PI, raised.limit, .00001)
  assert.equal(bay.group.getObjectByName('BLOCKED_SWING').visible, true)
  assert.ok(onSurface(bay.cart.getObjectByName('PUSH_HANDLE'), raised.contact))
  assert.ok(onSurface(bay.door, raised.contact))
  assert.equal(hitsLeaf(raised.limit - .05), false)
  assert.equal(hitsLeaf(raised.limit + .05), true)
  const closed = bay.setPlacement('service', raised.limit / 2)
  assert.equal(closed.contact, null)
  assert.equal(closed.contactPart, null)
  near(closed.stoppedAt, raised.limit / 2)
  near(closed.clearance, raised.clearance)
  assert.equal(bay.group.getObjectByName('BLOCKED_SWING').visible, false)
})

test('工具柜铰链的销孔贯通，折边避开固定卷耳，闭合后四边落在密封条上', () => {
  bay.setPlacement('wall', 0)
  const fixedKnuckles = bay.group.children.filter(part => part.name === 'HINGE_FIXED_KNUCKLE')
  const movingKnuckles = bay.door.children.filter(part => part.name === 'HINGE_MOVING_KNUCKLE')
  const pins = bay.group.children.filter(part => part.name === 'HINGE_SPINDLE')
  const stiles = bay.door.children.filter(part => part.name === 'FOLDED_STILE' || part.name === 'HINGE_STILE_RELIEF')
  const fixedLeaves = bay.group.children.filter(part => part.name === 'HINGE_FIXED_LEAF')
  const bounds = part => new Box3().setFromObject(part, true)
  for (const part of [...fixedKnuckles, ...movingKnuckles]) {
    const origin = part.getWorldPosition(new Vector3())
    // Sample half a facet away from the lathe's seam to measure minimum bore clearance.
    const direction = new Vector3(Math.sin(Math.PI / 32), 0, Math.cos(Math.PI / 32))
    const hole = new Raycaster(origin, direction).intersectObject(part)[0]
    assert.ok(hole && hole.distance > bounds(pins[0]).max.z + .0002)
    const above = origin.clone().setY(bounds(part).max.y + .001)
    assert.deepEqual(new Raycaster(above, new Vector3(0,-1,0)).intersectObject(part), [])
  }
  for (const moving of movingKnuckles) {
    const others = fixedKnuckles.map(bounds)
    const box = bounds(moving)
    const below = Math.max(...others.map(b => b.max.y).filter(y => y < box.min.y))
    const above = Math.min(...others.map(b => b.min.y).filter(y => y > box.max.y))
    near(box.min.y - below, .0015)
    near(above - box.max.y, .0015)
  }

  // Use actual barrel triangles in each sheet-metal box's own coordinates.
  function intersectsSheet(barrel, sheet) {
    if (!bounds(barrel).intersectsBox(bounds(sheet))) return false
    sheet.geometry.computeBoundingBox()
    const matrix = new Matrix4().multiplyMatrices(sheet.matrixWorld.clone().invert(), barrel.matrixWorld)
    return triangles(barrel, matrix, tri => sheet.geometry.boundingBox.intersectsTriangle(tri))
  }
  for (let angle = 0; angle <= 90; angle += 5) {
    bay.setPlacement('wall', angle)
    for (const barrel of fixedKnuckles) for (const sheet of stiles) assert.equal(intersectsSheet(barrel, sheet), false)
    for (const barrel of movingKnuckles) for (const leaf of fixedLeaves) assert.equal(intersectsSheet(barrel, leaf), false)
  }
  bay.setPlacement('wall', 0)
  const seals = bay.group.children.filter(part => ['JAMB_GASKET', 'FRAME_GASKET'].includes(part.name))
  const folds = bay.door.children.filter(part => ['FOLDED_STILE', 'FOLDED_RAIL'].includes(part.name))
  for (const seal of seals) {
    const edge = bounds(seal).getCenter(new Vector3()).setZ(bounds(seal).max.z - .001)
    const hit = new Raycaster(edge, new Vector3(0,0,1)).intersectObjects(folds, false)[0]
    assert.ok(hit)
    near(hit.distance, .001)
  }
})

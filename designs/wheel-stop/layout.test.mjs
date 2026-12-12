import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { Box3, Raycaster, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { bay, parkingAt, setbackRange, vehicle } from './layout.ts'
import { parkingScene } from './parking.ts'

function close(actual, expected, tolerance = 1e-9) {
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} ≈ ${expected} ± ${tolerance}`)
}

test('车挡：车位向道路一侧移动挡轮器，保险杠投影同步退回，步道净宽止于全宽', () => {
  // Rebuild the bumper projection from the axle, using the curb face as zero.
  const { axleZ, contactZ } = parkingAt(setbackRange.initial)
  for (let millimetres = 300; millimetres <= 900; millimetres++) {
    const setback = millimetres / 1000
    const p = parkingAt(setback)
    close(p.axleZ - axleZ, setback - setbackRange.initial)
    close(p.contactZ - contactZ, setback - setbackRange.initial)
    close(p.bumperZ, p.axleZ - .86)
    close(p.clearWidth, Math.min(0, p.bumperZ) - (-1.80))
    close(p.intrusion + p.clearWidth, bay.walkWidth)
    assert.ok(p.intrusion >= 0)
  }
  const initial = parkingAt(setbackRange.initial)
  assert.ok(initial.intrusion > 0 && initial.clearWidth < bay.walkWidth)
  const last = parkingAt(setbackRange.max)
  assert.ok(last.bumperZ > 0)
  close(last.clearWidth, bay.walkWidth)
})

// Intersect each triangle with the full width of a tire. Only the YZ distance
// matters for the cylindrical tread; over this low obstacle the axle always
// lies above the resulting polygon, so its nearest point lies on an edge.
function clipAtX(polygon, x, sign) {
  const result = []
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i], b = polygon[(i + 1) % polygon.length]
    const aInside = (a.x - x) * sign >= 0
    const bInside = (b.x - x) * sign >= 0
    if (aInside) result.push(a)
    if (aInside !== bInside) result.push(a.clone().lerp(b, (x - a.x) / (b.x - a.x)))
  }
  return result
}

function tireStrip(scene, centerX) {
  const polygons = []
  scene.traverse(object => {
    if (!object.isMesh) return
    const { index, attributes: { position } } = object.geometry
    const point = i => new Vector3().fromBufferAttribute(position, index ? index.getX(i) : i)
      .applyMatrix4(object.matrixWorld)
    for (let i = 0; i < (index?.count ?? position.count); i += 3) {
      const left = clipAtX([point(i), point(i + 1), point(i + 2)], centerX - vehicle.tireWidth / 2, 1)
      const strip = clipAtX(left, centerX + vehicle.tireWidth / 2, -1)
      if (strip.length) polygons.push(strip)
    }
  })
  return polygons
}

function nearestInStrip(polygons, axleZ) {
  let best = { distance: Infinity, y: 0, z: 0 }
  for (const polygon of polygons) {
    for (let i = 0; i < polygon.length; i++) {
      const a = polygon[i], b = polygon[(i + 1) % polygon.length]
      const dy = b.y - a.y, dz = b.z - a.z
      const lengthSq = dy * dy + dz * dz
      const t = lengthSq ? Math.max(0, Math.min(1,
        ((vehicle.wheelRadius - a.y) * dy + (axleZ - a.z) * dz) / lengthSq)) : 0
      const y = a.y + t * dy, z = a.z + t * dz
      const distance = Math.hypot(vehicle.wheelRadius - y, axleZ - z)
      if (distance < best.distance) best = { distance, y, z }
    }
  }
  return best
}

test('车挡：两侧轮胎全胎宽首次接触发布 GLB 的顶肩，前后移动 1 mm 可分别测到相交与分离', async () => {
  const bytes = await readFile(new URL('./wheel-stop.glb', import.meta.url))
  globalThis.self = globalThis
  globalThis.createImageBitmap = async () => ({ width: 1, height: 1 })
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const { scene } = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '')
  scene.updateMatrixWorld(true)
  const p = parkingAt(setbackRange.initial)
  const localAxle = p.axleZ - p.setback
  for (const x of [-vehicle.wheelX, vehicle.wheelX]) {
    const strip = tireStrip(scene, x)
    assert.ok(strip.length)
    const nearest = nearestInStrip(strip, localAxle)
    close(nearest.distance, vehicle.wheelRadius, .00008)
    close(nearest.y, p.contactY, .0002)
    close(nearest.z, p.contactZ - p.setback, .0002)
    // The side annotation can land on either outside tread rib after orbiting.
    const outerLand = new Vector3(x + Math.sign(x) * vehicle.contactLandOffset, p.contactY, p.contactZ - p.setback)
    const towardAxle = new Vector3(0, vehicle.wheelRadius - outerLand.y, localAxle - outerLand.z).normalize()
    const witness = new Raycaster(outerLand.clone().addScaledVector(towardAxle, .01), towardAxle.negate(), 0, .02)
    close(witness.intersectObject(scene, true)[0].distance, .01, .00008)
    assert.ok(nearestInStrip(strip, localAxle - .001).distance < vehicle.wheelRadius - .0004)
    assert.ok(nearestInStrip(strip, localAxle + .001).distance > vehicle.wheelRadius + .0004)
  }
})

test('车挡：侧视量线止于路缘或车头，保险杠垂线落在实际地面，两轮外侧胎面落在接点', (t) => {
  // Only the procedural ground texture needs a canvas in this mesh-only test.
  globalThis.document = { createElement: () => ({ getContext: () => ({
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    putImageData() {},
  }) }) }
  t.after(() => { delete globalThis.document })
  const { group, axle, update } = parkingScene()
  const floor = group.children.filter(child => child.isMesh)
  const treads = axle.getObjectsByProperty('name', 'tire-tread')
  assert.equal(treads.length, 2)
  const down = new Vector3(0, -1, 0)
  for (const setback of [.30, .48, .59, .60, .90]) {
    const p = parkingAt(setback)
    update(setback, false)
    group.updateMatrixWorld(true)
    const span = group.getObjectByName('walk-clear-width').geometry.attributes.position
    const datum = group.getObjectByName('bumper-projection').geometry.attributes.position
    const top = new Vector3().fromBufferAttribute(datum, 1)
    const foot = new Vector3().fromBufferAttribute(datum, 2)
    close(top.x, foot.x)
    close(top.z, foot.z)
    close(top.y, vehicle.bumperHeight)
    close(top.z, new Box3().setFromObject(axle, true).min.z, 1e-7)
    const hit = new Raycaster(top, down).intersectObjects(floor, false)[0]
    close(foot.y, hit.point.y, 1e-7)
    close(span.getZ(2), -bay.walkWidth, 1e-7)
    close(span.getZ(3), Math.min(0, top.z), 1e-7)
    close(span.getZ(3) - span.getZ(2), p.clearWidth, 1e-7)
    for (const sign of [-1, 1]) {
      const landX = sign * (vehicle.wheelX + vehicle.contactLandOffset)
      const contactPoint = new Vector3(landX, p.contactY, p.contactZ)
      const radial = new Vector3(0, vehicle.wheelRadius - p.contactY, p.axleZ - p.contactZ).normalize()
      // Approach from outside the tire; allow for the polygonal tread circle.
      const ray = new Raycaster(contactPoint.clone().addScaledVector(radial, -.01), radial, 0, .02)
      close(ray.intersectObjects(treads, false)[0].distance, .01, .00005)
    }
  }
})

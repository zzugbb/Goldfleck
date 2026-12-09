import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { Box3, Raycaster, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

// Three's loader needs the embedded image dimensions in this geometry-only test.
globalThis.self = globalThis
globalThis.createImageBitmap = async blob => {
  const header = new DataView(await blob.slice(0, 24).arrayBuffer())
  assert.equal(header.getUint32(0), 0x89504e47)
  return { width: header.getUint32(16), height: header.getUint32(20), close() {} }
}

const file = await readFile(new URL('./centum-force.glb', import.meta.url))
const model = await new GLTFLoader().parseAsync(
  file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength), '',
)
const root = model.scene.getObjectByName('CENTUM_FORCE_C2500D5A_PB')
root.updateWorldMatrix(true, true)
const point = node => node.getWorldPosition(new Vector3())
const mm = metres => Math.round(metres * 1000) || 0

test('箱体尺寸与含排烟筒总高均与交付说明一致，箱底中心为原点', () => {
  assert.equal(root.userData.unit, 'm')
  assert.deepEqual(root.userData.body_dimensions_mm, [12192, 2438, 2896])
  const bounds = new Box3().setFromObject(root, true)
  assert.deepEqual(bounds.min.toArray().map(mm), [-6096, 0, -1219])
  assert.deepEqual(bounds.max.toArray().map(mm), [6096, 3400, 1219])
  assert.equal(mm(new Box3().setFromObject(root.getObjectByName('ISO_CONTAINER_FRAME'), true).max.y), 2896)
  assert.ok(model.parser.json.images.every(image => image.bufferView !== undefined))
  assert.ok(model.parser.json.buffers.every(buffer => buffer.uri === undefined))
})

test('检修面、进风和顶置构件保留独立节点及约定朝向', () => {
  const control = root.getObjectByName('CONTROL_AND_SERVICE_SIDE')
  assert.ok(point(control).z > 1)
  assert.ok(control.getObjectByName('ENGINE_DOUBLE_DOOR'))
  assert.ok(control.getObjectByName('RECESSED_CONTROL_WINDOWS'))
  const end = root.getObjectByName('END_ELECTRICAL_DOUBLE_DOOR')
  assert.ok(point(end).x > 5.9)
  const fanGroup = root.getObjectByName('ROOF_VERTICAL_COOLING_FANS')
  assert.equal(fanGroup.children.length, 6)
  assert.ok(fanGroup.children.every(item => point(item).x < -3 && point(item).y > 2.8))
  const stacks = root.getObjectByName('TWIN_VERTICAL_EXHAUST')
  const a = point(stacks.getObjectByName('EXHAUST_STACK_1'))
  const b = point(stacks.getObjectByName('EXHAUST_STACK_2'))
  assert.equal(mm(a.x), mm(b.x))
  assert.equal(mm(Math.abs(a.z - b.z)), 1040)
})

test('百叶前表面有真实叶片及进风空隙，深处能看到背后的进风腔', () => {
  const vent = root.getObjectByName('RADIATOR_INTAKE_1')
  let blade = false
  let cavity = false
  for (let i = 0; i < 60; i++) {
    const ray = new Raycaster(new Vector3(-5.50, 1.45 + i * .004, 3), new Vector3(0, 0, -1))
    const hit = ray.intersectObject(vent, true)[0]
    assert.ok(hit)
    blade ||= hit.point.z > 1.03
    cavity ||= hit.point.z < .94
  }
  assert.ok(blade && cavity)
})

test('端门两侧各四组铰链，发电机侧门各三组，锁杆与门扇分组齐全', () => {
  const end = root.getObjectByName('END_SERVICE_LEAVES')
  const side = root.getObjectByName('CONTROL_AND_SERVICE_SIDE').getObjectByName('ENGINE_DOUBLE_DOOR')
  for (const [door, axis, centre, count] of [[end, 'z', 0, 4], [side, 'x', 1.345, 3]]) {
    const hinges = door.children.filter(item => item.name.startsWith('Door_hinge'))
    assert.equal(hinges.filter(item => point(item)[axis] < centre).length, count)
    assert.equal(hinges.filter(item => point(item)[axis] > centre).length, count)
    assert.equal(door.children.filter(item => item.name.startsWith('Door_locking_assembly')).length, 2)
  }
})

test('顶部格栅的条间有开口，开口后方还有下沉的金属底板', () => {
  const grate = root.getObjectByName('EXHAUST_SERVICE_GRATING')
  const heights = []
  for (let i = 0; i < 50; i++) {
    const ray = new Raycaster(new Vector3(-2.675, 3.2, .768 + i * .005), new Vector3(0, -1, 0))
    heights.push(ray.intersectObject(grate, true)[0]?.point.y)
  }
  assert.ok(heights.some(y => y > 2.855), '可命中承重条')
  assert.ok(heights.some(y => y < 2.815), '格栅缝可看到下沉的底板')
})

test('油路预留口凹入盖板，开口与内封板有实际深度差', () => {
  const front = root.getObjectByName('CONTROL_AND_SERVICE_SIDE')
  const rayAt = x => new Raycaster(new Vector3(x, .781, 2), new Vector3(0, 0, -1))
  const plate = rayAt(-5.08).intersectObject(front, true)[0].point.z
  const port = rayAt(-4.97).intersectObject(front, true)[0].point.z
  assert.ok(plate - port > .020)
})

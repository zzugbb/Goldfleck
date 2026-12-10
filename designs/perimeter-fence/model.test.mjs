import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { Box3, Raycaster, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { gate, inspectSwing, samplingMargin, straightClearance, sweepOutline } from './clearance.ts'

globalThis.self = globalThis
globalThis.createImageBitmap = async blob => {
  const png = new DataView(await blob.slice(0,24).arrayBuffer())
  assert.equal(png.getUint32(0),0x89504e47)
  return {width:png.getUint32(16),height:png.getUint32(20),close(){}}
}

async function load(file) {
  const bytes = await readFile(new URL(file,import.meta.url))
  const result = await new GLTFLoader().parseAsync(bytes.buffer.slice(
    bytes.byteOffset,bytes.byteOffset+bytes.byteLength,
  ),'')
  assert.ok(result.parser.json.images.every(image=>image.bufferView!==undefined))
  assert.ok(result.parser.json.buffers.every(buffer=>buffer.uri===undefined))
  const [root] = result.scene.children
  assert.equal(root.userData.unit,'m')
  root.updateWorldMatrix(true,true)
  return root
}

const [straight,corner,model] = await Promise.all([
  load('./nylofor-straight.glb'),load('./nylofor-corner.glb'),load('./robusta-gate.glb'),
])
const mm = n => Math.round(n*1000) || 0
const position = object => object.getWorldPosition(new Vector3())
const bounds = object => new Box3().setFromObject(object,true)

test('直段和转角都有米制地面、单独柱节点及正确的拼装柱距', () => {
  assert.equal(mm(bounds(straight).min.y),0)
  assert.equal(mm(bounds(corner).min.y),0)
  assert.equal(mm(position(straight.getObjectByName('POST_END')).x),2520)
  assert.deepEqual(position(corner.getObjectByName('POST_ARM_X')).toArray().map(mm),[-2520,0,0])
  assert.deepEqual(position(corner.getObjectByName('POST_ARM_Z')).toArray().map(mm),[0,0,2520])
  assert.equal(corner.children.filter(item=>item.name.startsWith('POST')).length,3)
  const lattice = straight.getObjectByName('Round_welded_wires_and_three_V_folds')
  const span = bounds(lattice).getSize(new Vector3()).toArray().map(mm)
  assert.deepEqual(span.slice(0,2),[2500,1730])
  assert.ok(span[2]>40 && span[2]<55)
  const front = new Vector3(.03,.20,1)
  const direction = new Vector3(0,0,-1)
  assert.equal(new Raycaster(front,direction).intersectObject(lattice,true).length,0)
  front.x = .0125
  assert.ok(new Raycaster(front,direction).intersectObject(lattice,true).length>0)
})

test('检修门满足原厂柱距、外廓和门扇尺寸，铰轴与固定柱可独立运动', () => {
  assert.equal(mm(bounds(model).getSize(new Vector3()).x),1145)
  const rightPost = model.getObjectByName('LATCH_POST')
  const leftPost = model.getObjectByName('HINGE_POST')
  assert.equal(mm(position(rightPost).x-position(leftPost).x),1065)
  assert.equal(mm(position(rightPost).x-position(leftPost).x-gate.postSize),985)
  const hinge = model.getObjectByName('GATE_HINGE_PIVOT')
  const frame = model.getObjectByName('WELDED_GATE_FRAME')
  const tubes = bounds(frame.getObjectByName('WELDED_GATE_FRAME_GEOMETRY'))
  assert.deepEqual(tubes.getSize(new Vector3()).toArray().map(mm).slice(0,2),[905,1722])
  assert.equal(mm(bounds(hinge).min.y),50)
  const before = bounds(hinge), pivot = position(hinge)
  assert.ok(before.min.x-pivot.x >= gate.swingMinX)
  assert.ok(before.max.x-pivot.x <= gate.swingRadiusX)
  assert.ok(before.min.z-pivot.z >= gate.swingInnerZ)
  assert.ok(before.max.z-pivot.z <= gate.swingOuterZ)
  const lock = model.getObjectByName('GATE_LOCK_AND_HANDLE')
  const latchBefore = position(lock)
  hinge.rotation.y = -Math.PI/2
  model.updateWorldMatrix(true,true)
  assert.ok(position(lock).z > latchBefore.z+.7)
  assert.equal(mm(position(rightPost).x),1065)
  hinge.rotation.y = 0
  model.updateWorldMatrix(true,true)
})

test('检测全程扫掠，过了首次干涉角后继续加大目标角不会把干涉清除', () => {
  const shut = inspectSwing('near',0)
  assert.equal(shut.contact,null)
  assert.equal(shut.clearance,0)
  const partial = inspectSwing('near',45)
  const near = inspectSwing('near',90)
  assert.ok(near.contact>29 && near.contact<42)
  assert.equal(partial.aisle,null)
  assert.ok(near.aisle>near.contact)
  assert.equal(near.stoppedAt,partial.stoppedAt)
  assert.ok(near.clearance>0 && near.clearance<.19)
  const clear = inspectSwing('clear',90)
  assert.equal(clear.contact,null)
  assert.equal(clear.aisle,null)
  assert.equal(clear.stoppedAt,90)
  assert.equal(mm(clear.clearance),798)
  assert.equal(mm(straightClearance(180)),912)
  assert.ok(samplingMargin>.002 && samplingMargin<.0022)
})

test('扫掠边界和检测使用同一门轴，朝向与开门方向一致', () => {
  const closed = sweepOutline(0)
  const opened = sweepOutline(90)
  const flipped = sweepOutline(180)
  for (const outline of [closed,opened,flipped]) {
    assert.ok(outline.flat().every(Number.isFinite))
    assert.ok(Math.hypot(outline[0][0]-outline.at(-1)[0],outline[0][1]-outline.at(-1)[1])<1e-6)
  }
  assert.ok(Math.max(...closed.map(([,z])=>z))<.085)
  assert.ok(Math.max(...opened.map(([,z])=>z))>.99)
  assert.ok(Math.min(...flipped.map(([x])=>x))<-.88)
})

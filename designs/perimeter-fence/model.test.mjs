import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { Box3, Raycaster, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { gate, inspectSwing, straightClearance, sweepOutline } from './clearance.ts'
import { readGateFootprint } from './gate-footprint.ts'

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
const footprint = readGateFootprint(model)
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

test('从导出网格可命中原厂剖面规定的 14 道横丝与三道 100 mm 折弯', () => {
  const lattice = straight.getObjectByName('Round_welded_wires_and_three_V_folds')
  const direction = new Vector3(0,0,1)
  // Between two adjacent vertical wires, only a horizontal wire can be hit.
  const crosses = height => new Raycaster(new Vector3(.0375,.045+height,-.10),direction)
    .intersectObject(lattice,true)[0]
  const rows = [.0025,.050,.100,.300,.500,.700,.900,.950,1,1.2,1.4,1.6,1.65,1.7]
  for (const row of rows) assert.ok(crosses(row), `Missing horizontal wire at ${row} m`)
  for (const oldRow of [.055,.255,.355,.955,1.555,1.655]) assert.ok(!crosses(oldRow))
  for (const [low,crown,high] of [[.0025,.050,.100],[.90,.95,1],[1.6,1.65,1.7]]) {
    assert.ok(crosses(low).point.z-crosses(crown).point.z>.028)
    assert.ok(crosses(high).point.z-crosses(crown).point.z>.028)
  }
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
  const before = bounds(hinge), [x,z] = footprint.pivot
  assert.equal(mm(position(hinge).x),mm(x))
  assert.equal(mm(position(hinge).z),mm(z))
  assert.equal(mm(before.max.x-x),mm(Math.max(...footprint.hull.map(([px])=>px))))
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
  const shut = inspectSwing(footprint,'near',0)
  assert.equal(shut.contact,null)
  assert.equal(shut.clearance,0)
  const partial = inspectSwing(footprint,'near',45)
  const near = inspectSwing(footprint,'near',90)
  assert.ok(near.contact>29 && near.contact<42)
  assert.equal(partial.aisle,null)
  assert.ok(near.aisle>near.contact)
  assert.equal(near.stoppedAt,partial.stoppedAt)
  assert.ok(near.clearance>0 && near.clearance<.19)
  const clear = inspectSwing(footprint,'clear',90)
  assert.equal(clear.contact,null)
  assert.equal(clear.aisle,null)
  assert.equal(clear.stoppedAt,90)
  assert.ok(near.aisle>55 && near.aisle<59)
  assert.equal(mm(clear.clearance),804)
})

test('开到各角度的直行净宽与 GLB 当前姿态的全高投影一致', () => {
  const hinge = model.getObjectByName('GATE_HINGE_PIVOT')
  const fixedHinge = Math.max(...['LOWER','UPPER'].map(place=>bounds(model.getObjectByName(`FIXED_HINGE_${place}`)).max.x))
  const latch = bounds(model.getObjectByName('ADJUSTABLE_SLAM_PLATE')).min.x
  for (const degrees of [30,45,90,135,180]) {
    hinge.rotation.y = -degrees*Math.PI/180
    model.updateWorldMatrix(true,true)
    const actual = latch-Math.max(fixedHinge,bounds(hinge).max.x)
    assert.ok(Math.abs(straightClearance(footprint,degrees)-actual)<.0001)
  }
  hinge.rotation.y = 0
  model.updateWorldMatrix(true,true)
})

test('扫掠边界和检测使用同一门轴，朝向与开门方向一致', () => {
  const closed = sweepOutline(footprint,0)
  const opened = sweepOutline(footprint,90)
  const flipped = sweepOutline(footprint,180)
  for (const outline of [closed,opened,flipped]) {
    assert.ok(outline.flat().every(Number.isFinite))
    assert.ok(Math.hypot(outline[0][0]-outline.at(-1)[0],outline[0][1]-outline.at(-1)[1])<1e-6)
  }
  assert.ok(Math.max(...closed.map(([,z])=>z))<.085)
  assert.ok(Math.max(...opened.map(([,z])=>z))>.99)
  assert.ok(Math.min(...flipped.map(([x])=>x))<-.87)
})

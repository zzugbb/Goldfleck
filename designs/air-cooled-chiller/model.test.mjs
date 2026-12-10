import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { Box3, Raycaster, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

// Decode the dimensions of the embedded textures for headless Three.js loading.
globalThis.self = globalThis
globalThis.createImageBitmap = async blob => {
  const png = new DataView(await blob.slice(0, 24).arrayBuffer())
  assert.equal(png.getUint32(0), 0x89504e47)
  return { width: png.getUint32(16), height: png.getUint32(20), close() {} }
}

const file = await readFile(new URL('./trane-rtaf-245.glb', import.meta.url))
const { scene, parser } = await new GLTFLoader().parseAsync(file.buffer.slice(
  file.byteOffset, file.byteOffset + file.byteLength,
), '')
const root = scene.getObjectByName('TRANE_RTAF_245_SE_SN')
root.updateWorldMatrix(true, true)
const bounds = object => new Box3().setFromObject(object, true)
const part = name => root.getObjectByName(name)
const point = object => object.getWorldPosition(new Vector3())
const mm = metres => Math.round(metres * 1000) || 0

test('GLB 独立可读，机架底面原点和整机外廓符合园区摆位所用尺寸', () => {
  assert.equal(root.userData.unit, 'm')
  const box = bounds(root)
  assert.deepEqual(box.min.toArray().map(mm), [-3385, 0, -1100])
  assert.deepEqual(box.max.toArray().map(mm), [3385, 2584, 1100])
  assert.ok(parser.json.images.length)
  assert.ok(parser.json.images.every(image => image.bufferView !== undefined))
  assert.ok(parser.json.buffers.every(buffer => buffer.uri === undefined))
})

test('面对水室左出右进，两只 DN150 沟槽水口在同一端并具有独立凹腔', () => {
  const outlet = part('CHILLED_WATER_OUTLET')
  const inlet = part('CHILLED_WATER_INLET')
  assert.equal(outlet.userData.port_role, 'leaving chilled water')
  assert.equal(inlet.userData.port_role, 'entering chilled water')
  // +X facing the unit: +Z appears on the observer’s left.
  assert.ok(point(outlet).z > 0 && point(inlet).z < 0)
  assert.equal(mm(point(outlet).x), mm(point(inlet).x))
  assert.equal(mm(point(outlet).y), mm(point(inlet).y))
  for (const port of [outlet, inlet]) {
    assert.equal(port.userData.nominal_mm, 150)
    assert.equal(port.userData.connection, 'grooved')
    const origin = point(port).add(new Vector3(.6, 0, 0))
    const depth = dz => new Raycaster(origin.clone().add(new Vector3(0, 0, dz)), new Vector3(-1, 0, 0))
      .intersectObject(port, true)[0]?.point.x
    assert.equal(mm(depth(.077)), 3385)
    assert.ok(depth(.077) - depth(0) > .17)
  }
})

test('两排各 6 台风机共享网格，保留可拾取的部件节点', () => {
  const fans = part('CONDENSER_FANS').children
  assert.equal(fans.length, 12)
  for (const row of [-525, 525]) {
    const members = fans.filter(fan => mm(point(fan).z) === row)
    assert.equal(members.length, 6)
    assert.equal(new Set(members.map(fan => mm(point(fan).x))).size, 6)
    for (const fan of members) {
      assert.equal(fan.userData.diameter_mm, 800)
      assert.equal(mm(bounds(fan).max.y), 2584)
      assert.equal(fan.children[0].children[0].geometry, fans[0].children[0].children[0].geometry)
    }
  }
  assert.equal(part('MICROCHANNEL_CONDENSERS').children.filter(child => /^CONDENSER_BANK_\d+$/.test(child.name)).length, 6)
  assert.ok(bounds(part('SCREW_COMPRESSOR_01')).max.z > .7)
  assert.ok(bounds(part('SCREW_COMPRESSOR_02')).min.z < -.7)
  assert.ok(bounds(part('ELECTRICAL_CONTROL_CABINET')).min.x < -3.3)
})

test('冷凝器两面翅片朝向来风面，翅片贴图有独立展开的坐标', () => {
  const bank = part('CONDENSER_BANK_03')
  const packs = []
  bank.traverse(object => {
    if (object.isMesh && object.material.name === 'Recessed microchannel fin pack') packs.push(object)
  })
  assert.equal(packs.length, 1)
  const [pack] = packs
  assert.ok(pack.material.map)
  const uvs = pack.geometry.getAttribute('uv').array
  assert.ok(uvs.some(value => Math.abs(value) > 20))
  for (const sign of [-1, 1]) {
    const origin = point(bank).add(new Vector3(sign*.56, 1.82, .4))
    const ray = new Raycaster(origin, new Vector3(-sign, 0, 0))
    const [entry] = ray.intersectObject(pack)
    assert.ok(entry)
    assert.ok(entry.distance > .22 && entry.distance < .26)
    assert.ok(sign*entry.face.normal.transformDirection(pack.matrixWorld).x > .8)
  }
})

test('两个冷媒回路分别包含油分离器，水室放气和排水分别位于上下', () => {
  const portsHeight = point(part('CHILLED_WATER_INLET')).y
  assert.ok(point(part('WATERBOX_AIR_VENT')).y > portsHeight)
  assert.ok(bounds(part('WATERBOX_DRAIN')).max.y < portsHeight)
  for (const index of ['01', '02']) {
    const circuit = part(`REFRIGERANT_CIRCUIT_${index}`)
    const separator = circuit.getObjectByName(`OIL_SEPARATOR_${index}`)
    const compressor = part(`SCREW_COMPRESSOR_${index}`)
    assert.ok(separator && compressor)
    assert.equal(Math.sign(point(separator).z), Math.sign(point(compressor).z))
    const extent = bounds(separator)
    assert.ok(extent.max.y - extent.min.y > .75)
    assert.ok(extent.min.x > point(compressor).x)
  }
})

import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { Raycaster, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { cable, cablePath, chamberHalfWidth, duct, ductPaths, generator, rearSleeveAnchor, stations, terminalPoint, vaultOuterX, wall } from './data.ts'
import { buildModel } from './model.ts'

const distance = (a, b) => new Vector3(...a).distanceTo(new Vector3(...b))

test('vault, riser plates and exterior wall have open bores at the registered axes', () => {
  const model = buildModel()
  model.updateMatrixWorld(true)
  const well = model.getObjectByName('Pull_Box')
  for (const direction of [-1, 1]) {
    const trace = new Raycaster(new Vector3(direction * (vaultOuterX + .03), duct.y, 0), new Vector3(-direction, 0, 0), 0, .18)
    const walls = well.children.filter(node => node.name.includes('round duct penetration'))
    assert.equal(trace.intersectObjects(walls).length, 0)
    trace.ray.origin.y += .15
    assert.ok(trace.intersectObjects(walls).length)
  }
  for (const [station, name] of [[generator, 'Generator_Outlet'], [wall, 'Building_Inlet']]) {
    const plate = model.getObjectByName(name).getObjectByName('Bottom plate with round cable aperture')
    const trace = new Raycaster(new Vector3(station.x, station.floor + .1, 0), new Vector3(0, -1, 0), 0, .15)
    assert.equal(trace.intersectObject(plate).length, 0)
    trace.ray.origin.x += .13
    assert.ok(trace.intersectObject(plate).length)
  }
  const inlet = model.getObjectByName('Building_Inlet')
  const sleeve = inlet.getObjectByName('Building-side sweep sleeve')
  const axis = sleeve.getWorldPosition(new Vector3())
  const walls = [inlet.getObjectByName('Powder-coated back panel'), sleeve,
    ...inlet.getObjectByName('Building_Context').children.filter(node => !node.name.includes('foundation'))]
  const trace = new Raycaster(axis.clone().add(new Vector3(0, 0, .65)), new Vector3(0, 0, -1), 0, .78)
  assert.equal(trace.intersectObjects(walls).length, 0, 'no solid plate blocks the wall sleeve bore')
  trace.ray.origin.x += .083
  assert.ok(trace.intersectObjects(walls).length)
  const reverse = new Raycaster(axis.clone().add(new Vector3(0, 0, -.18)), new Vector3(0, 0, 1), 0, .68)
  assert.equal(reverse.intersectObjects(walls).length, 0, 'the structure and rear flange leave a continuous opening')
  reverse.ray.origin.x += .091
  assert.ok(reverse.intersectObjects(walls).some(hit => hit.object.name.startsWith('Rear sleeve compression flange')))
  const cover = well.getObjectByName('Pull_Box_Cover').getObjectByName('Cast iron traffic lid with real lifting pockets')
  const pick = new Raycaster(new Vector3(.368, .08, .013), new Vector3(0, -1, 0), 0, .13)
  assert.equal(pick.intersectObject(cover).length, 0)
  pick.ray.origin.x -= .090
  assert.ok(pick.intersectObject(cover).length)
})

test('louvres admit light into their recesses and the well lid rests on its bearing strips', () => {
  const model = buildModel()
  model.updateMatrixWorld(true)
  const shell = model.getObjectByName('Generator_Context')
  const vents = []
  shell.traverse(node => { if (node.name === 'Louvre and recessed plenum') vents.push(node) })
  assert.equal(vents.length, 4)
  for (const vent of vents) {
    const inward = new Vector3(0, 0, -1).transformDirection(vent.matrixWorld)
    const ventilated = Array.from({ length: 33 }, (_, i) => -.085 + i * .0053).some(y => {
      const origin = vent.localToWorld(new Vector3(.019, y, .078))
      const hits = new Raycaster(origin, inward, 0, .28).intersectObject(shell, true)
      return hits[0]?.object.name === 'Recessed acoustic baffle'
    })
    assert.ok(ventilated, 'each vent has a clear line through its frame, blades and wire screen')
  }
  const well = model.getObjectByName('Pull_Box')
  const frame = well.getObjectByName('Pull_Box_Frame')
  const seat = frame.getObjectByName('Elastomer cover seat strip')
  const lid = well.getObjectByName('Cast iron traffic lid with real lifting pockets')
  const contact = new Raycaster(new Vector3(seat.position.x, -.028, seat.position.z), new Vector3(0, -1, 0), 0, .03)
  const [bearing] = contact.intersectObject(seat)
  assert.ok(bearing)
  assert.ok(Math.abs(bearing.point.y - lid.position.y) < 1e-6)
})

test('four cable paths share the conduit axis through the vault and reach separate terminals', () => {
  const { inlet, outlet } = ductPaths()
  assert.deepEqual(inlet.at(-1), [-chamberHalfWidth, duct.y, 0])
  assert.deepEqual(outlet[0], [chamberHalfWidth, duct.y, 0])
  const paths = cable.lanes.map(cablePath)
  for (const [index, lane] of cable.lanes.entries()) {
    assert.ok(Math.abs(lane) + cable.radius < duct.inner)
    assert.deepEqual(paths[index][0], terminalPoint(generator, lane))
    assert.deepEqual(paths[index].at(-1), terminalPoint(wall, lane))
    assert.ok(paths[index].some(point => distance(point, [-chamberHalfWidth, duct.y, lane]) < 1e-9))
    assert.ok(paths[index].some(point => distance(point, [chamberHalfWidth, duct.y, lane]) < 1e-9))
    const midpoint = paths[index].find(point => point[0] === 0 && point[2] === lane)
    assert.ok(midpoint && duct.y - midpoint[1] >= .019 && duct.y - midpoint[1] <= .028)
    if (index > 0) {
      assert.ok(paths[index].every((point, i) => distance(point, paths[index - 1][i]) > cable.radius * 2))
    }
  }
})

test('packaged GLB preserves location anchors, removable parts, and connected cable ends', async () => {
  const bytes = await readFile(new URL('./cable-entry.glb', import.meta.url))
  globalThis.self = globalThis
  globalThis.createImageBitmap = async blob => {
    const image = Buffer.from(await blob.arrayBuffer())
    if (blob.type === 'image/png') {
      assert.equal(image.subarray(0, 8).toString('hex'), '89504e470d0a1a0a')
      assert.equal(image.readUInt32BE(16), 256)
      assert.equal(image.readUInt32BE(20), 256)
      return { width: 256, height: 256 }
    }
    assert.equal(blob.type, 'image/jpeg')
    assert.equal(image.readUInt16BE(0), 0xffd8)
    const last = image.findLastIndex(byte => byte !== 0)
    assert.equal(image.readUInt16BE(last - 1), 0xffd9)
    return { width: 1, height: 1 }
  }
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
  const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(buffer, '')
  scene.updateMatrixWorld(true)
  const model = scene.getObjectByName('Cable_Entry')
  assert.equal(model.userData.units, 'metres')
  assert.equal(model.userData.gradeY, 0)
  for (const name of ['Terrain_Foreground', 'Terrain_Service_Strip', 'Pull_Box_Front_Wall', 'Pull_Box_Front_Frame',
    'Pull_Box_Cover', 'Generator_Cabinet_Cover', 'Building_Cabinet_Cover', 'Duct_inlet_Front', 'Duct_outlet_Front',
    'Building_Interior_Face', 'Rear_sleeve_compression_flange', 'Rear_service_door_assembly']) {
    assert.ok(model.getObjectByName(name)?.visible, name)
  }
  const rear = model.getObjectByName('Building_Inlet_Rear_Anchor')
  assert.ok(distance(rear.getWorldPosition(new Vector3()).toArray(), rearSleeveAnchor) < 1e-6)
  const groundTextures = model.getObjectByName('Retained_rough_earth_bank').material
  for (const kind of ['map', 'normalMap', 'roughnessMap', 'aoMap']) assert.ok(groundTextures[kind]?.isTexture, kind)
  assert.ok(model.getObjectByName('Precast_concrete_invert').material.normalMap?.isTexture)
  for (const [part, profile] of [['Gasketed_removable_panel', 'powder'], ['Rolled_galvanized_pipe_band', 'zinc'],
    ['Cast_iron_traffic_lid_with_real_lifting_pockets', 'iron']]) {
    const finish = model.getObjectByName(part).material
    for (const [kind, map] of [['map', 'color'], ['normalMap', 'normal'], ['roughnessMap', 'roughness']]) {
      assert.equal(finish[kind]?.name, `${profile}-${map}`)
    }
  }
  for (const station of stations) {
    const group = model.getObjectByName(station.node)
    for (const [key, position] of [['Surface', station.surface], ['Section', station.section]]) {
      const anchor = group.getObjectByName(`${station.node}_${key}_Anchor`)
      assert.ok(distance(anchor.getWorldPosition(new Vector3()).toArray(), position) < 1e-6)
    }
  }
  for (const [index, lane] of cable.lanes.entries()) {
    const path = model.getObjectByName(`FE01_Cable_${index + 1}`)
    const positions = path.geometry.attributes.position
    for (const [edge, node, offset] of [['from', generator, 0], ['to', wall, positions.count - 13]]) {
      const [parent, terminalName] = path.userData[edge].split('/')
      const terminal = model.getObjectByName(parent).children.find(part => part.userData.cable === index + 1)
      assert.ok(terminalName === `Terminal_${index + 1}` && terminal)
      const exportedEnd = new Vector3().fromBufferAttribute(positions, offset)
      exportedEnd.add(new Vector3(0, 0, -cable.radius))
      assert.ok(distance(exportedEnd.toArray(), terminalPoint(node, lane)) < 1e-6)
      assert.ok(exportedEnd.distanceTo(terminal.getWorldPosition(new Vector3())) < .016)
    }
  }
})

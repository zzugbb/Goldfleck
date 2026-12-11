import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { Box3, DoubleSide, Raycaster, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'

const signs = JSON.parse(await readFile(new URL('./signs.json', import.meta.url), 'utf8'))
globalThis.self = globalThis
globalThis.createImageBitmap = async blob => {
  const img = Buffer.from(await blob.arrayBuffer())
  if (blob.type === 'image/png') return { width: img.readUInt32BE(16), height: img.readUInt32BE(20) }
  assert.equal(blob.type, 'image/jpeg')
  assert.equal(img.readUInt16BE(0), 0xffd8)
  return { width: 1, height: 1 }
}

async function load(file) {
  const buffer = await readFile(new URL(file + '.glb', import.meta.url))
  const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(
    buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength), '',
  )
  scene.updateMatrixWorld(true)
  return scene
}

function close(actual, expected) {
  assert.ok(Math.abs(actual - expected) < .001, `${actual} ≈ ${expected}`)
}

function faces(model) {
  const result = []
  model.traverse(node => { if (node.name.startsWith('Replaceable_face')) result.push(node) })
  return result
}

function nodesFor(root, role) {
  const nodes = []
  root.traverse(node => {
    if (node.userData.name?.startsWith(role)) nodes.push(node)
  })
  assert.ok(nodes.length, role)
  return nodes
}

function boundsFor(root, role) {
  return nodesFor(root, role).map(node => new Box3().setFromObject(node))
}

test('导向：四件独立模型的牌面、安装原点和实际尺寸一致', async () => {
  for (const [id, spec] of Object.entries(signs)) {
    const scene = await load(spec.file)
    const asset = scene.getObjectByName(spec.node)
    const bounds = new Box3().setFromObject(asset)
    const size = bounds.getSize(new Vector3())
    close(size.x, spec.width)
    close(size.y, spec.postHeight ?? spec.height)
    assert.deepEqual(asset.position.toArray(), [0, 0, 0])
    if (id === 'junction') close(bounds.min.y, 0)
    else close(bounds.min.z, 0)
    const artwork = faces(asset)
    assert.equal(artwork.length, spec.faces?.length ?? 1)
    for (const face of artwork) assert.match(face.material.name, /^Replaceable graphic/)
  }
})

test('导向：墙牌四个孔贯穿背板，四角孔位与原点一致', async () => {
  for (const id of ['building', 'walk', 'service']) {
    const spec = signs[id]
    const scene = await load(spec.file)
    let back
    scene.traverse(item => {
      if (item.userData.name?.startsWith('Drilled aluminium wall backplate')) back = item
    })
    assert.ok(back)
    back.traverse(item => { if (item.isMesh) item.material.side = DoubleSide })
    const ray = new Raycaster(new Vector3(.015, .014, -.015), new Vector3(0, 0, 1), 0, .04)
    assert.ok(ray.intersectObject(back).length, id)
    for (const x of [-spec.width * .335, spec.width * .335]) {
      for (const y of [-spec.height * .305, spec.height * .305]) {
        ray.ray.origin.set(x, y, -.015)
        assert.equal(ray.intersectObject(back).length, 0)
      }
    }
  }
})

test('导向：立柱底板的四个锚孔贯穿，底板中心闭合承托立柱', async () => {
  const scene = await load(signs.junction.file)
  const plate = scene.getObjectByName('Four-hole_flanged_mounting_plate')
  assert.ok(plate)
  const anchorRods = nodesFor(scene, 'Continuous anchor shank')
  assert.equal(anchorRods.length, 4)
  const ray = new Raycaster(new Vector3(0, -.06, 0), new Vector3(0, 1, 0), 0, .11)
  assert.ok(ray.intersectObject(plate).length)
  for (const x of [-.095, .095]) {
    for (const z of [-.095, .095]) {
      ray.ray.origin.set(x, -.06, z)
      assert.equal(ray.intersectObject(plate).length, 0)
      close(ray.intersectObjects(anchorRods)[0].point.y, .0005)
    }
  }
})

test('导向：背挂件把墙面、牌盒与立柱接成连续装配', async () => {
  for (const id of ['building', 'walk', 'service']) {
    const scene = await load(signs[id].file)
    const [back] = boundsFor(scene, 'Drilled aluminium wall backplate')
    const [tray] = boundsFor(scene, 'Folded aluminium tray')
    const rails = boundsFor(scene, 'Wall cleat rail')
    const flanges = boundsFor(scene, 'Cleat return flange')
    const cleats = boundsFor(scene, 'Cassette mating cleat')
    assert.equal(rails.length, 2)
    assert.equal(flanges.length, 2)
    assert.equal(cleats.length, 2)
    for (const rail of rails) {
      assert.ok(rail.intersectsBox(back), id)
      const flange = flanges.find(flange => flange.intersectsBox(rail))
      assert.ok(flange, id)
      assert.ok(cleats.some(cleat => cleat.intersectsBox(flange) && cleat.intersectsBox(tray)), id)
    }
  }

  const post = await load(signs.junction.file)
  const [extrusion] = boundsFor(post, 'Square hollow extrusion')
  const crossRails = boundsFor(post, 'Back cross rail')
  const trays = boundsFor(post, 'Folded aluminium tray')
  const shoes = boundsFor(post, 'Cassette hanger shoe')
  assert.equal(crossRails.length, 2)
  assert.equal(shoes.length, 4)
  for (const rail of crossRails) assert.equal(shoes.filter(shoe => shoe.intersectsBox(rail)).length, 2)
  for (const tray of trays) assert.equal(shoes.filter(shoe => shoe.intersectsBox(tray)).length, 2)
  for (const [id, attachment] of [['Front', 'Back cross rail'], ['Side', 'Saddle side flange'], ['Rear', 'Removable rear strap']]) {
    const supports = boundsFor(post, attachment)
    for (const isolator of boundsFor(post, id + ' EPDM isolator')) {
      assert.ok(extrusion.intersectsBox(isolator), id)
      assert.ok(supports.some(support => support.intersectsBox(isolator)), id)
    }
  }
})

test('导向：底座承托立柱，门槛与各自入口路面衔接', async () => {
  const scene = await load('wayfinding')
  const [kerb] = boundsFor(scene, 'Raised kerb build-out')
  const [cap] = boundsFor(scene, 'Granite mounting cap')
  const mounted = scene.getObjectByName('Direction-post-mounted').getWorldPosition(new Vector3())
  assert.ok(kerb.intersectsBox(cap))
  close(cap.max.y, mounted.y)

  const [staff] = boundsFor(scene, 'Staff entry stone threshold')
  const [service] = boundsFor(scene, 'Threshold steel angle')
  const [apron] = boundsFor(scene, 'Maintenance door apron')
  close(staff.max.y - .12, .0145)
  close(service.max.y - apron.max.y, .0165)
  const staffOpening = staff.clone()
  staffOpening.min.x = 1.56
  staffOpening.max.x = 3.46
  const serviceOpening = service.clone()
  serviceOpening.min.z += .075
  serviceOpening.max.z -= .075
  assert.ok(boundsFor(scene, 'Front perimeter upstand').every(box => !box.intersectsBox(staffOpening)))
  assert.ok(boundsFor(scene, 'West perimeter upstand').every(box => !box.intersectsBox(serviceOpening)))
  const glass = scene.getObjectByName('Staff_door_glass').material
  assert.equal(glass.transparent, true)
  close(glass.opacity, .66)
  const plaque = new Box3().setFromObject(scene.getObjectByName(signs.walk.node + '-mounted'))
  assert.ok(boundsFor(scene, 'Entry aluminium upright').every(box => !box.intersectsBox(plaque)))
})

test('导向：设备前坪缓坡连续接路，两侧收坡，人行拉手和玻璃接实', async () => {
  const scene = await load('wayfinding')
  const ground = ['Bitumen service road', 'Equipment apron ramp', 'Maintenance door apron',
    'Equipment apron south flare', 'Equipment apron north flare'].flatMap(role => nodesFor(scene, role))
  const down = new Raycaster(new Vector3(), new Vector3(0, -1, 0), 0, .35)
  for (const [x, y, height] of [[-1.92, 1.5, 0], [-1.5705, 1.5, .028], [-1.22, 1.5, .056],
    [-1.230, .105, .028], [-1.230, 3.275, .028]]) {
    down.ray.origin.set(x, .3, -y)
    close(down.intersectObjects(ground)[0].point.y, height)
  }
  const fittings = boundsFor(scene, 'Door handle stand-off')
  const pulls = boundsFor(scene, 'Stainless door pull')
  const panes = boundsFor(scene, 'Staff door glass')
  const gaskets = boundsFor(scene, 'Door pull glass-side pad')
  assert.equal(fittings.length, 4)
  for (const fitting of fittings) {
    assert.ok(pulls.some(pull => pull.intersectsBox(fitting)))
    assert.ok(gaskets.some(pad => pad.intersectsBox(fitting) && panes.some(pane => pane.intersectsBox(pad))))
  }
})

test('导向：从屋面汇水口可进入落水管，固定件不挡住管腔', async () => {
  const scene = await load('wayfinding')
  const [scupper] = nodesFor(scene, 'Roof scupper through the parapet')
  const outlet = [scupper, ...['Scupper downpipe inlet neck', 'Rectangular rain downpipe',
    'Downpipe sleeve into plinth', 'Downpipe folded clamp'].flatMap(role => nodesFor(scene, role))]
  for (const segment of outlet) {
    segment.traverse(node => { if (node.isMesh) node.material.side = DoubleSide })
  }
  const inlet = new Raycaster(new Vector3(4.51, 3.559, -3.206), new Vector3(1, 0, 0), 0, .16)
  assert.equal(inlet.intersectObject(scupper).length, 0, 'rooftop mouth is open up to the back of the collector')
  inlet.ray.origin.z = -3.253
  assert.ok(inlet.intersectObject(scupper).length > 0, 'metal flange remains beside the aperture')

  const down = new Raycaster(new Vector3(4.653, 3.559, -3.206), new Vector3(0, -1, 0), 0, 3.49)
  assert.equal(down.intersectObjects(outlet).length, 0)
})

test('导向：场景保留四个实际安装点，两款门牌各朝向入口的外侧', async () => {
  const scene = await load('wayfinding')
  for (const [id, spec] of Object.entries(signs)) {
    const mounted = scene.getObjectByName(spec.node + '-mounted')
    assert.equal(mounted.userData.part, id)
    const [x, y, z] = spec.placement
    const actual = mounted.getWorldPosition(new Vector3())
    close(actual.x, x)
    close(actual.y, z)
    close(actual.z, -y)
    close(mounted.getWorldDirection(new Vector3()).x, id === 'service' ? -1 : 0)
    close(mounted.getWorldDirection(new Vector3()).z, id === 'service' ? 0 : 1)
  }
  const openings = ['Staff_door_glass', 'Roller_door_side_channel', 'Poured_crossing_approach']
  for (const name of openings) assert.ok(scene.getObjectByName(name), name)
  assert.deepEqual(signs.junction.faces.map(face => face.arrow), ['right', 'up'])
})

import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { Box3, DoubleSide, Raycaster, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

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
  const { scene } = await new GLTFLoader().parseAsync(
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
  const ray = new Raycaster(new Vector3(0, -.06, 0), new Vector3(0, 1, 0), 0, .11)
  assert.ok(ray.intersectObject(plate).length)
  for (const x of [-.095, .095]) {
    for (const z of [-.095, .095]) {
      ray.ray.origin.set(x, -.06, z)
      assert.equal(ray.intersectObject(plate).length, 0)
    }
  }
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

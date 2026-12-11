import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { Box3, DoubleSide, Raycaster, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'

const layout = JSON.parse(await readFile(new URL('./layout.json', import.meta.url), 'utf8'))
const file = await readFile(new URL('./building.glb', import.meta.url))
globalThis.self = globalThis
globalThis.createImageBitmap = async blob => {
  const image = Buffer.from(await blob.arrayBuffer())
  if (blob.type === 'image/png') return { width: image.readUInt32BE(16), height: image.readUInt32BE(20) }
  assert.equal(blob.type, 'image/jpeg')
  assert.equal(image.readUInt16BE(0), 0xffd8)
  return { width: 1, height: 1 }
}
const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(
  file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength), '',
)
scene.updateMatrixWorld(true)
const building = scene.getObjectByName('BUILDING')

function close(actual, want, tolerance = .002) {
  assert.ok(Math.abs(actual - want) <= tolerance, `${actual} ≈ ${want}`)
}

function component(name) {
  const found = building.getObjectByName(name)
  assert.ok(found, name)
  return found
}

test('机房楼：独立楼层与屋面共用建筑原点，外墙外廓和装入标高正确', () => {
  assert.deepEqual(building.position.toArray(), [0,0,0])
  const [first, second, roof] = ['LEVEL_01','LEVEL_02','ROOF'].map(component)
  for (const piece of [first, second, roof]) assert.equal(piece.parent, building)
  const foundation = new Box3().setFromObject(component('Ground_slab'))
  const size = foundation.getSize(new Vector3())
  close(size.x,layout.size[0])
  close(size.z,layout.size[2])
  close(foundation.min.y,0)
  close(foundation.max.y,layout.levels[0])
  close(first.userData.elevation,layout.levels[0])
  close(second.userData.elevation,layout.levels[1])
  close(new Box3().setFromObject(component('Second-storey_structural_slab')).max.y,layout.levels[1])
  close(new Box3().setFromObject(component('Side_parapet_coping')).max.y,layout.size[1])
})

test('机房楼：两处接入基准的位置、朝向和现场门洞一致', () => {
  for (const [id, entry] of Object.entries(layout.entries)) {
    const group = component(entry.node)
    assert.equal(group.userData.entry,id)
    group.getWorldPosition(new Vector3()).toArray().forEach((p,index) => close(p,entry.position[index]))
    group.getWorldDirection(new Vector3()).toArray().forEach((p,index) => close(p,entry.direction[index]))
  }
  const glass = component('Laminated_entry_door_glass').material
  assert.equal(glass.transparent,true)
  close(glass.opacity,.50)

  const [x,y,z] = layout.entries.service.position
  const width = layout.entries.service.opening[0]
  const ray = new Raycaster(new Vector3(x+2,y+1.62,z),new Vector3(-1,0,0),0,3.2)
  for (const offset of [-width/2+.018, 0, width/2-.018]) {
    ray.ray.origin.z=z+offset
    assert.equal(ray.intersectObject(building).length,0, 'doorway is clear below the shutter')
  }
  ray.ray.origin.z=z+width/2+.21
  assert.ok(ray.intersectObject(building).length, 'adjacent exterior wall is present')
  ray.ray.origin.set(x+2,y+2.78,z)
  assert.ok(ray.intersectObject(building).length,'shutter begins at the raised bottom bar')
  const edge = new Box3().setFromObject(component('Shutter_lower_seal'))
  close(edge.min.y-y,2.75)
})

test('机房楼：楼板留出真实梯井，屋面向两处后侧汇水口降坡', () => {
  const slab = component('Second-storey_structural_slab')
  const ray = new Raycaster(new Vector3(-12.38,6,-4.41),new Vector3(0,-1,0),0,2.0)
  assert.equal(ray.intersectObject(slab).length,0)
  ray.ray.origin.x=-9.8
  assert.ok(ray.intersectObject(slab).length)
  const membrane = component('Sloped_roof_membrane')
  ray.far=3
  ray.ray.origin.set(0,12,8.8)
  const front=ray.intersectObject(membrane)[0].point.y
  ray.ray.origin.z=-8.8
  const rear=ray.intersectObject(membrane)[0].point.y
  close(front-rear,.1408)
  for (const x of [-9.4,9.4]) {
    const parts = []
    component('ROOF').traverse(node => {
      if (!node.userData.name?.startsWith('Roof scupper with open throat')) return
      node.traverse(part => { if (part.isMesh) { part.material.side=DoubleSide; parts.push(part) } })
    })
    assert.ok(parts.length)
    ray.ray.origin.set(x,10.247,-9.32)
    ray.ray.direction.set(0,0,-1)
    ray.far=.32
    assert.equal(ray.intersectObjects(parts).length,0,'scupper mouth is open')
  }
})

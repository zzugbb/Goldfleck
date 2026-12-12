import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { Box3, Raycaster, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'

// Browser decodes the embedded roughness tiles. Geometry checks need only their texture slots.
globalThis.self ??= globalThis
globalThis.createImageBitmap ??= async () => ({ width: 96, height: 96 })
const file = await readFile(new URL('./service-cart.glb', import.meta.url))
const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  .parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength), '')
scene.updateMatrixWorld(true)
const named = name => {
  const object = scene.getObjectByName(name)
  assert.ok(object, name)
  return object
}
const vec = values => new Vector3(...values)
function near(actual, expected, tolerance = .000025) {
  assert.ok(Math.abs(actual - expected) < tolerance, `${actual} ≈ ${expected}`)
}
function hit(object, at, direction) {
  const result = new Raycaster(vec(at), vec(direction)).intersectObject(object, true)[0]
  assert.ok(result, `${object.name} ray from ${at}`)
  return result
}
function meshWith(object, term) {
  let result
  object.traverse(child => {
    if (child.isMesh && child.material.name.includes(term)) result = child
  })
  assert.ok(result, term)
  return result
}

test('检修推车 · 四轮着地，外廓、横把和脚轮分组与单件站位相符', () => {
  const box = new Box3().setFromObject(named('SERVICE_CART'), true)
  for (const [i, lo] of [-.5855, 0, -.35].entries()) near(box.min.getComponent(i), lo)
  for (const [i, hi] of [.5855, .910, .35].entries()) near(box.max.getComponent(i), hi)
  const grip = hit(named('PUSH_HANDLE'), [.5695, 1, 0], [0,-1,0])
  near(grip.point.y, .852)
  const tyres = []
  for (const end of ['BRAKED','FIXED']) {
    for (const side of ['NEAR','FAR']) {
      const caster = named(`${end}_CASTER_${side}`)
      const center = caster.getWorldPosition(new Vector3())
      near(center.x, end === 'BRAKED' ? .4325 : -.4835)
      near(center.y, .1)
      near(center.z, side === 'NEAR' ? .276 : -.276)
      const tread = meshWith(caster,'TPE')
      const bounds = new Box3().setFromObject(tread, true)
      near(bounds.min.y, 0)
      near(bounds.max.y, .2)
      near(bounds.max.z - bounds.min.z, .04)
      assert.ok(tread.material.roughnessMap?.isTexture)
      tyres.push(tread.geometry)
      if (end === 'BRAKED') {
        const pedal = named(`BRAKE_PEDAL_${side}`)
        assert.equal(pedal.parent, caster)
        const step = hit(pedal, [.547,.26,center.z], [0,-1,0])
        assert.ok(step.point.y > .175 && step.point.y < .194)
      }
    }
  }
  assert.ok(tyres.every(geometry => geometry === tyres[0]))
})

test('检修推车 · 双盘承载面、底面及其光照法线保持水平，卷边高 40 mm', () => {
  for (const [name, height] of [['UPPER_TRAY',.870], ['LOWER_TRAY',.248]]) {
    const tray = named(name)
    for (const x of [-.51,-.052,.39]) {
      for (const z of [-.24,0,.24]) {
        const top = hit(tray,[x,height+.05,z],[0,-1,0])
        near(top.point.y,height)
        near(top.normal.y,1)
        const bottom = hit(tray,[x,height-.015,z],[0,1,0])
        near(bottom.point.y,height-.00165)
        near(bottom.normal.y,-1)
      }
    }
    near(hit(tray,[0,height+.06,.3482],[0,-1,0]).point.y, height+.040, .0001)
    const paint = meshWith(tray,'powder coat').material
    assert.ok(paint.roughnessMap?.isTexture)
  }
})

test('检修推车 · 从底板的实际网格量出安装高、双向孔距与贯通腰孔', () => {
  const caster = named('BRAKED_CASTER_NEAR')
  const mount = caster.children.find(child => child.name.startsWith('Caster_mount'))
  const steel = meshWith(mount,'Zinc passivated')
  const box = new Box3().setFromObject(steel,true)
  near(box.max.x-box.min.x,.135)
  near(box.max.z-box.min.z,.110)
  near(box.max.y,.237)
  for (const dx of [-.0525,.0525]) {
    for (const dz of [-.03875,.03875]) {
      const origin = [.3805+dx,.235,.276+dz]
      // Approach the inner wall from the back of the hole to hit its outward-facing triangle.
      near(hit(steel,origin,[1,0,0]).distance,.0055)
      near(hit(steel,origin,[0,0,1]).distance,.00675)
      const clear = new Raycaster(vec(origin),vec([0,1,0])).intersectObject(steel)
      assert.equal(clear.length,0)
    }
  }
})

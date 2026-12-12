import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { Box3, Raycaster, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'

const data = await readFile(new URL('./wheel-stop.glb', import.meta.url))
const profile = JSON.parse(await readFile(new URL('./profile.json', import.meta.url), 'utf8'))
globalThis.self = globalThis
globalThis.createImageBitmap = async () => ({ width: 1, height: 1 })
const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(
  data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), '',
)
scene.updateMatrixWorld(true)
const root = scene.getObjectByName('WHEEL_STOP')
const body = root.getObjectByName('BODY')
const films = root.getObjectByName('REFLECTORS')

function near(actual, expected, tolerance = .000015) {
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} ≈ ${expected}`)
}
function hit(object, origin, dir) {
  return new Raycaster(new Vector3(...origin), new Vector3(...dir)).intersectObject(object)[0]
}

test('车挡：米制外廓、原点和发布件两种材质均与单件说明一致', () => {
  const bounds = new Box3().setFromObject(root, true)
  for (const [i, value] of bounds.min.toArray().entries()) near(value, [-.825, 0, -.075][i])
  for (const [i, value] of bounds.max.toArray().entries()) near(value, [.825, .100, .075][i])
  assert.ok(body.material.map?.isTexture && body.material.normalMap?.isTexture)
  assert.ok(body.material.roughness > .7)
  assert.equal(films.children.length, 12)
  const laminate = films.children[0].material
  assert.ok(laminate.map?.isTexture && laminate !== body.material)
  assert.ok(laminate.roughness < body.material.roughness && laminate.emissive.getHex() === 0)
  assert.ok(films.children.every(film => film.material === laminate))
})

test('车挡：四孔对位、由顶到底贯通，沉孔孔壁和台阶可从实际网格测量', () => {
  assert.equal(profile.fixingXMm.length, 4)
  for (const [i, mm] of profile.fixingXMm.entries()) {
    const x = mm / 1000
    near(x, (-675 + i*450)/1000)
    for (const dz of [-.0065, 0, .0065]) {
      assert.equal(hit(root, [x, .12, dz], [0, -1, 0]), undefined)
      assert.equal(hit(root, [x, -.02, dz], [0, 1, 0]), undefined)
    }
    near(hit(body, [x, .12, .010], [0, -1, 0]).point.y, profile.seatHeightMm / 1000)
    near(hit(body, [x, .12, .020], [0, -1, 0]).point.y, .100)
    near(hit(body, [x, -.02, .011], [0, 1, 0]).point.y, 0)
    for (const dx of [-1,1]) {
      near(hit(body, [x, .03, 0], [dx,0,0]).distance, profile.boreRadiusMm / 1000)
      near(hit(body, [x, .08, 0], [dx,0,0]).distance, profile.counterboreRadiusMm / 1000)
    }
  }
})

test('车挡：双面五段和两端黄标均嵌在成型凹槽内，黑胶包边真实可见', () => {
  const y = .065
  for (const sign of [-1,1]) {
    const dir = [0,0,-sign]
    const plain = hit(body, [.195, y, sign * .12], dir).distance
    for (const [i,x] of [-.728,-.364,0,.364,.728].entries()) {
      const start = [x, y, sign * .12]
      const film = hit(root, start, dir)
      assert.equal(film.object.name, (sign === 1 ? 'FRONT' : 'REAR')+'_MARK_0'+(i+1))
      assert.ok(film.distance > plain + .00012 && film.distance < plain + .0004)
      assert.ok(hit(body, start, dir).distance > film.distance + .0008)
    }
    const start = [sign*.85, y, 0], endDir = [-sign,0,0]
    const film = hit(root, start, endDir)
    assert.equal(film.object.name, (sign === 1 ? 'RIGHT' : 'LEFT')+'_END_MARK')
    assert.ok(hit(body, start, endDir).distance > film.distance + .0008)
  }
})

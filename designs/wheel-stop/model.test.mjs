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
      near(hit(body, [x, .00025, 0], [dx,0,0]).distance, (profile.exitRadiusMm + profile.boreRadiusMm) / 2000)
      near(hit(body, [x, .03, 0], [dx,0,0]).distance, profile.boreRadiusMm / 1000)
      near(hit(body, [x, .08, 0], [dx,0,0]).distance, profile.counterboreRadiusMm / 1000)
    }
  }
})

test('车挡：双面五段及两端的黄标对位，槽底与膜背贴合', () => {
  const y = .065
  for (const sign of [-1,1]) {
    const dir = [0,0,-sign]
    for (const [i,x] of [-.728,-.364,0,.364,.728].entries()) {
      const start = [x, y, sign * .12]
      const film = hit(root, start, dir)
      assert.equal(film.object.name, (sign === 1 ? 'FRONT' : 'REAR')+'_MARK_0'+(i+1))
      checkSeat(film, start, dir)
    }
    const start = [sign*.85, y, 0], endDir = [-sign,0,0]
    const film = hit(root, start, endDir)
    assert.equal(film.object.name, (sign === 1 ? 'RIGHT' : 'LEFT')+'_END_MARK')
    checkSeat(film, start, endDir)
  }

  function checkSeat(film, start, dir) {
    const n = film.face.normal
    const seat = hit(body, start, dir).point
    const points = film.object.geometry.attributes.position
    let back = Infinity
    for (let i = 0; i < points.count; i++) back = Math.min(back, new Vector3().fromBufferAttribute(points, i).dot(n))
    near(back, seat.dot(n))
    near(film.point.dot(n) - back, .00084)
  }
})

test('车挡：每片反光膜的四边都有留缝和连续抬升的橡胶斜唇', () => {
  for (const film of films.children) {
    const end = film.name.endsWith('END_MARK')
    const center = new Box3().setFromObject(film, true).getCenter(new Vector3())
    const outward = end ? new Vector3(Math.sign(center.x), 0, 0) : new Vector3(0, 0, Math.sign(center.z))
    const face = new Raycaster(center.clone().addScaledVector(outward, .02), outward.negate()).intersectObject(film)[0]
    const normal = face.face.normal
    const tangent = end ? new Vector3(0, 0, 1) : new Vector3(1, 0, 0)
    const across = normal.clone().cross(tangent)
    for (const axis of [tangent, across, tangent.clone().negate(), across.clone().negate()]) {
      const start = face.point.clone().addScaledVector(normal, .004)
      const probe = (obj, offset) => new Raycaster(
        start.clone().addScaledVector(axis, offset), normal.clone().negate(),
      ).intersectObject(obj)[0]
      // Locate the actual film edge, including the oblique edges of the end marks.
      let inside = 0, outside = .12
      for (let i = 0; i < 16; i++) {
        const mid = (inside + outside) / 2
        if (probe(film, mid)) inside = mid
        else outside = mid
      }
      const gap = probe(body, outside + .00015).distance
      const slope = probe(body, outside + .00090).distance
      const skin = probe(body, outside + .00250).distance
      near(gap, .00484)
      assert.ok(slope < .004 && slope > skin + .0001, film.name)
      near(skin, .00324)
    }
  }
})

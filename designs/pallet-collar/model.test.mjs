import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { Box3, Raycaster, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'

const model = await readFile(new URL('./case.glb', import.meta.url))
globalThis.self = globalThis
globalThis.createImageBitmap = async () => ({ width: 1, height: 1 })
const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(
  model.buffer.slice(model.byteOffset, model.byteOffset + model.byteLength), '',
)
scene.updateMatrixWorld(true)
const root = scene.getObjectByName('PALLET_CASE')
const pallet = root.getObjectByName('PALLET')
const collars = ['COLLAR_LOWER', 'COLLAR_UPPER'].map(name => root.getObjectByName(name))

function close(actual, expected, tolerance = .0005) {
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} ≈ ${expected}`)
}

function cast(part, origin, direction, distance) {
  return new Raycaster(new Vector3(...origin), new Vector3(...direction), 0, distance).intersectObject(part)
}

test('围板箱：可分取底托和两层围板，底托原点落地、尺寸以米计', () => {
  for (const part of [pallet, ...collars]) assert.equal(part.parent, root)
  const bounds = new Box3().setFromObject(pallet, true)
  close(bounds.min.y, 0)
  for (const [index, value] of bounds.getSize(new Vector3()).toArray().entries()) {
    close(value, [1.2, .144, .8][index])
  }
})

test('围板箱：两组短端叉孔和两组长侧叉孔双向贯通，两孔间有实木支承', () => {
  for (const side of [-1, 1]) {
    for (const height of [.039, .066, .084]) {
      for (const lane of [-1, 1]) {
        for (const sample of [-.043, 0, .043]) {
          assert.equal(cast(pallet, [side * .65, height, lane * .20 + sample], [-side, 0, 0], 1.3).length, 0)
          assert.equal(cast(pallet, [lane * .30 + sample, height, side * .45], [0, 0, -side], .9).length, 0)
        }
      }
      assert.ok(cast(pallet, [side * .65, height, 0], [-side, 0, 0], .25).length)
      assert.ok(cast(pallet, [0, height, side * .45], [0, 0, -side], .25).length)
    }
  }
})

test('围板箱：从木板外侧能看见上面的 51 个钉帽和底面的 27 个钉帽', () => {
  const heads = pallet.getObjectByName('PALLET_NAILS').children
  let top = 0, bottom = 0
  for (const head of heads) {
    const position = head.getWorldPosition(new Vector3())
    const above = position.y > .1
    const side = above ? 1 : -1
    const [hit] = cast(pallet, [position.x + .001, position.y + .01 * side, position.z], [0, -side, 0], .02)
    assert.equal(hit?.object, head, head.name)
    assert.ok((hit.point.y - position.y) * side > 0, '钉帽外沿应露出板面')
    if (above) top++
    else bottom++
  }
  assert.deepEqual([top, bottom], [51, 27])
})

test('围板箱：两层箱膛无封板，四面围板的净空和层间高差与页面一致', () => {
  for (const [index, collar] of collars.entries()) {
    const bottom = .144 + index * .195
    for (const y of [bottom + .015, bottom + .098, bottom + .18]) {
      for (const sign of [-1, 1]) {
        const [end] = cast(collar, [0, y, 0], [sign, 0, 0], .62)
        const [side] = cast(collar, [0, y, 0], [0, 0, sign], .42)
        close(end.distance, .6 - .0195)
        close(side.distance, .4 - .0195)
      }
    }
    assert.equal(cast(collar, [0, .75, 0], [0, -1, 0], .75).length, 0)
  }
  for (const [index, collar] of collars.entries()) {
    const [top] = cast(collar, [.18, .75, .39], [0, -1, 0], .75)
    close(top.point.y, .144 + (index + 1) * .195)
    const hinge = collar.getObjectByName(`HINGE_${index ? 'UPPER' : 'LOWER'}_FRONT_RIGHT`)
    const corner = new Box3().setFromObject(hinge, true).getCenter(new Vector3())
    assert.ok(corner.x > .49 && corner.z > .29)
    assert.ok(corner.y > .144 + index * .195 && corner.y < top.point.y)
  }
})

test('围板箱：八个箱角的内外铆点对齐，木板与铰片都有贯穿孔', () => {
  for (const collar of collars) {
    const hinges = collar.children.filter(node => node.name.startsWith('HINGE_'))
    assert.equal(hinges.length, 4)
    for (const hinge of hinges) {
      for (const wing of [0, 1]) {
        // Shared hole centres on the two stamped wings, registered to the pintle axis.
        for (const [along, fromBottom] of [[.040, .033], [.049, .072], [.032, .118], [.047, .157]]) {
          const point = new Vector3(along, fromBottom - .0975, .008)
          const normal = new Vector3(0, 0, -1)
          if (wing === 1) {
            point.set(-.008, point.y, -along)
            normal.set(1, 0, 0)
          }
          const ray = new Raycaster(hinge.localToWorld(point), normal.transformDirection(hinge.matrixWorld), 0, .038)
          const hits = ray.intersectObject(collar).map(hit => hit.object.name)
          assert.ok(hits.some(name => /rivet/i.test(name)), hinge.name + ' missing rivet')
          assert.ok(hits.every(name => /rivet/i.test(name)), hinge.name + ' bore blocked by ' + hits)
          ray.ray.origin.y += .009
          const surrounding = ray.intersectObject(collar).map(hit => hit.object.name)
          assert.ok(surrounding.some(name => /leaf/i.test(name)), hinge.name + ' missing sheet')
          assert.ok(surrounding.some(name => /board/i.test(name)), hinge.name + ' missing backing timber')
        }
      }
    }
  }
})

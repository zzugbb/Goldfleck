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

test('围板箱：叉孔边界、长边轮道与底板上缘 45° 导角符合底托图', () => {
  for (const sign of [-1, 1]) {
    // At the short end, the lane between the outer and centre blocks is clear to the floor.
    const midZ = sign * .18625
    for (const dz of [-1, 1]) {
      const [edge] = cast(pallet, [.53, .06, midZ], [0, 0, dz], .13)
      close(edge.distance, .2275 / 2)
    }
    const [bearer] = cast(pallet, [.53, .035, midZ], [0, 1, 0], .08)
    close(bearer.point.y, .100)
    assert.equal(cast(pallet, [.53, .035, midZ], [0, -1, 0], .04).length, 0)

    // From a long side, the opening is crossed by three 22 mm runners.
    for (const dx of [-1, 1]) {
      const [edge] = cast(pallet, [sign * .26375, .06, .35], [dx, 0, 0], .20)
      close(edge.distance, .3825 / 2)
    }
    const [roof] = cast(pallet, [.30, .06, sign * .35], [0, 1, 0], .07)
    const [runner] = cast(pallet, [.30, .06, sign * .35], [0, -1, 0], .07)
    close(roof.point.y - runner.point.y, .100)
    for (const inset of [.003, .007, .011]) {
      const [slope] = cast(pallet, [.30, .035, sign * (.4 - inset)], [0, -1, 0], .035)
      close(slope.point.y, .008 + inset)
    }
  }
})

test('围板箱：78 个钉帽沉在木面压窝内，三种钉长分别落入横板和支承块', () => {
  const heads = pallet.getObjectByName('PALLET_NAILS').children
  const stamp = heads[0].material.normalMap
  assert.ok(stamp?.isTexture)
  const counts = new Map([[40, 0], [70, 0], [90, 0]])
  const wood = pallet.children.filter(part => part.name !== 'PALLET_NAILS')
  for (const head of heads) {
    assert.equal(head.material.normalMap, stamp)
    assert.ok(head.geometry.hasAttribute('uv'))
    const position = head.getWorldPosition(new Vector3())
    const side = position.y > .1 ? 1 : -1
    const bounds = new Box3().setFromObject(head, true)
    const length = Math.round((bounds.max.y - bounds.min.y) * 1000)
    assert.ok(counts.has(length), head.name + ' wrong length')
    counts.set(length, counts.get(length) + 1)
    assert.equal(side < 0, length === 70)
    const radius = length === 40 ? .00315 : .00405
    const normal = [0, -side, 0]
    const origin = [position.x + radius * .70, position.y + .01 * side, position.z]
    const [headHit] = cast(pallet, origin, normal, .02)
    assert.equal(headHit?.object, head, head.name)
    close((position.y - headHit.point.y) * side, .0005, .00006)
    origin[0] = position.x + radius + .0004
    const [rim] = cast(pallet, origin, normal, .02)
    assert.ok(rim && rim.object !== head && (position.y - rim.point.y) * side > .0001, '压窝上缘')
    origin[0] = position.x + radius + .0015
    close(cast(pallet, origin, normal, .02)[0].point.y, position.y, .00004)

    const middle = length === 40 ? .111 : .061
    const tip = side > 0 ? bounds.min.y : bounds.max.y
    const expected = length === 40 ? /Transverse_bearer/ : /Support_block/
    assert.ok(Math.abs(tip - middle) < (length === 40 ? .011 : .039), head.name + ' tip elevation')
    const containing = wood.filter(part => new Box3().setFromObject(part, true).containsPoint(
      new Vector3(position.x, tip, position.z)))
    assert.equal(containing.length, 1, head.name)
    assert.match(containing[0].name, expected)
  }
  assert.deepEqual([...counts.values()], [24, 27, 27])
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
          const point = new Vector3(along, fromBottom - .0975, .034)
          const normal = new Vector3(0, 0, -1)
          if (wing === 1) {
            point.set(-.034, point.y, -along)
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

test('围板箱：铰片沿板端折回箱内，销轴在留出的转动空间内', () => {
  for (const collar of collars) {
    for (const hinge of collar.children.filter(node => node.name.startsWith('HINGE_'))) {
      for (const wing of [0, 1]) {
        // Look past the end fold and into the sawn end of the actual board.
        for (const height of [-.06, 0, .06]) {
          const origin = wing ? new Vector3(-.014, height, .012) : new Vector3(-.012, height, .014)
          const direction = wing ? new Vector3(0, 0, -1) : new Vector3(1, 0, 0)
          const ray = new Raycaster(hinge.localToWorld(origin), direction.transformDirection(hinge.matrixWorld), 0, .03)
          const hits = ray.intersectObject(collar)
          assert.match(hits[0]?.object.name ?? '', /leaf/i)
          const timber = hits.find(hit => /board/i.test(hit.object.name))
          assert.ok(timber, hinge.name + ' missing board end')
          close(timber.distance - .012, .006725)
          assert.ok(timber.distance > hits[0].distance + .003, hinge.name + ' pin-side clearance')
        }
      }
    }
  }
})

test('围板箱：锌晶沿同一片钢板延续到卷耳，两片铰翼分开取纹', () => {
  // At the join the two surfaces share U. Removing the physical height
  // from V lets us compare differently spaced rows along the 100 mm tile.
  function join(mesh, wing) {
    const { position, uv } = mesh.geometry.attributes
    const samples = []
    for (let i = 0; i < position.count; i++) {
      const depth = wing ? -position.getX(i) : position.getZ(i)
      const along = wing ? -position.getZ(i) : position.getX(i)
      if (Math.abs(depth - .0046) < .000001 && along > .002 && along < .0033) {
        samples.push([uv.getX(i), uv.getY(i) + position.getY(i) / .1])
      }
    }
    return samples
  }
  for (const collar of collars) {
    for (const hinge of collar.children.filter(node => node.name.startsWith('HINGE_'))) {
      const metal = hinge.children.find(node => /pintle/i.test(node.name)).material
      const stock = hinge.children.find(node => /leaf/i.test(node.name)).material
      assert.ok(stock.map && stock.roughnessMap && stock !== metal)
      const phases = []
      for (const wing of [0, 1]) {
        const joins = hinge.children.filter(node => node.material === stock)
          .map(mesh => join(mesh, wing)).filter(samples => samples.length)
        assert.equal(joins.length, 2, hinge.name + ' missing leaf or fingers at seam')
        const [u, v] = joins[0][0]
        for (const [sampleU, sampleV] of joins.flat()) {
          close(sampleU, u, .00002)
          close(sampleV, v, .00002)
        }
        phases.push([u, v])
      }
      assert.notDeepEqual(phases[0], phases[1])
    }
  }
})

test('围板箱：取下围板后，相邻木板绕销轴合拢与展平时板端不相交', () => {
  for (const collar of collars) {
    const timbers = collar.children.filter(node => /board/i.test(node.name))
    for (const hinge of collar.children.filter(node => node.name.startsWith('HINGE_'))) {
      // Corners of each timber's horizontal envelope in this pintle's frame.
      const ends = timbers.map(timber => {
        const box = new Box3().setFromObject(timber, true)
        const points = []
        for (const x of [box.min.x, box.max.x]) {
          for (const z of [box.min.z, box.max.z]) {
            const p = hinge.worldToLocal(new Vector3(x, box.min.y, z))
            points.push([p.x, -p.z])
          }
        }
        return points
      })
      // The axis is just inside the two faces. Exclude the two distant walls.
      const adjacent = ends.filter(points => points.some(([x, y]) => Math.hypot(x, y) < .02))
      assert.equal(adjacent.length, 2)
      const fixed = adjacent.find(points => points.every(([x, y]) => x > 0 && y < 0))
      const moving = adjacent.find(points => points.every(([x, y]) => x < 0 && y > 0))
      assert.ok(fixed && moving)
      const inner = Math.max(...fixed.map(p => p[1])), end = Math.min(...fixed.map(p => p[0]))
      for (let angle = 0; angle <= 180; angle++) {
        const a = (angle - 90) * Math.PI / 180
        const c = Math.cos(a), s = Math.sin(a)
        // At acute angles the inner face separates the boards. At obtuse
        // angles the sawn end separates them on the perpendicular axis.
        assert.ok(moving.every(([x, y]) => angle <= 90 ? x*s+y*c > inner : x*c-y*s < end), hinge.name + ' ' + angle)
      }
    }
  }
})

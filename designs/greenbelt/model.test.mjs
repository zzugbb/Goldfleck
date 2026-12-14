import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Vector3, Matrix4, Line3, Box3, Texture, Raycaster, Triangle } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { Surface } from './geometry.mjs'
import { nursery } from './nursery.mjs'
import { unpackGeometry } from '../../scripts/meshopt-glb.mjs'
import { readGlb } from '../../scripts/pack-glb.mjs'

globalThis.self = globalThis
const loader = new GLTFLoader()
loader.register(() => ({ name: 'NoImages', loadTexture: () => Promise.resolve(new Texture()) }))
const files = ['greenbelt', 'greenbelt-lite', 'grove', 'hedge', 'shrubs', 'grass', 'pit']
const size = {}
async function load(name) {
  const raw = readFileSync(new URL(name + '.glb', import.meta.url))
  size[name] = raw.length
  const buf = await unpackGeometry(raw)
  const { gltf } = readGlb(buf)
  assert.ok(gltf.images.every((i) => i.bufferView != null && !i.uri))
  const { scene } = await loader.parseAsync(
    buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength),
    '',
  )
  scene.updateMatrixWorld(true)
  return scene
}
const models = await Promise.all(files.map(load))
const [full, lite] = models
const near = (a, b) => assert.ok(Math.abs(a - b) < 0.00001, a + ' vs ' + b)
const bounds = (o) => new Box3().setFromObject(o, true)
function eachTriangle(mesh, visit) {
  const { geometry: g } = mesh,
    p = g.attributes.position
  const m = new Matrix4(),
    tri = new Triangle()
  for (let k = 0; k < (mesh.count ?? 1); k++) {
    if (mesh.isInstancedMesh) mesh.getMatrixAt(k, m)
    m.premultiply(mesh.matrixWorld)
    const read = (v, j) => v.fromBufferAttribute(p, g.index ? g.index.getX(j) : j).applyMatrix4(m)
    for (let j = 0; j < (g.index?.count ?? p.count); j += 3) {
      read(tri.a, j)
      read(tri.b, j + 1)
      read(tri.c, j + 2)
      visit(tri, k)
    }
  }
}

test('两档样段地块、铺装、坡道与车行面相接', () => {
  for (const scene of [full, lite]) {
    const b = bounds(scene.getObjectByName('Section'))
    near(b.min.x, -7)
    near(b.max.x, 7)
    near(b.min.z, -3)
    near(b.max.z, 3)
    const site = scene.getObjectByName('SITE')
    const height = (x, z) =>
      new Raycaster(new Vector3(x, 1, z), new Vector3(0, -1, 0)).intersectObject(site, true)[0].point.y
    for (const x of [2.43, 3.23]) {
      near(height(x, 0.9), 0.007)
      for (let j = 1; j < 20; j++) near(height(x, 1.2 + j * 0.03), 0.007 - (0.047 * j) / 20)
      near(height(x, 1.9), -0.04)
    }
    near(bounds(site.getObjectByName('WestLawn')).max.x, 2.03)
    near(bounds(site.getObjectByName('EastLawn')).min.x, 3.63)
  }
})

test('步道净宽 1.60 m、高 2.40 m 内无枝叶、树池或碎石，路缘上方低处留空', () => {
  const walk = new Box3(new Vector3(2.03, -0.04, -3), new Vector3(3.63, 2.407, 1.8))
  for (const scene of [full, lite])
    for (const name of ['GROVE', 'HEDGE', 'SHRUBS', 'GRASSES', 'GROUNDCOVER']) {
      scene.getObjectByName(name).traverse((o) => {
        if (!o.isMesh) return
        eachTriangle(o, (t) => {
          const lo = Math.min(t.a.x, t.b.x, t.c.x),
            hi = Math.max(t.a.x, t.b.x, t.c.x)
          if (lo <= 3.63 && hi >= 2.03) assert.ok(!walk.intersectsTriangle(t), o.name)
          assert.ok(lo >= -7 && hi <= 7 && Math.min(t.a.z, t.b.z, t.c.z) >= -3, o.name)
          if (Math.max(t.a.z, t.b.z, t.c.z) > 1.62) assert.ok(Math.min(t.a.y, t.b.y, t.c.y) > 2.4, o.name)
        })
      })
    }
})

test('乔木根颈对齐树池圆心，三处树池共用几何', () => {
  for (const scene of [full, lite]) {
    const trees = scene.getObjectByName('GROVE').children
    assert.equal(trees.length, 3)
    trees.forEach((tree, i) => {
      const pit = scene.getObjectByName('PIT_' + i)
      near(pit.position.distanceTo(tree.position), 0)
      const b = bounds(tree)
      assert.ok(b.min.y < 0 && b.min.y > -0.05 && b.max.y > 4)
      assert.equal(pit.children[0].geometry, scene.getObjectByName('PIT_0').children[0].geometry)
      near(bounds(pit.children[0]).getSize(new Vector3()).x, 1.39)
    })
  }
})

test('树池覆土衔接钢边，树皮覆盖物贴合土面', () => {
  for (const scene of [full, lite]) {
    const pit = scene.getObjectByName('PIT_0')
    const [rim, earth, chips] = pit.children
    const extent = (o) => bounds(o).translate(pit.position.clone().negate())
    const soil = extent(earth),
      steel = extent(rim)
    near(soil.min.y, steel.min.y)
    near(soil.max.x, 0.69)
    near(steel.max.y, 0.02)
    const p = rim.geometry.attributes.position
    const radii = Array.from({ length: p.count }, (_, i) => Math.hypot(p.getX(i), p.getZ(i)))
    near(Math.min(...radii), soil.max.x)
    const lo = Array(chips.count).fill(Infinity),
      hi = Array(chips.count).fill(-Infinity)
    eachTriangle(chips, (tri, k) => {
      for (const v of [tri.a, tri.b, tri.c]) {
        v.sub(pit.position)
        assert.ok(Math.hypot(v.x, v.z) < soil.max.x)
        lo[k] = Math.min(lo[k], v.y)
        hi[k] = Math.max(hi[k], v.y)
      }
    })
    assert.ok(lo.every((y) => y <= soil.max.y) && hi.every((y) => y > soil.max.y))
  }
})

test('低草避让树池和相邻根部，两档植物与碎石均避开六块景石', () => {
  for (const scene of [full, lite]) {
    const trees = scene.getObjectByName('GROVE').children
    const m = new Matrix4()
    const sedges = scene.getObjectByName('Sedges')
    const roots = []
    for (let i = 0; i < sedges.count; i++) {
      sedges.getMatrixAt(i, m)
      const p = new Vector3().setFromMatrixPosition(m)
      near(p.y, 0)
      assert.ok(trees.every((t) => p.distanceTo(t.position) > 0.88))
      assert.ok(roots.every((q) => p.distanceTo(q) > 0.17))
      roots.push(p)
    }
    const rocks = scene.getObjectByName('Fieldstone')
    const frames = Array.from({ length: rocks.count }, (_, i) => {
      rocks.getMatrixAt(i, m)
      return {
        inverse: m.clone().invert(),
        center: new Vector3().setFromMatrixPosition(m),
        radius: m.getMaxScaleOnAxis(),
      }
    })
    // A sphere in local space encloses the entire deformed stone, including the buried foot.
    const origin = new Vector3(),
      nearest = new Vector3(),
      local = new Triangle(),
      box = new Box3()
    const positions = rocks.geometry.attributes.position
    let bound = 0
    for (let i = 0; i < positions.count; i++)
      bound = Math.max(bound, nearest.fromBufferAttribute(positions, i).length())
    for (const name of ['Clipped', 'Mixed', 'Sedges', 'Blades', 'Seedheads', 'PeaGravel', 'Fieldstone']) {
      eachTriangle(scene.getObjectByName(name), (tri, k) => {
        box.setFromPoints([tri.a, tri.b, tri.c])
        for (const [j, { inverse, center, radius }] of frames.entries()) {
          if ((name === 'Fieldstone' && k === j) || box.distanceToPoint(center) > radius * bound) continue
          local.copy(tri)
          for (const p of [local.a, local.b, local.c]) p.applyMatrix4(inverse)
          assert.ok(
            local.closestPointToPoint(origin, nearest).length() > bound,
            name + ' ' + k + ' vs rock ' + j,
          )
        }
      })
    }
  }
})

test('分组下载与精细版的几何、实例颜色及摆位一致', () => {
  const parts = ['GROVE', 'HEDGE', 'SHRUBS', 'GRASSES', 'PIT_0']
  for (const [i, name] of parts.entries()) {
    const a = full.getObjectByName(name)
    const b = models[2 + i].children[0]
    const meshes = (o) => o.getObjectsByProperty('isMesh', true)
    const left = meshes(a),
      right = meshes(b)
    assert.ok(left.length > 0)
    assert.equal(left.length, right.length)
    for (const [j, m] of left.entries()) {
      const n = right[j]
      assert.equal(m.material.name, n.material.name)
      for (const key in m.geometry.attributes)
        assert.deepEqual(m.geometry.attributes[key].array, n.geometry.attributes[key].array)
      assert.deepEqual(m.geometry.index?.array, n.geometry.index?.array)
      assert.deepEqual(m.instanceMatrix?.array, n.instanceMatrix?.array)
      assert.deepEqual(m.instanceColor?.array, n.instanceColor?.array)
      if (i !== 4) assert.ok(m.matrixWorld.equals(n.matrixWorld))
    }
  }
})

test('轻量版沿用主要种植坐标，按实例展开的三角面数低于精细版三成', () => {
  for (const [id, n] of Object.entries({
    Clipped: 22,
    Mixed: 23,
    Blades: 12,
    Seedheads: 12,
    Sedges: 162,
    Fieldstone: 6,
  })) {
    const base = full.getObjectByName(id)
    assert.equal(base.count, n)
    assert.deepEqual(base.instanceMatrix.array, lite.getObjectByName(id).instanceMatrix.array)
  }
  for (const scene of [full, lite])
    assert.deepEqual(
      scene.getObjectByName('Blades').instanceMatrix.array,
      scene.getObjectByName('Seedheads').instanceMatrix.array,
    )
  function count(root) {
    let n = 0
    root.traverse((o) => {
      if (o.isMesh)
        n += ((o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3) * (o.count ?? 1)
    })
    return n
  }
  assert.ok(count(lite) < 0.3 * count(full))
  assert.ok(size['greenbelt-lite'] < 0.6 * size.greenbelt)
})

test('七份导出件的网格坐标、法线、颜色及三角面有效', () => {
  const seen = new Set()
  for (const scene of models)
    scene.traverse((o) => {
      if (!o.isMesh) return
      if (o.instanceColor) assert.ok(o.instanceColor.array.every((x) => x >= 0 && x <= 1))
      if (seen.has(o.geometry)) return
      seen.add(o.geometry)
      const { position, normal, color } = o.geometry.attributes
      assert.ok(position.array.every(Number.isFinite))
      if (color) assert.ok(color.array.every((x) => x >= 0 && x <= 1))
      const v = new Vector3()
      for (let i = 0; i < normal.count; i++) near(v.fromBufferAttribute(normal, i).length(), 1)
      eachTriangle({ geometry: o.geometry, matrixWorld: new Matrix4() }, (tri) =>
        assert.ok(tri.getArea() > 0, o.name),
      )
    })
})

test('每根乔木侧枝从已有木质枝段上长出', (t) => {
  // Capture the sweep paths before tessellation, when the centre of each section is still exact.
  const paths = new Map()
  const original = Surface.prototype.branch
  t.mock.method(Surface.prototype, 'branch', function (points, ...rest) {
    if (!paths.has(this)) paths.set(this, [])
    paths.get(this).push(points)
    return original.call(this, points, ...rest)
  })
  const mesh = Surface.prototype.mesh
  t.mock.method(Surface.prototype, 'mesh', function (parent, name, ...args) {
    const result = mesh.call(this, parent, name, ...args)
    paths.set(result, paths.get(this))
    return result
  })
  for (const lite of [false, true]) {
    const { canopies } = nursery(null, lite)
    for (const tree of canopies.children) {
      const wood = tree.children.find((o) => o.name.startsWith('Structure_'))
      const lines = []
      const nearest = new Vector3()
      const branches = paths.get(wood)
      assert.ok(branches?.length > 1)
      for (const points of branches) {
        const start = points[0]
        if (lines.length)
          assert.ok(
            lines.some((line) => line.closestPointToPoint(start, true, nearest).distanceTo(start) < 1e-8),
            tree.name,
          )
        for (let i = 1; i < points.length; i++) lines.push(new Line3(points[i - 1], points[i]))
      }
    }
  }
})

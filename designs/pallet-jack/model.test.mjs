import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { Box3, Raycaster, Texture, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { projectModel } from './footprint.ts'
import { atRadius, clearance, convexHull, formatGap, makeSweep, rotate, steeringAngle, turnStart } from './turn.ts'

globalThis.self = globalThis
const d = JSON.parse(await readFile(new URL('./dimensions.json', import.meta.url)))
const bytes = await readFile(new URL('./am22-short.glb', import.meta.url))
const loader = new GLTFLoader()
loader.register(() => ({ name: 'SkipTextureDecode', loadTexture: () => Promise.resolve(new Texture()) }))
const { scene } = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '')
const model = scene.getObjectByName('AM22_SHORT_NH')
const nodes = name => {
  const node = model.getObjectByName(name)
  assert.ok(node, name)
  return node
}
const close = (actual, expected, tolerance = .00025) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} vs ${expected}`)

test('独立模型保持原厂短叉尺寸、双滚轮与实际贯通开口', () => {
  const box = new Box3().setFromObject(model, true)
  close(box.max.x - box.min.x, d.overallLength, .0006)
  close(box.max.z - box.min.z, d.forkSpread)
  close(box.min.y, 0)
  close(box.max.y, d.tillerHeight, .0006)
  const heel = nodes('FORK_HEEL').getWorldPosition(new Vector3())
  close(box.max.x - heel.x, d.forkLength)
  const load = nodes('FORK_LOAD_AXLE').getWorldPosition(new Vector3())
  close(load.x, d.wheelbase)
  const deckRay = new Raycaster(new Vector3(0, .2, 0), new Vector3(0, -1, 0))
  for (const side of ['L', 'R']) {
    const fork = nodes('FORK_' + side)
    const deck = fork.children.find(object => object.name.startsWith('Pressed_fork_deck'))
    assert.ok(deck)
    close(new Box3().setFromObject(deck, true).max.y, d.forkHeight)
    const paired = fork.children.filter(object => object.name.startsWith('LOAD_ROLLER_'))
    assert.equal(paired.length, 2)
    const z = fork.getWorldPosition(new Vector3()).z
    const limits = new Box3().setFromObject(paired[0], true)
    close(limits.min.y, 0)
    close(limits.max.y, d.loadDiameter, .00025)
    deckRay.ray.origin.set(d.wheelbase, .2, z)
    assert.equal(deckRay.intersectObject(deck).length, 0)
    for (const shift of [-.023, .023]) {
      deckRay.ray.origin.set(d.wheelbase - .120, .2, z + shift)
      assert.equal(deckRay.intersectObject(deck).length, 0)
    }
    deckRay.ray.origin.set(d.wheelbase - .120, .2, z)
    assert.ok(deckRay.intersectObject(deck).length > 0)
    assert.ok(fork.children.some(object => object.name.startsWith('ENTRY_ROLLER')))
  }
  const steerer = new Box3().setFromObject(nodes('STEERING_WHEEL_L'), true)
  close(steerer.max.y, d.steerDiameter)
  close(steerer.min.y, 0)
  assert.ok(nodes('STEERING_WHEEL_L').children.some(object => object.name.startsWith('Pressed_eight-flute_steering_hub')))
  assert.ok(nodes('HYDRAULICS').children.some(object => object.name.startsWith('Visible_plunger_return_spring')))
})

test('三种展示中的液压下连杆避开转向轮胎', () => {
  const steerer = nodes('STEERING_AXIS')
  const wheels = ['STEERING_WHEEL_L', 'STEERING_WHEEL_R'].map(nodes)
  const links = nodes('CARRIAGE').children.filter(object => object.name.startsWith('Lift_rocker_between'))
  assert.equal(links.length, 2)
  for (const yaw of [0, -.18, steeringAngle(d.turnRadius, d.wheelbase)]) {
    steerer.rotation.y = yaw
    model.updateWorldMatrix(true, true)
    for (const wheel of wheels) {
      const radius = d.steerDiameter / 2
      const width = d.steerWidth / 2
      const inverse = wheel.matrixWorld.clone().invert()
      for (const link of links) {
        const geometry = link.geometry.index ? link.geometry.toNonIndexed() : link.geometry
        const position = geometry.getAttribute('position')
        const transform = inverse.clone().multiply(link.matrixWorld)
        for (let triangle = 0; triangle < position.count; triangle += 3) {
          const [a,b,c] = [triangle, triangle+1, triangle+2].map(index =>
            new Vector3().fromBufferAttribute(position, index).applyMatrix4(transform))
          for (let i = 0; i <= 8; i++) {
            for (let j = 0; j <= 8 - i; j++) {
              const point = a.clone().multiplyScalar((8-i-j)/8).addScaledVector(b,i/8).addScaledVector(c,j/8)
              assert.ok(Math.abs(point.z) >= width - .001 || Math.hypot(point.x,point.y) >= radius - .001,
                `下连杆与转向轮相交，转向角 ${yaw}`)
            }
          }
        }
      }
    }
  }
  steerer.rotation.y = 0
})

test('转角中叉轮和转向轮轴的朝向与各自轨迹切线一致', () => {
  const steer = steeringAngle(d.turnRadius, d.wheelbase)
  close(Math.tan(steer), d.wheelbase / d.turnRadius, 1e-12)
  for (const angle of [0, .19, .87, Math.PI / 2]) {
    const axle = rotate([d.turnRadius, -d.wheelbase], angle)
    const direction = rotate([Math.sin(steer), Math.cos(steer)], angle)
    close(axle[0] * direction[0] + axle[1] * direction[1], 0, 1e-12)
    const load = rotate([d.turnRadius, 0], angle)
    close(Math.hypot(...load), d.turnRadius, 1e-12)
  }
})

test('实际模型和托盘的弯道余量与独立采样吻合', () => {
  nodes('STEERING_AXIS').rotation.y = steeringAngle(d.turnRadius, d.wheelbase)
  nodes('TILLER_PIVOT').rotation.z = d.tillerTilt * Math.PI / 180
  const half = d.palletWidth / 2
  const [start, end] = [d.palletStart, d.palletStart + d.palletLength]
  const pallet = [[start, -half], [end, -half], [end, half], [start, half]]
  const truck = convexHull([...pallet, ...projectModel(model)])
  const sweeps = [pallet, truck].map(points => makeSweep(turnStart(points, d.turnRadius, d.wheelbase)))
  for (const [index, points] of [pallet, truck].entries()) {
    const sweep = sweeps[index]
    let inner = Infinity
    let outer = 0
    for (let step = 0; step <= 90; step++) {
      const angle = step * Math.PI / 180
      const yaw = -Math.PI / 2 - angle
      const [x, z] = rotate([d.turnRadius, -d.wheelbase], angle)
      const transform = ([u,v]) => [x + u*Math.cos(yaw) + v*Math.sin(yaw), z - u*Math.sin(yaw) + v*Math.cos(yaw)]
      for (let i = 0; i < points.length; i++) {
        const a = transform(points[i])
        const b = transform(points[(i + 1) % points.length])
        for (let j = 0; j <= 384; j++) {
          const ratio = j / 384
          const radius = Math.hypot(a[0] + (b[0]-a[0])*ratio, a[1] + (b[1]-a[1])*ratio)
          inner = Math.min(inner, radius)
          outer = Math.max(outer, radius)
        }
      }
    }
    close(sweep.inner, inner, .00001)
    close(sweep.outer, outer, 1e-10)
    for (const angle of [0, .33, Math.PI / 2]) {
      const drawn = sweep.boundary(angle)
      const extent = point => Math.hypot(...point)
      close(Math.min(...drawn.inner.map(extent)), inner, .00001)
      close(Math.max(...drawn.outer.map(extent)), outer, 1e-10)
      const angles = drawn.outer.map(([u,v]) => Math.atan2(v,u))
      close(Math.min(...angles), sweep.start, 1e-10)
      close(Math.max(...angles), sweep.end + angle, 1e-10)
      const innerPoint = rotate(sweep.innerPoint, angle)
      const outerPoint = rotate(sweep.outerPoint, angle)
      for (const [point, boundary] of [[innerPoint, drawn.inner], [outerPoint, drawn.outer]]) {
        assert.ok(boundary.some(vertex => Math.hypot(vertex[0] - point[0], vertex[1] - point[1]) < 1e-9))
      }
      const innerWall = atRadius(innerPoint, d.innerLimit)
      const outerWall = atRadius(outerPoint, d.outerLimit)
      const paintedInner = Math.hypot(...innerPoint) - Math.hypot(...innerWall)
      const paintedOuter = Math.hypot(...outerWall) - Math.hypot(...outerPoint)
      const sidebar = clearance(sweep, d.innerLimit, d.outerLimit)
      assert.equal(formatGap(paintedInner), formatGap(sidebar.inner))
      assert.equal(formatGap(paintedOuter), formatGap(sidebar.outer))
    }
  }
  const [palletNarrow, truckNarrow] = sweeps.map(sweep => clearance(sweep, d.innerLimit, d.outerLimit))
  assert.ok(palletNarrow.inner > 0 && palletNarrow.outer > 0)
  assert.ok(truckNarrow.inner > 0 && truckNarrow.outer < 0)
  assert.ok(clearance(sweeps[1], d.innerLimit, d.wideLimit).outer > 0)
})

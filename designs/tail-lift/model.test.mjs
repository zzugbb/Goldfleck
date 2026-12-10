import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { AnimationMixer, Box3, LoopOnce, Raycaster, Texture, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

globalThis.self = globalThis
const d = JSON.parse(await readFile(new URL('./dimensions.json', import.meta.url)))
const loader = new GLTFLoader()
loader.register(() => ({ name: 'SkipTextureDecode', loadTexture: () => Promise.resolve(new Texture()) }))
const close = (actual, expected, tolerance = .0003) => {
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} vs ${expected}`)
}

async function load(name) {
  const file = await readFile(new URL(`./${name}.glb`, import.meta.url))
  const { scene, animations } = await loader.parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength), '')
  assert.equal(animations.length, 1)
  const mixer = new AnimationMixer(scene)
  const action = mixer.clipAction(animations[0]).setLoop(LoopOnce, 0)
  action.clampWhenFinished = true
  action.play()
  const node = name => {
    const result = scene.getObjectByName(name)
    assert.ok(result, name)
    return result
  }
  return {
    scene, node, duration: animations[0].duration,
    point: name => node(name).getWorldPosition(new Vector3()),
    at(time) {
      action.paused = false
      action.enabled = true
      mixer.setTime(time)
      scene.updateMatrixWorld(true)
    },
  }
}

const [lift, van] = await Promise.all([load('tail-lift'), load('van-with-tail-lift')])
const assembly = 'TAIL_LIFT_DH_LSP_TYPE_04'

test('两份米制 GLB 的安装基准、主要尺寸和动画同步', () => {
  close(lift.duration, d.positions.ground)
  close(van.duration, d.positions.ground)
  assert.equal(lift.scene.getObjectByName('VAN_BODY'), undefined)
  van.at(0)
  const roadVehicle = new Box3()
  for (const name of ['VAN_BODY', 'REAR_DOOR_L', 'REAR_DOOR_R']) {
    roadVehicle.union(new Box3().setFromObject(van.node(name), true))
  }
  const size = roadVehicle.getSize(new Vector3())
  close(size.x, d.vehicleLength, .015)
  close(size.y, d.vehicleHeight)
  close(size.z, 2.206)
  close(roadVehicle.min.y, 0)
  const wheels = van.node('VAN_BODY').children.filter(item => item.name.startsWith('Commercial_road_wheel'))
  assert.equal(wheels.length, 4)
  for (const wheel of wheels) {
    const axle = wheel.getWorldPosition(new Vector3())
    close(axle.y, d.tireRadius)
    const axleFromSill = axle.x - van.point('CARGO_THRESHOLD').x
    const expected = axleFromSill < -2 ? -d.rearOverhang - d.wheelbase : -d.rearOverhang
    close(axleFromSill, expected)
  }
  for (const time of [0, .4, .85, 1.25, 2, 2.6, 3.25, 3.7]) {
    lift.at(time)
    van.at(time)
    for (const name of ['CARGO_THRESHOLD', 'LIFT_ARM_L', 'LIFT_ARM_R', 'LIFT_CYL_L_ROD',
      'LIFT_CYL_R_ROD', 'TILT_CYLINDER_ROD', 'BRIDGE_EDGE_TOP', 'BRIDGE_TIP_SUPPORT', 'DECK_TIP_BOTTOM']) {
      close(lift.point(name).distanceTo(van.point(name)), 0, 1e-7)
    }
    const left = van.point('LIFT_ARM_L')
    const right = van.point('LIFT_ARM_R')
    close(left.distanceTo(right), d.armSpacing)
    close(left.distanceTo(van.node('LIFT_ARM_L').localToWorld(new Vector3(d.armLength, 0, 0))), d.armLength)
    close(van.point('CARGO_THRESHOLD').y, d.cargoFloor)
    const separateBounds = new Box3().setFromObject(lift.node(assembly), true)
    const assembledBounds = new Box3().setFromObject(van.node(assembly), true)
    close(separateBounds.max.x, assembledBounds.max.x, 1e-7)
  }
  close(van.point('DECK_TIP_BOTTOM').distanceTo(van.point('LIFT_PLATFORM')), Math.hypot(d.platformDepth, d.toeBottom))
  const deck = van.node('LIFT_PLATFORM').children.find(item => item.name.startsWith('Extruded_aluminium_platform'))
  close(new Box3().setFromObject(deck, true).getSize(new Vector3()).z, d.platformWidth, .001)
})

test('左舵驾驶位置、前挡和两侧车窗有连续玻璃，雨刷贴近前挡', () => {
  van.at(0)
  assert.equal(van.node('VAN_BODY').userData.drive, 'left-hand')
  const wheel = van.point('STEERING_WHEEL')
  const cluster = van.point('INSTRUMENT_CLUSTER')
  // +X points to the rear, so the vehicle's left is +Z in the exported GLB.
  assert.ok(wheel.z > .30 && cluster.z > .30)
  close(wheel.z, cluster.z)
  assert.ok(cluster.x < wheel.x)

  const shell = van.node('Rounded_steel_body_and_pressed_cargo_panels')
  const windscreen = van.node('Windscreen_curved_glass')
  const topRay = (x, z) => new Raycaster(new Vector3(x, 2.1, z), new Vector3(0,-1,0))
  for (const x of [-4, -3.62, -3.14]) {
    for (const z of [-.56, 0, .56]) {
      const [hit] = topRay(x, z).intersectObjects([windscreen, shell])
      assert.equal(hit?.object, windscreen, `前挡 ${x}, ${z}`)
    }
  }
  for (const [name, side] of [['Left', 1], ['Right', -1]]) {
    const glass = van.node(`${name}_cab_door_window_curved_glass`)
    const ray = new Raycaster(new Vector3(-3.40,1.43,side*1.1),new Vector3(0,0,-side))
    assert.equal(ray.intersectObjects([glass, shell])[0]?.object, glass)
  }
  for (const name of ['Driver', 'Passenger']) {
    const blade = van.node(`${name}_wiper_parked_blade`)
    const middle = new Box3().setFromObject(blade, true).getCenter(new Vector3())
    const point = new Vector3()
    let samples = 0
    for (let i = 0; i < blade.geometry.attributes.position.count; i++) {
      blade.localToWorld(blade.getVertexPosition(i,point))
      if (Math.abs(point.z - middle.z) > .030) continue
      const [glass] = topRay(point.x, point.z).intersectObject(windscreen)
      assert.ok(glass, `${name} wiper misses the windscreen`)
      assert.ok(point.y - glass.point.y > 0 && point.y - glass.point.y < .028)
      samples++
    }
    assert.ok(samples > 0)
  }
})

test('地板接缝和防护内衬收在车厢门框内', () => {
  van.at(0)
  const cargoFloor = new Box3().setFromObject(van.node('Phenolic_load_floor_panel'), true)
  const sill = new Box3().setFromObject(van.node('Grooved_single-piece_rear_cargo_sill'), true)
  close(cargoFloor.max.y, d.cargoFloor)
  close(sill.max.y, d.cargoFloor)
  assert.ok(sill.min.x - cargoFloor.max.x >= .002)
  const jamb = new Box3().setFromObject(van.node('Pressed_rear_doorway_surround_and_inner_fold'), true)
  const liners = van.node('VAN_BODY').children.filter(part => part.name.startsWith('Load-side_lower_protection_lining'))
  assert.equal(liners.length, 2)
  for (const liner of liners) {
    const box = new Box3().setFromObject(liner, true)
    assert.ok(jamb.min.x - box.max.x >= .010)
  }
})

test('尾门轴线固定，门槛搭接板与平台接合，油缸始终连在机构上', () => {
  van.at(d.positions.stowed)
  assert.ok(van.point('DECK_TIP_BOTTOM').y > 1.7)
  assert.ok(Math.abs(van.node('REAR_DOOR_L').rotation.y) < .01)
  assert.ok(van.point('BRIDGE_TIP_SUPPORT').x < -.3)

  const bridgePivot = van.point('BRIDGE_PLATE')
  const doors = ['L', 'R'].map(side => van.node('REAR_DOOR_' + side))
  const doorPivots = doors.map(door => van.point(door.name))
  const doorClosed = doors.map(door => door.quaternion.clone())
  van.at(d.positions.dock)
  const deck = van.point('DECK_EDGE_TOP')
  close(deck.y, van.point('CARGO_THRESHOLD').y - d.dockDrop)
  close(van.point('BRIDGE_TIP_SUPPORT').y, deck.y)
  assert.ok(van.point('BRIDGE_TIP_SUPPORT').x - deck.x > .030)
  assert.ok(van.point('BRIDGE_EDGE_TOP').y > deck.y)
  const deployedBridgeTip = van.point('BRIDGE_TIP_SUPPORT')

  van.at(d.positions.ground)
  close(van.point('DECK_TIP_BOTTOM').y, 0)
  close(van.point('BRIDGE_TIP_SUPPORT').distanceTo(deployedBridgeTip), 0)
  let lowest = Infinity
  for (let frame = 0; frame <= Math.round(d.positions.ground * 60); frame++) {
    van.at(frame / 60)
    lowest = Math.min(lowest, new Box3().setFromObject(van.node(assembly), true).min.y)
    close(van.point('BRIDGE_PLATE').distanceTo(bridgePivot), 0)
    for (const [index, side] of ['L', 'R'].entries()) {
      const door = doors[index]
      close(van.point(door.name).distanceTo(doorPivots[index]), 0)
      const angle = door.quaternion.angleTo(doorClosed[index])
      if (angle > .015 && angle < 1.78) {
        const doorBottom = new Box3().setFromObject(door, true).min.y
        const platformTop = new Box3().setFromObject(van.node('LIFT_PLATFORM'), true).max.y
        assert.ok(doorBottom - platformTop > .15)
        assert.ok(van.point('BRIDGE_TIP_SUPPORT').x < -.3)
      }
      const pin = van.point('LIFT_CYL_' + side + '_ANCHOR')
      close(pin.distanceTo(van.point('LIFT_CYL_' + side + '_ROD')), 0)
    }
    close(van.point('TILT_DECK_ANCHOR').distanceTo(van.point('TILT_CYLINDER_ROD')), 0)
    close(van.point('TILT_CROSS_LINK').distanceTo(van.point('TILT_CYLINDER')), 0)
  }
  assert.ok(lowest >= -.001 && lowest <= .001, `${lowest} m to ground`)
})

test('安装基准至外缘的余量，含升降中间姿态的峰值', () => {
  const rear = time => {
    van.at(time)
    return new Box3().setFromObject(van.node(assembly), true).max.x - van.point('CARGO_THRESHOLD').x
  }
  const poses = Object.values(d.positions).map(rear)
  close(poses[0], .332, .001)
  close(poses[1], 1.570, .001)
  close(poses[2], 1.541, .002)
  let peak = 0
  for (let frame = 0; frame <= 222; frame++) peak = Math.max(peak, rear(frame / 60))
  close(peak, 1.590, .001)
  close(peak - Math.max(...poses), .020, .001)
  close(d.rearWorkLength - peak, .760, .001)
  close(d.restrictedWorkLength - peak, -.140, .001)
})

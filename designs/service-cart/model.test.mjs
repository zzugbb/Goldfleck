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

test('八颗抱箍螺钉的内六角槽底露出金属，夹座不穿出', () => {
  for (const y of [.8657, .265]) {
    for (const [post, sign] of [[.4645, 1], [-.56475, -1]]) {
      for (const z of [-.3314, .3314]) {
        const socket = hit(scene, [post + sign * .024, y, z], [-sign, 0, 0])
        assert.match(socket.object.material.name, /Fastener/)
        near((socket.point.x - post) * sign, .0187)
      }
    }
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

test('托盘八个折角只在回折唇上留出斜口，两侧仍达到盘沿标高', () => {
  for (const [name, floor] of [['UPPER_TRAY',.870], ['LOWER_TRAY',.248]]) {
    for (const sx of [-1,1]) {
      for (const sz of [-1,1]) {
        const rim = offset => {
          const x = -.0515 + sx * (.494 + (.0045-offset)*Math.SQRT1_2)
          const z = sz * (.344 + (.0045+offset)*Math.SQRT1_2)
          return hit(named(name), [x,floor+.06,z], [0,-1,0]).point.y - floor
        }
        near(rim(0), .03415)
        for (const t of [-.0012,.0012]) assert.ok(rim(t) > .0398)
      }
    }
  }
})

test('两个推把管端贴近立柱时逐渐加高，弯管前回到圆管断面', () => {
  const handle = named('PUSH_HANDLE')
  for (const z of [-.3314,.3314]) {
    const height = x => hit(handle,[x,.93,z],[0,-1,0]).point.y - hit(handle,[x,.78,z],[0,1,0]).point.y
    const start = height(.483), mid = height(.490), round = height(.5235)
    assert.ok(start > .041 && start < .043)
    assert.ok(start > mid && mid > round)
    near(round,.032)
  }
})

test('两侧刹车销止于踏片耳板，释放的刹车件给轮胎留出间隙', () => {
  for (const side of ['NEAR','FAR']) {
    const wheel = named('BRAKED_CASTER_'+side)
    const pedal = named('BRAKE_PEDAL_'+side)
    const tyre = meshWith(wheel,'TPE')
    const center = wheel.getWorldPosition(new Vector3())
    for (const sign of [-1,1]) {
      const axle = hit(pedal,[center.x+.033,.186,center.z],[0,0,sign])
      near(axle.distance,.02025)
      assert.match(axle.object.material.name,/Fastener/)
      const bore = hit(meshWith(pedal,'Pressed brake'),[center.x+.033,.186,center.z+sign*.0215],[0,1,0])
      near(bore.distance,.0034)
    }
    // Probe the front half of the wheel crown across the width of the tread.
    for (const z of [-.018,-.009,0,.009,.018]) {
      for (let deg=0; deg<=65; deg++) {
        const a=deg*Math.PI/180, direction=new Vector3(Math.sin(a),Math.cos(a),0)
        const axis=center.clone().add(new Vector3(0,0,z))
        const brakeHit=new Raycaster(axis,direction).intersectObject(pedal,true)[0]
        if (!brakeHit) continue
        const outside=axis.clone().addScaledVector(direction,.12)
        const rubber=new Raycaster(outside,direction.clone().negate()).intersectObject(tyre,true)[0]
        assert.ok(rubber)
        assert.ok(brakeHit.distance > .12-rubber.distance, side+' '+deg+'°')
      }
    }
  }
})

test('四根轮轴连续穿出螺母，内孔沿圆周包住轴身', () => {
  for (const kind of ['FIXED', 'BRAKED']) {
    for (const side of ['NEAR', 'FAR']) {
      const caster = named(kind + '_CASTER_' + side)
      const axle = caster.children.find(child => child.name.startsWith('Axle_fasteners'))
      const shaft = meshWith(axle, 'Zinc passivated')
      const nut = meshWith(axle, 'Fastener')
      const { x, y, z } = caster.getWorldPosition(new Vector3())
      for (const offset of [.031, .034, .037, .039]) {
        near(hit(shaft, [x + .008, y, z + offset], [-1, 0, 0]).distance, .008 - .00575)
      }
      for (let i = 0; i < 24; i++) {
        const angle = i * Math.PI / 12
        near(hit(nut, [x, y, z + .034], [Math.cos(angle), Math.sin(angle), 0]).distance, .00592)
      }
    }
  }
})

test('十六颗安装螺栓穿过轮板和鞍座，螺杆两层都有孔壁间隙', () => {
  const hardware = new Set()
  for (const kind of ['FIXED','BRAKED']) {
    for (const side of ['NEAR','FAR']) {
      const caster = named(kind+'_CASTER_'+side)
      const mount = caster.children.find(child => child.name.startsWith('Caster_mount'))
      const bolts = mount.children.filter(child => child.name.startsWith('Caster_mounting_bolt'))
      assert.equal(bolts.length,4)
      const plate = meshWith(mount,'Zinc passivated')
      const saddle = meshWith(mount,'powder coat')
      for (const bolt of bolts) {
        const {x,z} = bolt.getWorldPosition(new Vector3())
        const shaft = meshWith(bolt,'Fastener')
        hardware.add(shaft.geometry)
        for (const [part,y] of [[plate,.235],[saddle,.238]]) {
          near(hit(part,[x,y,z],[1,0,0]).distance,.0055)
          near(hit(shaft,[x,y,z],[1,0,0]).distance,.00495)
        }
        near(hit(shaft,[x,.250,z],[0,-1,0]).point.y,.2456)
        // Probe both surfaces from the annular gap in the assembled nut.
        const gap = [x + .005, .242, z]
        near(hit(shaft, gap, [-1,0,0]).distance, .00005)
        near(hit(shaft, gap, [1,0,0]).distance, .00008)
      }
    }
  }
  assert.equal(hardware.size,1)
})

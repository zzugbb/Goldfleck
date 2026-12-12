import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { Box3, Raycaster, Vector3 } from 'three'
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

function trace(origin, direction, distance, object = building) {
  return new Raycaster(new Vector3(...origin), new Vector3(...direction), 0, distance).intersectObject(object)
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

test('机房楼：帘片、底梁和胶条接在导槽内，百叶之间留出通风口', () => {
  const [x, y, z] = layout.entries.service.position
  for (const side of [-1, 1]) {
    const [back] = trace([x-.041, y+1.65, z+side*1.70], [0,0,side], .24)
    assert.match(back?.object.name ?? '', /Roller_guide_back/)
    close(back.distance, .180)
  }
  for (const [height, part] of [[2.758,/Shutter_lower_seal/], [2.787,/Shutter_aluminum_bottom_bar/], [2.862,/Interlocking_shutter_slat/]]) {
    const [hit] = trace([x+.55, y+height, z], [-1,0,0], 1)
    assert.match(hit?.object.name ?? '', part)
  }
  const pitch = (1.19-.14) / 11
  for (const row of [2, 4, 7]) {
    const mid = 1.43+.07+(row+.5)*pitch
    assert.equal(trace([-.39,mid+.053,-10.1], [0,0,1], 1).length, 0, '百叶间隙通到室内')
    const [blade] = trace([-.39,mid,-10.1], [0,0,1], 1)
    assert.match(blade?.object.name ?? '', /Folded_louver_blades/)
  }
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
  for (const x of [-9.40, 9.40]) {
    ray.ray.origin.x = x
    close(rear-ray.intersectObject(membrane)[0].point.y, .0329)
  }
  for (const x of [-15, -9.64, -9.4, -9.16, 0, 9.16, 9.4, 9.64, 15]) {
    const [coping] = trace([x,11,-9.45], [0,-1,0], 1)
    assert.match(coping?.object.name ?? '', /North_coping/)
    close(coping.point.y, layout.size[1])
  }
  for (const [start, direction] of [
    [[5,10.42,-9.05], [0,0,-1]], [[5,10.42,9.05], [0,0,1]],
    [[15.05,10.42,4.1], [1,0,0]], [[-15.05,10.42,4.1], [-1,0,0]],
  ]) {
    const [upstand] = trace(start, direction, .7)
    assert.equal(upstand?.object.material.name, 'Matte gray roof membrane', '女儿墙内侧有连续防水收边')
  }
})

test('机房楼：北侧两个汇水口均穿过外墙并接到贯通的落水管', () => {
  for (const x of [-9.4, 9.4]) {
    for (const offset of [-.03, 0, .03]) {
      const center = x + offset
      assert.equal(trace([center,10.247,-9.03], [0,0,-1], .756).length, 0, '屋面内侧至管中心')
      assert.equal(trace([center,10.247,-9.786], [0,-1,0], 10.009).length, 0, '管腔贯通两层')
      assert.equal(trace([center,.238,-9.786], [0,-Math.SQRT1_2,-Math.SQRT1_2], .096*Math.SQRT2).length, 0, '底部弯头')
      assert.equal(trace([center,.142,-9.882], [0,0,-1], .17).length, 0, '弯头通到出水口')
    }
    assert.ok(trace([x,6.40,-9.786], [1,0,0], .12).length, '水路两侧有实体管壁')
    assert.ok(trace([x+.33,10.247,-9.22], [0,0,-1], .45).length, '相邻墙板仍封闭')
  }
})

test('机房楼：沿两跑楼梯实测每级踏步、转向平台及二层出口', () => {
  const [floor, upper] = layout.levels
  const rise = (upper-floor)/30
  const stations = [[-12.96,-2.40,floor]]
  for (let step=1; step<15; step++) {
    stations.push([-12.96,-2.53-(step-.5)*.28,floor+step*rise])
  }
  for (const x of [-12.96,-12.37,-11.78]) stations.push([x,-6.99,floor+15*rise])
  for (let step=1; step<15; step++) {
    stations.push([-11.78,-6.45+(step-.5)*.28,floor+(step+15)*rise])
  }
  stations.push([-11.78,-2.38,upper])
  for (const [x,z,height] of stations) {
    const [tread] = trace([x,height+.22,z], [0,-1,0], .25)
    assert.ok(tread, `楼梯在 ${x}, ${z} 连续承托`)
    close(tread.point.y, height)
    assert.equal(trace([x,height+.02,z], [0,1,0], 1.98).length, 0, '步行路径上方净空')
  }
  for (const [center, start, sign, base] of [[-12.96,-2.53,-1,floor], [-11.78,-6.45,1,floor+15*rise]]) {
    for (let step=1; step<=14; step++) {
      const height = base+step*rise
      for (const side of [-.4, .4]) {
        for (const fraction of [.08, .50, .92]) {
          const point = [center+side, height+.20, start+sign*(step-1+fraction)*.28]
          const [hit] = trace(point, [0,-1,0], .24)
          assert.match(hit?.object.name ?? '', /Stair_tread/, '梯梁须承托在踏面以下')
          close(hit.point.y, height)
        }
      }
    }
  }
})

test('机房楼：屋面风罩与检修口实际穿过楼板，检修梯落在二层楼面', () => {
  for (const x of [-4.70, 3.70]) {
    const [cap] = trace([x,9.9,-.49], [0,1,0], 1.2)
    assert.match(cap?.object.name ?? '', /Roof_extract_cowl_folded_top/)
  }
  const [lid] = trace([-12.38,9.9,-8.73], [0,1,0], 1.2)
  assert.match(lid?.object.name ?? '', /Roof_access_hatch_lid/)
  const [floor] = trace([-12.38,5.7,-8.73], [0,-1,0], .7)
  close(floor.point.y, layout.levels[1])
  assert.match(floor.object.material.name, /Sealed interior slab finish/)
  const ladder = new Box3().setFromObject(component('ROOF_ACCESS_LADDER'))
  close(ladder.min.y, layout.levels[1])
  assert.ok(ladder.max.y > 10.30 && ladder.max.y < lid.point.y)
})

test('机房楼：跨过梯井北端的两根护栏保持完整圆管截面', () => {
  for (const level of [5.69, 6.24]) {
    for (const fraction of [.125, .25, .375, .475, .50, .525, .625, .75, .875]) {
      const x = -13.73 + 2.70 * fraction
      const surface = direction => trace([x, level-direction*.1, -7.75], [0,direction,0], .2)
        .find(hit => hit.object.name.startsWith('Stairwell_guard_rail'))
      const top = surface(-1)
      const bottom = surface(1)
      assert.ok(top && bottom, '管壁上下均可测得')
      close(top.point.y-bottom.point.y, .048)
    }
  }
})

test('机房楼：压顶下方四面墙的漆面与背板有明确的前后关系', () => {
  const roof = component('ROOF')
  for (const along of [-5.13, 3.65]) {
    for (const [from, direction] of [
      [[along,10.26,10.1], [0,0,-1]], [[along,10.26,-10.1], [0,0,1]],
      [[16.1,10.26,along], [-1,0,0]], [[-16.1,10.26,along], [1,0,0]],
    ]) {
      const [panel] = trace(from, direction, .9)
      const [backing] = trace(from, direction, .9, roof)
      assert.match(panel?.object.material.name ?? '', /^Powder-coated wall panel/)
      assert.ok(panel.object.material.normalMap && panel.object.geometry.attributes.uv)
      assert.ok(backing && backing.distance-panel.distance > .008, '女儿墙背板应在外板面之后')
    }
  }
})

test('机房楼：层间收边覆盖横缝，人行门中缝密合，楼号板留出窗框', () => {
  for (const [from, direction] of [
    [[2.48,4.98,10], [0,0,-1]], [[2.48,4.98,-10], [0,0,1]],
    [[16,4.98,2.48], [-1,0,0]], [[-16,4.98,2.48], [1,0,0]],
  ]) {
    assert.match(trace(from, direction, .8)[0]?.object.name ?? '', /Inter-storey_drip_flashing/)
  }
  const [x,,z] = layout.entries.walk.position
  for (const y of [.6, 1.45, 2.41]) {
    assert.match(trace([x,y,z+.2], [0,0,-1], .6)[0]?.object.name ?? '', /Meeting_stile_overlap_seal/)
  }
  assert.match(trace([-12.90,7.0,9.9], [0,0,-1], .6)[0]?.object.name ?? '', /Upper_window_mullion/)
})

test('机房楼：检修盖沿铰轴开启，盖板及锁柄避开北侧女儿墙', () => {
  const cover = component('HATCH_COVER')
  assert.equal(cover.parent, component('HATCH_HINGE_AXIS'))
  const original = cover.quaternion.clone()
  const bounds = new Box3()
  try {
    for (let degrees=0; degrees<=90; degrees+=2) {
      cover.rotation.x = degrees*Math.PI/180
      building.updateMatrixWorld(true)
      bounds.setFromObject(cover, true)
      assert.ok(bounds.min.z > -9.264+.025, `${degrees}° 时盖板与北侧内收边净距应大于 25 mm`)
    }
    assert.equal(trace([-12.38,9.90,-8.55], [0,1,0], 2).length, 0, '完全开启时梯口应贯通')
  } finally {
    cover.quaternion.copy(original)
    building.updateMatrixWorld(true)
  }
})

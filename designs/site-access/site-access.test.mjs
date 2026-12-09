import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import test from 'node:test'
import {Box3, Raycaster, Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {
  bottleneck,crossZ,distance,dock,gateZ,loads,metrics,routeIds,routes,routeStatus,
  sweepAngles,sweepAtAngle,sweptRadii,turnCenter,turnPose,vehicle,
} from './data.ts'

const equal=(actual,expected,tolerance=.0001)=>assert.ok(Math.abs(actual-expected)<=tolerance,`${actual} != ${expected}`)

test('both routes react to the vehicle envelope and distinguish dock adjustment from width',()=>{
  assert.equal(routeStatus('west','tall'),'fits')
  assert.equal(routeStatus('east','tall'),'blocked')
  assert.equal(routeStatus('east','low'),'fits')
  assert.equal(distance(bottleneck('east','tall','gate').margin,true),'−0.20 m')
  assert.equal(distance(bottleneck('east','low','gate').margin,true),'+0.14 m')
  equal(bottleneck('west','tall','gate').margin,.80)
  equal(bottleneck('west','tall','turn').margin,.25)
  equal(bottleneck('east','tall','turn').margin,.195)
  for(const route of routeIds){
    const [width,depth,adjustment]=metrics(route,'tall','dock')
    equal(width.margin,.31);equal(depth.margin,4.05);equal(adjustment.margin,.15)
  }
})

test('analytic sweep contains the front and rear of each oriented vehicle throughout the turn',()=>{
  for(const id of routeIds){
    const {x,side,inner,outer,radius}=routes[id]
    const [cx,cz]=turnCenter(id)
    const start=turnPose(id,0),end=turnPose(id,Math.PI/2)
    equal(start.position[0],x)
    equal(end.position[2],crossZ)
    equal(Math.abs(end.yaw),Math.PI/2)
    let outerMeasured=0,innerMeasured=Infinity
    const vertices=[
      [-vehicle.width/2,-vehicle.front],[vehicle.width/2,-vehicle.front],
      [-vehicle.width/2,vehicle.rear],[vehicle.width/2,vehicle.rear],
      [-vehicle.width/2,0],[vehicle.width/2,0],
    ]
    for(let step=0;step<=180;step++){
      const {position,yaw}=turnPose(id,Math.PI*step/360)
      for(const [x0,z0] of vertices){
        const px=position[0]+x0*Math.cos(yaw)+z0*Math.sin(yaw)
        const pz=position[2]-x0*Math.sin(yaw)+z0*Math.cos(yaw)
        const azimuth=Math.atan2(cz-pz,(cx-px)*side)
        const r=Math.hypot(px-cx,pz-cz)
        const band=sweepAtAngle(id,azimuth)
        assert.ok(band,`${id} ${step}° has a sweep interval`)
        assert.ok(r>=band.inner-1e-8&&r<=band.outer+1e-8,`${id} ${step}° outside rendered sweep`)
        outerMeasured=Math.max(outerMeasured,r)
        innerMeasured=Math.min(innerMeasured,r)
      }
    }
    const envelope=sweptRadii(id)
    equal(outerMeasured,envelope.outer)
    equal(innerMeasured,envelope.inner)
    const [i,o,steer]=metrics(id,'tall','turn')
    equal(i.margin,innerMeasured-inner)
    equal(o.margin,outer-outerMeasured)
    equal(steer.required,Math.atan(vehicle.wheelbase/radius)*180/Math.PI)
    const [first,last]=sweepAngles(id)
    assert.ok(first<0&&last>Math.PI/2)
    equal(sweepAtAngle(id,first).inner,sweepAtAngle(id,first).outer)
    equal(sweepAtAngle(id,last).inner,sweepAtAngle(id,last).outer)
  }
})

test('downloaded geometry matches portal openings, truck envelope and dock',async()=>{
  const content=await readFile(new URL('./site-access.glb',import.meta.url))
  const buffer=content.buffer.slice(content.byteOffset,content.byteOffset+content.byteLength)
  globalThis.self=globalThis
  globalThis.createImageBitmap=async blob=>{
    const png=Buffer.from(await blob.arrayBuffer())
    assert.equal(png.toString('ascii',1,4),'PNG')
    return {width:png.readUInt32BE(16),height:png.readUInt32BE(20)}
  }
  const {scene}=await new GLTFLoader().parseAsync(buffer,'')
  const model=scene.getObjectByName('Site_access_sample_m')
  model.updateMatrixWorld(true)
  assert.equal(model.userData.units,'metres')
  for(const id of routeIds){
    const lane=routes[id]
    const gate=model.getObjectByName('Gate_'+id)
    const opening=new Raycaster(new Vector3(lane.x,.60,gateZ),new Vector3(0,1,0))
    const [beam]=opening.intersectObject(gate,true)
    equal(beam.point.y,lane.height)
    opening.ray.origin.y=1.85
    opening.ray.direction.set(1,0,0)
    equal(opening.intersectObject(gate,true)[0].point.x-lane.x,lane.width/2)
    opening.ray.direction.set(-1,0,0)
    equal(lane.x-opening.intersectObject(gate,true)[0].point.x,lane.width/2)
    const bend=model.getObjectByName('Turn_'+id)
    assert.equal(bend.userData.insideCurbRadius,lane.inner)
    assert.equal(bend.userData.outsideCurbRadius,lane.outer)
  }
  const truck=model.getObjectByName('Vehicle')
  const box=new Box3().setFromObject(truck)
  equal(box.max.x-box.min.x,vehicle.width)
  equal(box.max.z-box.min.z,vehicle.front+vehicle.rear)
  equal(box.max.y,loads.tall.height)
  const ware=model.getObjectByName('Dock_D1')
  const bumper=new Box3().setFromObject(ware.getObjectByName('Laminated_rubber_dock_buffer'))
  equal(bumper.max.z,dock.bumperZ)
  assert.ok(ware.getObjectByName('Folded_resting_leveller_lip'))
  assert.ok(model.getObjectByName('Continuous_asphalt_yard').material.normalMap.image.width>0)
})

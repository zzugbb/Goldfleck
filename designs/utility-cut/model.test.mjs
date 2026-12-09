import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import test from 'node:test'
import {Raycaster,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {bays,buildings,depthText,entryAConnection,inspectionBay,inspectionBays,roadResult,routes,wellIds,wells} from './data.ts'
import {buildSite} from './model.ts'

test('road scopes and pipe crowns match the register',()=>{
  assert.deepEqual(roadResult('west'),['backbone','entryA'])
  assert.deepEqual(roadResult('east'),['backbone','entryB','rain'])
  assert.equal(depthText('backbone'),'0.88–1.10 m')
  assert.equal(depthText('entryA'),'1.02 m')
  assert.equal(depthText('rain'),'1.63–1.76 m')
  assert.equal(depthText('entryB'),'待核实')
  assert.equal(routes.entryB.pipes,null)
  assert.equal(inspectionBay({type:'well',id:'r01'},'east'),'middle')
  assert.equal(inspectionBay({type:'route',id:'entryA'},'east'),'west')
  assert.deepEqual(inspectionBays({type:'route',id:'backbone'},'west'),['west','middle','east'])
  assert.deepEqual(inspectionBays({type:'route',id:'rain'},'east'),['middle','east'])
})

test('registered pipe ends meet real wall openings and pavement fits each cover',()=>{
  const scene=buildSite()
  scene.updateMatrixWorld(true)
  const sections=[
    ['Well_t01','East wall with cast entries','backbone',0,[1,0,0]],
    ['Well_t02','West wall with cast entries','backbone',1,[-1,0,0]],
    ['Well_t01','North chamber wall','entryA',0,[0,0,-1]],
    ['Building_A','Punched foundation entry face','entryA',1,[0,0,1]],
    ['Well_r01','East wall with cast entries','rain',0,[1,0,0]],
    ['Well_r02','West wall with cast entries','rain',1,[-1,0,0]],
  ]
  for(const [container,name,route,index,out] of sections){
    const face=scene.getObjectByName(container).getObjectByName(name)
    assert.ok(face,name)
    for(const {points,radius} of routes[route].pipes){
      const direction=new Vector3(...out)
      const source=new Vector3(...points[index]).addScaledVector(direction,.45)
      const trace=new Raycaster(source,direction.clone().negate(),0,.53)
      assert.equal(trace.intersectObject(face).length,0,container+' '+route+' bore')
      source.y+=radius+.055
      assert.ok(trace.intersectObject(face).length>0,container+' '+route+' solid margin')
    }
  }
  for(const id of wellIds){
    const well=wells[id]
    const paving=scene.getObjectByName('Ground_'+well.bay).getObjectByName('Paving around actual cover openings')
    const origin=new Vector3(well.x,1,well.z)
    const trace=new Raycaster(origin,new Vector3(0,-1,0),0,2)
    assert.equal(trace.intersectObject(paving).length,0,id+' cover opening')
    origin.z+=.69
    assert.ok(trace.intersectObject(paving).length>0,id+' asphalt adjacent to cover')
    const wellModel=scene.getObjectByName('Well_'+id)
    assert.ok(wellModel.getObjectByName('Section_face_'+id).children.length>=3)
    if(well.kind==='rain'){
      const channel=wellModel.getObjectByName('Concave formed rain channel')
      const probe=new Raycaster(new Vector3(well.x,0,well.z),new Vector3(0,-1,0),0,3)
      const [contact]=probe.intersectObject(channel)
      assert.ok(contact,id+' open rain channel')
      assert.ok(Math.abs(contact.point.y-(routes.rain.pipes[0].points[id==='r01'?0:1][1]-.181*.83))<.002)
    }
  }
})

test('A ducts pass through the entire foundation and the B cut exposes concrete alone',()=>{
  const scene=buildSite()
  const terrain=scene.getObjectByName('Terrain')
  terrain.remove(terrain.getObjectByName('Ground_east'))
  scene.updateMatrixWorld(true)
  const foundation=scene.getObjectByName('Foundation_A')
  const buildingB=scene.getObjectByName('Foundation_B')
  const intoBuilding=new Vector3(0,0,-1)
  for(const {points} of routes.entryA.pipes){
    const [x,y,z]=points[1]
    assert.ok(z<entryAConnection.z-entryAConnection.wall)
    const probe=new Raycaster(new Vector3(x,y,entryAConnection.z+.25),intoBuilding,0,.68)
    assert.deepEqual(probe.intersectObject(foundation),[],'clear through steel sleeve and concrete wall')
    probe.ray.origin.y+=.13
    assert.ok(probe.intersectObject(foundation).some(hit=>hit.object.name==='Punched foundation entry face'))
  }
  const probe=new Raycaster(new Vector3(buildings.b.x,-.8,-3.8),intoBuilding,0,.84)
  assert.deepEqual(probe.intersectObject(terrain),[],'no soil face at the B foundation')
  const [face]=probe.intersectObject(buildingB)
  assert.ok(Math.abs(face.point.z-(buildings.b.z+buildings.b.depth/2))<.001)
})

test('downloaded GLB retains reusable nodes and excludes the plan-only route',async()=>{
  const source=await readFile(new URL('./campus-utilities.glb',import.meta.url))
  const buffer=source.buffer.slice(source.byteOffset,source.byteOffset+source.byteLength)
  globalThis.self=globalThis
  globalThis.createImageBitmap=async blob=>{
    const png=Buffer.from(await blob.arrayBuffer())
    assert.equal(png.toString('ascii',1,4),'PNG')
    return {width:png.readUInt32BE(16),height:png.readUInt32BE(20)}
  }
  const {scene}=await new GLTFLoader().parseAsync(buffer,'')
  const model=scene.getObjectByName('Underground_Utility_Check_m')
  assert.equal(model.userData.units,'metres')
  assert.ok(model.getObjectByName('Building_A'))
  assert.ok(model.getObjectByName('Building_B'))
  for(const id of Object.keys(bays))assert.ok(model.getObjectByName('Ground_'+id))
  for(const id of wellIds){
    const w=model.getObjectByName('Well_'+id)
    assert.deepEqual(w.position.toArray(),[wells[id].x,0,wells[id].z])
    assert.ok(w.getObjectByName('Cover_'+id))
    assert.ok(w.getObjectByName('Section_face_'+id))
  }
  for(const id of ['backbone','entryA','rain']){
    const branch=model.getObjectByName('Pipe_'+id)
    assert.equal(branch.userData.asset,routes[id].code)
    assert.equal(branch.children.filter(child=>child.name.startsWith('Hollow_bore_wall')).length,routes[id].pipes.length)
  }
  assert.equal(model.getObjectByName('Pipe_entryB'),undefined)
  for(const name of ['Paving_around_actual_cover_openings','Exposed_compacted_fill','Precast_base','Concrete_entrance_step']){
    const finish=model.getObjectByName(name).material
    assert.ok(finish.map.image.width>0,name+' has a baked color map')
    assert.ok(finish.normalMap.image.height>0,name+' has a baked relief map')
  }
})

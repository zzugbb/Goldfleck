import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { Box3, Raycaster, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { evaluate, feedIds, feeds, label, racks, sources, terminals, trails } from './data.ts'
import { buildComparison, routeGeometry } from './model.ts'

test('三种工况从上游端点推出每条馈线和每柜结果',()=>{
  const cases=[
    [null,[true,true,true,true],['dual','dual'],{dual:2,single:0,off:0}],
    ['s1',[false,true,false,false],['single','off'],{dual:0,single:1,off:1}],
    ['s2',[true,false,true,true],['single','dual'],{dual:1,single:1,off:0}],
  ]
  for(const [outage,powered,status,counts] of cases){
    const result=evaluate(outage)
    assert.deepEqual(feedIds.map(id=>result.powered[id]),powered)
    assert.deepEqual(result.results.map(rack=>rack.status),status)
    assert.deepEqual(result.results.map(rack=>rack.upstream),[['s1','s2'],['s1']])
    assert.deepEqual(result.counts,counts)
  }
  assert.deepEqual(evaluate('s1').results[0].live,['r1b'])
  assert.deepEqual(evaluate('s2').results[0].live,['r1a'])
})

test('四条连续馈线避开其他线路、桥架边梁和支撑钢件',()=>{
  const root=buildComparison()
  root.updateMatrixWorld(true)
  const obstacles=[]
  root.traverse(item=>{
    if(item.isMesh&&/^(formed ladder side rail|folded ladder rail lip|cable ladder rung|cantilever ladder bracket|ladder turnout support arm|folded steel support post|turnout support mounting plate)$/i.test(item.name))
      obstacles.push([item.name,new Box3().setFromObject(item)])
  })
  const sampled=feedIds.map(id=>{
    const {curve,geometry}=routeGeometry(id)
    geometry.dispose()
    const points=curve.getSpacedPoints(Math.ceil(curve.getLength()/.006))
    for(const [name,bounds] of obstacles){
      const gap=Math.min(...points.map(point=>bounds.distanceToPoint(point)))-feeds[id].radius
      assert.ok(gap>.001,id+' / '+name+' / '+gap)
    }
    return {id,points}
  })
  for(const [i,a] of sampled.entries())for(const b of sampled.slice(i+1)){
    let distance=Infinity
    for(const p of a.points)for(const q of b.points)distance=Math.min(distance,p.distanceToSquared(q))
    assert.ok(Math.sqrt(distance)-feeds[a.id].radius-feeds[b.id].radius>.065,a.id+' / '+b.id)
  }
})

test('俯视默认镜头下四条横向馈线有独立的投影间距',()=>{
  const {center,eye}=trails.plan
  const view=new Vector3(...eye).sub(new Vector3(...center)).normalize()
  // The straight portions share the world X direction. Compare normal to that direction in the image plane.
  const normal=new Vector3().crossVectors(view,new Vector3(1,0,0)).normalize()
  const projected=feedIds.map(id=>{
    const {level,lane,radius}=feeds[id]
    return {id,center:new Vector3(0,level,lane).dot(normal),radius}
  })
  for(const [i,a] of projected.entries())for(const b of projected.slice(i+1)){
    const gap=Math.abs(a.center-b.center)-a.radius-b.radius
    assert.ok(gap>.038,a.id+' / '+b.id+' projection gap '+gap)
  }
})

test('柜顶落线板开孔、密封压盖和护套与实际端头对齐',()=>{
  const root=buildComparison()
  root.updateMatrixWorld(true)
  const down=new Vector3(0,-1,0)
  for(const id of feedIds){
    const [ax,ay,az]=terminals[id].board, [bx,by,bz]=terminals[id].rack
    const f=feeds[id]
    const board=root.getObjectByName('Source_'+sources[f.source].code)
    const rack=root.getObjectByName('Rack_'+racks[f.rack].code)
    const plate=board.getObjectByName('Punched AC landing plate')
    const cableRoof=rack.children.find(item=>item.name==='Rack graphite steel')
    const {curve,geometry}=routeGeometry(id)
    geometry.dispose()
    assert.ok(curve.getPoint(0).distanceTo(new Vector3(ax,ay-.042,az))<1e-7)
    assert.ok(curve.getPoint(1).distanceTo(new Vector3(bx,by-.025,bz))<1e-7)
    assert.equal(new Raycaster(new Vector3(ax,ay+.05,az),down,0,.07).intersectObject(plate).length,0)
    assert.equal(new Raycaster(new Vector3(bx,by,bz),down,0,.077).intersectObject(cableRoof).length,0)
    assert.ok(new Raycaster(new Vector3(ax+.049,ay+.05,az),down,0,.07).intersectObject(plate).length>0)
    assert.ok(new Raycaster(new Vector3(bx,by,bz-.058),down,0,.077).intersectObject(cableRoof).length>0)
    const gland=board.children.find(item=>item.name==='Compression seal'&&Math.abs(item.getWorldPosition(new Vector3()).x-ax)<1e-7)
    assert.ok(gland&&Math.abs(gland.getWorldPosition(new Vector3()).z-az)<1e-7)
  }
})

test('下载件保留两柜、四条馈线以及四组柜后 PDU 和电源线',async()=>{
  const bytes=await readFile(new URL('./comparison.glb',import.meta.url))
  const {scene}=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'')
  scene.updateMatrixWorld(true)
  for(const id of feedIds){
    const f=feeds[id], code=racks[f.rack].code
    const route=scene.getObjectByName('Feed_'+id)
    assert.equal(route.userData.source,sources[f.source].code)
    assert.equal(route.userData.destination,label(id))
    for(const name of ['PDU_'+code+'_'+f.side+'_Display','Jacket_'+id,'Inlet_'+code+'_'+f.side,'Cords_'+code+'_'+f.side])
      assert.ok(scene.getObjectByName(name),name)
    assert.ok(scene.getObjectByName('Rack_'+code).getWorldPosition(new Vector3()).distanceTo(new Vector3(racks[f.rack].x,0,0))<1e-6)
  }
})

test('配电柜百叶和柜后 PDU 插座都有实体开孔，插头与线身材质独立',()=>{
  const root=buildComparison()
  root.updateMatrixWorld(true)
  const towardPanel=new Vector3(0,0,-1)
  for(const source of Object.values(sources)){
    const door=root.getObjectByName('Source_'+source.code).getObjectByName('Punched switchboard door')
    const origin=new Vector3(source.x-.098,.344,source.z+.376)
    assert.equal(new Raycaster(origin,towardPanel,0,.044).intersectObject(door).length,0)
    origin.y+=.011
    assert.ok(new Raycaster(origin,towardPanel,0,.044).intersectObject(door).length>0)
  }
  for(const id of feedIds){
    const f=feeds[id], rack=racks[f.rack]
    const [x,,z]=terminals[id].rack
    const pdu=root.getObjectByName('PDU_'+rack.code+'_'+f.side)
    const face=pdu.getObjectByName('Rack graphite steel')
    const origin=new Vector3(x,1.732,z+.025)
    assert.equal(new Raycaster(origin,towardPanel,0,.016).intersectObject(face).length,0,id+' outlet recess')
    origin.x+=.024
    assert.ok(new Raycaster(origin,towardPanel,0,.016).intersectObject(face).length>0,id+' outlet edge')
    const cords=root.getObjectByName('Cords_'+rack.code+'_'+f.side)
    assert.ok(cords.getObjectByName('Molded power connector body'),id+' plug')
    assert.ok(cords.getObjectByName('Insulated cable graphite'),id+' cord')
  }
})

import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import test from 'node:test'
import {addressLabels,buildingIds,floors,markersFor,nodeId,parentPlace,rackPoint,racks,roomCode,selectAlerts,walk} from './data.ts'

const campus={level:'campus'}

test('同名机柜按完整地址区分，搜索和状态筛选可组合',()=>{
  const sameName=selectAlerts('R03','open',campus)
  assert.deepEqual(sameName.map(alert=>alert.id),['AL-241','AL-238'])
  assert.deepEqual(sameName.map(alert=>addressLabels(alert.location)),[
    ['A 栋','2F','A-201','R03'],
    ['B 栋','1F','B-101','R03'],
  ])
  assert.deepEqual(selectAlerts('A 栋 › 2F › A-201 › R03','all',campus).map(alert=>alert.id),['AL-241'])
  assert.deepEqual(selectAlerts('B-101','open',campus).map(alert=>alert.id),['AL-238'])
  assert.deepEqual(selectAlerts('','resolved',campus).map(alert=>alert.id),['AL-226','AL-219'])
  assert.equal(selectAlerts('R03','resolved',campus).length,0)
  assert.deepEqual(selectAlerts('R03','open',{level:'building',building:'b'}).map(alert=>alert.id),['AL-238'])
})

test('两条定位路径和机房标记使用相同的机柜标识',()=>{
  for(const {location} of selectAlerts('R03','open',campus)){
    const rack={level:'rack',...location}
    assert.deepEqual(walk(rack).map(item=>item.label),['园区总览',...addressLabels(location)])
    const room=parentPlace(rack)
    assert.equal(room.level,'room')
    const marker=markersFor(room).find(candidate=>candidate.key===nodeId(location))
    assert.deepEqual(marker.place,rack)
    assert.deepEqual(markersFor(rack),[marker])
    assert.equal(parentPlace(parentPlace(room)).level,'building')
  }
})

test('导出的 GLB 可按位置找到每个机柜，孔格是模型几何',async()=>{
  const binary=await readFile(new URL('./asset-locator.glb',import.meta.url))
  assert.equal(binary.toString('ascii',0,4),'glTF')
  const json=JSON.parse(binary.toString('utf8',20,20+binary.readUInt32LE(12)))
  const nodes=new Map(json.nodes.map((node,index)=>[node.name,{...node,index}]))
  function child(parent,name){
    const item=nodes.get(name)
    assert.ok(item,name)
    assert.ok(parent.children.includes(item.index),name+' 找不到父节点')
    return item
  }

  const asset=nodes.get('Asset_locator_campus_m')
  const positions=new Set()
  for(const building of buildingIds){
    const structure=child(asset,'Building_'+building)
    for(const floor of floors){
      const storey=child(structure,'Floor_'+building+'_'+floor)
      const interior=child(storey,'Interior_'+building+'_'+floor)
      const room=child(interior,'Room_'+roomCode(building,floor).replace('-','_'))
      for(const rack of racks){
        const location={building,floor,rack}
        const exported=child(room,'Rack_'+nodeId(location))
        assert.deepEqual(exported.extras,{...location,room:roomCode(building,floor)})
        const coords=[0,1,2].map(axis=>[structure,storey,room,exported].reduce(
          (value,node)=>value+(node.matrix?.[12+axis]??0),0,
        ))
        assert.ok(coords.every((value,axis)=>Math.abs(value-rackPoint(location)[axis])<.00001),exported.name)
        positions.add(coords.join('/'))
        const meshIndex=exported.children.map(index=>json.nodes[index]).find(node=>node.name.startsWith('Continuous open mesh')).mesh
        const vertices=json.meshes[meshIndex].primitives[0].attributes.POSITION
        assert.ok(json.accessors[vertices].count>5000,'确认门板使用真实分格几何')
      }
    }
  }
  assert.equal(positions.size,32)
})

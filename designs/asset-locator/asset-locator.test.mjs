import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import test from 'node:test'
import {sn4700Port} from '../hybrid-room/model.ts'
import {
  addressLabels,buildingIds,cabinetDepth,coldAisleWidth,floors,markersFor,nodeId,parentPlace,rackPoint,racks,
  roomCode,sampleUplink,selectAlerts,walk,
} from './data.ts'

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
  const [uplink]=selectAlerts('B-201 R06','resolved',campus)
  assert.deepEqual(uplink.location,sampleUplink.location)
  assert.match(uplink.reading,/U38 端口 31/)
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
  function localPosition(node){
    return node.matrix?.slice(12,15)??node.translation??[0,0,0]
  }
  function coordinates(...hierarchy){
    const positions=hierarchy.map(localPosition)
    return [0,1,2].map(axis=>positions.reduce((value,point)=>value+point[axis],0))
  }

  const asset=nodes.get('Asset_locator_campus_m')
  const positions=new Set()
  for(const building of buildingIds){
    const structure=child(asset,'Building_'+building)
    for(const floor of floors){
      const storey=child(structure,'Floor_'+building+'_'+floor)
      const interior=child(storey,'Interior_'+building+'_'+floor)
      const room=child(interior,'Room_'+roomCode(building,floor).replace('-','_'))
      const partitions=child(room,'Partitions_'+building+'_'+floor)
      const threshold=partitions.children.map(index=>json.nodes[index]).find(node=>node.name==='Room doorway threshold')
      const expected=coordinates(structure,storey,room,partitions,threshold)
      expected[1]+=.009
      const [{anchor}]=markersFor({level:'floor',building,floor})
      assert.ok(expected.every((coordinate,axis)=>Math.abs(coordinate-anchor[axis])<.00001),'机房标注落在门槛上沿')
      const fronts=rackPoint({building,floor,rack:'R01'})[2]-rackPoint({building,floor,rack:'R05'})[2]
      assert.ok(Math.abs(fronts-cabinetDepth-coldAisleWidth)<.00001,'两排机柜间距对应标称冷通道净宽')
      for(const rack of racks){
        const location={building,floor,rack}
        const exported=child(room,'Rack_'+nodeId(location))
        assert.deepEqual(exported.extras,{...location,room:roomCode(building,floor)})
        const coords=coordinates(structure,storey,room,exported)
        assert.ok(coords.every((value,axis)=>Math.abs(value-rackPoint(location)[axis])<.00001),exported.name)
        positions.add(coords.join('/'))
        const front=child(exported,'Front_door_'+nodeId(location))
        const rear=child(exported,'Rear_door_'+nodeId(location))
        const parts=node=>node.children.map(index=>json.nodes[index])
        const geometries=[
          parts(front).find(node=>node.name==='Continuous open mesh of front door'),
          parts(rear).find(node=>node.name==='Continuous open mesh of rear doors'),
        ]
        for(const {mesh} of geometries){
          const vertices=json.meshes[mesh].primitives[0].attributes.POSITION
          assert.ok(json.accessors[vertices].count>5000,'确认前后门板使用开孔几何')
        }
        assert.ok(parts(front).some(node=>node.name==='Identity plaque '+rack))
        if(building==='a'){
          const compute=parts(exported).find(node=>node.name==='Compute_equipment')
          assert.equal(parts(compute).filter(node=>node.name==='Recessed four-unit chassis fascia').length,8)
          assert.ok(!parts(exported).some(node=>node.name==='Network_equipment'))
        }else{
          const network=parts(exported).find(node=>node.name==='Network_equipment')
          assert.deepEqual(parts(network).filter(node=>node.name.startsWith('SN4700_U')).map(node=>node.extras),[
            {unit:34,ports:32,fans:6},{unit:38,ports:32,fans:6},
          ])
          const selectedSwitch=parts(network).find(node=>node.name==='SN4700_U'+sampleUplink.unit)
          const optic=parts(selectedSwitch).find(node=>node.name==='Optical_uplink_QSFP_DD_'+sampleUplink.port)
          assert.deepEqual(localPosition(optic),sn4700Port(sampleUplink.port))
          const fiber=parts(optic).find(node=>node.name==='Duplex LC fiber to cabinet roof opening')
          const opening=parts(exported).find(node=>node.name===fiber.extras.exit)
          const [endX,endY,endZ]=localPosition(optic).map((value,index)=>value+fiber.extras.end[index])
          assert.ok(Math.abs(endX-localPosition(opening)[0])<.349/2,'光纤落点位于开孔宽度内')
          assert.ok(Math.abs(endZ-localPosition(opening)[2])<.0075,'光纤落点位于毛刷槽内')
          assert.ok(endY+localPosition(selectedSwitch)[1]>localPosition(opening)[1],'光纤穿出顶板')
          for(const feed of ['A','B']){
            const pdu=parts(network).find(node=>node.name==='Rear_vertical_PDU_'+feed)
            const input=feed==='B'&&floor===1&&rack==='R03'?'lost':'available'
            assert.deepEqual(pdu.extras,{feed,input})
            assert.equal(parts(network).filter(node=>node.name==='Switch-to-PDU '+feed+' cord').length,2)
          }
          assert.ok(!parts(exported).some(node=>node.name==='Compute_equipment'))
        }
      }
    }
  }
  assert.equal(positions.size,32)
})

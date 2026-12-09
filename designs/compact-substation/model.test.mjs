import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import test from 'node:test'
import {Box3,Raycaster,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'

// In this geometry test the loader only needs the size of each embedded PNG.
globalThis.self=globalThis
globalThis.createImageBitmap=async blob=>{
  const header=new DataView(await blob.slice(0,24).arrayBuffer())
  assert.equal(header.getUint32(0),0x89504e47)
  return {width:header.getUint32(16),height:header.getUint32(20),close(){}}
}
const file=await readFile(new URL('./terra-6c.glb',import.meta.url))
const model=await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength),'')
const root=model.scene.getObjectByName('TERRA_6C')

test('箱变 GLB 以米为单位，落地原点和外廓可直接用于园区布置',()=>{
  assert.ok(root.userData.meters)
  assert.equal(root.userData.asset_anchor,'base-centre')
  const box=new Box3().setFromObject(root,true)
  const size=box.getSize(new Vector3()).toArray()
  const center=box.getCenter(new Vector3())
  assert.deepEqual(size.map(m=>Math.round(m*1000)),[2734,1997,1534])
  assert.ok(Math.abs(center.x)<1e-5&&Math.abs(center.z)<1e-5)
  assert.ok(Math.abs(box.min.y)<1e-5)
})

test('检修门、百叶、顶盖和混凝土底座在导出件中保留独立节点',()=>{
  assert.ok(root.getObjectByName('CONCRETE_PLINTH'))
  assert.ok(root.getObjectByName('FOLDED_ROOF'))
  const doors=root.getObjectByName('END_ACCESS_DOORS')
  assert.ok(doors.getWorldPosition(new Vector3()).x>1.30)
  assert.equal(doors.children.filter(node=>node.name.startsWith('Closed_access_door_leaf')).length,2)
  const vent=root.getObjectByName('VENTILATED_LONG_SIDE')
  assert.ok(vent.getWorldPosition(new Vector3()).z>.70)
  for(const id of [1,2]){
    const strip=vent.getObjectByName('VENT_LOUVRE_'+id)
    assert.equal(strip.children.filter(node=>node.name.startsWith('Downward_facing_pressed_louvre_blade')).length,13)
  }
})

test('端面门锁的锁梁穿入真实开孔，锁扣接在门板上的安装件',()=>{
  root.updateWorldMatrix(true,true)
  const doors=root.getObjectByName('END_ACCESS_DOORS')
  const hardware=doors.getObjectByName('DOOR_HARDWARE')
  const eye=hardware.getObjectByName('Perforated_hasp_eye')
  const tongue=hardware.getObjectByName('Hasp_folded_tongue')
  const shackle=hardware.getObjectByName('Bent_padlock_shackle')
  const lock=hardware.getObjectByName('Padlock_body')
  const bore=eye.getWorldPosition(new Vector3())
  const down=new Vector3(0,-1,0)
  const sample=offset=>new Raycaster(bore.clone().add(new Vector3(offset,.02,0)),down)
  assert.equal(sample(0).intersectObject(eye).length,0,'锁扣中心为开孔')
  assert.ok(sample(.007).intersectObject(eye).length>0,'锁扣孔周围有钢件')
  assert.ok(sample(0).intersectObject(shackle).length>0,'锁梁沿开孔位置穿入')
  assert.ok(new Box3().setFromObject(eye,true).intersectsBox(new Box3().setFromObject(tongue,true)))
  assert.ok(new Box3().setFromObject(shackle,true).intersectsBox(new Box3().setFromObject(lock,true)))
})

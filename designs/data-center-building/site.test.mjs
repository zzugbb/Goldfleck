import assert from 'node:assert/strict'
import test from 'node:test'
import { Box3, Raycaster, Vector3 } from 'three'
import layout from './layout.json' with { type: 'json' }
import { demoGround } from './scene.ts'

test('机房楼：入口坡脚接到铺装，门前留出平坡台，步道分缝低于板面', () => {
  const site = demoGround()
  site.updateMatrixWorld(true)
  const ray = new Raycaster(new Vector3(),new Vector3(0,-1,0))
  function height(x,z) {
    ray.ray.origin.set(x,1,z)
    const hit = ray.intersectObject(site)[0]
    assert.ok(hit,`missing surface at ${x}, ${z}`)
    return hit.point.y
  }
  const [x,y,z] = layout.entries.walk.position
  for (const side of [-1,1]) {
    for (const depth of [.14,.75,1.65]) {
      let last = height(x+side*3.51,z+depth)
      assert.ok(Math.abs(last)<.001)
      for (let i=1; i<=70; i++) {
        const next = height(x+side*(3.51-i*.05),z+depth)
        assert.ok(next>=last-.0001 && next-last<.0041)
        last=next
      }
      assert.ok(Math.abs(last-y)<.011)
      assert.ok(Math.abs(last-height(x+side,z+depth))<.0001)
    }
  }
  const [sx,sy,sz] = layout.entries.service.position
  for (const offset of [-1.76,0,1.76]) {
    assert.ok(Math.abs(height(sx+.03,sz+offset)-sy)<.004)
    assert.ok(Math.abs(height(sx+3.188,sz+offset))<.001)
    assert.ok(Math.abs(height(sx+3.20,sz+offset))<.001)
  }
  const apron = new Box3().setFromObject(site.getObjectByName('Equipment apron and side flares'))
  const markings = site.children.filter(item=>item.name==='Service road marking')
  assert.ok(markings.length)
  for (const mark of markings) assert.equal(apron.intersectsBox(new Box3().setFromObject(mark)),false)
  ray.ray.origin.set(sx+3.12,1,sz-2.76)
  const flush = ray.intersectObject(site).filter(hit=>Math.abs(hit.point.y)<.0001)
  assert.equal(new Set(flush.map(hit=>hit.object)).size,1)
  assert.ok(height(2,11.225)<height(2,11.245)-.005)
})

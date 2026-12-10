import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { Box3, Raycaster, Texture, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import d from './dimensions.json' with { type:'json' }
import palletJack from '../pallet-jack/dimensions.json' with { type:'json' }
import { opening, radius, tread, rollerAt, comparisonPosition } from './rolling.ts'

globalThis.self = globalThis
const loader = new GLTFLoader()
loader.register(() => ({ name:'SkipImages', loadTexture:() => Promise.resolve(new Texture()) }))
const patterns = ['transverse','longitudinal']

async function model(pattern) {
  const file = await readFile(new URL(`./drain-${pattern}.glb`,import.meta.url))
  const { scene } = await loader.parseAsync(file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength),'')
  scene.updateMatrixWorld(true)
  return scene
}

const close = (value, expected, delta=.00025) =>
  assert.ok(Math.abs(value-expected) <= delta,`${value} vs ${expected}`)
const [transverse,longitudinal] = await Promise.all(patterns.map(model))

for (const [index, scene] of [transverse,longitudinal].entries()) {
  const pattern = patterns[index]
  test(`${pattern} GLB 米制外廓、实际通槽和出水内孔`, () => {
    const root = scene.getObjectByName('TRENCH_DRAIN_S200K')
    assert.equal(root.userData.pattern,pattern)
    const body = root.getObjectByName('CHANNEL_BODY')
    const bodyBox = new Box3().setFromObject(body,true)
    const size = bodyBox.getSize(new Vector3())
    close(size.x,d.channel.length)
    close(size.z,d.channel.width)
    close(bodyBox.min.y,-d.channel.depth)
    const grates = ['GRATE_01','GRATE_02'].map(name => root.getObjectByName(name))
    for (const [i, grate] of grates.entries()) {
      close(grate.position.x,i===0 ? -.25 : .25)
      const coverBox = new Box3().setFromObject(grate,true)
      close(coverBox.max.y,0,.002)
      const coverSize = coverBox.getSize(new Vector3())
      close(coverSize.x,d.grate.length,.0015)
      close(coverSize.z,d.grate.width)
    }
    const outlet = root.getObjectByName('END_OUTLET')
    const outletBox = new Box3().setFromObject(outlet,true)
    close(outletBox.max.x,d.outlet.end)
    const ray = (origin,direction) => new Raycaster(new Vector3(...origin),new Vector3(...direction))
    const bore = outlet.getWorldPosition(new Vector3()).y
    assert.equal(ray([.75,bore,0],[-1,0,0]).intersectObject(outlet,true).length,0)
    assert.ok(ray([.75,bore+.055,0],[-1,0,0]).intersectObject(outlet,true).length>0)
    const probe = d.patterns[pattern].probeX
    const probes = pattern === 'transverse' ? [[probe,0],[-.25,-.079],[-.25,.079]] : [[probe,.010],[probe,.090],[probe,-.090]]
    for (const [x,z] of probes) {
      const [hit] = ray([x,.1,z],[0,-1,0]).intersectObject(root,true)
      assert.ok(hit,`漏接沟体 ${x}, ${z}`)
      assert.equal(hit.object.parent,body,`槽孔被 ${hit.object.name} 堵住于 ${x}, ${z}`)
      assert.ok(hit.point.y < -.15)
    }
    const [web] = ray([probe+.023,.1,pattern==='longitudinal' ? .010 : 0],[0,-1,0]).intersectObject(root,true)
    assert.ok(web && web.point.y > -.002,'两条孔之间应有顶面承托')
  })
}

test('同一承载轮的方向、格栅与铺面高差使用同一几何口径', () => {
  close(radius,palletJack.loadDiameter/2)
  close(tread,.064)
  close(opening('transverse','across').seat,.023)
  close(opening('longitudinal','across').seat,.0145)
  close(opening('longitudinal','along').seat,.026)
  const dropFromEnds = .041-Math.sqrt(.041**2-.009**2)
  close(opening('transverse','along').sink,dropFromEnds,1e-9)
  close(rollerAt('transverse','along',0,comparisonPosition('transverse','along')).y,radius-dropFromEnds)
  close(rollerAt('longitudinal','along',0,comparisonPosition('longitudinal','along')).y,radius)
  for (const pattern of patterns) {
    close(rollerAt(pattern,'across',.006,0).y,radius+.006)
    close(rollerAt(pattern,'across',.006,50).y,radius)
    close(rollerAt(pattern,'across',.006,100).y,radius+.006)
    for (const direction of ['across','along']) {
      for (let percent=0;percent<=100;percent++) {
        assert.ok(rollerAt(pattern,direction,.006,percent).y > .039)
      }
    }
  }
})

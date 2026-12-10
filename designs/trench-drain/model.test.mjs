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
    close(bore-d.outlet.bore/2,-d.channel.invert)
    assert.equal(ray([.75,bore,0],[-1,0,0]).intersectObject(outlet,true).length,0)
    assert.ok(ray([.75,bore+.055,0],[-1,0,0]).intersectObject(outlet,true).length>0)
    const pipeWall = ray([.59,bore,.17],[0,0,-1]).intersectObject(outlet,true)[0]
    const bellWall = ray([.525,bore,.17],[0,0,-1]).intersectObject(outlet,true)[0]
    close(pipeWall.point.z,d.outlet.pipeDiameter/2)
    assert.ok(bellWall.point.z > pipeWall.point.z+.004,'承口应包在短管外')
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

  test(`${pattern} 锁扣位于凹口内，支承不遮住外排槽孔`, () => {
    const grate = scene.getObjectByName('GRATE_01')
    const down = (x,z) => new Raycaster(new Vector3(x,.02,z),new Vector3(0,-1,0))
    for (const x of [-.375,-.125]) {
      const [release] = down(x+.0065,.105).intersectObject(grate,true)
      assert.ok(release && release.point.y < -.005 && release.point.y > -.009,'释放片应在凹口内')
      assert.equal(down(x,-.115).intersectObject(grate,true).length,0,'对边应为护边凸耳留口')
      const [lug] = down(x,-.115).intersectObject(scene.getObjectByName('EDGE_RAILS'),true)
      close(lug.point.y,-.016,.001)
    }
    const [x,z] = pattern === 'transverse' ? [-.25,.101] : [-.225,.093]
    assert.equal(down(x,z).intersectObject(grate,true).length,0)
    const side = new Raycaster(new Vector3(-.3,-.031,.18),new Vector3(0,0,-1))
    assert.equal(side.intersectObject(scene.getObjectByName('CHANNEL_BODY'),true).length,0,
      '铸铁护边外表面应高于槽体，避免同面闪烁')
  })
}

test('同一承载轮的方向、格栅与铺面高差使用同一几何口径', () => {
  close(radius,palletJack.loadDiameter/2)
  close(tread,.064)
  close(opening('transverse','across').seat,.016)
  close(opening('longitudinal','across').seat,.0145)
  close(opening('longitudinal','along').seat,.014)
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

test('轮心停在所选槽中心，踏面宽度内的相邻槽口不计作金属', () => {
  const onCover = (scene,x,z) => new Raycaster(new Vector3(x,.05,z),new Vector3(0,-1,0))
    .intersectObject(scene.getObjectByName('GRATE_01'),true).length > 0
  const fromPattern = (pattern,direction) => rollerAt(pattern,direction,0,comparisonPosition(pattern,direction))
  const transverseAcross = fromPattern('transverse','across')
  const longitudinalAcross = fromPattern('longitudinal','across')
  const longitudinalAlong = fromPattern('longitudinal','along')
  close(longitudinalAcross.z,-.01,1e-9)
  assert.equal(onCover(longitudinal,longitudinalAcross.x,longitudinalAcross.z),false)
  for (const side of [-1,1]) {
    assert.equal(onCover(transverse,transverseAcross.x+side*.016,transverseAcross.z),true)
    assert.equal(onCover(transverse,transverseAcross.x+side*.028,transverseAcross.z),false)
    assert.equal(onCover(longitudinal,longitudinalAlong.x,longitudinalAlong.z+side*.012),true)
    assert.equal(onCover(longitudinal,longitudinalAlong.x,longitudinalAlong.z+side*.020),false)
    assert.equal(onCover(longitudinal,longitudinalAlong.x,longitudinalAlong.z+side*.030),true)
  }
})

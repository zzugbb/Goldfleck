import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { Box3, Raycaster, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import {
  equipment, evaluate, front, loadIds, physical, routeIds, routeSignal, terminals,
} from './data.ts'
import { buildSwitchroom, routeGeometry } from './model.ts'

const configurations = [
  ['normal', true,  4, 2, 'protected', 'utility', 'ready',  'standby'],
  ['normal', false, 2, 2, 'battery',   'off',     'active', 'battery'],
  ['maintenance', true,  4, 0, 'utility', 'utility', 'lost', 'off'],
  ['maintenance', false, 0, 0, 'off',     'off',     'lost', 'off'],
]

test('四种工况分别核对供电、后备以及三维和单线状态', () => {
  for (const [mode, mains, powered, backed, it, mechanical, reserve, battery] of configurations) {
    const state = evaluate(mode,mains)
    assert.equal(state.powered,powered)
    assert.equal(state.backed,backed)
    for (const id of loadIds) {
      const critical = id === 'compute' || id === 'network'
      const expected = critical ? it : mechanical
      assert.equal(state.readings[id].signal,expected)
      assert.equal(state.readings[id].powered,expected !== 'off')
      assert.equal(state.readings[id].reserve,critical ? reserve : 'none')
      assert.equal(routeSignal(id,state),state.edges[critical ? 'it' : 'mechanical'])
    }
    assert.equal(state.edges.it,it)
    assert.equal(state.edges.mechanical,mechanical)
    assert.equal(routeSignal('shared',state),it)
    assert.equal(routeSignal('battery',state),battery)
    assert.equal(state.edges.bypassOut,mode === 'maintenance' ? it : 'off')
    assert.equal(state.edges.inverter,mode === 'normal' ? it : 'off')
  }
})

test('八条线缆沿连续曲线接到登记端头，路径留有净距', () => {
  const paths = routeIds.map(id => {
    const route = physical[id]
    const { curve,geometry } = routeGeometry(id)
    geometry.dispose()
    for (const t of [0,1]) {
      const expected = new Vector3(...route.points[t ? route.points.length-1 : 0])
      assert.ok(curve.getPoint(t).distanceTo(expected) < 1e-7, id+' endpoint '+t)
    }
    return { id, points:curve.getPoints(460), radius:route.radius }
  })
  for (let i=0;i<paths.length;i++) for (let j=i+1;j<paths.length;j++) {
    const a = paths[i], b = paths[j]
    let nearest = Infinity
    for (const point of a.points) for (const other of b.points) {
      nearest = Math.min(nearest,point.distanceToSquared(other))
    }
    assert.ok(Math.sqrt(nearest)-a.radius-b.radius > .055,a.id+' / '+b.id)
  }
})

test('柜顶进出线和柜底直流通过开孔，并触达对应的密封件', () => {
  const { root,cabinets } = buildSwitchroom()
  root.updateMatrixWorld(true)
  const ports = {
    lv: [terminals.lvSource,terminals.lvFeed,terminals.lvCdu,terminals.lvCooling],
    bypass: [terminals.sideIn,terminals.sideOut],
    output: [terminals.outputIn,terminals.outputIt1,terminals.outputIt2],
  }
  for (const [id,points] of Object.entries(ports)) {
    const cabinet = cabinets.get(id)
    const plate = cabinet.getObjectByName('Formed top plate with documented openings')
    for (const point of points) {
      const origin = new Vector3(point[0],point[1]+.018,point[2])
      assert.equal(new Raycaster(origin,new Vector3(0,-1,0),0,.05).intersectObject(plate).length,0,id+' upper port')
      const jackets = cabinet.children.filter(item => item.name === 'Elastomer compression insert fitted around cable jacket')
      assert.ok(jackets.some(insert => {
        const center = new Box3().setFromObject(insert).getCenter(new Vector3())
        return Math.hypot(center.x-point[0],center.z-point[2]) < .001
      }),id+' gland centered')
    }
  }
  for (const [id,point] of [['ups',terminals.upsBottom],['battery',terminals.batteryBottom]]) {
    const plate = cabinets.get(id).getObjectByName('Punched DC bottom landing plate')
    const direction = new Vector3(0,-1,0)
    const origin = new Vector3(point[0],point[1]+.022,point[2])
    assert.equal(new Raycaster(origin,direction,0,.05).intersectObject(plate).length,0)
    origin.x += .047
    assert.ok(new Raycaster(origin,direction,0,.05).intersectObject(plate).length > 0)
  }
})

test('下载版 GLB 保留五台设备与八条线缆的米制位置', async () => {
  const buffer = await readFile(new URL('./switchroom.glb',import.meta.url))
  const { scene } = await new GLTFLoader().parseAsync(buffer.buffer.slice(buffer.byteOffset,buffer.byteOffset+buffer.byteLength),'')
  scene.updateMatrixWorld(true)
  const world = new Vector3()
  for (const [id,item] of Object.entries(equipment)) {
    const node = scene.getObjectByName(item.code+'_'+id)
    assert.ok(node)
    assert.ok(node.getWorldPosition(world).distanceTo(new Vector3(item.x,0,front)) < 1e-6)
  }
  for (const id of routeIds) assert.ok(scene.getObjectByName('Route_'+id))
})

import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { Box3, Raycaster, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import {
  equipment, evaluate, front, leftWall, loadIds, physical, rightWall, routeIds, routeSignal, terminals,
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
    assert.equal(state.edges.normal,mode === 'normal' && mains ? 'utility' : 'off')
    assert.equal(routeSignal('feed',state),mains ? 'utility' : 'off')
  }
})

test('八条线缆沿连续曲线接到登记端头，路径留有净距', () => {
  const paths = routeIds.map(id => {
    const route = physical[id]
    const { curve,geometry } = routeGeometry(id)
    geometry.dispose()
    for (const t of [0,1]) {
      const terminal = new Vector3(...route.points[t ? route.points.length-1 : 0])
      const end = curve.getPoint(t)
      if (terminal.x < leftWall || terminal.x > rightWall) {
        assert.ok(end.distanceTo(terminal) < 1e-7, id+' wall endpoint '+t)
      } else {
        assert.ok(Math.hypot(end.x-terminal.x,end.z-terminal.z) < 1e-7, id+' plate axis '+t)
        assert.ok((end.y-terminal.y)*(id === 'battery' ? 1 : -1) > .020, id+' enters cabinet '+t)
      }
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

test('交流护套避开桥架钢件，柜底线避开底架横梁', () => {
  const { root } = buildSwitchroom()
  root.updateMatrixWorld(true)
  const obstacles = []
  const structural = /ladder side rail|ladder cross rung|Returned edge|splice plate|floor-mounted cable-ladder post|Cantilevered tray|cleat mounting flange|cable-cleat pedestal|base rails|Steel cross rail/i
  root.traverse(item => {
    if (item.isMesh && structural.test(item.name)) obstacles.push({name:item.name,box:new Box3().setFromObject(item)})
  })
  assert.ok(obstacles.length > 70)
  for (const id of routeIds) {
    const { curve,geometry } = routeGeometry(id)
    geometry.dispose()
    const points = curve.getSpacedPoints(Math.ceil(curve.getLength()/.003))
    for (const { name,box } of obstacles) {
      const gap = Math.min(...points.map(point => box.distanceToPoint(point))) - physical[id].radius
      assert.ok(gap > .0006,id+' / '+name+' gap '+gap)
    }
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
    const cabinet = cabinets.get(id)
    const plate = cabinet.getObjectByName('Punched DC bottom landing plate')
    const cradles = cabinet.children.filter(item => item.name === 'DC landing plate cradle spanning cabinet base rails')
    const base = new Box3().setFromObject(plate)
    assert.equal(cradles.length,2)
    for (const cradle of cradles) assert.ok(new Box3().setFromObject(cradle).intersectsBox(base))
    const direction = new Vector3(0,-1,0)
    const origin = new Vector3(point[0],point[1]+.022,point[2])
    assert.equal(new Raycaster(origin,direction,0,.05).intersectObject(plate).length,0)
    origin.x += .047
    assert.ok(new Raycaster(origin,direction,0,.05).intersectObject(plate).length > 0)
  }
})

test('两侧墙板都有贯通孔，穿墙点和护套中心一一对应', () => {
  const { root,upper } = buildSwitchroom()
  root.updateMatrixWorld(true)
  const walls = upper.children.filter(part => part.name === 'Fire-rated cutaway around the outgoing sleeves')
  for (const id of ['source', ...loadIds]) {
    const [x,y,z] = terminals[id]
    const wall = walls.find(part => Math.abs(x-part.position.x) < .12)
    const direction = new Vector3(-1,0,0)
    const origin = new Vector3(wall.position.x+.12,y,z)
    assert.equal(new Raycaster(origin,direction,0,.16).intersectObject(wall).length,0,id+' wall bore')
    origin.y += .055
    assert.ok(new Raycaster(origin,direction,0,.16).intersectObject(wall).length > 0,id+' adjacent wall')
    const sleeve = upper.children.find(part => part.name === 'Wall sleeve with swaged edge' &&
      part.position.y === y && part.position.z === z)
    assert.ok(sleeve,id+' sleeve on axis')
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

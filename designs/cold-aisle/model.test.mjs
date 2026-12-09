import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { Box3, Mesh, Raycaster, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { aisleEdge, endX, missingBay, openTravel, pitch, roofY } from './data.ts'
import { buildContainment } from './model.ts'

const bounds = object => new Box3().setFromObject(object)
const roofName = 'Roof_rails_and_twinwall_panels'
const openings = {
  door: [[-1.79, 1.1, 0], [1, 0, 0], .52],
  bay: [[.34, 1.1, -.75], [0, 0, -1], .31],
  heightAdapter: [[-.34, 2.402, .75], [0, 0, 1], .28],
}

function intersects(root, origin, direction, distance) {
  const ray = new Raycaster(new Vector3(...origin), new Vector3(...direction), 0, distance)
  return ray.intersectObject(root, true).some(({ object }) => {
    for (let part = object; part; part = part.parent) {
      if (!part.visible) return false
    }
    return true
  })
}

function parts(root, name) {
  const matches = []
  root.traverse(object => {
    if (object.name === name) matches.push(object)
  })
  return matches
}

function assertRoofSeams(root) {
  const roof = root.getObjectByName(roofName)
  assert.ok(roof)
  // Probe both shoulders of each bearing rail, including the wider end bays.
  for (const rail of [-endX, -.68, 0, .68, endX]) {
    for (const xOffset of [-.043, -.028, -.023, -.018, .018, .023, .028, .043]) {
      const x = rail + xOffset
      if (Math.abs(x) > endX) continue
      for (const z of [0, -.4, .4, -.865, .865]) {
        assert.ok(intersects(roof, [x, roofY + .05, z], [0, -1, 0], .1), `顶板接缝漏空 x=${x} z=${z}`)
      }
    }
  }
}

test('顶板两端和中间接缝均落在承托密封上', () => {
  const { root } = buildContainment()
  root.updateMatrixWorld(true)
  assertRoofSeams(root)
})

test('双滑门两端有承托，滚轮让开行程，密封贴合', () => {
  const { root, setCondition } = buildContainment()
  const door = root.getObjectByName('Entrance_double_sliding_door')
  const track = door.getObjectByName('Continuous runner under hanger wheels')
  const support = door.getObjectByName('Outer load-bearing web between head and runner')
  const header = door.getObjectByName('Header top flange')
  const leaves = ['Sliding_leaf_left', 'Sliding_leaf_right'].map(name => door.getObjectByName(name))
  const brushes = parts(door, 'Continuous side brush between jamb and sliding leaf')
  assert.equal(brushes.length, 2)
  assert.ok(bounds(track).intersectsBox(bounds(support)))
  assert.ok(bounds(support).intersectsBox(bounds(header)))

  for (const state of ['survey', 'repaired']) {
    setCondition(state)
    root.updateMatrixWorld(true)
    for (const opening of Object.values(openings)) assert.equal(intersects(root, ...opening), state === 'repaired')
    const shift = state === 'survey' ? openTravel : 0
    assert.ok(Math.abs(leaves[1].position.z - leaves[0].position.z - aisleEdge - 2 * shift) < 1e-6)
    const wheels = parts(door, 'Suspension wheel seated on the runner')
    assert.equal(wheels.length, 4)
    for (const wheel of wheels) assert.ok(Math.abs(bounds(wheel).min.y - bounds(track).max.y) < 1e-6)
    for (const leaf of leaves) {
      const kickPlate = bounds(leaf.getObjectByName('Bottom rail and kick plate'))
      assert.ok(Math.abs(bounds(leaf.getObjectByName('Bottom sweep against the floor')).min.y) < 1e-6)
      for (const roller of parts(door, 'Bottom guide roller alongside the leaf')) {
        const guide = bounds(roller)
        const clearance = Math.max(kickPlate.min.x - guide.max.x, guide.min.x - kickPlate.max.x)
        assert.ok(clearance > 0)
      }
      const sealFaces = [kickPlate, ...parts(leaf, 'Extruded vertical stile').map(bounds)]
      assert.ok(brushes.some(brush => sealFaces.some(face => bounds(brush).intersectsBox(face))))
    }
  }
})

function assertPanelPerimeters(root) {
  const joints = [-pitch, 0, pitch]
  for (const side of [-1, 1]) {
    for (const x of [-endX + .001, -1.02, -.34, .34, 1.02, endX - .001,
      ...joints.flatMap(joint => [joint - .005, joint, joint + .005])]) {
      for (const y of [2.352, 2.373, 2.402, 2.444, 2.452, 2.457, 2.466, 2.476, 2.485]) {
        assert.ok(intersects(root, [x, y, side * .67], [0, 0, side], .44),
          `顶梁或补板拼缝漏空 side=${side} x=${x} y=${y}`)
      }
    }
  }
  for (const x of [missingBay - pitch / 2 + .002, missingBay, missingBay + pitch / 2 - .002]) {
    for (const y of [.003, .017, 1.1, 2.32, 2.335, 2.346]) {
      assert.ok(intersects(root, [x, y, -.68], [0, 0, -1], .38), `空柜位封板边缘漏空 x=${x} y=${y}`)
    }
  }
}

test('整改后两列封边和空柜位封板在边缘连续', () => {
  const { root } = buildContainment()
  root.updateMatrixWorld(true)
  assertPanelPerimeters(root)
})

test('门扇刚性部件在全部滑移行程内避开固定构件', () => {
  const { root } = buildContainment()
  const leaves = ['Entrance_double_sliding_door', 'Far_end_double_sliding_door'].flatMap(name => {
    const door = root.getObjectByName(name)
    return ['Sliding_leaf_left', 'Sliding_leaf_right'].map(leafName => door.getObjectByName(leafName))
  })
  const rigidMeshes = []
  root.traverse(object => {
    if (object instanceof Mesh && object.material.name !== 'Dark compression gasket') rigidMeshes.push(object)
  })
  const moving = new Map(leaves.map(leaf => [leaf, rigidMeshes.filter(mesh => mesh.parent === leaf)]))
  const fixed = rigidMeshes.filter(mesh => !leaves.includes(mesh.parent))
  root.updateMatrixWorld(true)
  const fixtures = fixed.map(part => [part.name, bounds(part)])
  const clearanceTolerance = .0015
  for (const [leaf, panels] of moving) {
    const start = panels.map(panel => bounds(panel))
    leaf.position.z += Math.sign(leaf.position.z) * openTravel
    root.updateMatrixWorld(true)
    for (const [index, panel] of panels.entries()) {
      // Only local Z changes, so the union of the two extreme boxes covers the whole translation.
      const sweep = start[index].union(bounds(panel))
      for (const [name, fixedBox] of fixtures) {
        const overlap = sweep.clone().intersect(fixedBox).getSize(new Vector3())
        assert.ok(Math.min(overlap.x, overlap.y, overlap.z) <= clearanceTolerance,
          `${leaf.name} 的 ${panel.name} 穿入 ${name}`)
      }
    }
  }
})

function assertDoorSealEnds(root) {
  for (const [name, side] of [['Entrance_double_sliding_door', -1], ['Far_end_double_sliding_door', 1]]) {
    const door = root.getObjectByName(name)
    assert.ok(door)
    for (const y of [.001, .005, .014, .020, .027, 2.365, 2.375]) {
      for (const z of [-.897, -.89, -.001, 0, .001, .89, .897]) {
        assert.ok(intersects(door, [side * 1.75, y, z], [-side, 0, 0], .48), `门扇密封端部漏空 ${name} y=${y} z=${z}`)
      }
    }
  }
}

test('两端滑门合拢后中缝和门框密封接到门底', () => {
  const { root } = buildContainment()
  root.updateMatrixWorld(true)
  assertDoorSealEnds(root)
})

test('导出的 GLB 保留整改后的封闭和顶板接缝', async () => {
  const glb = await readFile(new URL('./containment.glb', import.meta.url))
  const { scene } = await new GLTFLoader().parseAsync(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.byteLength), '')
  scene.updateMatrixWorld(true)
  for (const opening of Object.values(openings)) assert.ok(intersects(scene, ...opening))
  assertRoofSeams(scene)
  assertDoorSealEnds(scene)
  assertPanelPerimeters(scene)
})

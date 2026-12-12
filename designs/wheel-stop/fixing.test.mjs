import assert from 'node:assert/strict'
import test from 'node:test'
import { OrthographicCamera, Vector2, Vector3 } from 'three'
import { pickFixingMouth } from './fixing.ts'

test('车挡：低角度仍能选中可见上下孔口，触摸容差只落在同侧平面', () => {
  const viewport = { width: 360, height: 260 }
  for (const side of [-1, 1]) {
    const y = side === 1 ? .1 : 0
    const target = new Vector3(.225, y, 0)
    const camera = new OrthographicCamera(-.18, .18, .13, -.13, .01, 10)
    const angle = side * 4 * Math.PI / 180
    camera.position.copy(target).add(new Vector3(0, Math.sin(angle), Math.cos(angle)))
    camera.lookAt(target)
    camera.updateMatrixWorld()
    const rayY = camera.getWorldDirection(new Vector3()).y
    const cursor = new Vector2()
    const pick = (dx, dy, surfaceY) => pickFixingMouth(camera,
      cursor.set(2 * dx / viewport.width, 2 * dy / viewport.height), viewport, rayY, surfaceY, true)
    camera.zoom = 2
    camera.updateProjectionMatrix()
    assert.equal(pick(0, 0), 2)
    assert.equal(pick(4, .5, y - side * .02), 2)
    const radiusY = (side === 1 ? 16.7 : 7.5) * 2 * Math.abs(rayY)
    if (side < 0) {
      assert.equal(pick(7.3 * 2, 0), 2)
      assert.equal(pick(7.7 * 2, 0), undefined)
    }
    assert.equal(pick(0, radiusY + 1.5, y), 2)
    assert.equal(pick(0, radiusY + 1.5, y - side * .02), undefined)
    assert.equal(pick(0, radiusY + 4, y), undefined)
    assert.equal(pickFixingMouth(camera, cursor.set(0, 0), viewport, 0, y, true), undefined)
    camera.zoom = .15
    camera.updateProjectionMatrix()
    assert.equal(pick(0, 0), 2)
    assert.equal(pick(0, 1, y), undefined)
  }
})

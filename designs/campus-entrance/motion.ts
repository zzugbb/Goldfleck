import type { Object3D } from 'three'

export const travel = 7.38
export const wheelRadius = 0.096
export const beamLength = 3.68
export const defaultName = '云栖科技园'
export function positionEntry(root: Object3D, gate: number, arms: number) {
  const leaf = root.getObjectByName('SLIDING_LEAF')!
  leaf.position.x = -gate * travel
  for (const wheel of leaf.children)
    if (wheel.name.startsWith('WHEEL_')) wheel.rotation.z = (gate * travel) / wheelRadius
  const left = -gate * travel - 3.65
  for (const roller of root.getObjectByName('gate')!.children) {
    if (!roller.name.startsWith('ROLLER_')) continue
    const x = roller.position.x
    const contact = Math.max(0, Math.min(-3.65, x) - Math.max(left, x - 7.3))
    roller.rotation.y = (Math.sign(roller.position.z) * contact) / 0.033
  }
  for (const sign of [-1, 1]) {
    const pivot = root.getObjectByName(sign < 0 ? 'WEST_PIVOT' : 'EAST_PIVOT')!
    pivot.rotation.z = (-sign * arms * Math.PI) / 2
  }
}

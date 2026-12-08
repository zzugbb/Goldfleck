import { Group } from 'three'
import { axis, filterShellRadius, pumpHeaderRadius } from '../filter-access/data'
import { createBasket, createClamp, mountCabinetRails, mountFilterHeader, mountFilterHousing, mountFilterTray, seatedClamp } from '../filter-access/model'
import { mountSecondaryPumps } from '../filter-access/secondary-pumps'
import { createAirVent } from './air-vent'
import { spotIds, spots, type Spot } from './data'

export function createModel() {
  const root = new Group(), assembly = new Group()
  root.name = 'XDU2300 air vent inspection'
  assembly.name = 'Reconstructed fittings and connections'
  root.add(assembly)
  for (const x of [-axis[0], axis[0]]) {
    mountFilterHousing(assembly, x)
    const cap = createBasket(false), clamp = createClamp()
    cap.position.set(x, axis[1], axis[2])
    clamp.position.set(x, seatedClamp[1], seatedClamp[2])
    assembly.add(cap, clamp)
  }
  mountFilterHeader(assembly)
  mountFilterTray(assembly, false)
  mountSecondaryPumps(assembly)
  mountCabinetRails(assembly)
  const vents = new Map<Spot, ReturnType<typeof createAirVent>>()
  for (const id of spotIds) {
    const vent = id === 'pump-header'
      ? createAirVent(id, spots[id].base, 'z', pumpHeaderRadius)
      : createAirVent(id, spots[id].base, 'x', filterShellRadius)
    assembly.add(vent.root)
    vents.set(id, vent)
  }
  return { root, vents }
}

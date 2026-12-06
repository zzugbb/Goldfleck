import {
  Box3, Color, CylinderGeometry, Group, Mesh, MeshStandardMaterial,
  TubeGeometry, Vector3, type Object3D,
} from 'three'
import { roundedPath } from './cable-geometry'
import { acFace, acInputs, powerLinks } from './power'

export function createPowerAssembly(cabinet: Object3D) {
  const group = new Group()
  const cableMaterial = powerLinks.slice(0, 2).map(() => new MeshStandardMaterial({
    color: '#3a3937', roughness: .64,
  }))
  const cables = acInputs.map(({ y }, index) => {
    const bank = index < 4 ? 0 : 1
    const link = powerLinks[bank]
    // The fixed plug is already in the CAD. Pack the eight leads in two
    // rows through the 70 mm wide rear guide, then hand off above the rack.
    const lane = index % 4
    const x = .2645 + lane * .0163
    const z = -.534 - bank * .026
    const points = [
      new Vector3(acFace.x, y, acFace.z + .0015),
      new Vector3(acFace.x, y, -.417 - lane * .011),
      new Vector3(x, y - .012, z),
      new Vector3(x, y + .10, z),
      new Vector3(x, 2.237, z),
      new Vector3(x, 2.426 + bank * .018, -.643 + lane * .006),
      new Vector3(x, 2.492 + lane * .006, -.739 - bank * .027),
      new Vector3(x, 2.552 + lane * .006, -.851 - bank * .027),
    ]
    const path = roundedPath(points, .048)
    const jacket = new Mesh(new TubeGeometry(path, 112, .0075, 10), cableMaterial[bank])
    group.add(jacket)
    const band = new Mesh(new CylinderGeometry(.0086, .0086, .011, 14), new MeshStandardMaterial({
      color: link.color, roughness: .55,
    }))
    const collar = new Mesh(new CylinderGeometry(.011, .009, .023, 14), new MeshStandardMaterial({
      color: '#262928', roughness: .7,
    }))
    for (const [mesh, z] of [[collar, -.337], [band, -.356]] as const) {
      mesh.rotation.x = Math.PI / 2
      mesh.position.set(acFace.x, y, z)
      group.add(mesh)
    }
    return { id: link.id, samples: path.getSpacedPoints(112) }
  })

  // Expose the working rear of the cabinet while retaining its original
  // plugs and cable guides for the supply leads.
  const coverParts = cabinet.getObjectByName('REAR_BEZEL')?.children.filter(
    node => /CASTREARSUPPORT|ICARTRIDGE_CVR/.test(node.name),
  ) ?? []

  const bar = cabinet.getObjectByName('PWR_BUSBAR_ASM_2476673')
  const returnBar = cabinet.getObjectByName('RTN_BUSBAR_ASM_2476673')
  const barShields = [
    cabinet.getObjectByName('tn__SMCANISTEREXTENDERCENTER_gZ0BK'),
    cabinet.getObjectByName('U_BRAKET_ASM_2476673'),
  ]
  const bars = [bar, returnBar].filter(node => node !== undefined)
  const bounds = new Box3()
  const barMaterials: { mesh: Mesh; original: MeshStandardMaterial; inspection: MeshStandardMaterial }[] = []
  for (const node of bars) {
    bounds.union(new Box3().setFromObject(node))
    node.traverse(mesh => {
      if (!(mesh instanceof Mesh) || !(mesh.material instanceof MeshStandardMaterial)) return
      const original = mesh.material
      const inspection = original.clone()
      inspection.color.lerp(new Color(powerLinks[2].color), .57)
      inspection.emissive.set('#314953')
      inspection.emissiveIntensity = .24
      barMaterials.push({ mesh, original, inspection })
    })
  }
  const busbar = bounds.isEmpty() ? new Vector3(.026, 1.24, -.36) : bounds.getCenter(new Vector3())
  if (returnBar) {
    const conductor = new Box3().setFromObject(returnBar)
    busbar.set((conductor.min.x + conductor.max.x) / 2, 1.45, conductor.min.z)
  }
  const targets = bounds.isEmpty() ? cables : [
    ...cables,
    {
      id: 'dc-busbar',
      samples: [
        new Vector3(busbar.x, bounds.min.y + .13, busbar.z),
        new Vector3(busbar.x, bounds.max.y - .12, busbar.z),
      ],
    },
  ]
  group.visible = false

  return {
    group,
    targets,
    pins: {
      facility: new Vector3(.29, 2.57, -.86),
      upper: new Vector3(acFace.x, (acInputs[0].y + acInputs[3].y) / 2, -.40),
      lower: new Vector3(acFace.x, (acInputs[4].y + acInputs[7].y) / 2, -.40),
      busbar,
    },
    update(visible: boolean, selected: string | null) {
      group.visible = visible
      for (const node of coverParts) node.visible = !visible
      const inspectBar = visible && selected === 'dc-busbar'
      for (const shield of barShields) {
        if (shield) shield.visible = !inspectBar
      }
      cableMaterial.forEach((material, index) => {
        const link = powerLinks[index]
        const active = selected === link.id
        material.color.set(active ? link.color : '#3a3937').multiplyScalar(active ? .56 : 1)
        material.emissive.set(link.color)
        material.emissiveIntensity = active ? .14 : selected ? 0 : .025
      })
      for (const { mesh, original, inspection } of barMaterials) {
        mesh.material = inspectBar ? inspection : original
      }
    },
  }
}

import {
  BufferGeometry, CylinderGeometry, Float32BufferAttribute, Group, Path, Shape, TorusGeometry, Vector3,
} from 'three'
import {
  buildingShell, cable, cablePath, chamberHalfDepth, chamberHalfWidth, duct, ductPaths, generator, site,
  rearSleeveAnchor, stations, terminalPoint, vault, vaultOuterX, vaultOuterZ, wall, type Point,
} from './data.ts'
import { bolt, box, collar, extrude, group, hole, mesh, rect } from './geometry.ts'
import { material as mat } from './materials.ts'
import { buildTerrain } from './terrain.ts'
import { buildBuildingContext, buildGeneratorContext, buildRiserSupports } from './enclosures.ts'

function well(root: Group) {
  const node = group(root, 'Pull_Box')
  const height = vault.clear.height, base = vault.rimY - height
  box(node, 'Precast concrete invert', [0, base - .0525, 0], [vaultOuterX * 2, .105, vaultOuterZ * 2], mat.concrete)
  for (const side of [-1, 1]) {
    const half = side === 1 ? group(node, 'Pull_Box_Front_Wall') : node
    box(half, 'Precast concrete longitudinal wall', [0, base + height / 2, side * (chamberHalfDepth + vault.wall / 2)],
      [vaultOuterX * 2, height, vault.wall], mat.concrete)
    const panel = new Shape()
    rect(panel, 0, height / 2, vault.clear.depth, height)
    hole(panel, 0, duct.y - base, .101)
    extrude(node, 'Precast concrete wall with round duct penetration', panel, vault.wall,
      [side < 0 ? -vaultOuterX : chamberHalfWidth, base, 0], mat.concrete).rotation.y = Math.PI / 2
    const face = side * chamberHalfWidth
    collar(node, 'Compression gasket at duct mouth', [face - .013, duct.y, 0], .101, duct.outer, .026, mat.gasket).rotation.y = Math.PI / 2
    collar(node, 'Flared conduit mouth', [face - .019, duct.y, 0], .090, duct.inner, .038, mat.steelLight).rotation.y = Math.PI / 2
    const exterior = side * vaultOuterX
    collar(node, 'Exposed galvanized conduit coupling',
      [exterior + (side < 0 ? -.115 : .005), duct.y, 0], .097, duct.outer, .111, mat.steelLight).rotation.y = Math.PI / 2
    for (const step of [.012, .091]) {
      collar(node, 'Coupling swage ring', [exterior + (side < 0 ? -.115 : .005) + step, duct.y, 0],
        .102, .096, .010, mat.frameShade).rotation.y = Math.PI / 2
    }
    const eye = mesh(node, 'Galvanized pulling eye', new TorusGeometry(.033, .007, 9, 28), mat.steel,
      [side * (chamberHalfWidth - .022), -.37, -.175])
    eye.rotation.y = Math.PI / 2
    box(node, 'Pulling eye anchor pad', [side * (chamberHalfWidth - .009), -.37, -.175], [.022, .10, .065], mat.steel, .005)
  }
  const frame = group(node, 'Pull_Box_Frame')
  const removable = group(frame, 'Pull_Box_Front_Frame')
  const lx = vaultOuterX - .004, lz = vaultOuterZ - .004
  const coverWidth = (lx - .073) * 2, coverDepth = (lz - .073) * 2
  for (const side of [-1, 1]) {
    const longRail = side === 1 ? removable : frame
    box(frame, 'Flush perimeter frame end', [side * (lx - .034), -.039, 0], [.068, .078, lz * 2], mat.lid, .004)
    box(longRail, 'Flush perimeter frame rail', [0, -.039, side * (lz - .034)],
      [(lx - .068) * 2, .078, .068], mat.lid, .004)
    box(frame, 'Cast bearing seat at cover end', [side * (lx - .079), -.052, 0], [.049, .022, (lz - .068) * 2], mat.lid, .002)
    box(longRail, 'Cast bearing seat along cover', [0, -.052, side * (lz - .079)],
      [coverWidth - .049, .022, .049], mat.lid, .002)
    box(frame, 'Elastomer cover seat strip', [side * (lx - .083), -.039, 0], [.027, .004, coverDepth], mat.gasket)
    box(longRail, 'Elastomer cover seat strip', [0, -.039, side * (lz - .083)], [coverWidth - .049, .004, .027], mat.gasket)
  }
  const lid = group(node, 'Pull_Box_Cover')
  const hatch = new Shape()
  rect(hatch, 0, 0, coverWidth, coverDepth)
  for (const x of [-.368, .368]) {
    const slot = new Path()
    rect(slot, x, 0, .086, .047)
    hatch.holes.push(slot)
  }
  extrude(lid, 'Cast iron traffic lid with real lifting pockets', hatch, .037, [0, -.037, 0], mat.lid).rotation.x = -Math.PI / 2
  for (const x of [-.368, .368]) {
    box(lid, 'Lifting pocket well', [x, -.042, 0], [.108, .014, .072], mat.gasket, .003)
    box(lid, 'Recessed finger pull bridge', [x, -.012, 0], [.083, .017, .012], mat.steelLight, .003)
  }
  for (let row = 0; row < 8; row++) for (let col = 0; col < 15; col++) {
    const x = -.424 + col * .060, z = -.271 + row * .075
    if ((Math.abs(x) > .307 || Math.abs(x) < .102) && Math.abs(z) < .080) continue
    box(lid, 'Cast diagonal raised tread', [x, .002, z], [.032, .005, .012], mat.slip, .003).rotation.y = (row + col) % 2 ? .65 : -.65
  }
  box(lid, 'Recessed cast identifier field', [0, -.001, 0], [.176, .004, .054], mat.frameShade, .002)
  for (const z of [-.282, .282]) box(lid, 'Cover underside stiffener edge', [0, -.048, z], [coverWidth - .031, .024, .025], mat.lid, .003)
  for (const x of [-.212, .212]) box(lid, 'Cover underside cross rib', [x, -.047, 0], [.023, .023, coverDepth - .055], mat.lid, .003)
}

function enclosure(root: Group, station: typeof generator | typeof wall, side: 'Generator' | 'Building') {
  const isGenerator = side === 'Generator'
  const node = group(root, isGenerator ? 'Generator_Outlet' : 'Building_Inlet')
  const { x, floor, terminalY } = station
  const width = isGenerator ? .57 : .52, height = .66
  const mid = floor + height / 2, depth = .37
  const shell = isGenerator ? mat.ivory : mat.dark
  if (isGenerator) buildGeneratorContext(node)
  else buildBuildingContext(node)
  const back = new Shape()
  rect(back, 0, 0, width, height)
  if (!isGenerator) hole(back, .15, terminalY + .182 - mid, .075)
  extrude(node, 'Powder-coated back panel', back, .027, [x, mid, -.205], shell)
  for (const side of [-1, 1]) {
    box(node, 'Folded side wall', [x + side * (width / 2 - .014), mid, -.002], [.028, height, depth], shell, .007)
    box(node, 'Terminal rail stand-offs', [x + side * .143, terminalY - .013, -.096], [.049, .121, .12], mat.gasket, .006)
  }
  box(node, 'Weather hood and drip edge', [x, floor + height + .012, .014], [width + .052, .035, depth + .069], shell, .009)
  const floorPlate = new Shape()
  rect(floorPlate, 0, 0, width - .028, depth)
  hole(floorPlate, 0, 0, duct.outer)
  extrude(node, 'Bottom plate with round cable aperture', floorPlate, .018, [x, floor, 0], mat.steel).rotation.x = -Math.PI / 2
  collar(node, 'Finger-safe flexible cable bushing', [x, floor + .012, 0], .090, duct.inner, .020, mat.gasket).rotation.x = -Math.PI / 2
  if (!isGenerator) {
    collar(node, 'Building-side sweep sleeve', [buildingShell.sleeveX, buildingShell.sleeveY, buildingShell.back - .059],
      .067, .052, -.155 - buildingShell.back + .059, mat.steelLight)
    collar(node, 'Wall penetration gasket', [x + .15, terminalY + .182, -.202], .074, .067, .027, mat.gasket)
  }
  box(node, 'Insulated terminal rail', [x, terminalY + .022, -.066], [.371, .055, .045], mat.gasket, .006)
  for (const [index, lane] of cable.lanes.entries()) {
    const [endX, y, endZ] = terminalPoint(station, lane)
    const fitting = mesh(node, `Terminal_${index + 1}`, new CylinderGeometry(.0159, .0159, .033, 20), mat.copper,
      [endX, y + .012, endZ])
    fitting.userData.cable = index + 1
    box(node, `Terminal palm ${index + 1}`, [endX, y + .028, endZ - .046], [.031, .010, .090], mat.copper, .002)
    bolt(node, [endX, y + .034, endZ - .060], .010)
    box(node, `Insulated terminal seat ${index + 1}`, [endX, y + .012, endZ - .069], [.048, .025, .062], mat.gasket, .002)
    mesh(node, `Cable ID sleeve ${index + 1}`, new CylinderGeometry(.0147, .0147, .027, 20), mat.bands[index],
      [endX, y - .038, endZ])
  }
  buildRiserSupports(node, x, floor)
  collar(node, 'Grade-level duct seal', [x, -.019, 0], .096, .080, .025, mat.gasket).rotation.x = -Math.PI / 2
  collar(node, 'Above-grade ferrule at enclosure', [x, floor - .037, 0], .089, .080, .037, mat.steelLight).rotation.x = -Math.PI / 2
  // Mounting feet and removable cover sit on opposed sides of the folded perimeter flange.
  for (const side of [-1, 1]) {
    box(node, 'Cabinet backing flange', [x + side * (width / 2 + .012), mid, -.166], [.024, height - .096, .022], mat.steelLight, .004)
  }
  const cover = group(node, `${side}_Cabinet_Cover`)
  const doorSeal = new Shape()
  rect(doorSeal, 0, 0, width - .016, height - .040)
  const sealOpening = new Path()
  rect(sealOpening, 0, 0, width - .046, height - .067)
  doorSeal.holes.push(sealOpening)
  extrude(cover, 'Hollow perimeter gasket in the folded rebate', doorSeal, .013, [x, mid, .187], mat.gasket)
  box(cover, 'Gasketed removable panel', [x, mid, .205], [width - .021, height - .047, .026], shell, .008)
  box(cover, 'Recessed latch escutcheon', [x + width / 2 - .071, mid, .221], [.051, .111, .010], mat.gasket, .009)
  box(cover, 'Brushed lift handle', [x + width / 2 - .071, mid + .018, .229], [.028, .048, .010], mat.steel, .006)
  const plaqueX = x - width / 2 + .102
  box(cover, 'Anodized enclosure plate', [plaqueX, floor + .112, .221], [.092, .040, .009], mat.label, .003)
  for (const dx of [-.037, .037]) bolt(cover, [plaqueX + dx, floor + .112, .229], .0035, mat.frameShade).rotation.x = Math.PI / 2
  for (const h of [.103, .112, .122]) box(cover, 'Etched legend on nameplate', [plaqueX, floor + h, .226], [.039, .0014, .001], mat.frameShade)
  for (const h of [.15, .48]) {
    const hingeX = x - width / 2 + .021
    box(node, 'Fixed hinge leaf at enclosure jamb', [hingeX - .014, floor + h, .188], [.026, .042, .023], mat.frameShade, .003)
    for (const rise of [-.015, .015]) {
      box(node, 'Fixed hinge knuckle bridge', [hingeX - .015, floor + h + rise, .214], [.018, .012, .042], mat.frameShade, .002)
    }
    box(cover, 'Door hinge leaf', [hingeX, floor + h, .225], [.037, .042, .009], mat.frameShade, .003)
    mesh(cover, 'Door hinge pin', new CylinderGeometry(.008, .008, .046, 14), mat.steelLight, [hingeX - .015, floor + h, .231])
  }
  for (const dx of [-1, 1]) for (const dy of [-1, 1]) {
    bolt(cover, [x + dx * (width / 2 - .036), mid + dy * (height / 2 - .054), .223], .009).rotation.x = Math.PI / 2
  }
}

function sleeve(parent: Group, name: string, points: Point[], from: number, to: number) {
  const steps = 24
  const normals = points.map((_, i) => {
    const before = points[Math.max(0, i - 1)], after = points[Math.min(i + 1, points.length - 1)]
    return new Vector3(before[1] - after[1], after[0] - before[0], 0).normalize()
  })
  function shellSurface(radius: number, reverse: boolean) {
    const positions: number[] = [], indices: number[] = []
    points.forEach(([x, y, z], i) => {
      const normal = normals[i]
      for (let j = 0; j <= steps; j++) {
        const angle = from + (to - from) * j / steps
        positions.push(x + Math.sin(angle) * normal.x * radius, y + Math.sin(angle) * normal.y * radius, z + Math.cos(angle) * radius)
        if (!i || !j) continue
        const d = i * (steps + 1) + j, a = d - steps - 2
        const b = d - 1, c = a + 1
        indices.push(...(reverse ? [a, d, b, a, c, d] : [a, b, d, a, d, c]))
      }
    })
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
    geometry.setIndex(indices)
    geometry.computeVertexNormals()
    return geometry
  }
  const part = group(parent, name)
  mesh(part, 'Conduit outer wall', shellSurface(duct.outer, false), mat.duct)
  mesh(part, 'Conduit bore', shellSurface(duct.inner, true), mat.ductBore)
  for (const [angle, reverse] of [[from, false], [to, true]] as const) {
    const edge: number[] = [], indices: number[] = []
    points.forEach(([x, y, z], i) => {
      const normal = normals[i]
      for (const radius of [duct.inner, duct.outer]) {
        edge.push(x + Math.sin(angle) * normal.x * radius, y + Math.sin(angle) * normal.y * radius, z + Math.cos(angle) * radius)
      }
      if (!i) return
      const a = (i - 1) * 2, b = i * 2
      indices.push(...(reverse ? [a, b + 1, b, a, a + 1, b + 1] : [a, b, b + 1, a, b + 1, a + 1]))
    })
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new Float32BufferAttribute(edge, 3))
    geometry.setIndex(indices)
    geometry.computeVertexNormals()
    mesh(part, 'Longitudinal pipe cut', geometry, mat.ductCut)
  }
}

function cables(root: Group) {
  const route = group(root, 'Feeder_FE01')
  for (const [id, points] of Object.entries(ductPaths())) {
    sleeve(route, `Duct_${id}_Rear`, points, Math.PI / 2, Math.PI * 1.5)
    sleeve(route, `Duct_${id}_Front`, points, -Math.PI / 2, Math.PI / 2)
  }
  for (const [index, z] of cable.lanes.entries()) {
    const points = cablePath(z)
    const positions: number[] = [], indices: number[] = []
    const steps = 12
    points.forEach(([x, y, cz], i) => {
      const before = points[Math.max(0, i - 1)], after = points[Math.min(points.length - 1, i + 1)]
      const tangent = new Vector3(after[0] - before[0], after[1] - before[1], after[2] - before[2]).normalize()
      const normal = new Vector3(-tangent.y, tangent.x, 0).normalize()
      const binormal = new Vector3().crossVectors(tangent, normal)
      for (let j = 0; j <= steps; j++) {
        const angle = 2 * Math.PI * j / steps
        const radial = Math.sin(angle) * cable.radius, transverse = Math.cos(angle) * cable.radius
        positions.push(x + radial * normal.x + transverse * binormal.x,
          y + radial * normal.y + transverse * binormal.y, cz + transverse * binormal.z)
        if (!i || !j) continue
        const d = i * (steps + 1) + j, a = d - steps - 2
        indices.push(a, d - 1, d, a, d, a + 1)
      }
    })
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
    geometry.setIndex(indices)
    geometry.computeVertexNormals()
    const line = mesh(route, `FE01_Cable_${index + 1}`, geometry, index % 2 ? mat.gray : mat.rubber)
    line.userData = { from: `Generator_Outlet/Terminal_${index + 1}`, to: `Building_Inlet/Terminal_${index + 1}` }
  }
}

export function buildModel() {
  const root = new Group()
  root.name = 'Cable_Entry'
  root.userData = { units: 'metres', gradeY: 0, feeder: 'FE-01', terrainBottom: site.bottom }
  buildTerrain(root)
  well(root)
  enclosure(root, generator, 'Generator')
  enclosure(root, wall, 'Building')
  cables(root)
  for (const station of stations) {
    const part = root.getObjectByName(station.node) as Group
    group(part, `${station.node}_Surface_Anchor`, [...station.surface])
    group(part, `${station.node}_Section_Anchor`, [...station.section])
    if (station.id === 'wall') group(part, `${station.node}_Rear_Anchor`, rearSleeveAnchor)
  }
  return root
}

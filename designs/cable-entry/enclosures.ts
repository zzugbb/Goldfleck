import { CylinderGeometry, Group, Shape, TorusGeometry } from 'three'
import { generator, wall, type Point } from './data.ts'
import { bolt, box, collar, extrude, group, hole, mesh, rect } from './geometry.ts'
import { material as mat } from './materials.ts'

function foldedPanels(parent: Group, left: number, right: number, bottom: number, top: number, z: number, facing: 1 | -1, kind = mat.ivory) {
  const width = right - left
  const count = Math.round(width / .113)
  for (let i = 0; i < count; i++) {
    const x = left + (i + .5) * width / count
    box(parent, 'Rolled standing seam', [x, (bottom + top) / 2, z + facing * .008], [.021, top - bottom, .024], kind, .005)
  }
}

function generatorDoor(parent: Group, left: number, right: number, z: number, facing: 1 | -1, louvered = false) {
  const panel = group(parent, facing === -1 ? 'Rear service door assembly' : 'Front service door assembly')
  const x = (left + right) / 2, width = right - left, y = .948
  box(panel, 'Weather seal around door rebate', [x, y, z + facing * .004], [width, 1.109, .027], mat.gasket, .011)
  box(panel, 'Folded door panel', [x, y, z + facing * .023], [width - .020, 1.087, .036], mat.ivory, .009)
  if (louvered) {
    box(panel, 'Recessed dark acoustic grille', [x, y + .025, z + facing * .044], [width - .092, .828, .017], mat.lid, .014)
    for (let i = 0; i < 15; i++) {
      const top = y + .395 - i * .052
      box(panel, 'Formed angled louvre', [x, top, z + facing * .051], [width - .109, .023, .050], mat.ivory, .004).rotation.x = facing * .36
    }
    for (const side of [-1, 1]) {
      box(panel, 'Louvre frame return', [x + side * (width / 2 - .057), y + .024, z + facing * .053], [.020, .823, .032], mat.steelLight, .003)
    }
  } else {
    foldedPanels(panel, left + .040, right - .045, .438, 1.439, z + facing * .042, facing)
  }
  for (const top of [.554, 1.345]) {
    const hingeX = facing > 0 ? left + .021 : right - .021
    box(panel, 'Hinge mounting leaves', [hingeX, top, z + facing * .053], [.069, .061, .012], mat.frameShade, .003)
    mesh(panel, 'Cylindrical hinge knuckle', new CylinderGeometry(.0105, .0105, .063, 14), mat.steelLight,
      [hingeX - facing * .002, top, z + facing * .064])
    for (const dx of [-.022, .023]) bolt(panel, [hingeX + dx, top, z + facing * .063], .0053).rotation.x = Math.PI / 2
  }
  if (!louvered) {
    const handleX = facing > 0 ? right - .049 : left + .049
    box(panel, 'Flush lock bezel', [handleX, y, z + facing * .061], [.039, .096, .013], mat.gasket, .005)
    box(panel, 'Lock paddle', [handleX, y + .008, z + facing * .070], [.020, .067, .014], mat.steelLight, .004)
  }
}

export function buildGeneratorContext(parent: Group) {
  const enclosure = group(parent, 'Generator_Context')
  const left = -4.34, right = -1.845, front = -.219, rear = -1.280
  const x = (left + right) / 2, z = (front + rear) / 2
  const length = right - left, depth = front - rear
  for (const legX of [left + .194, right - .209]) for (const legZ of [rear + .123, front - .110]) {
    box(enclosure, 'Precast mounting pier', [legX, .074, legZ], [.353, .148, .274], mat.concrete, .014)
    box(enclosure, 'Resilient isolation pad', [legX, .160, legZ], [.179, .030, .150], mat.gasket, .006)
    box(enclosure, 'Skid bearing plate', [legX, .186, legZ], [.238, .024, .190], mat.frameShade, .003)
    for (const dx of [-.087, .087]) bolt(enclosure, [legX + dx, .202, legZ], .012)
  }
  for (const railZ of [rear + .105, front - .105]) {
    box(enclosure, 'Longitudinal skid channel', [x, .250, railZ], [length + .026, .113, .138], mat.lid, .006)
    box(enclosure, 'Lower skid flange', [x, .199, railZ], [length + .026, .015, .165], mat.frameShade, .003)
  }
  box(enclosure, 'Cast concrete riser upstand', [generator.x, .098, -.219], [.448, .196, .220], mat.concrete, .012)
  box(enclosure, 'Acoustic enclosure lower rail', [x, .339, z], [length, .074, depth], mat.ivory, .007)
  box(enclosure, 'Acoustic enclosure shell', [x, 1.003, z], [length - .044, 1.318, depth - .026], mat.ivory, .016)
  for (const edgeZ of [rear, front]) {
    for (const edgeX of [left + .027, right - .026]) {
      box(enclosure, 'Folded corner upright', [edgeX, .992, edgeZ], [.056, 1.268, .045], mat.ivory, .008)
    }
    box(enclosure, 'Continuous lower edge flashing', [x, .398, edgeZ], [length, .038, .061], mat.ivory, .005)
    box(enclosure, 'Drip edge above service panels', [x, 1.540, edgeZ], [length + .030, .044, .070], mat.ivory, .007)
  }
  generatorDoor(enclosure, left + .094, left + .970, front, 1)
  generatorDoor(enclosure, left + .994, right - .733, front, 1, true)
  generatorDoor(enclosure, left + .084, left + 1.23, rear, -1, true)
  generatorDoor(enclosure, left + 1.269, right - .078, rear, -1)

  for (const side of [-1, 1]) {
    const edgeX = side < 0 ? left : right
    box(enclosure, 'Rebated end panel', [edgeX, .955, z], [.032, 1.107, depth - .107], mat.ivory, .009)
    box(enclosure, 'Shadow line behind end vent', [edgeX + side * .018, 1.065, z], [.025, .449, .655], mat.lid, .009)
    for (let i = 0; i < 9; i++) {
      box(enclosure, 'Pressed end-wall louvre', [edgeX + side * .033, 1.247 - i * .045, z], [.048, .022, .624], mat.ivory, .003).rotation.z = side * .34
    }
    for (const localZ of [z - .365, z + .365]) {
      for (const height of [.465, 1.426]) bolt(enclosure, [edgeX + side * .021, height, localZ], .008).rotation.z = Math.PI / 2
    }
  }
  box(enclosure, 'Sealed enclosure roof skin', [x, 1.685, z], [length + .091, .071, depth + .095], mat.ivory, .012)
  for (const seam of [left + .63, right - .61]) {
    box(enclosure, 'Seamed roof panel overlap', [seam, 1.723, z], [.019, .010, depth + .046], mat.ivory, .004)
  }
}

export const buildingShell = {
  x: 2.480, width: 1.61, back: -.548, front: -.221, base: .253, top: 2.046,
  sleeveX: wall.x + .15, sleeveY: wall.terminalY + .182,
}

export function buildBuildingContext(parent: Group) {
  const node = group(parent, 'Building_Context')
  const { x, width, back, front, base, top, sleeveX, sleeveY } = buildingShell
  const right = x + width / 2, left = x - width / 2
  const height = top - base, cy = base + height / 2
  const inner = group(node, 'Building_Interior_Face')
  box(node, 'Concrete wall foundation and slab', [x, base / 2, -.751], [width + .045, base, 1.287], mat.concrete, .010)
  const outerWall = new Shape()
  rect(outerWall, 0, 0, width, height)
  hole(outerWall, sleeveX - x, sleeveY - cy, .075)
  extrude(node, 'Precast wall with aligned sleeve opening', outerWall, front - back - .016, [x, cy, back], mat.concrete)
  box(node, 'Precast return wall', [right - .112, cy, -.924], [.224, height, .832], mat.concrete, .004)
  box(node, 'Slim return behind the specimen edge', [left + .061, cy, -.924], [.122, height, .832], mat.concrete, .005)
  // Wrap the folded metal cladding around the corner and finish the exposed cut with flashing.
  const screen = new Shape()
  rect(screen, 0, 0, width, height)
  hole(screen, sleeveX - x, sleeveY - cy, .075)
  extrude(node, 'Exterior folded metal cladding with sleeved bore', screen, .023, [x, cy, front - .023], mat.cladding)
  for (const ribX of [1.704, 1.851, 2.004, 2.157, 2.361, 2.514, 2.667, 2.820, 2.973, 3.126]) {
    box(node, 'Exterior folded standing seam', [ribX, cy, front + .005], [.015, height - .038, .025], mat.cladding, .003)
    for (const y of [base + .058, top - .064]) bolt(node, [ribX + .023, y, front + .010], .0055, mat.frameShade).rotation.x = Math.PI / 2
  }
  for (let i = 0; i < 7; i++) {
    const z = front - .105 - i * .153
    box(node, 'Return wall standing seam', [right + .002, cy, z], [.021, height - .038, .018], mat.cladding, .004)
    bolt(node, [right + .009, base + .065, z + .022], .0055, mat.frameShade).rotation.z = Math.PI / 2
  }
  box(node, 'Clad return exterior skin', [right - .002, cy, -.772], [.031, height, 1.095], mat.cladding, .008)
  for (const topY of [base + .023, top - .013]) {
    box(node, 'Continuous cladding edge trim', [x, topY, front + .008], [width + .035, .037, .049], mat.cladding, .005)
    box(node, 'Return edge trim', [right + .001, topY, -.77], [.054, .037, 1.128], mat.cladding, .005)
  }
  box(node, 'Folded external corner flashing', [right + .005, cy, front + .002], [.049, height - .012, .054], mat.steelLight, .006)
  box(node, 'Capped specimen edge', [left, cy, (back + front) / 2], [.041, height, front - back + .03], mat.steelLight, .005)
  box(node, 'Clad slim return exterior skin', [left - .003, cy, -.935], [.028, height - .014, .822], mat.cladding, .005)
  for (const z of [-.61, -.78, -.95, -1.12, -1.28]) {
    box(node, 'Standing seam on slim return', [left - .018, cy, z], [.018, height - .048, .015], mat.cladding, .003)
  }
  for (const sx of [left + .057, right - .112]) {
    box(node, 'Galvanized folded rear edge band', [sx, cy, -1.343], [sx < x ? .142 : .245, height, .029], mat.steelLight, .005)
  }
  box(node, 'Folded coping and roof edge', [x, top + .026, -.771], [width + .068, .064, 1.146], mat.cladding, .010)
  box(node, 'Seamed bituminous roof membrane', [x, top + .064, -.771], [width + .015, .018, 1.061], mat.lid, .005)
  for (const sx of [x - .49, x + .493]) {
    box(node, 'Membrane flat folded seam', [sx, top + .075, -.771], [.029, .006, 1.057], mat.gasket, .003)
  }

  const liner = new Shape()
  rect(liner, 0, 0, width - .033, height - .05)
  hole(liner, sleeveX - x, sleeveY - cy, .075)
  extrude(inner, 'Interior liner with the aligned sleeve opening', liner, .018, [x, cy, back - .018], mat.interior)
  box(inner, 'Lined return and sealed edge', [right - .221, cy, -.940], [.025, height - .032, .794], mat.interior, .003)
  box(inner, 'Slim return inner liner', [left + .126, cy, -.942], [.027, height - .032, .796], mat.interior, .003)
  for (const z of [-.794, -1.153]) {
    box(inner, 'Roof channel spanning the two returns', [x - .038, top - .027, z], [width - .287, .060, .076], mat.frameShade, .004)
  }
  for (const seamX of [1.982, 2.638, 3.018]) {
    box(inner, 'Interior lining panel joint', [seamX, cy, back - .0185], [.005, height - .070, .004], mat.steelLight)
  }
  box(inner, 'Interior galvanized base shoe', [x, base + .065, back - .033], [width - .035, .091, .036], mat.cladding, .004)
  box(inner, 'Liner top channel and drip edge', [x, top - .033, back - .028], [width - .032, .046, .032], mat.cladding, .004)
  collar(inner, 'Rear sleeve compression flange', [sleeveX, sleeveY, back - .056], .109, .064, .038, mat.frameShade)
  collar(inner, 'Rear black compression ring', [sleeveX, sleeveY, back - .061], .081, .066, .007, mat.gasket)
  for (const [dx, dy] of [[-.091, 0], [.091, 0], [0, -.091], [0, .091]]) {
    bolt(inner, [sleeveX + dx, sleeveY + dy, back - .057], .009).rotation.x = Math.PI / 2
  }

  for (const y of [wall.floor + .08, wall.floor + .453]) {
    box(node, 'Enclosure stand-off rail', [wall.x, y, front + .014], [.621, .047, .049], mat.frameShade, .004)
  }
}

export function buildRiserSupports(parent: Group, x: number, floor: number) {
  for (const y of [floor - .104, .136]) {
    mesh(parent, 'Two-bolt galvanized riser saddle', new TorusGeometry(.083, .007, 10, 44), mat.steelLight, [x, y, 0]).rotation.x = Math.PI / 2
    for (const side of [-1, 1]) {
      const mountZ = y < .20 ? -.110 : -.221
      const foot: Point = [x + side * .089, y, mountZ / 2]
      box(parent, 'Riser saddle return bracket', foot, [.033, .039, -mountZ], mat.frameShade, .004)
      box(parent, 'Rear wall fixing plate', [foot[0], y, mountZ], [.061, .069, .018], mat.steelLight, .003)
      bolt(parent, [foot[0], y + .020, mountZ + .012], .008).rotation.x = Math.PI / 2
      bolt(parent, [foot[0], y - .020, mountZ + .012], .008).rotation.x = Math.PI / 2
    }
  }
}

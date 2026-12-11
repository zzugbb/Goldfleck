import {
  BoxGeometry, BufferGeometry, CylinderGeometry, ExtrudeGeometry, Float32BufferAttribute,
  Group, Mesh, MeshStandardMaterial, Path, Shape, TorusGeometry, Vector3,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import {
  cable, cablePath, chamberHalfDepth, chamberHalfWidth, duct, ductPaths, generator,
  stations, terminalPoint, vault, vaultOuterX, vaultOuterZ, wall, type Point,
} from './data.ts'

const finish = (name: string, color: string, roughness = 0.79, metalness = 0.04) =>
  new MeshStandardMaterial({ name, color, roughness, metalness })
const material = {
  earth: finish('Cut fill', '#8f7965', .97), gravel: finish('Compacted subbase', '#aaa08b', .97),
  asphalt: finish('Fine paved asphalt', '#626766', .95), concrete: finish('Precast concrete', '#b9b6a7', .92),
  frameShade: finish('Darkened galvanized steel', '#778078', .57, .42),
  lid: finish('Ductile cast iron', '#414747', .64, .4), lidRib: finish('Burnished cast ribs', '#515856', .66, .28),
  light: finish('Warm grey powder coat', '#c0c4b8', .57, .2), steel: finish('Galvanized steel', '#a6aca6', .43, .52),
  dark: finish('Dark graphite powder coat', '#3e514c', .55, .25), gasket: finish('EPDM gasket', '#293230', .91),
  duct: finish('Terracotta polymer duct', '#b56738', .78), ductCut: finish('Terracotta wall section', '#e4a173', .75),
  copper: finish('Tinned copper', '#b17b52', .47, .57), gray: finish('Cable jacket graphite', '#373b3e', .62),
  rubber: finish('Cable jacket black', '#25272a', .66), bands: [
    finish('Brown index sleeve', '#99614b'), finish('Black index sleeve', '#2a2e32'),
    finish('Grey index sleeve', '#a0a29b'), finish('Blue index sleeve', '#63859b'),
  ],
}

const geometryCache = new Map<string, BufferGeometry>()
function group(parent: Group, name: string, at: Point = [0, 0, 0]) {
  const node = new Group()
  node.name = name
  node.position.set(...at)
  parent.add(node)
  return node
}
function mesh(parent: Group, name: string, shape: BufferGeometry, mat: MeshStandardMaterial, at: Point = [0, 0, 0]) {
  const part = new Mesh(shape, mat)
  part.name = name
  part.position.set(...at)
  part.castShadow = part.receiveShadow = true
  parent.add(part)
  return part
}
function box(parent: Group, name: string, at: Point, size: Point, mat: MeshStandardMaterial, bevel = 0) {
  const key = `${size.join(',')}/${bevel}`
  let geometry = geometryCache.get(key)
  if (!geometry) {
    geometry = bevel ? new RoundedBoxGeometry(...size, 2, bevel) : new BoxGeometry(...size)
    geometryCache.set(key, geometry)
  }
  return mesh(parent, name, geometry, mat, at)
}
function rect(path: Path, x: number, y: number, width: number, height: number) {
  const left = x - width / 2, bottom = y - height / 2
  path.moveTo(left, bottom).lineTo(left + width, bottom).lineTo(left + width, bottom + height)
    .lineTo(left, bottom + height).closePath()
}
function hole(shape: Shape, x: number, y: number, radius: number) {
  const path = new Path()
  path.absarc(x, y, radius, 0, Math.PI * 2, true)
  shape.holes.push(path)
}
function extrude(parent: Group, name: string, outline: Shape, thickness: number, at: Point, mat: MeshStandardMaterial) {
  return mesh(parent, name, new ExtrudeGeometry(outline, { depth: thickness, bevelEnabled: false, curveSegments: 22 }), mat, at)
}
function collar(parent: Group, name: string, at: Point, outer: number, bore: number, thickness: number, mat: MeshStandardMaterial) {
  const outline = new Shape()
  outline.absarc(0, 0, outer, 0, Math.PI * 2)
  hole(outline, 0, 0, bore)
  return extrude(parent, name, outline, thickness, at, mat)
}
function bolt(parent: Group, at: Point, radius = .012, mat = material.steel) {
  return mesh(parent, 'Hex head', new CylinderGeometry(radius, radius, .009, 6), mat, at)
}

function terrain(root: Group) {
  const ground = group(root, 'Terrain')
  box(ground, 'Cut fill base', [0, -1.20, 0], [6.34, .31, 2.76], material.earth, .025)
  // The service strip has the actual rectangular well opening and the two riser bores.
  const back = group(ground, 'Terrain_Rear')
  const front = group(ground, 'Terrain_Foreground')
  for (const [parent, z] of [[back, -.89], [front, .89]] as const) {
    box(parent, 'Cut fill bank', [0, -.588, z], [6.34, .912, .98], material.earth)
    box(parent, 'Compacted subbase course', [0, -.09, z], [6.34, .085, .98], material.gravel)
    box(parent, 'Asphalt paving', [0, -.02375, z], [6.34, .0475, .98], material.asphalt)
  }
  const strip = group(ground, 'Terrain_Service_Strip')
  for (const layer of [
    { name: 'Cut fill between banks', top: -.1325, height: .9125, finish: material.earth },
    { name: 'Compacted subbase', top: -.0475, height: .085, finish: material.gravel },
    { name: 'Asphalt around real openings', top: 0, height: .0475, finish: material.asphalt },
  ]) {
    // Individual panels keep all of the well perimeter edges on the same structural datum.
    for (const side of [-1, 1]) {
      const width = 3.17 - vaultOuterX
      const center = side * (vaultOuterX + width / 2)
      const outline = new Shape()
      rect(outline, 0, 0, width, .8)
      if (layer.top > -.1) hole(outline, (side < 0 ? generator.x : wall.x) - center, 0, duct.outer)
      extrude(strip, layer.name, outline, layer.height, [center, layer.top - layer.height, 0], layer.finish).rotation.x = -Math.PI / 2
    }
  }
  for (let i = 0; i < 12; i++) {
    box(front, 'Service apron joint', [-2.93 + i * .533, .0003, .90], [.006, .001, .96], material.lid)
  }
}

function well(root: Group) {
  const node = group(root, 'Pull_Box')
  const height = vault.clear.height, base = vault.rimY - height
  box(node, 'Precast concrete invert', [0, base - .0525, 0], [vaultOuterX * 2, .105, vaultOuterZ * 2], material.concrete)
  for (const side of [-1, 1]) {
    const half = side === 1 ? group(node, 'Pull_Box_Front_Wall') : node
    box(half, 'Precast concrete longitudinal wall', [0, base + height / 2, side * (chamberHalfDepth + vault.wall / 2)],
      [vaultOuterX * 2, height, vault.wall], material.concrete)
    const panel = new Shape()
    rect(panel, 0, height / 2, vault.clear.depth, height)
    hole(panel, 0, duct.y - base, .101)
    extrude(node, 'Precast concrete wall with round duct penetration', panel, vault.wall,
      [side < 0 ? -vaultOuterX : chamberHalfWidth, base, 0], material.concrete).rotation.y = Math.PI / 2
    const face = side * chamberHalfWidth
    collar(node, 'Compression gasket at duct mouth', [face - .013, duct.y, 0], .101, duct.outer, .026, material.gasket).rotation.y = Math.PI / 2
    collar(node, 'Flared conduit mouth', [face - .019, duct.y, 0], .090, duct.inner, .038, material.ductCut).rotation.y = Math.PI / 2
    const eye = mesh(node, 'Galvanized pulling eye', new TorusGeometry(.033, .007, 9, 28), material.steel,
      [side * (chamberHalfWidth - .022), -.37, -.175])
    eye.rotation.y = Math.PI / 2
    box(node, 'Pulling eye anchor pad', [side * (chamberHalfWidth - .009), -.37, -.175], [.022, .10, .065], material.steel, .005)
  }
  const frame = group(node, 'Pull_Box_Frame')
  const removable = group(frame, 'Pull_Box_Front_Frame')
  const lx = vaultOuterX - .004, lz = vaultOuterZ - .004
  for (const side of [-1, 1]) {
    box(frame, 'Rebated steel frame end', [side * (lx - .034), -.048, 0], [.068, .066, lz * 2], material.lid, .004)
    box(side === 1 ? removable : frame, 'Rebated steel frame rail', [0, -.048, side * (lz - .034)],
      [(lx - .068) * 2, .066, .068], material.lid, .004)
  }
  const lid = group(node, 'Pull_Box_Cover')
  const coverWidth = (lx - .073) * 2, coverDepth = (lz - .073) * 2
  box(lid, 'Removable traffic cover', [0, -.019, 0], [coverWidth, .038, coverDepth], material.lid, .006)
  for (let row = 0; row < 6; row++) {
    for (let col = 0; col < 11; col++) {
      const x = -.385 + col * .077, z = -.258 + row * .1032
      if (Math.abs(x) > .30 && (row === 2 || row === 3)) continue
      box(lid, 'Cast anti-slip lug', [x, .0025, z], [.039, .005, .020], material.lidRib, .002).rotation.y = (row % 2 ? -1 : 1) * .55
    }
  }
  for (const side of [-1, 1]) {
    box(lid, 'Recessed lifting pocket', [side * .365, .0008, 0], [.092, .002, .071], material.gasket, .001)
    box(lid, 'Lifting pocket bridge', [side * .365, .007, 0], [.071, .014, .012], material.steel, .004)
  }
}

function enclosure(root: Group, station: typeof generator | typeof wall, side: 'Generator' | 'Building') {
  const isGenerator = side === 'Generator'
  const node = group(root, isGenerator ? 'Generator_Outlet' : 'Building_Inlet')
  const { x, floor, terminalY } = station
  const width = isGenerator ? .57 : .52, height = .66
  const mid = floor + height / 2, depth = .37
  const shell = isGenerator ? material.light : material.dark
  if (isGenerator) {
    const context = group(node, 'Generator_Context')
    // Cropped electrical end, with the cabinet separate from the container shell.
    box(context, 'Generator skid', [-2.558, .226, -.698], [1.18, .144, 1.19], material.lid, .02)
    box(context, 'Generator concrete pad', [-2.555, .075, -.698], [1.21, .15, 1.217], material.concrete, .024)
    box(context, 'Generator end-cladding', [-2.562, .962, -.746], [1.15, 1.39, 1.051], material.light, .013)
    box(context, 'Generator top coping', [-2.562, 1.669, -.729], [1.194, .071, 1.10], material.light, .015)
    for (let i = 0; i < 8; i++) {
      box(context, 'Folded steel seam', [-3.148, .973, -.273 - i * .135], [.028, 1.27, .054], material.light, .009)
    }
    for (let i = 0; i < 9; i++) {
      box(context, 'Folded front rib', [-3.113 + i * .122, .955, -.210], [.032, 1.27, .031], material.light, .007)
    }
    box(context, 'Electrical service inset', [-2.812, .987, -.204], [.495, .73, .032], material.gasket, .011)
    box(context, 'Service panel', [-2.812, .987, -.183], [.461, .696, .027], material.light, .011)
    for (let i = 0; i < 8; i++) {
      box(context, 'Pressed ventilation louvre', [-2.812, 1.223 - i * .048, -.166], [.375, .019, .021], material.dark, .004)
      box(context, 'Louvre rolled edge', [-2.812, 1.230 - i * .048, -.152], [.379, .012, .020], material.light, .004)
    }
  } else {
    const facade = group(node, 'Building_Context')
    box(facade, 'Exposed foundation slab', [2.375, .135, -.77], [1.56, .27, 1.18], material.concrete, .012)
    const core = new Shape()
    rect(core, 0, 0, 1.52, 1.39)
    hole(core, x + .15 - 2.375, terminalY + .182 - .958, .075)
    extrude(facade, 'Precast wall with aligned sleeve opening', core, .289, [2.375, .958, -.533], material.concrete)
    box(facade, 'Precast return wall', [3.009, .958, -.945], [.249, 1.39, .82], material.concrete)
    box(facade, 'Folded coping cap', [2.376, 1.675, -.786], [1.56, .06, 1.164], material.steel, .008)
    for (let i = 0; i < 4; i++) {
      const panel = new Shape()
      const centerY = .432 + i * .34
      rect(panel, 0, 0, 1.52, .333)
      if (i === 2) hole(panel, x + .15 - 2.375, terminalY + .182 - centerY, .075)
      extrude(facade, 'Light exterior rainscreen panel', panel, .026, [2.375, centerY, -.244], material.light)
    }
    for (const seam of [1.66, 1.90, 2.22, 2.49, 2.75, 3.01]) {
      box(facade, 'Standing rainscreen seam', [seam, .94, -.214], [.013, 1.35, .022], material.light, .003)
      for (const y of [.354, 1.546]) bolt(facade, [seam + .015, y, -.210], .007, material.frameShade).rotation.x = Math.PI / 2
    }
    for (const y of [floor + .082, floor + height - .184]) {
      box(facade, 'Wall mounting rail', [x, y, -.214], [width + .11, .045, .038], material.steel, .004)
    }
  }
  const back = new Shape()
  rect(back, 0, 0, width, height)
  if (!isGenerator) hole(back, .15, terminalY + .182 - mid, .075)
  extrude(node, 'Powder-coated back panel', back, .027, [x, mid, -.205], shell)
  for (const side of [-1, 1]) {
    box(node, 'Folded side wall', [x + side * (width / 2 - .014), mid, -.002], [.028, height, depth], shell, .007)
    box(node, 'Terminal rail stand-offs', [x + side * .143, terminalY - .013, -.096], [.049, .121, .12], material.gasket, .006)
  }
  box(node, 'Weather hood and drip edge', [x, floor + height + .012, .014], [width + .052, .035, depth + .069], shell, .009)
  const floorPlate = new Shape()
  rect(floorPlate, 0, 0, width - .028, depth)
  hole(floorPlate, 0, 0, duct.outer)
  extrude(node, 'Bottom plate with round cable aperture', floorPlate, .018, [x, floor, 0], material.steel).rotation.x = -Math.PI / 2
  collar(node, 'Finger-safe flexible cable bushing', [x, floor + .012, 0], .090, duct.inner, .020, material.gasket).rotation.x = -Math.PI / 2
  if (!isGenerator) {
    collar(node, 'Building-side sweep sleeve', [x + .15, terminalY + .182, -.563], .067, .052, .408, material.steel)
    collar(node, 'Wall penetration gasket', [x + .15, terminalY + .182, -.202], .074, .067, .027, material.gasket)
  }
  box(node, 'Insulated terminal rail', [x, terminalY + .022, -.066], [.371, .055, .045], material.gasket, .006)
  for (const [index, lane] of cable.lanes.entries()) {
    const [endX, y, endZ] = terminalPoint(station, lane)
    const fitting = mesh(node, `Terminal_${index + 1}`, new CylinderGeometry(.0159, .0159, .033, 20), material.copper,
      [endX, y + .012, endZ])
    fitting.userData.cable = index + 1
    box(node, `Terminal palm ${index + 1}`, [endX, y + .028, endZ - .046], [.031, .010, .090], material.copper, .002)
    bolt(node, [endX, y + .034, endZ - .060], .010)
    box(node, `Insulated terminal seat ${index + 1}`, [endX, y + .012, endZ - .069], [.048, .025, .062], material.gasket, .002)
    mesh(node, `Cable ID sleeve ${index + 1}`, new CylinderGeometry(.0147, .0147, .027, 20), material.bands[index],
      [endX, y - .038, endZ])
  }
  // A solid shank outside the cable opening supports the rising conduit.
  for (const y of [floor - .09, .135]) {
    mesh(node, 'Conduit saddle', new TorusGeometry(duct.outer + .002, .006, 10, 40), material.steel, [x, y, 0]).rotation.x = Math.PI / 2
    box(node, 'Riser saddle tab', [x + .099, y, -.012], [.056, .021, .023], material.steel, .004)
  }
  const cover = group(node, `${side}_Cabinet_Cover`)
  box(cover, 'Gasketed removable panel', [x, mid, .201], [width - .012, height - .042, .034], shell, .010)
  box(cover, 'Recessed latch escutcheon', [x + width / 2 - .071, mid, .221], [.051, .111, .010], material.gasket, .009)
  box(cover, 'Brushed lift handle', [x + width / 2 - .071, mid + .018, .229], [.028, .048, .010], material.steel, .006)
  box(cover, 'Anodized enclosure plate', [x - width / 2 + .102, floor + .112, .221], [.092, .040, .009], material.frameShade, .003)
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
  mesh(part, 'Conduit outer wall', shellSurface(duct.outer, false), material.duct)
  mesh(part, 'Conduit bore', shellSurface(duct.inner, true), material.duct)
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
    mesh(part, 'Longitudinal pipe cut', geometry, material.ductCut)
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
    const line = mesh(route, `FE01_Cable_${index + 1}`, geometry, index % 2 ? material.gray : material.rubber)
    line.userData = { from: `Generator_Outlet/Terminal_${index + 1}`, to: `Building_Inlet/Terminal_${index + 1}` }
  }
}

export function buildModel() {
  const root = new Group()
  root.name = 'Cable_Entry'
  root.userData = { units: 'metres', gradeY: 0, feeder: 'FE-01' }
  terrain(root)
  well(root)
  enclosure(root, generator, 'Generator')
  enclosure(root, wall, 'Building')
  cables(root)
  for (const station of stations) {
    const part = root.getObjectByName(station.node) as Group
    group(part, `${station.node}_Surface_Anchor`, [...station.surface])
    group(part, `${station.node}_Section_Anchor`, [...station.section])
  }
  return root
}

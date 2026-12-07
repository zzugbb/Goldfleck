import {
  BoxGeometry, BufferGeometry, CanvasTexture, CylinderGeometry, ExtrudeGeometry, Float32BufferAttribute, Group, LatheGeometry, Mesh,
  MeshStandardMaterial, Path, PlaneGeometry, RepeatWrapping, Shape, SphereGeometry, SRGBColorSpace,
  Vector2, Vector3,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'

// Vertiv SL-31045, pp. 1–2 and 6: enclosure dimensions, paired clips and LED legend.
// Vertiv SL-31015, pp. 1–2: LT500Y cable, four-pin connector and LT500-ET terminator.
export const sensingCableRadius = .003175
const connectorRadius = .01219
const labelWidth = .066
const labelLength = .085
const labelY = .05055
const labelZ = .005
const ledRows = [.413, .554, .695]
const ledX = -.0128

const coating = new MeshStandardMaterial({ color: '#3c3c3d', roughness: .74, metalness: .12 })
const steel = new MeshStandardMaterial({ color: '#9b9b96', roughness: .45, metalness: .62 })
const plastic = new MeshStandardMaterial({ color: '#29292a', roughness: .68 })
const rubber = new MeshStandardMaterial({ color: '#21201e', roughness: .86 })
const contacts = new MeshStandardMaterial({ color: '#a58b65', roughness: .45, metalness: .61 })
const collar = new MeshStandardMaterial({ color: '#b5542c', roughness: .71 })
const terminator = new MeshStandardMaterial({ color: '#686661', roughness: .57 })

function prepareCoating() {
  if (coating.bumpMap) return
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const pen = canvas.getContext('2d')!
  const pixels = pen.createImageData(128, 128)
  let seed = 90583
  for (let i = 0; i < pixels.data.length; i += 4) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    const grain = 103 + (seed >>> 27)
    pixels.data.set([grain, grain, grain, 255], i)
  }
  pen.putImageData(pixels, 0, 0)
  const texture = new CanvasTexture(canvas)
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.repeat.set(3, 3)
  texture.anisotropy = 8
  coating.bumpMap = texture
  coating.bumpScale = .00012
  coating.needsUpdate = true
}

function box(group: Group, material: MeshStandardMaterial, width: number, height: number, depth: number,
  x: number, y: number, z: number, radius = 0) {
  const geometry = radius
    ? new RoundedBoxGeometry(width, height, depth, 2, radius)
    : new BoxGeometry(width, height, depth)
  const mesh = new Mesh(geometry, material)
  mesh.position.set(x, y, z)
  group.add(mesh)
  return mesh
}

function axial(group: Group, material: MeshStandardMaterial, profile: readonly [x: number, radius: number][]) {
  const mesh = new Mesh(new LatheGeometry(profile.map(([x, radius]) => new Vector2(radius, x)), 48), material)
  mesh.rotation.z = -Math.PI / 2
  group.add(mesh)
  return mesh
}

function cylinder(group: Group, material: MeshStandardMaterial, radius: number, height: number,
  x: number, y: number, z: number, horizontal = false) {
  const mesh = new Mesh(new CylinderGeometry(radius, radius, height, 20), material)
  mesh.position.set(x, y, z)
  if (horizontal) mesh.rotation.z = -Math.PI / 2
  group.add(mesh)
  return mesh
}

function grip(group: Group, x: number, length: number, radius: number, bore: number) {
  const edge = new Shape()
  const bevel = .00028
  const ribs = 12, steps = 10 * ribs
  for (let i = 0; i < steps; i++) {
    const angle = 2 * Math.PI * i / steps
    const rib = 1 - .5 * (1 + Math.cos(ribs * angle))
    const r = radius - bevel - .00126 * (1 - rib * rib)
    const point = new Vector2(r * Math.cos(angle), r * Math.sin(angle))
    if (i) edge.lineTo(point.x, point.y)
    else edge.moveTo(point.x, point.y)
  }
  edge.closePath()
  const opening = new Path()
  opening.absarc(0, 0, bore + bevel, 0, 2 * Math.PI, true)
  edge.holes.push(opening)
  const shaft = new ExtrudeGeometry(edge, {
    depth: length - .00078, bevelSize: bevel, bevelThickness: .00039, bevelSegments: 2, curveSegments: 20,
  })
  // The normal merge tolerance is defined in model units. Smooth this profile in millimetres.
  shaft.scale(1000, 1000, 1000)
  const body = new Mesh(toCreasedNormals(shaft, Math.PI / 5).scale(.001, .001, .001), plastic)
  body.rotation.y = Math.PI / 2
  body.position.x = x + .00039
  group.add(body)
}

function floorPlate(group: Group) {
  const plate = new Shape()
  const x = .037, z = .0605
  plate.moveTo(-x, -z + .0015)
  plate.quadraticCurveTo(-x, -z, -x + .0015, -z)
  plate.lineTo(x - .0015, -z)
  plate.quadraticCurveTo(x, -z, x, -z + .0015)
  plate.lineTo(x, z - .0015)
  plate.quadraticCurveTo(x, z, x - .0015, z)
  plate.lineTo(-x + .0015, z)
  plate.quadraticCurveTo(-x, z, -x, z - .0015)
  plate.closePath()
  for (const end of [-.0554, .0554]) {
    const hole = new Path()
    hole.absarc(0, end, .0021, 0, 2 * Math.PI, true)
    plate.holes.push(hole)
  }
  const mesh = new Mesh(new ExtrudeGeometry(plate, { depth: .0018, bevelEnabled: false }), coating)
  mesh.rotation.x = -Math.PI / 2
  group.add(mesh)
}

function coverScrew(group: Group, z: number) {
  const driver = new Path()
  const half = .00186, arm = .00034
  driver.moveTo(-half, -arm)
  for (const [x, y] of [[-arm, -arm], [-arm, -half], [arm, -half], [arm, -arm], [half, -arm], [half, arm],
    [arm, arm], [arm, half], [-arm, half], [-arm, arm], [-half, arm]]) driver.lineTo(x, y)
  driver.closePath()
  const head = new Shape()
  head.absarc(0, 0, .00354, 0, Math.PI * 2)
  head.holes.push(driver)
  const shape = new ExtrudeGeometry(head, {
    depth: .00074, bevelSize: .00012, bevelThickness: .00018, bevelSegments: 2, curveSegments: 24,
  })
  const mesh = new Mesh(shape, steel)
  mesh.rotation.x = -Math.PI / 2
  mesh.position.set(0, .05054, z)
  group.add(mesh)
  cylinder(group, rubber, .0023, .00025, 0, .05057, z)
}

function droplet(context: CanvasRenderingContext2D, x: number, y: number, radius: number) {
  context.beginPath()
  context.moveTo(x, y - radius * 1.35)
  context.bezierCurveTo(x + radius * .28, y - radius * .78, x + radius * .83, y - radius * .08, x + radius * .83, y + radius * .31)
  context.bezierCurveTo(x + radius * .83, y + radius * 1.35, x - radius * .83, y + radius * 1.35, x - radius * .83, y + radius * .31)
  context.bezierCurveTo(x - radius * .83, y - radius * .08, x - radius * .28, y - radius * .78, x, y - radius * 1.35)
  context.fill()
}

function panelLabel() {
  const canvas = document.createElement('canvas')
  canvas.width = 768
  canvas.height = 960
  const ink = canvas.getContext('2d')!
  ink.scale(1.5, 1.5)
  const paper = ink.createLinearGradient(0, 0, 512, 640)
  paper.addColorStop(0, '#d8d8d5')
  paper.addColorStop(1, '#c7c8c5')
  ink.fillStyle = paper
  ink.beginPath()
  ink.roundRect(2, 2, 508, 636, 13)
  ink.fill()

  ink.fillStyle = '#303234'
  ink.font = '700 27px Arial, sans-serif'
  ink.fillText('VERTIV', 29, 73)
  ink.font = '500 23px Arial, sans-serif'
  ink.textAlign = 'right'
  ink.fillText('Liebert Liqui-Tect', 482, 73)
  ink.textAlign = 'left'
  droplet(ink, 218, 152, 13)
  droplet(ink, 258, 128, 13)
  droplet(ink, 298, 154, 13)
  ink.beginPath()
  ink.ellipse(256, 187, 86, 8, 0, 0, 2 * Math.PI)
  ink.ellipse(270, 197, 67, 5, 0, 0, 2 * Math.PI)
  ink.fill()

  const labels = [['System', 'Normal'], ['Alarm', 'Pending'], ['Leak', 'Detected']]
  for (const [i, [first, second]] of labels.entries()) {
    const y = ledRows[i] * 640
    ink.font = '600 25px Arial, sans-serif'
    ink.fillText(first, 215, y - 2)
    ink.fillText(second, 215, y + 24)
    ink.lineWidth = 3
    ink.strokeStyle = '#303234'
    if (i === 0) {
      ink.beginPath()
      ink.arc(71, y, 17, 0, Math.PI * 2)
      ink.stroke()
      ink.fillRect(69, y - 13, 4, 26)
    } else if (i === 1) {
      ink.beginPath()
      ink.moveTo(54, y - 15)
      ink.lineTo(87, y - 15)
      ink.lineTo(54, y + 16)
      ink.lineTo(87, y + 16)
      ink.closePath()
      ink.fill()
    } else droplet(ink, 70, y, 16)
  }
  ink.strokeStyle = '#464749'
  ink.lineWidth = 2.5
  ink.beginPath()
  ink.moveTo(359, 341)
  ink.lineTo(389, 341)
  ink.lineTo(397, 351)
  ink.moveTo(359, 455)
  ink.lineTo(389, 455)
  ink.lineTo(397, 445)
  ink.stroke()
  ink.fillRect(360, 388, 13, 14)
  ink.fillRect(379, 388, 13, 14)
  ink.beginPath()
  ink.moveTo(373, 408)
  ink.lineTo(381, 382)
  ink.stroke()
  ink.font = '500 19px Arial, sans-serif'
  ink.fillText('Cable', 399, 388)
  ink.fillText('Fault', 399, 412)
  ink.font = '600 25px Arial, sans-serif'
  ink.fillText('Reset', 219, 552)

  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 8
  return texture
}

function panelLed(group: Group, color: string, unlit: string, z: number) {
  const material = new MeshStandardMaterial({ color: unlit, roughness: .36, emissive: color, emissiveIntensity: 0 })
  cylinder(group, rubber, .00315, .00068, ledX, labelY + .00032, z)
  const dome = new Mesh(new SphereGeometry(.00257, 20, 12), material)
  dome.scale.y = .63
  dome.position.set(ledX, labelY + .00055, z)
  group.add(dome)
  return (on: boolean) => {
    material.color.set(on ? color : unlit)
    material.emissiveIntensity = on ? .68 : 0
  }
}

export function buildDetector() {
  prepareCoating()
  const group = new Group()
  group.name = 'Vertiv Liebert LT460'
  floorPlate(group)
  box(group, coating, .082, .0431, .103, 0, .02325, 0, .00115)
  box(group, rubber, .0818, .0038, .1052, 0, .0462, 0, .00038)
  box(group, coating, .083, .00175, .108, 0, .049425, 0, .00082)
  for (const side of [-1, 1]) {
    box(group, coating, .00112, .003, .106, side * .04094, .04716, 0, .00043)
    box(group, coating, .076, .0048, .00165, 0, .0042, side * .05245, .00036)
  }

  const label = new Mesh(new PlaneGeometry(labelWidth, labelLength), new MeshStandardMaterial({
    map: panelLabel(), roughness: .72, transparent: true, alphaTest: .3,
  }))
  label.rotation.x = -Math.PI / 2
  label.position.set(0, labelY, labelZ)
  group.add(label)

  coverScrew(group, -.0448)
  const resetZ = labelZ + labelLength * (.849 - .5)
  cylinder(group, steel, .00485, .00042, ledX, labelY + .00021, resetZ)
  cylinder(group, rubber, .00416, .00077, ledX, labelY + .00047, resetZ)

  const green = panelLed(group, '#5bd99a', '#37634e', labelZ + labelLength * (ledRows[0] - .5))
  panelLed(group, '#ffc445', '#44351b', labelZ + labelLength * (ledRows[1] - .5))
  const red = panelLed(group, '#ff391f', '#41231e', labelZ + labelLength * (ledRows[2] - .5))
  green(true)

  const sensor = new Group()
  sensor.position.set(.041, .031, .024)
  group.add(sensor)
  axial(sensor, plastic, [[0, 0], [0, .0098], [.0006, .01035], [.0023, .01035], [.0028, .010], [.0038, .0096]])
  grip(sensor, .0031, .0105, .0114, .0071)
  axial(sensor, rubber, [[.010, 0], [.010, .00685], [.0166, .00685], [.0173, .0062], [.0173, .0048], [.0139, .0048], [.0139, 0]])
  for (const y of [-.0018, .0018]) {
    for (const z of [-.0018, .0018]) cylinder(sensor, contacts, .00063, .0009, .0142, y, z, true)
  }

  // One clamped through-entry serves both the supply wiring and the relay outputs.
  const gland = new Group()
  gland.position.set(.041, .031, -.020)
  group.add(gland)
  axial(gland, rubber, [[0, 0], [0, .0085], [.0031, .0085], [.0054, .0071], [.0073, .0063], [.0073, .0032], [.0043, .0032], [.0043, 0]])
  box(gland, steel, .00155, .00255, .0218, .0051, -.0019, 0, .00051)
  for (const side of [-.0088, .0088]) {
    cylinder(gland, steel, .00145, .00092, .006, -.0019, side, true)
    box(gland, rubber, .00007, .00021, .00162, .00648, -.0019, side)
  }

  return {
    group,
    cablePort: new Vector3(.0583, .031, .024),
    powerExit: new Vector3(.0483, .031, -.020),
    setLeak(isWet: boolean, blinkOn = true) { red(isWet && blinkOn) },
  }
}

function endSleeve(group: Group) {
  // The molded resistor sleeve flattens where the end is sealed.
  const rings = [
    [.037, .0058, .0058], [.0469, .0061, .0061], [.04765, .00642, .00642],
    [.049, .0065, .0065], [.0548, .0063, .0063], [.0568, .0055, .0058],
    [.059, .00345, .00475], [.062, .00243, .00436], [.0659, .00187, .0051], [.06715, .0018, .0052],
  ]
  const vertices = []
  const indices = []
  const sides = 32
  for (const [i, [x, yRadius, zRadius]] of rings.entries()) {
    for (let j = 0; j < sides; j++) {
      const angle = j / sides * Math.PI * 2
      vertices.push(x, yRadius * Math.sin(angle), zRadius * Math.cos(angle))
      if (i === rings.length - 1) continue
      const current = i * sides + j, next = i * sides + (j + 1) % sides
      indices.push(current, current + sides, next, next, current + sides, next + sides)
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  group.add(new Mesh(geometry, terminator))
  box(group, rubber, .0037, .0038, .0107, .0687, 0, 0, .00048)
}

export function buildCableEnd(kind: 'plug' | 'termination' = 'termination') {
  const group = new Group()
  group.name = kind === 'termination' ? 'LT500Y with LT500-ET' : 'LT500Y four-pin connector'
  axial(group, rubber, [[0, 0], [0, .00335], [.0011, .00395], [.00365, .0042], [.0042, .0047], [.0047, .00545],
    [.0065, .0056], [.00735, .00527], [.0089, .0053], [.012, .00675], [.0155, .0085], [.019, .00905],
    [.022, .0094], [.024, .0088], [.026, .0088], [.026, 0]])
  axial(group, collar, [[.0205, .0088], [.0205, .00933], [.0212, .0098], [.022, .0101], [.0282, .0101],
    [.0291, .00992], [.030, .00955], [.030, .0088]])
  grip(group, .028, .0115, connectorRadius, .00805)
  axial(group, rubber, [[.033, 0], [.033, .0079], [.0394, .0079], [.0394, .0064], [.0353, .0064], [.0353, 0]])
  if (kind === 'termination') {
    // The threaded portion of the 38 mm part sits inside the installed plug.
    endSleeve(group)
  } else {
    for (const y of [-.0024, .0024]) {
      for (const z of [-.0024, .0024]) cylinder(group, contacts, .00078, .00155, .0361, y, z, true)
    }
  }
  return group
}

// The clip straddles the cable surface while its pad sits to one side of the run.
// In use, the second clip mirrors the first with a short offset along the cable.
const clipProfile = new Shape()
clipProfile.moveTo(-.0177, .00035)
clipProfile.lineTo(-.00353, .00035)
clipProfile.quadraticCurveTo(-.00342, .00155, -.00434, .0032)
clipProfile.quadraticCurveTo(-.00464, .0063, -.0014, .00665)
clipProfile.quadraticCurveTo(.0004, .00663, .00219, .00614)
clipProfile.quadraticCurveTo(.00268, .00611, .00255, .00669)
clipProfile.bezierCurveTo(.00204, .00829, -.00045, .00922, -.003, .00896)
clipProfile.bezierCurveTo(-.00548, .00875, -.007, .00665, -.00756, .00404)
clipProfile.quadraticCurveTo(-.00781, .00296, -.00916, .00291)
clipProfile.lineTo(-.0166, .00224)
clipProfile.quadraticCurveTo(-.0176, .00223, -.0177, .00159)
clipProfile.closePath()
const clipGeometry = new ExtrudeGeometry(clipProfile, {
  depth: .0098, bevelSize: .00031, bevelThickness: .00035, bevelSegments: 2, curveSegments: 8,
})
clipGeometry.scale(1000, 1000, 1000)
toCreasedNormals(clipGeometry, Math.PI / 5)
clipGeometry.scale(.001, .001, .001)
clipGeometry.rotateY(Math.PI / 2)
clipGeometry.translate(-.0049, 0, 0)

export function buildHoldDownClip() {
  const group = new Group()
  group.name = 'Leak detection cable hold-down clip'
  group.add(new Mesh(clipGeometry, plastic))
  return group
}

export function buildSensingCableMaterial(lengthMeters: number) {
  const map = document.createElement('canvas')
  const bump = document.createElement('canvas')
  const size = 128
  map.width = map.height = bump.width = bump.height = size
  const ink = map.getContext('2d')!
  const relief = bump.getContext('2d')!
  const colors = ink.createImageData(size, size)
  const fibers = relief.createImageData(size, size)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size
      const twist = 2 * v - u
      const strand = Math.abs(Math.sin(Math.PI * twist))
      const sense = 1 - Math.min(1, Math.max(0, (strand - .091) / .122))
      const warp = Math.cos(2 * Math.PI * (8 * u + 12 * v))
      const weft = Math.cos(2 * Math.PI * (9 * u - 12 * v))
      const braid = warp * weft
      const tread = 1 + .083 * braid - .083 * Math.cos(2 * Math.PI * twist)
      const i = (y * size + x) * 4
      colors.data[i] = (219 - 170 * sense) * tread
      colors.data[i + 1] = (177 - 133 * sense) * tread
      colors.data[i + 2] = (52 - 14 * sense) * tread
      colors.data[i + 3] = 255
      const gray = 128 + 25 * braid - 13 * Math.cos(2 * Math.PI * twist)
      fibers.data.set([gray, gray, gray, 255], i)
    }
  }
  ink.putImageData(colors, 0, 0)
  relief.putImageData(fibers, 0, 0)
  const texture = new CanvasTexture(map)
  const bumpMap = new CanvasTexture(bump)
  texture.colorSpace = SRGBColorSpace
  const periods = Math.max(1, Math.round(lengthMeters / .012))
  for (const item of [texture, bumpMap]) {
    item.wrapS = item.wrapT = RepeatWrapping
    item.repeat.set(periods, 1)
    item.anisotropy = 8
  }
  return new MeshStandardMaterial({ map: texture, bumpMap, bumpScale: .00029, roughness: .86 })
}

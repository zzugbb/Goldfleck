import {
  BoxGeometry, CanvasTexture, CylinderGeometry, ExtrudeGeometry, Group, LatheGeometry, Mesh,
  MeshStandardMaterial, Path, PlaneGeometry, RepeatWrapping, Shape, SphereGeometry, SRGBColorSpace,
  Vector2, Vector3,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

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

const coating = new MeshStandardMaterial({ color: '#323235', roughness: .59, metalness: .17 })
const steel = new MeshStandardMaterial({ color: '#848689', roughness: .36, metalness: .62 })
const plastic = new MeshStandardMaterial({ color: '#252527', roughness: .58 })
const rubber = new MeshStandardMaterial({ color: '#1a1a1b', roughness: .82 })
const contacts = new MeshStandardMaterial({ color: '#a58b65', roughness: .45, metalness: .61 })
const collar = new MeshStandardMaterial({ color: '#cc5f25', roughness: .65 })
const terminator = new MeshStandardMaterial({ color: '#595954', roughness: .73 })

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
  const mesh = new Mesh(new LatheGeometry(profile.map(([x, radius]) => new Vector2(radius, x)), 32), material)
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
  const ribs = 12
  for (let i = 0; i <= ribs * 4; i++) {
    const angle = 2 * Math.PI * i / (ribs * 4)
    const r = i % 4 === 1 || i % 4 === 2 ? radius : radius * .87
    if (i) edge.lineTo(r * Math.cos(angle), r * Math.sin(angle))
    else edge.moveTo(r * Math.cos(angle), 0)
  }
  const opening = new Path()
  opening.absarc(0, 0, bore, 0, 2 * Math.PI, true)
  edge.holes.push(opening)
  const body = new Mesh(new ExtrudeGeometry(edge, { depth: length, bevelEnabled: false }), plastic)
  body.rotation.y = Math.PI / 2
  body.position.x = x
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
  paper.addColorStop(0, '#e3e4e4')
  paper.addColorStop(1, '#bfc1c2')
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
  const group = new Group()
  group.name = 'Vertiv Liebert LT460'
  floorPlate(group)
  box(group, coating, .079, .0441, .103, 0, .0238, 0, .00135)
  box(group, rubber, .0812, .00065, .1062, 0, .0459, 0, .00018)
  box(group, coating, .083, .0038, .108, 0, .0484, 0, .0009)
  for (const z of [-.052, .052]) box(group, coating, .078, .006, .0024, 0, .005, z, .00038)

  const label = new Mesh(new PlaneGeometry(labelWidth, labelLength), new MeshStandardMaterial({
    map: panelLabel(), roughness: .72, transparent: true, alphaTest: .3,
  }))
  label.rotation.x = -Math.PI / 2
  label.position.set(0, labelY, labelZ)
  group.add(label)

  const screwZ = -.0448
  cylinder(group, steel, .0037, .00145, 0, .05065, screwZ)
  box(group, rubber, .00365, .00013, .00064, 0, .05143, screwZ)
  box(group, rubber, .00064, .00013, .00365, 0, .05145, screwZ)
  const resetZ = labelZ + labelLength * (.849 - .5)
  cylinder(group, steel, .0051, .00074, ledX, labelY + .00036, resetZ)
  cylinder(group, coating, .00425, .00125, ledX, labelY + .00085, resetZ)

  const green = panelLed(group, '#5bd99a', '#37634e', labelZ + labelLength * (ledRows[0] - .5))
  panelLed(group, '#ffc445', '#44351b', labelZ + labelLength * (ledRows[1] - .5))
  const red = panelLed(group, '#ff391f', '#41231e', labelZ + labelLength * (ledRows[2] - .5))
  green(true)

  const sensor = new Group()
  sensor.position.set(.041, .031, .024)
  group.add(sensor)
  axial(sensor, plastic, [[0, 0], [0, .010], [.0028, .010], [.0038, .0096]])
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
  box(gland, steel, .0016, .0025, .0218, .0051, -.0019, 0, .00045)
  for (const side of [-.0088, .0088]) cylinder(gland, steel, .00145, .0011, .006, -.0019, side, true)

  return {
    group,
    cablePort: new Vector3(.0583, .031, .024),
    powerExit: new Vector3(.0483, .031, -.020),
    setLeak(isWet: boolean, blinkOn = true) { red(isWet && blinkOn) },
  }
}

export function buildCableEnd(kind: 'plug' | 'termination' = 'termination') {
  const group = new Group()
  group.name = kind === 'termination' ? 'LT500Y with LT500-ET' : 'LT500Y four-pin connector'
  axial(group, rubber, [[0, 0], [0, .0036], [.004, .0036], [.004, .0056], [.008, .0056], [.009, .0052],
    [.014, .0087], [.022, .0094], [.024, .0088], [.026, .0088], [.026, 0]])
  axial(group, collar, [[.0205, .0088], [.0205, .0097], [.022, .0101], [.0291, .0101], [.030, .0097], [.030, .0088]])
  grip(group, .028, .0115, connectorRadius, .00805)
  axial(group, rubber, [[.033, 0], [.033, .0079], [.0394, .0079], [.0394, .0064], [.0353, .0064], [.0353, 0]])
  if (kind === 'termination') {
    // The threaded portion of the 38 mm part sits inside the installed plug.
    axial(group, terminator, [[.037, 0], [.037, .0061], [.0477, .0061], [.0477, .0065],
      [.0492, .0065], [.0545, .0063], [.057, .0051], [.0602, .0054], [.0669, .0061], [.0669, 0]])
    box(group, rubber, .0037, .0037, .0107, .0687, 0, 0, .00065)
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
clipProfile.moveTo(-.018, 0)
clipProfile.lineTo(-.0034, 0)
clipProfile.lineTo(-.0034, .0014)
clipProfile.lineTo(-.0044, .0031)
clipProfile.quadraticCurveTo(-.0048, .0064, -.0014, .00665)
clipProfile.lineTo(.0025, .00615)
clipProfile.lineTo(.0027, .0072)
clipProfile.quadraticCurveTo(.001, .0095, -.003, .0093)
clipProfile.quadraticCurveTo(-.0072, .0088, -.0078, .0032)
clipProfile.lineTo(-.018, .0022)
clipProfile.closePath()
const clipGeometry = new ExtrudeGeometry(clipProfile, { depth: .0105, bevelEnabled: false, curveSegments: 5 })
clipGeometry.rotateY(Math.PI / 2)
clipGeometry.translate(-.00525, 0, 0)

export function buildHoldDownClip() {
  const group = new Group()
  group.name = 'Leak detection cable hold-down clip'
  group.add(new Mesh(clipGeometry, plastic))
  return group
}

export function buildSensingCableMaterial(lengthMeters: number) {
  const map = document.createElement('canvas')
  const bump = document.createElement('canvas')
  const size = 96
  map.width = map.height = bump.width = bump.height = size
  const ink = map.getContext('2d')!
  const relief = bump.getContext('2d')!
  const colors = ink.createImageData(size, size)
  const fibers = relief.createImageData(size, size)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size
      const twist = Math.abs(Math.sin(Math.PI * (2 * v - u)))
      const sense = 1 - Math.min(1, Math.max(0, (twist - .14) / .16))
      const braid = Math.cos(2 * Math.PI * (5 * u + 8 * v)) * Math.cos(2 * Math.PI * (6 * u - 12 * v))
      const tread = 1 + .09 * braid - .08 * Math.cos(2 * Math.PI * (2 * v - u))
      const i = (y * size + x) * 4
      colors.data[i] = (235 - 202 * sense) * tread
      colors.data[i + 1] = (193 - 161 * sense) * tread
      colors.data[i + 2] = (49 - 22 * sense) * tread
      colors.data[i + 3] = 255
      const gray = 128 + 29 * braid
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
  return new MeshStandardMaterial({ map: texture, bumpMap, bumpScale: .00019, roughness: .81 })
}

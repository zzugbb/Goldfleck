import {
  BoxGeometry, CanvasTexture, CatmullRomCurve3, Color, CylinderGeometry, Group, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, PlaneGeometry, RepeatWrapping, SRGBColorSpace, TubeGeometry, Vector3,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { buildCableEnd, buildDetector, buildHoldDownClip, buildSensingCableMaterial, sensingCableRadius } from './detector-model'

export const deckHeight = .32

function surface(tones: [string, string, string], size: number, roughness: number) {
  const seed = document.createElement('canvas')
  seed.width = seed.height = 192
  const ink = seed.getContext('2d')!
  ink.fillStyle = tones[0]
  ink.fillRect(0, 0, 192, 192)
  let state = 203
  for (let index = 0; index < 26000; index++) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    const x = (state >>> 4) % 192, y = (state >>> 16) % 192
    ink.globalAlpha = .07 + .10 * ((state >>> 25) & 1)
    ink.fillStyle = tones[state & 1 ? 1 : 2]
    ink.fillRect(x, y, 1 + ((state >>> 29) & 1), 1)
  }
  const map = new CanvasTexture(seed)
  map.colorSpace = SRGBColorSpace
  map.wrapS = map.wrapT = RepeatWrapping
  map.repeat.set(size, size)
  map.anisotropy = 8
  return new MeshStandardMaterial({ map, roughness })
}

function mesh(parent: Group, geometry: BoxGeometry | CylinderGeometry | RoundedBoxGeometry,
  material: MeshStandardMaterial, x: number, y: number, z: number) {
  const piece = new Mesh(geometry, material)
  piece.position.set(x, y, z)
  parent.add(piece)
  return piece
}

function shade(width: number, depth: number, x: number, y: number, z: number, opacity: number) {
  const seed = document.createElement('canvas')
  seed.width = seed.height = 64
  const ink = seed.getContext('2d')!
  const gradient = ink.createRadialGradient(32, 32, 5, 32, 32, 31)
  gradient.addColorStop(0, '#121c1b')
  gradient.addColorStop(.48, '#182423a8')
  gradient.addColorStop(1, '#15232100')
  ink.fillStyle = gradient
  ink.fillRect(0, 0, 64, 64)
  const material = new MeshBasicMaterial({ map: new CanvasTexture(seed), transparent: true, depthWrite: false, opacity })
  const shadow = new Mesh(new PlaneGeometry(width, depth), material)
  shadow.rotation.x = -Math.PI / 2
  shadow.position.set(x, y, z)
  return shadow
}

function floor() {
  const group = new Group(), deck = new Group(), deckContext = new Group()
  group.add(deck, deckContext)

  const concrete = surface(['#676d66', '#393f3c', '#929b8e'], 7, .96)
  const concreteEdge = new MeshStandardMaterial({ color: '#485451', roughness: .93 })
  const tile = surface(['#acb4a9', '#767e72', '#ced2c4'], 1, .84)
  const tileEdge = new MeshStandardMaterial({ color: '#3e4d48', roughness: .76 })
  const steel = new MeshStandardMaterial({ color: '#8f9991', metalness: .66, roughness: .44 })
  const rubber = new MeshStandardMaterial({ color: '#353f3b', roughness: .95 })
  const raft = new Mesh(new BoxGeometry(3.2, .10, 3.2), [concreteEdge, concreteEdge, concrete, concreteEdge, concreteEdge, concreteEdge])
  raft.position.y = -.05
  group.add(raft)
  group.add(shade(2.5, 2.5, 0, .0003, 0, .48))

  const tileTop = new RoundedBoxGeometry(.595, .013, .595, 2, .0025)
  const tileBottom = new BoxGeometry(.592, .032, .592)
  for (let row = -2; row <= 2; row++) {
    for (let col = -2; col <= 2; col++) {
      const parent = row === -2 || col === -2 ? deckContext : deck
      mesh(parent, tileTop, tile, col * .6, deckHeight - .0065, row * .6)
      mesh(parent, tileBottom, tileEdge, col * .6, deckHeight - .029, row * .6)
    }
  }

  const foot = new BoxGeometry(.115, .006, .115)
  const shaft = new CylinderGeometry(.014, .018, .245, 12)
  const rim = new CylinderGeometry(.024, .024, .012, 6)
  const head = new BoxGeometry(.12, .014, .12)
  for (let row = -2; row <= 2; row++) {
    for (let col = -2; col <= 2; col++) {
      const x = (col + .5) * .6, z = (row + .5) * .6
      const parent = row === -2 || col === -2 ? deckContext : deck
      mesh(parent, foot, steel, x, .003, z)
      mesh(parent, shaft, steel, x, .123, z)
      mesh(parent, rim, steel, x, .023, z)
      mesh(parent, head, steel, x, .265, z)
      mesh(parent, head, rubber, x, .275, z)
    }
  }
  const beamX = new BoxGeometry(3, .029, .029)
  const beamZ = new BoxGeometry(.029, .029, 3)
  for (const coord of [-1.5, -.9, -.3, .3, .9, 1.5]) {
    mesh(deck, beamX, steel, 0, .273, coord)
    mesh(deck, beamZ, steel, coord, .273, 0)
  }
  return { group, deck, deckContext }
}

function rope(points: Vector3[], radius: number, material: MeshStandardMaterial, segments = 240) {
  const route = new CatmullRomCurve3(points)
  return new Mesh(new TubeGeometry(route, segments, radius, 10, false), material)
}

export function buildInstallation() {
  const { group, deck, deckContext } = floor()
  const detector = buildDetector()
  const modulePosition = new Vector3(-.66, .0004, .69)
  detector.group.position.copy(modulePosition)
  group.add(detector.group)
  group.add(shade(.29, .24, modulePosition.x + .037, .0008, modulePosition.z, .62))

  const plugBase = detector.cablePort.clone().add(modulePosition).add(new Vector3(.0395, 0, 0))
  const plug = buildCableEnd('plug')
  plug.rotation.y = Math.PI
  plug.position.copy(plugBase)
  group.add(plug)

  const height = sensingCableRadius + .0003
  const endPosition = new Vector3(-.78, .0122, .694)
  const points = [
    plugBase,
    new Vector3(-.51, .0312, .714),
    new Vector3(-.438, height, .735),
    new Vector3(-.26, height, .753),
    new Vector3(.26, height, .756),
    new Vector3(.61, height, .756),
    new Vector3(.73, height, .711),
    new Vector3(.765, height, .59),
    new Vector3(.766, height, -.53),
    new Vector3(.733, height, -.714),
    new Vector3(.60, height, -.765),
    new Vector3(-.64, height, -.765),
    new Vector3(-.746, height, -.696),
    new Vector3(-.775, height, -.56),
    new Vector3(-.78, height, .50),
    new Vector3(-.78, height, .654),
    endPosition,
  ]
  const route = new CatmullRomCurve3(points)
  const sensingWire = new Mesh(new TubeGeometry(route, 540, sensingCableRadius, 12, false),
    buildSensingCableMaterial(route.getLength()))
  group.add(sensingWire)
  const termination = buildCableEnd('termination')
  termination.position.copy(endPosition)
  termination.rotation.y = -Math.PI / 2
  group.add(termination)

  // Pairs on the floor immediately before/after each bend and on the straight run.
  const clipPositions = [.111, .127, .197, .210, .410, .426, .480, .495, .690, .704, .760, .773, .935, .950]
  const clipCenter = route.getPointAt((clipPositions[0] + clipPositions[1]) / 2)
  for (const [index, ratio] of clipPositions.entries()) {
    const clip = buildHoldDownClip()
    const tangent = route.getTangentAt(ratio)
    clip.position.copy(route.getPointAt(ratio))
    clip.position.y = .0003
    clip.rotation.y = -Math.atan2(tangent.z, tangent.x) + index % 2 * Math.PI
    group.add(clip)
  }

  const wiringBase = detector.powerExit.clone().add(modulePosition)
  const wiring = rope([wiringBase,
    new Vector3(-.566, .03, .666), new Vector3(-.537, .017, .618),
    new Vector3(-.583, .004, .574), new Vector3(-.694, .004, .587),
    new Vector3(-.737, .004, .643), new Vector3(-.739, .004, .781),
    new Vector3(-.781, .004, .834), new Vector3(-1.12, .004, .85), new Vector3(-1.59, .004, .85),
  ], .0032, new MeshStandardMaterial({ color: '#252b2a', roughness: .88 }), 150)
  group.add(wiring)

  const zoneMaterial = new MeshBasicMaterial({
    color: new Color('#e89252'), transparent: true, opacity: .42, depthWrite: false,
  })
  const zone = new Group()
  const tint = new Mesh(new PlaneGeometry(1.51, 1.51), zoneMaterial)
  tint.rotation.x = -Math.PI / 2
  tint.position.y = .00055
  zone.add(tint)
  group.add(zone)

  return { group, deck, deckContext, zone, detector, modulePosition, endPosition, clipCenter }
}

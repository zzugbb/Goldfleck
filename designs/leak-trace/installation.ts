import {
  BoxGeometry, CanvasTexture, CatmullRomCurve3, Color, CylinderGeometry, Group, InstancedMesh, MathUtils, Matrix4, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, PlaneGeometry, RepeatWrapping, SRGBColorSpace, Shape, ShapeGeometry, TubeGeometry, Vector3,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { buildCableEnd, buildDetector, buildHoldDownClip, buildSensingCableMaterial, sensingCableRadius } from './detector-model'

export const deckHeight = .32

const slabWidth = 3.2

function surface(base: [number, number, number], concrete: boolean) {
  const canvas = document.createElement('canvas')
  const relief = document.createElement('canvas')
  const side = 256
  canvas.width = canvas.height = relief.width = relief.height = side
  const ink = canvas.getContext('2d')!, depth = relief.getContext('2d')!
  const colors = ink.createImageData(side, side), heights = depth.createImageData(side, side)
  let seed = 741
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      const noise = (seed >>> 24) / 255 - .5
      const aggregate = ((seed >>> 13) & 127) < 5 ? -12 : 0
      const cloud = Math.sin((2 * x + y) * Math.PI / 128) * Math.sin((x - 3 * y) * Math.PI / 128)
      const variation = noise * 9 + aggregate + cloud * (concrete ? 1.7 : .8)
      const i = (y * side + x) * 4
      colors.data.set([base[0] + variation, base[1] + variation, base[2] + variation, 255], i)
      const height = 128 + noise * 36 + aggregate
      heights.data.set([height, height, height, 255], i)
    }
  }
  ink.putImageData(colors, 0, 0)
  depth.putImageData(heights, 0, 0)
  const map = new CanvasTexture(canvas), bumpMap = new CanvasTexture(relief)
  map.colorSpace = SRGBColorSpace
  for (const texture of [map, bumpMap]) {
    texture.wrapS = texture.wrapT = RepeatWrapping
    texture.repeat.setScalar(concrete ? 6 : 1)
    texture.anisotropy = 8
  }
  return new MeshStandardMaterial({
    map, bumpMap, bumpScale: concrete ? .00042 : .00016, roughness: concrete ? .91 : .69,
  })
}

function mesh(parent: Group, geometry: BoxGeometry, material: MeshStandardMaterial, x: number, y: number, z: number) {
  const piece = new Mesh(geometry, material)
  piece.position.set(x, y, z)
  parent.add(piece)
}

function shadowTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 96
  const ink = canvas.getContext('2d')!
  const gradient = ink.createRadialGradient(48, 48, 13, 48, 48, 47)
  gradient.addColorStop(0, '#182024')
  gradient.addColorStop(.60, '#18202498')
  gradient.addColorStop(1, '#18202400')
  ink.fillStyle = gradient
  ink.fillRect(0, 0, 96, 96)
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  return texture
}

function shade(texture: CanvasTexture, width: number, depth: number, x: number, y: number, z: number, opacity: number) {
  const shadow = new Mesh(new PlaneGeometry(width, depth),
    new MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, opacity }))
  shadow.rotation.x = -Math.PI / 2
  shadow.position.set(x, y, z)
  return shadow
}

function floor(contact: CanvasTexture) {
  const group = new Group(), deck = new Group(), deckContext = new Group()
  group.add(deck, deckContext)

  const concrete = surface([108, 107, 104], true)
  const concreteEdge = new MeshStandardMaterial({ color: '#666864', roughness: .94 })
  const tile = surface([177, 181, 181], false)
  const trim = new MeshStandardMaterial({ color: '#505658', roughness: .83 })
  const pan = new MeshStandardMaterial({ color: '#777e81', metalness: .53, roughness: .50 })
  const steel = new MeshStandardMaterial({ color: '#a0a7a9', metalness: .73, roughness: .37 })
  const rubber = new MeshStandardMaterial({ color: '#383f42', roughness: .94 })
  const raft = new Mesh(new BoxGeometry(slabWidth, .10, slabWidth),
    [concreteEdge, concreteEdge, concrete, concreteEdge, concreteEdge, concreteEdge])
  raft.position.y = -.05
  group.add(raft)
  deck.add(shade(contact, 3.35, 3.35, 0, .0004, 0, .39))

  const tileTop = new RoundedBoxGeometry(.594, .004, .594, 2, .0015)
  const tileTrim = new RoundedBoxGeometry(.594, .006, .594, 2, .0015)
  const tileBottom = new RoundedBoxGeometry(.589, .030, .589, 2, .0032)
  for (let row = -2; row <= 2; row++) {
    for (let col = -2; col <= 2; col++) {
      const parent = row === -2 || col === -2 ? deckContext : deck
      mesh(parent, tileTop, tile, col * .6, deckHeight - .002, row * .6)
      mesh(parent, tileTrim, trim, col * .6, deckHeight - .007, row * .6)
      mesh(parent, tileBottom, pan, col * .6, deckHeight - .025, row * .6)
    }
  }

  const contextPosts: Vector3[] = [], otherPosts: Vector3[] = []
  const shadowMesh = new PlaneGeometry(.26, .24).rotateX(-Math.PI / 2)
  const shadowMaterial = new MeshBasicMaterial({ map: contact, transparent: true, depthWrite: false, opacity: .32 })
  for (let row = -3; row <= 2; row++) {
    for (let col = -3; col <= 2; col++) {
      const positions = row <= -2 || col <= -2 ? contextPosts : otherPosts
      positions.push(new Vector3((col + .5) * .6, 0, (row + .5) * .6))
    }
  }

  const parts = [
    { geometry: new RoundedBoxGeometry(.108, .005, .108, 2, .0018), y: .0025, material: steel },
    { geometry: new CylinderGeometry(.013, .0165, .221, 20), y: .114, material: steel },
    { geometry: new CylinderGeometry(.0105, .0105, .058, 16), y: .246, material: pan },
    { geometry: new CylinderGeometry(.017, .017, .011, 6), y: .237, material: steel },
    { geometry: new RoundedBoxGeometry(.105, .006, .105, 2, .0017), y: .273, material: steel },
    { geometry: new BoxGeometry(.096, .004, .096), y: .278, material: rubber },
    { geometry: shadowMesh, y: .0007, material: shadowMaterial },
  ]
  const transform = new Matrix4()
  for (const [parent, posts] of [[deck, otherPosts], [deckContext, contextPosts]] as const) {
    for (const { geometry, material, y } of parts) {
      const instances = new InstancedMesh(geometry, material, posts.length)
      posts.forEach(({ x, z }, index) => instances.setMatrixAt(index, transform.makeTranslation(x, y, z)))
      parent.add(instances)
    }
  }

  const railX = new RoundedBoxGeometry(.576, .033, .023, 2, .0017)
  const railZ = new RoundedBoxGeometry(.023, .033, .576, 2, .0017)
  for (let seam = -3; seam <= 2; seam++) {
    const axis = (seam + .5) * .6
    for (let tileIndex = -2; tileIndex <= 2; tileIndex++) {
      const span = tileIndex * .6
      mesh(seam <= -2 || tileIndex === -2 ? deckContext : deck, railX, pan, span, .261, axis)
      mesh(seam <= -2 || tileIndex === -2 ? deckContext : deck, railZ, pan, axis, .261, span)
    }
  }
  return { group, deck, deckContext }
}

class FloorCable extends CatmullRomCurve3 {
  private readonly ramps: { start: number; end: number; rise: number }[]

  constructor(points: Vector3[], ramps: [Vector3, Vector3][]) {
    super(points)
    this.ramps = ramps.map(([start, end]) => ({ start: points.indexOf(start), end: points.indexOf(end), rise: end.y - start.y }))
  }

  override getPoint(t: number, target = new Vector3()) {
    const point = super.getPoint(t, target)
    const step = t * (this.points.length - 1)
    // The horizontal spline can round the bends. A bounded vertical ramp
    // keeps the jacket above the floor and flat at its contact and mating points.
    let y = this.points[0].y
    for (const ramp of this.ramps) y += ramp.rise * MathUtils.smoothstep(step, ramp.start, ramp.end)
    return point.setY(y)
  }
}

export function buildInstallation() {
  const contact = shadowTexture()
  const { group, deck, deckContext } = floor(contact)
  const detector = buildDetector()
  const modulePosition = new Vector3(-.66, .0004, .69)
  detector.group.position.copy(modulePosition)
  group.add(detector.group)
  group.add(shade(contact, .128, .156, modulePosition.x + .005, .001, modulePosition.z + .006, .48))

  const plugBase = detector.cablePort.clone().add(modulePosition).add(new Vector3(.0395, 0, 0))
  const plug = buildCableEnd('plug')
  plug.rotation.y = Math.PI
  plug.position.copy(plugBase)
  group.add(plug)

  const height = sensingCableRadius + .0003
  const endPosition = new Vector3(-.78, .0122, .694)
  const leaveSocket = new Vector3(-.51, plugBase.y, plugBase.z)
  const reachFloor = new Vector3(-.438, height, .735)
  const leaveFloor = new Vector3(endPosition.x, height, .630)
  const reachEndAxis = new Vector3(endPosition.x, endPosition.y, .677)
  const points = [
    plugBase,
    plugBase.clone().add(new Vector3(.012, 0, 0)),
    leaveSocket,
    reachFloor,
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
    leaveFloor,
    reachEndAxis,
    endPosition,
  ]
  const route = new FloorCable(points, [[leaveSocket, reachFloor], [leaveFloor, reachEndAxis]])
  const sensingWire = new Mesh(new TubeGeometry(route, 540, sensingCableRadius, 12, false),
    buildSensingCableMaterial(route.getLength()))
  group.add(sensingWire)
  const termination = buildCableEnd('termination')
  termination.position.copy(endPosition)
  termination.rotation.y = -Math.PI / 2
  group.add(termination)
  group.add(shade(contact, .040, .090, endPosition.x + .002, .001, endPosition.z + .032, .43))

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
    group.add(shade(contact, .025, .032, clip.position.x, .001, clip.position.z, .34))
  }

  const wiringBase = detector.powerExit.clone().add(modulePosition)
  const wiringLeaveSocket = new Vector3(-.566, wiringBase.y, wiringBase.z)
  const wiringReachFloor = new Vector3(-.583, .004, .574)
  const wiringRoute = new FloorCable([wiringBase,
    wiringBase.clone().add(new Vector3(.012, 0, 0)),
    wiringLeaveSocket, new Vector3(-.537, .017, .618),
    wiringReachFloor, new Vector3(-.694, .004, .587),
    new Vector3(-.737, .004, .643), new Vector3(-.739, .004, .781),
    // Clear the front edges of the two 108 mm support plates at z = .90.
    new Vector3(-.81, .004, .823), new Vector3(-1.12, .004, .830), new Vector3(-1.59, .004, .830),
  ], [[wiringLeaveSocket, wiringReachFloor]])
  const wiring = new Mesh(new TubeGeometry(wiringRoute, 150, .0032, 10, false),
    new MeshStandardMaterial({ color: '#252b2a', roughness: .88 }))
  group.add(wiring)

  const zoneMaterial = new MeshBasicMaterial({
    color: new Color('#dc8b54'), transparent: true, opacity: .37, depthWrite: false,
  })
  const zone = new Group()
  const perimeter = new Shape()
  for (const [index, point] of route.getPoints(144).entries()) {
    if (index === 0) perimeter.moveTo(point.x, -point.z)
    else perimeter.lineTo(point.x, -point.z)
  }
  perimeter.closePath()
  const tint = new Mesh(new ShapeGeometry(perimeter), zoneMaterial)
  tint.rotation.x = -Math.PI / 2
  tint.position.y = .00055
  zone.add(tint)
  group.add(zone)

  const cabinetShadow = shade(contact, 2.03, 2.04, .05, deckHeight + .0005, .05, .62)
  deck.add(cabinetShadow)
  return { group, deck, deckContext, zone, detector, modulePosition, endPosition, clipCenter }
}

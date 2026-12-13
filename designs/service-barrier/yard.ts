import {
  BoxGeometry,
  BufferGeometry,
  ExtrudeGeometry,
  Shape,
  Object3D,
  CanvasTexture,
  CylinderGeometry,
  InstancedMesh,
  Matrix4,
  Path,
  Vector3,
  TubeGeometry,
  CatmullRomCurve3,
  DataTexture,
  RepeatWrapping,
  LinearMipMapLinearFilter,
  LinearFilter,
  Group,
  Mesh,
  MeshStandardMaterial,
  SRGBColorSpace,
  TorusGeometry,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { rig, curb, setback, surround } from './layout.ts'

function paving() {
  const tile = document.createElement('canvas')
  tile.width = tile.height = 1024
  const ctx = tile.getContext('2d')!
  ctx.fillStyle = '#b5b2a9'
  ctx.fillRect(0, 0, 1024, 1024)
  ctx.strokeStyle = '#928f86'
  for (let i = 0; i <= 1024; i += 128) {
    ctx.strokeRect(i, 0, 128, 1024)
    ctx.strokeRect(0, i, 1024, 128)
  }
  const pixels = ctx.getImageData(0, 0, 1024, 1024)
  let seed = 17
  for (let i = 0; i < pixels.data.length; i += 4) {
    seed = (seed * 16807) % 2147483647
    for (let j = 0; j < 3; j++) pixels.data[i + j] += (seed % 25) - 12
  }
  ctx.putImageData(pixels, 0, 0)
  const texture = new CanvasTexture(tile)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

// A seamless, fine cast finish also keeps the perimeter rings distinct under
// the overhead light. Generate it locally, independently of the paving map.
function castSurface() {
  const size = 128
  const data = new Uint8Array(size * size * 4)
  let seed = 230
  for (let i = 0; i < data.length; i += 4) {
    seed = (seed * 16807) % 2147483647
    const shade = 200 + (seed % 56)
    data.set([shade, shade, shade, 255], i)
  }
  const map = new DataTexture(data, size, size)
  map.wrapS = map.wrapT = RepeatWrapping
  map.generateMipmaps = true
  map.minFilter = LinearMipMapLinearFilter
  map.magFilter = LinearFilter
  map.repeat.set(5, 5)
  map.needsUpdate = true
  return map
}

export function yard(single: Object3D, pavement: CanvasTexture | null = paving()) {
  const group = new Group()
  const casting = castSurface()
  const iron = new MeshStandardMaterial({
    color: 0x565956,
    metalness: 0.57,
    roughness: 0.68,
    map: casting,
    bumpMap: casting,
    bumpScale: 0.00042,
  })
  const rim = new MeshStandardMaterial({ color: 0x737673, metalness: 0.62, roughness: 0.56, map: casting })
  const concrete = new MeshStandardMaterial({ color: 0xddd8ca })
  const yellow = new MeshStandardMaterial({ color: 0xf5bd48 })
  const tape = new MeshStandardMaterial({ color: 0xd42b20 })
  const white = new MeshStandardMaterial({ color: 0xfff8e5 })
  function put(
    parent: Group,
    geometry: BufferGeometry,
    mat: MeshStandardMaterial,
    x: number,
    y: number,
    z: number,
  ) {
    const obj = new Mesh(geometry, mat)
    obj.position.set(x, y, z)
    obj.receiveShadow = true
    obj.castShadow = mat === concrete
    parent.add(obj)
    return obj
  }
  put(
    group,
    new RoundedBoxGeometry(6, 0.12, 6, 2, 0.012),
    new MeshStandardMaterial({ map: pavement }),
    0,
    -0.06,
    0,
  )
  for (let i = 0; i < 6; i++) {
    const stone = put(
      group,
      new RoundedBoxGeometry(0.998, 0.14, 0.24, 2, 0.012),
      concrete,
      i - 2.5,
      0.07,
      curb / 1000 + 0.12,
    )
    stone.name = 'CURB_' + i
    put(group, new BoxGeometry(0.68, 0.002, 0.054), yellow, i - 2.5, 0.001, 2.58)
  }
  // Closed cover: outer seating ring, dark clearance joint and two recessed
  // lifting pockets. Both cut-outs look down at the same backing surface.
  const recess = new MeshStandardMaterial({ color: 0x171a19, roughness: 0.91 })
  put(group, new CylinderGeometry(0.468, 0.47, 0.002, 128), recess, 0, 0.001, 0)
  const frame = new Shape()
  frame.absarc(0, 0, 0.467, 0, Math.PI * 2, false)
  const center = new Path()
  center.absarc(0, 0, 0.425, 0, Math.PI * 2, true)
  frame.holes.push(center)
  const cover = new Shape()
  cover.absarc(0, 0, 0.414, 0, Math.PI * 2, false)
  for (const x of [-0.303, 0.303]) {
    const slot = new Path()
    slot.absarc(x, 0.031, 0.015, 0, Math.PI, false)
    slot.absarc(x, -0.031, 0.015, Math.PI, 2 * Math.PI, false)
    slot.closePath()
    cover.holes.push(slot)
  }
  for (const shape of [cover, frame]) {
    const g = new ExtrudeGeometry(shape, {
      depth: 0.0045,
      bevelThickness: 0.0014,
      bevelSize: 0.0014,
      bevelSegments: 2,
      curveSegments: 64,
    })
    put(group, g, iron, 0, 0.00335, 0).rotation.x = -Math.PI / 2
  }
  for (const r of [0.45, 0.398, 0.37, 0.093]) {
    put(group, new TorusGeometry(r, 0.0042, 8, 128), rim, 0, 0.009, 0).rotation.x = Math.PI / 2
  }
  // The rounded casting ribs all use the same geometry.
  const ribs = []
  for (let i = -5; i <= 5; i++)
    for (let j = -5; j <= 5; j++) {
      const x = i * 0.06,
        z = j * 0.06,
        r = Math.hypot(x, z)
      if (r < 0.122 || r > 0.341 || (Math.abs(x) > 0.267 && Math.abs(z) < 0.09)) continue
      ribs.push(new Matrix4().makeRotationY((i + j) % 2 ? -0.7 : 0.7).setPosition(x, 0.0104, z))
    }
  const tread = new InstancedMesh(new RoundedBoxGeometry(0.016, 0.005, 0.043, 1, 0.0022), rim, ribs.length)
  ribs.forEach((matrix, i) => tread.setMatrixAt(i, matrix))
  tread.receiveShadow = true
  group.add(tread)

  // A return length runs on the inside face of each pair of posts. Keep the
  // loops hollow, including at the two square ends where the webbing turns.
  const gap = setback / 1000
  function loop(half: number, r: number) {
    const w = half - r,
      d = gap / 2 + w
    const shape = new Shape()
    shape.absarc(w, d, r, 0, Math.PI / 2, false)
    shape.absarc(-w, d, r, Math.PI / 2, Math.PI, false)
    shape.absarc(-w, -d, r, Math.PI, 1.5 * Math.PI, false)
    shape.absarc(w, -d, r, 1.5 * Math.PI, 2 * Math.PI, false)
    shape.closePath()
    return shape
  }
  const profile = loop(0.0177, 0.0037)
  profile.holes.push(loop(0.0162, 0.0022))
  const strap = new ExtrudeGeometry(profile, { depth: 0.054, bevelEnabled: false, curveSegments: 5 })
  strap.translate(0, 0, -0.027).rotateX(Math.PI / 2)
  const strapPair = new Group()
  const clasp = new MeshStandardMaterial({ color: 0x505657, metalness: 0.75, roughness: 0.35 })
  // One bent-wire frame, with the free end folded over the middle bar.
  const wirePath = [
    [0, -0.03, 0.009],
    [0, -0.03, -0.009],
    [0, -0.028, -0.012],
    [0, -0.025, -0.012],
    [0, 0.025, -0.012],
    [0, 0.028, -0.012],
    [0, 0.03, -0.009],
    [0, 0.03, 0.009],
    [0, 0.028, 0.012],
    [0, 0.025, 0.012],
    [0, -0.025, 0.012],
    [0, -0.028, 0.012],
  ].map(([x, y, z]) => new Vector3(x, y, z))
  const buckle = new TubeGeometry(
    new CatmullRomCurve3(wirePath, true, 'catmullrom', 0.08),
    64,
    0.00185,
    10,
    true,
  )
  const fold = new Shape()
  fold.moveTo(0.01755, -0.043)
  fold.lineTo(0.0226, -0.037)
  fold.quadraticCurveTo(0.0245, -0.034, 0.0226, -0.031)
  fold.lineTo(0.01755, -0.025)
  fold.lineTo(0.01755, -0.0275)
  fold.lineTo(0.0214, -0.032)
  fold.quadraticCurveTo(0.0226, -0.034, 0.0214, -0.036)
  fold.lineTo(0.01755, -0.0405)
  fold.closePath()
  const flap = new ExtrudeGeometry(fold, { depth: 0.052, bevelEnabled: false, curveSegments: 8 })
  flap.translate(0, 0, -0.026).rotateX(Math.PI / 2)
  const bar = new CylinderGeometry(0.0018, 0.0018, 0.06, 20)
  const stripe = new BoxGeometry(0.00024, 0.048, 0.035)
  const stripePoints = stripe.attributes.position
  for (let i = 0; i < stripePoints.count; i++) {
    stripePoints.setZ(i, stripePoints.getZ(i) + stripePoints.getY(i) * 0.43)
  }
  stripe.computeVertexNormals()
  for (const y of [0.416, 0.62]) {
    put(strapPair, strap, tape, 0, y, -gap / 2).castShadow = true
    for (const k of [-1, 1]) {
      for (const z of [-0.077, -0.149, -0.221]) put(strapPair, stripe, white, 0.0178 * k, y, z)
    }
    put(strapPair, buckle, clasp, 0.0195, y, -0.034)
    put(strapPair, bar, clasp, 0.0197, y, -0.034)
    put(strapPair, flap, tape, 0, y, 0)
  }
  const corners = Array.from({ length: 4 }, (_, i) => {
    const corner = new Group()
    corner.rotation.y = (i * Math.PI) / 2
    const ribbon = strapPair.clone()
    const panel = single.clone()
    panel.visible = true
    corner.add(panel, ribbon)
    group.add(corner)
    const stretch = rig(panel)
    return { ribbon, panel, stretch }
  })
  return {
    group,
    corners,
    update(outer: number) {
      const { width, radius } = surround(outer)
      const r = radius / 1000
      for (const { ribbon, panel, stretch } of corners) {
        ribbon.position.set(r, 0, r)
        panel.position.set(gap / 2, 0, r)
        stretch(width)
      }
    },
  }
}

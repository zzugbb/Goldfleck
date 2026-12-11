import { BoxGeometry, BufferGeometry, Color, Float32BufferAttribute, Group, IcosahedronGeometry, Shape } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { generator, site, vaultOuterX, vaultOuterZ, wall } from './data.ts'
import { box, extrude, group, hole, mesh, rect } from './geometry.ts'
import { material as mat } from './materials.ts'

const pavementBottom = -.116
const beddingBottom = -.192
const surround = .008

// Both halves of the exhibit use the same section plane. Relief is confined to the exposed surface.
function cutDepth(x: number, y: number) {
  const long = Math.sin(x * 10.4 + y * 14.2) * .008 + Math.sin(x * 21.7 - y * 9.0) * .006
  const clods = Math.sin(x * 60.3 + y * 21.0) * Math.cos(y * 51.4 - x * 11.3) * .009
  const distance = Math.min(x - site.left, site.right - x, Math.abs(Math.abs(x) - vaultOuterX - surround), y - site.bottom, beddingBottom - y)
  return (long + clods - .013) * Math.min(Math.max(distance / .05, 0), 1)
}

function earth(parent: Group, name: string, x1: number, x2: number, back: number, front: number, isCutFace = false, top = beddingBottom) {
  const height = top - site.bottom, width = x2 - x1, depth = front - back
  const cx = (x1 + x2) / 2, cy = (top + site.bottom) / 2, cz = (front + back) / 2
  const geometry = new BoxGeometry(width, height, depth, isCutFace ? Math.ceil(width * 16) : 1, isCutFace ? 18 : 5, 1)
  const positions = geometry.attributes.position
  const normal = geometry.attributes.normal
  const colors: number[] = []
  for (let i = 0; i < positions.count; i++) {
    const lx = positions.getX(i), ly = positions.getY(i), lz = positions.getZ(i)
    const x = cx + lx, y = cy + ly
    // The perimeter fades to the surveyed edge at the well and the neighbouring paving blocks.
    if (isCutFace && normal.getZ(i) > .9) positions.setZ(i, lz + cutDepth(x, y))
    const lower = Math.max(0, Math.min(1, (-y - .34) / .91))
    const stratum = .5 + Math.cos(y * 24 + Math.sin(x * 3.4) * .45) * .5
    const shade = .98 - lower * .27 - stratum * .06
    colors.push(shade, shade * (1 - lower * .040), shade * (1 - lower * .065))
  }
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3))
  geometry.computeVertexNormals()
  mat.earth.vertexColors = true
  mesh(parent, name, geometry, mat.earth, [cx, cy, cz])
}

function randomSource(seed: number) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

function embeddedStones(parent: Group, name: string, z: number, direction: 1 | -1, seed: number) {
  const random = randomSource(seed)
  const fragments: BufferGeometry[] = []
  const colors = ['#493a2f', '#5c4a3a', '#6b5b47', '#716453', '#75604b', '#514b42'].map(tone => new Color(tone))
  for (let i = 0; i < 130; i++) {
    const x = site.left + .06 + (site.right - site.left - .12) * random()
    const y = site.bottom + .09 + (beddingBottom - site.bottom - .18) * random()
    if (direction === 1 && z < 0 && Math.abs(x) < vaultOuterX + .045) continue
    const radius = .005 + random() ** 3 * .040
    // Keep the exposed conduit and its collars free of intersecting rocks.
    if (z < 0 && direction === 1 && (Math.abs(y + .67) < .14 || Math.abs(x - generator.x) < .155 || Math.abs(x - wall.x) < .155)) continue
    const stone = new IcosahedronGeometry(radius, radius > .026 ? 1 : 0)
    stone.deleteAttribute('uv')
    const face = stone.attributes.position
    const tone = colors[i % colors.length], tint: number[] = []
    const stretch = [.82 + random() * .65, .67 + random() * .41, .57 + random() * .36]
    for (let j = 0; j < face.count; j++) {
      const factor = 1 + .24 * Math.sin(face.getX(j) / radius * 11 + face.getZ(j) / radius * 5)
      face.setXYZ(j, face.getX(j) * stretch[0] * factor, face.getY(j) * stretch[1] * factor, face.getZ(j) * stretch[2] * factor)
      const shade = .84 + .15 * random()
      tint.push(tone.r * shade, tone.g * shade, tone.b * shade)
    }
    const surface = z + (z === site.cut ? cutDepth(x, y) : 0)
    stone.setAttribute('color', new Float32BufferAttribute(tint, 3))
    stone.rotateZ(random() * Math.PI).rotateY(random() * Math.PI)
    stone.translate(x, y, surface - direction * radius * .60)
    stone.computeVertexNormals()
    fragments.push(stone)
  }
  featureStone.vertexColors = true
  const geometry = mergeGeometries(fragments)
  if (geometry) mesh(parent, name, geometry, featureStone)
  fragments.forEach(fragment => fragment.dispose())
}

const featureStone = mat.subsoil.clone()
featureStone.name = 'Exposed stones in the soil section'
featureStone.color.set('#ffffff')

function bedding(parent: Group, left: number, right: number, back: number, front: number) {
  box(parent, 'Bedding for concrete pavement', [(left + right) / 2, (beddingBottom + pavementBottom) / 2, (back + front) / 2],
    [right - left, pavementBottom - beddingBottom, front - back], mat.gravel)
}

function pave(parent: Group, left: number, right: number, back: number, front: number, through?: number) {
  const x = (left + right) / 2, z = (back + front) / 2
  const width = right - left - .007, depth = front - back - .006
  if (through !== undefined) {
    const slab = new Shape()
    rect(slab, 0, 0, width, depth)
    hole(slab, through - x, z, .096)
    extrude(parent, 'Paving slab with riser core bore', slab, -pavementBottom, [x, pavementBottom, z], mat.paving).rotation.x = -Math.PI / 2
  } else {
    box(parent, 'Jointed concrete paving slab', [x, pavementBottom / 2, z], [width, -pavementBottom, depth], mat.paving, .005)
  }
}

export function buildTerrain(root: Group) {
  const terrain = group(root, 'Terrain')
  const rear = group(terrain, 'Terrain_Rear')
  const front = group(terrain, 'Terrain_Foreground')
  const strip = group(front, 'Terrain_Service_Strip')
  const steps = [site.left, -3.53, -2.78, -1.57, -vaultOuterX - surround, vaultOuterX + surround, 1.14, 2.76, site.right]
  const west = steps[4], east = steps[5]
  for (const [left, right] of [[site.left, west], [east, site.right]]) {
    earth(rear, 'Retained rough earth bank', left, right, -site.depth, site.cut, true)
    bedding(rear, left, right, -site.depth, site.cut)
    earth(strip, 'Removable front earth', left, right, site.cut - .018, vaultOuterZ + surround)
    bedding(strip, left, right, site.cut, vaultOuterZ + surround)
  }
  earth(rear, 'Earth behind the well', west, east, -site.depth, -vaultOuterZ - surround)
  bedding(rear, west, east, -site.depth, -vaultOuterZ - surround)
  earth(front, 'Soil below the front apron', site.left, site.right, vaultOuterZ + surround, site.depth)
  bedding(front, site.left, site.right, vaultOuterZ + surround, site.depth)
  box(terrain, 'Undisturbed bottom under the well', [0, site.bottom + .036, 0],
    [east - west, .072, 2 * (vaultOuterZ + surround)], mat.gravel)

  for (let i = 1; i < steps.length; i++) {
    const left = steps[i - 1], right = steps[i]
    const bypass = left === west
    const rearEdge = bypass ? -vaultOuterZ - surround : site.cut
    pave(rear, left, right, -site.depth, -.79)
    pave(rear, left, right, -.79, rearEdge)
    if (!bypass) {
      const axis = [generator.x, wall.x].find(x => x > left && x < right)
      pave(strip, left, right, site.cut, vaultOuterZ + surround, axis)
    }
    pave(front, left, right, vaultOuterZ + surround, site.depth)
  }
  embeddedStones(rear, 'Exposed gravel in the excavation', site.cut, 1, 122)
  embeddedStones(rear, 'Stones along the rear specimen edge', -site.depth, -1, 47)
  embeddedStones(front, 'Stones along the apron edge', site.depth, 1, 764)
}

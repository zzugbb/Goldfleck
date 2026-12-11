import { readFile, writeFile } from 'node:fs/promises'
import { Float32BufferAttribute, RepeatWrapping, SRGBColorSpace, Texture, Vector3 } from 'three'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { buildModel } from './model.ts'
import { material } from './materials.ts'
import { finishMaps, finishMapSize } from './finish-maps.mjs'

// The exporter uses browser canvas APIs. The source maps already have the final dimensions and encoding.
globalThis.HTMLImageElement = class {}
globalThis.OffscreenCanvas = class {
  getContext() {
    return {
      drawImage: (image, _x, _y, width, height) => {
        if (width !== image.width || height !== image.height) throw new Error('Unexpected texture resize')
        this.image = image
      },
    }
  }
  async convertToBlob({ type }) { return new Blob([this.image.bytes], { type }) }
}
globalThis.FileReader = class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer()
    this.onloadend?.()
  }
}

function texture(name, bytes, side, mimeType, isColor = false) {
  const image = new HTMLImageElement()
  image.bytes = bytes
  image.width = image.height = side
  const map = new Texture(image)
  map.name = name
  map.wrapS = map.wrapT = RepeatWrapping
  map.flipY = false
  if (isColor) map.colorSpace = SRGBColorSpace
  map.userData.mimeType = mimeType
  return map
}

const scan = async (name, side, color = false) =>
  texture(name, await readFile(new URL(`./materials/${name}.jpg`, import.meta.url)), side, 'image/jpeg', color)

const [earth, earthNormal, earthArm, concrete, concreteNormal] = await Promise.all([
  scan('earth-color', 1536, true), scan('earth-normal', 1536), scan('earth-arm', 768),
  scan('concrete-color', 896, true), scan('concrete-normal', 896),
])
material.earth.map = earth
material.earth.normalMap = earthNormal
material.earth.roughnessMap = material.earth.metalnessMap = material.earth.aoMap = earthArm
material.earth.aoMapIntensity = .70
material.earth.normalScale.set(1.16, 1.16)
for (const finish of [material.concrete, material.paving, material.gravel]) {
  finish.map = concrete
  finish.normalMap = concreteNormal
}
material.concrete.normalScale.set(.60, .60)
material.paving.normalScale.set(.65, .65)
material.gravel.normalScale.set(.93, .93)

// Project from the model's metre coordinates, including slab edges and the sides of the well.
// World-space UVs keep the soil joints continuous and give the scanned grains the same scale on all faces.
const scales = new Map([[material.earth, 1.3], [material.concrete, 1.18], [material.paving, 1.35], [material.gravel, .68]])
const continuousSurfaces = new Set(scales.keys())
const variants = new WeakMap()
for (const [kind, size, strength, finishes] of [
  ['powder', .25, .14, [material.ivory, material.dark, material.interior]],
  ['zinc', .23, .17, [material.cladding, material.steel, material.steelLight, material.frameShade, material.label]],
  ['iron', .36, .39, [material.lid, material.slip]],
]) {
  const maps = finishMaps(kind)
  const member = (key, isColor = false) => texture(`${kind}-${key}`, maps[key], finishMapSize, 'image/png', isColor)
  const color = member('color', true), normal = member('normal'), roughness = member('roughness')
  for (const finish of finishes) {
    finish.map = color
    finish.normalMap = normal
    finish.roughnessMap = finish.metalnessMap = roughness
    finish.normalScale.set(strength, strength)
    scales.set(finish, size)
  }
}

const model = buildModel()
model.updateMatrixWorld(true)
const point = new Vector3(), direction = new Vector3()
model.traverse(node => {
  const metres = scales.get(node.material)
  if (!node.isMesh || metres === undefined) return
  const originalGeometry = node.geometry
  const world = continuousSurfaces.has(node.material)
  const cached = variants.get(originalGeometry)?.get(metres)
  if (!world && cached) {
    node.geometry = cached
    return
  }
  const { position, normal } = originalGeometry.attributes
  const coordinates = []
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i)
    direction.fromBufferAttribute(normal, i)
    if (world) {
      point.applyMatrix4(node.matrixWorld)
      direction.transformDirection(node.matrixWorld)
    }
    const x = Math.abs(direction.x), y = Math.abs(direction.y), z = Math.abs(direction.z)
    let u, v
    if (x > y && x > z) {
      u = -Math.sign(direction.x) * point.z
      v = -point.y
    } else if (y > z) {
      u = point.x
      v = Math.sign(direction.y) * point.z
    } else {
      u = Math.sign(direction.z) * point.x
      v = -point.y
    }
    if (node.material === material.earth) {
      // Domain warp softens obvious repeats while preserving the joins between separate soil blocks.
      const original = u
      u += .075 * Math.sin(v * 4.7 + original * .6)
      v += .056 * Math.sin(original * 3.4 - v * 1.1)
    }
    coordinates.push(u / metres, v / metres)
  }
  const unique = originalGeometry.clone()
  unique.setAttribute('uv', new Float32BufferAttribute(coordinates, 2))
  node.geometry = unique
  // Repeated bolts, cast treads and louvres share projected texture coordinates across instances.
  if (!world) {
    if (!variants.has(originalGeometry)) variants.set(originalGeometry, new Map())
    variants.get(originalGeometry).set(metres, unique)
  }
})

const bytes = await new GLTFExporter().parseAsync(model, { binary: true })
await writeFile(new URL('./cable-entry.glb', import.meta.url), new Uint8Array(bytes))

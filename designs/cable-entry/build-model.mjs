import { readFile, writeFile } from 'node:fs/promises'
import { Float32BufferAttribute, RepeatWrapping, SRGBColorSpace, Texture, Vector3 } from 'three'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { buildModel } from './model.ts'
import { material } from './materials.ts'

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

async function texture(name, side, isColor = false) {
  const image = new HTMLImageElement()
  image.bytes = await readFile(new URL(`./materials/${name}.jpg`, import.meta.url))
  image.width = image.height = side
  const map = new Texture(image)
  map.name = name
  map.wrapS = map.wrapT = RepeatWrapping
  map.flipY = false
  if (isColor) map.colorSpace = SRGBColorSpace
  map.userData.mimeType = 'image/jpeg'
  return map
}

const [earth, earthNormal, earthArm, concrete, concreteNormal] = await Promise.all([
  texture('earth-color', 1536, true), texture('earth-normal', 1536), texture('earth-arm', 768),
  texture('concrete-color', 896, true), texture('concrete-normal', 896),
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
const model = buildModel()
model.updateMatrixWorld(true)
const point = new Vector3(), direction = new Vector3()
model.traverse(node => {
  const metres = scales.get(node.material)
  if (!node.isMesh || metres === undefined) return
  const { position, normal } = node.geometry.attributes
  const coordinates = []
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i).applyMatrix4(node.matrixWorld)
    direction.fromBufferAttribute(normal, i).transformDirection(node.matrixWorld)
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
  const unique = node.geometry.clone()
  unique.setAttribute('uv', new Float32BufferAttribute(coordinates, 2))
  node.geometry = unique
})

const bytes = await new GLTFExporter().parseAsync(model, { binary: true })
await writeFile(new URL('./cable-entry.glb', import.meta.url), new Uint8Array(bytes))

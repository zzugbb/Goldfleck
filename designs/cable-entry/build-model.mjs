import { writeFile } from 'node:fs/promises'
import { crc32, deflateSync } from 'node:zlib'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { paintMineralSurfaces } from '../utility-cut/materials.mjs'
import { buildModel } from './model.ts'

function chunk(name, bytes) {
  const payload = Buffer.concat([Buffer.from(name), bytes])
  const size = Buffer.alloc(4), checksum = Buffer.alloc(4)
  size.writeUInt32BE(bytes.length)
  checksum.writeUInt32BE(crc32(payload))
  return Buffer.concat([size, payload, checksum])
}

// Three's exporter uses canvas to encode RGBA textures. The same bytes can be written as PNG in Node.
function encodePng({ data, width, height }) {
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width)
  header.writeUInt32BE(height, 4)
  header[8] = 8
  header[9] = 6
  const stride = width * 4
  const rows = Buffer.alloc((stride + 1) * height)
  for (let row = 0; row < height; row++) {
    rows.set(data.subarray(row * stride, (row + 1) * stride), row * (stride + 1) + 1)
  }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', header),
    chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))])
}

function installExportAdapters() {
  globalThis.ImageData = class {
    constructor(data, width, height) { Object.assign(this, { data, width, height }) }
  }
  globalThis.OffscreenCanvas = class {
    getContext() { return { putImageData: image => { this.image = image } } }
    async convertToBlob() { return new Blob([encodePng(this.image)], { type: 'image/png' }) }
  }
  globalThis.FileReader = class {
    async readAsArrayBuffer(blob) {
      this.result = await blob.arrayBuffer()
      this.onloadend?.()
    }
  }
}

installExportAdapters()
const model = paintMineralSurfaces(buildModel())
const bytes = await new GLTFExporter().parseAsync(model, { binary: true })
await writeFile(new URL('./cable-entry.glb', import.meta.url), new Uint8Array(bytes))

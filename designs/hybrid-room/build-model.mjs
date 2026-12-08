import { writeFile } from 'node:fs/promises'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { buildRoom } from './model.ts'
import { composeEquipment } from './compose-assets.mjs'

globalThis.FileReader = class {
  readAsArrayBuffer(blob) {
    blob.arrayBuffer()
      .then(data => { this.result=data; this.onloadend?.() })
      .catch(error => this.onerror?.(error))
  }
}

const binary=await new GLTFExporter().parseAsync(buildRoom(),{binary:true})
await writeFile(new URL('./room.glb',import.meta.url),await composeEquipment(binary))

import { writeFile } from 'node:fs/promises'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { buildComparison } from './model.ts'

globalThis.FileReader = class {
  readAsArrayBuffer(blob) {
    blob.arrayBuffer().then(bytes=>{
      this.result=bytes
      this.onloadend?.()
    })
  }
}
const binary=await new GLTFExporter().parseAsync(buildComparison(),{binary:true})
await writeFile(new URL('./comparison.glb',import.meta.url),new Uint8Array(binary))

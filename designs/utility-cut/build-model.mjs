import {writeFile} from 'node:fs/promises'
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js'
import {buildSite} from './model.ts'

globalThis.FileReader=class {
  readAsArrayBuffer(blob){
    blob.arrayBuffer().then(bytes=>{this.result=bytes;this.onloadend?.()})
  }
}
const data=await new GLTFExporter().parseAsync(buildSite(),{binary:true})
await writeFile(new URL('./campus-utilities.glb',import.meta.url),new Uint8Array(data))

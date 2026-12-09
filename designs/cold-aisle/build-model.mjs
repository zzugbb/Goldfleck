import { writeFile } from 'node:fs/promises'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { buildContainment } from './model.ts'

globalThis.FileReader = class {
  readAsArrayBuffer(blob) {
    blob.arrayBuffer().then(data => {
      this.result = data
      this.onloadend?.()
    })
  }
}

const { root } = buildContainment()
const binary = await new GLTFExporter().parseAsync(root, { binary: true })
await writeFile(new URL('./containment.glb', import.meta.url), new Uint8Array(binary))

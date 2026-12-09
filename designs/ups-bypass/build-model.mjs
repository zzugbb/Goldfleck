import { writeFile } from 'node:fs/promises'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { buildSwitchroom } from './model.ts'

globalThis.FileReader = class {
  readAsArrayBuffer(blob) {
    blob.arrayBuffer().then(bytes => {
      this.result = bytes
      this.onloadend?.()
    })
  }
}

const { root } = buildSwitchroom()
const binary = await new GLTFExporter().parseAsync(root, { binary: true })
await writeFile(new URL('./switchroom.glb', import.meta.url), new Uint8Array(binary))

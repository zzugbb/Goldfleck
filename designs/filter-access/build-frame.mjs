import { readFile, writeFile } from 'node:fs/promises'
import { Box3, BufferGeometry, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial, Vector3 } from 'three'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { MeshoptSimplifier } from 'meshoptimizer'

const source = new URL('../cdu-loop/cdu.glb', import.meta.url)
const output = new URL('./frame.glb', import.meta.url)
const bytes = await readFile(source)
const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  .parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'')
await MeshoptSimplifier.ready
scene.updateMatrixWorld(true)
const frame = new Group()
frame.name = 'XDU2300 chassis with front service covers removed'
const materials = [new MeshStandardMaterial({name:'Chassis graphite',color:'#45535c',metalness:.52,roughness:.55}),
  new MeshStandardMaterial({name:'Lower front cover',color:'#323c44',metalness:.39,roughness:.59})]
const selected = ['tn__10121443_ASM_15_','tn__60190455_15_','tn__60190422_ASM_15_','tn__60190422_ASM_15_1_']
for (const [groupIndex,name] of selected.entries()) {
  const original = scene.getObjectByName(name)
  if (!original) throw new Error(`Missing chassis part ${name}`)
  original.traverse(mesh => {
    if (!mesh.isMesh) return
    const size = new Box3().setFromObject(mesh).getSize(new Vector3())
    if (size.length()<.042) return
    const geometry = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld)
    const position = geometry.attributes.position, normal = geometry.attributes.normal
    const count = geometry.index?.count ?? position.count
    const indices = Uint32Array.from(geometry.index?.array ?? Array.from({length:count},(_,i)=>i))
    const limit = Math.min(4500,Math.max(180,Math.round(count/3*.18)))*3
    const kept = count>limit ? MeshoptSimplifier.simplify(indices,position.array,3,limit,.008)[0] : indices
    const remap = new Map(), compactP = [], compactN = [], compactI = []
    for (const index of kept) {
      if (!remap.has(index)) {
        remap.set(index,remap.size)
        compactP.push(position.getX(index),position.getY(index),position.getZ(index))
        compactN.push(normal.getX(index),normal.getY(index),normal.getZ(index))
      }
      compactI.push(remap.get(index))
    }
    if (!compactI.length) return
    const reduced = new BufferGeometry()
    reduced.setAttribute('position',new Float32BufferAttribute(compactP,3))
    reduced.setAttribute('normal',new Float32BufferAttribute(compactN,3))
    reduced.setIndex(compactI)
    const part = new Mesh(reduced,materials[groupIndex===1?1:0])
    part.name = mesh.parent.name
    frame.add(part)
    geometry.dispose()
  })
}
// The exporter uses the browser FileReader interface to assemble its binary blob.
globalThis.FileReader = class {
  readAsArrayBuffer(blob) {
    blob.arrayBuffer().then(data=>{ this.result=data; this.onloadend?.() }).catch(error=>this.onerror?.(error))
  }
}
const binary = await new GLTFExporter().parseAsync(frame,{binary:true})
await writeFile(output,Buffer.from(binary))
console.log(`Exported ${frame.children.length} chassis meshes, ${binary.byteLength} bytes`)

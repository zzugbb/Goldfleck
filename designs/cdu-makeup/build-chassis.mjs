import { readFile, writeFile } from 'node:fs/promises'
import { Box3, BufferGeometry, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial, Vector3 } from 'three'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'

const source = new URL('../cdu-loop/cdu.glb', import.meta.url)
const output = new URL('./chassis.glb', import.meta.url)
const bytes = await readFile(source)
const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  .parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'')
await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready])
scene.updateMatrixWorld(true)
const frame = new Group()
frame.name = 'XDU2300 chassis and exterior panels'
const exterior = new Group()
exterior.name = 'Exterior_panels'
frame.add(exterior)
const graphite = new MeshStandardMaterial({name:'Chassis graphite',color:'#45535c',metalness:.52,roughness:.55})
const fascia = new MeshStandardMaterial({name:'Upper control fascia',color:'#353d43',metalness:.39,roughness:.59})
const panels = new MeshStandardMaterial({name:'Graphite powder-coated panels',color:'#30383d',metalness:.28,roughness:.56})
const sign = new MeshStandardMaterial({name:'Original cabinet identification',color:'#c9cfcb',roughness:.59})
const selected = [
  ['tn__10121443_ASM_15_',frame,graphite],
  ['tn__10171954G1_ASM_14_',frame,fascia],
  ...[
    'tn__10154297_AF0_ASM_15_','tn__10154298_AF0_ASM_15_',
    'tn__10154299_AF0_ASM_21_','tn__10154302_AF0_ASM_15_',
    'tn__60190422_ASM_15_','tn__60190422_ASM_15_1_','tn__60190455_15_',
    'tn__60178711_15_','tn__60199497_ASM_15_','tn__60199499_ASM_15_',
  ].map(name=>[name,exterior,panels]),
  ['tn__339057P3_3_',exterior,sign],
]
for (const [name,parent,material] of selected) {
  const original = scene.getObjectByName(name)
  if (!original) throw new Error(`Missing chassis part ${name}`)
  original.traverse(mesh => {
    if (!mesh.isMesh) return
    const size = new Box3().setFromObject(mesh).getSize(new Vector3())
    if (size.length()<(parent===frame?.042:.014)) return
    const geometry = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld)
    const position = geometry.attributes.position, normal = geometry.attributes.normal
    const count = geometry.index?.count ?? position.count
    const indices = Uint32Array.from(geometry.index?.array ?? Array.from({length:count},(_,i)=>i))
    const limit = Math.min(4500,Math.max(180,Math.round(count/3*(parent===frame?.18:.13))))*3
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
    const part = new Mesh(reduced,material)
    part.name = mesh.parent.name
    parent.add(part)
    geometry.dispose()
  })
}
// The exporter uses the browser FileReader interface to assemble its binary blob.
globalThis.FileReader = class {
  readAsArrayBuffer(blob) {
    blob.arrayBuffer().then(data=>{ this.result=data; this.onloadend?.() }).catch(error=>this.onerror?.(error))
  }
}
// Use the same Meshopt extension as the source cabinet. Each exported buffer view
// belongs to one vertex attribute or one triangle index accessor.
function pack(data) {
  const original=Buffer.from(data)
  const jsonLength=original.readUInt32LE(12)
  const gltf=JSON.parse(original.toString('utf8',20,20+jsonLength))
  const rawStart=28+jsonLength
  const extension='EXT_meshopt_compression'
  const pad=length=>(4-length%4)%4
  const chunks=[]
  let length=0
  for(const accessor of gltf.accessors) {
    const view=gltf.bufferViews[accessor.bufferView]
    const offset=rawStart+(view.byteOffset??0)
    const mode=view.target===34963?'TRIANGLES':'ATTRIBUTES'
    const stride=mode==='TRIANGLES'?(accessor.componentType===5123?2:4):view.byteStride
    view.byteLength=accessor.count*stride
    const raw=original.subarray(offset,offset+view.byteLength)
    const bytes=MeshoptEncoder.encodeGltfBuffer(raw,accessor.count,stride,mode)
    view.extensions={ [extension]:{buffer:0,byteOffset:length,byteLength:bytes.byteLength,
      byteStride:stride,count:accessor.count,mode} }
    view.buffer=1
    chunks.push(bytes,Buffer.alloc(pad(bytes.byteLength)))
    length+=bytes.byteLength+pad(bytes.byteLength)
  }
  gltf.extensionsUsed=[...(gltf.extensionsUsed??[]),extension]
  gltf.extensionsRequired=[...(gltf.extensionsRequired??[]),extension]
  gltf.buffers=[{byteLength:length},{byteLength:gltf.buffers[0].byteLength,extensions:{[extension]:{fallback:true}}}]
  const json=Buffer.from(JSON.stringify(gltf))
  const metadata=Buffer.concat([json,Buffer.alloc(pad(json.byteLength),32)])
  const header=Buffer.alloc(20), bin=Buffer.alloc(8)
  header.write('glTF');header.writeUInt32LE(2,4)
  header.writeUInt32LE(28+metadata.byteLength+length,8)
  header.writeUInt32LE(metadata.byteLength,12);header.write('JSON',16)
  bin.writeUInt32LE(length);bin.write('BIN\0',4)
  return Buffer.concat([header,metadata,bin,...chunks])
}
const binary = pack(await new GLTFExporter().parseAsync(frame,{binary:true}))
await writeFile(output,binary)
console.log(`Exported ${frame.children.length-1} chassis meshes and ${exterior.children.length} exterior meshes, ${binary.byteLength} bytes`)

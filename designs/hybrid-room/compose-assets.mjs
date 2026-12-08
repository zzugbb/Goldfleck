import { fileURLToPath } from 'node:url'
import { readFile } from 'node:fs/promises'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { Vector3 } from 'three'
import { gb300Coolant,xduCoolant,xduPower } from './equipment.ts'

const EXT = 'EXT_meshopt_compression'
const pad = size => (4-size%4)%4

function parse(bytes) {
  const size = bytes.readUInt32LE(12)
  if (bytes.toString('ascii',0,4)!=='glTF' || bytes.toString('ascii',16,20)!=='JSON' ||
    bytes.toString('ascii',size+24,size+28)!=='BIN\0') throw Error('设备模型必须为含 BIN 的 GLB')
  return { json:JSON.parse(bytes.toString('utf8',20,20+size)), bin:bytes.subarray(size+28) }
}

async function verifyAnchors(bytes,anchors) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const {scene} = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'')
  const world = new Vector3()
  scene.updateMatrixWorld(true)
  for (const [name,xyz] of anchors) {
    const node = scene.getObjectByName(name)
    if (!node || node.getWorldPosition(world).distanceTo(new Vector3(...xyz))>.00012) throw Error('原厂连接点变更：'+name)
  }
}

export async function composeEquipment(base) {
  const { json:room,bin } = parse(Buffer.from(base))
  let binSize = bin.length
  let fallback = 0
  const chunks = [bin]
  const assets = [
    {file:'rack-overview.glb',refs:['lc-a1','lc-a2','lc-b1','lc-b2'],
      anchors:[['spt_liq_supply',gb300Coolant[0]],['spt_liq_return',gb300Coolant[1]]]},
    {file:'cdu.glb',refs:['cdu'],omitMesh:xduPower.cover,
      anchors:[['tcs_supply',xduCoolant.cabinet[0]],['tcs_return',xduCoolant.cabinet[1]],['fws_supply',xduCoolant.facility[0]],
        ['fws_return',xduCoolant.facility[1]],[xduPower.cover,xduPower.entry]]},
  ]

  for (const {file,refs,anchors,omitMesh} of assets) {
    const bytes = await readFile(fileURLToPath(new URL('../cdu-loop/'+file,import.meta.url)))
    await verifyAnchors(bytes,anchors)
    const {json:asset,bin:segment} = parse(bytes)
    if (asset.images || asset.animations || asset.skins || asset.extensionsUsed?.some(name=>name!==EXT))
      throw Error('合并器仅支持本作品使用的静态、无图集设备资产')
    const baseView = room.bufferViews.length
    const baseAccessor = room.accessors.length
    const baseMaterial = room.materials.length
    const baseMesh = room.meshes.length
    for (const view of asset.bufferViews) {
      if (view.buffer===1) {
        view.byteOffset = (view.byteOffset??0)+fallback
        view.extensions[EXT].byteOffset += binSize
      } else if (view.buffer===0) view.byteOffset = (view.byteOffset??0)+binSize
      else throw Error('设备使用未知缓冲区')
    }
    for (const accessor of asset.accessors) accessor.bufferView += baseView
    for (const mesh of asset.meshes) for (const primitive of mesh.primitives) {
      if (primitive.indices!==undefined) primitive.indices += baseAccessor
      if (primitive.material!==undefined) primitive.material += baseMaterial
      for (const semantic of Object.keys(primitive.attributes)) primitive.attributes[semantic] += baseAccessor
    }
    room.bufferViews.push(...asset.bufferViews)
    room.accessors.push(...asset.accessors)
    room.materials.push(...asset.materials)
    room.meshes.push(...asset.meshes)

    // Each copy gets separate named nodes for picking; all copies share GPU geometry.
    for (const id of refs) {
      const device = room.nodes.find(node=>node.name==='Device_'+id)
      if (!device) throw Error('房间缺少设备节点：'+id)
      const first = room.nodes.length
      room.nodes.push(...asset.nodes.map(({mesh,...node})=>({
        ...node,
        ...(node.children ? {children:node.children.map(child=>child+first)} : {}),
        ...(mesh!==undefined&&node.name!==omitMesh ? {mesh:mesh+baseMesh} : {}),
      })))
      const equipment = room.nodes.length
      room.nodes.push({name:'CAD_'+id,children:asset.scenes[asset.scene??0].nodes.map(index=>index+first)})
      device.children = [...device.children??[],equipment]
    }
    chunks.push(segment,Buffer.alloc(pad(segment.length)))
    binSize += segment.length+pad(segment.length)
    const fallbackSize = asset.buffers[1]?.byteLength??0
    fallback += fallbackSize+pad(fallbackSize)
  }

  room.extensionsUsed = [...new Set([...room.extensionsUsed??[],EXT])]
  room.extensionsRequired = [...new Set([...room.extensionsRequired??[],EXT])]
  room.asset.copyright = 'GB300 © NVIDIA Corporation and XDU2300 © Vertiv (CC BY 4.0); Room and integration © Goldfleck'
  room.buffers = [{byteLength:binSize},{byteLength:fallback,extensions:{[EXT]:{fallback:true}}}]
  const json = Buffer.from(JSON.stringify(room))
  const jsonChunk = Buffer.concat([json,Buffer.alloc(pad(json.length),32)])
  const header = Buffer.alloc(20)
  header.write('glTF'); header.writeUInt32LE(2,4); header.writeUInt32LE(28+jsonChunk.length+binSize,8)
  header.writeUInt32LE(jsonChunk.length,12); header.write('JSON',16)
  const binHeader = Buffer.alloc(8)
  binHeader.writeUInt32LE(binSize); binHeader.write('BIN\0',4)
  return Buffer.concat([header,jsonChunk,binHeader,...chunks])
}

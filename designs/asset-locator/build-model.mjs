import {writeFile} from 'node:fs/promises'
import {deflateSync,crc32} from 'node:zlib'
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js'
import {buildModel} from './model.ts'
import {paintMineralSurfaces} from '../utility-cut/materials.mjs'

function chunk(name,bytes) {
  const tag=Buffer.from(name)
  const prefix=Buffer.alloc(4), suffix=Buffer.alloc(4)
  prefix.writeUInt32BE(bytes.length)
  suffix.writeUInt32BE(crc32(Buffer.concat([tag,bytes])))
  return Buffer.concat([prefix,tag,bytes,suffix])
}
function encodePng({data,width,height}) {
  const header=Buffer.alloc(13)
  header.writeUInt32BE(width)
  header.writeUInt32BE(height,4)
  header[8]=8
  header[9]=6
  const stride=width*4
  const rows=Buffer.alloc((stride+1)*height)
  for(let row=0;row<height;row++)rows.set(data.subarray(row*stride,(row+1)*stride),row*(stride+1)+1)
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),
    chunk('IDAT',deflateSync(rows)),chunk('IEND',Buffer.alloc(0))])
}

// GLTFExporter writes the generated DataTextures through the browser canvas APIs.
globalThis.ImageData=class {
  constructor(data,width,height){Object.assign(this,{data,width,height})}
}
globalThis.OffscreenCanvas=class {
  getContext(){return {putImageData:image=>{this.image=image}}}
  convertToBlob(){return Promise.resolve(new Blob([encodePng(this.image)],{type:'image/png'}))}
}
globalThis.FileReader=class {
  readAsArrayBuffer(blob){
    blob.arrayBuffer().then(bytes=>{this.result=bytes;this.onloadend?.()})
  }
}

const model=paintMineralSurfaces(buildModel())
const data=await new GLTFExporter().parseAsync(model,{binary:true})
await writeFile(new URL('./asset-locator.glb',import.meta.url),new Uint8Array(data))

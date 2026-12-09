import {DataTexture, Float32BufferAttribute, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, SRGBColorSpace} from 'three'

const size=128
const materials=[
  {names:/asphalt|roof gravel/, grain:.19, relief:.28, clouds:.06, scale:1.51, seed:319},
  {names:/cut fill|subbase/i, grain:.18, relief:.16, clouds:.14, scale:1.06, seed:197},
  {names:/concrete|granite curbstone|precast facade/i, grain:.07, relief:.10, clouds:.044, scale:1.82, seed:623},
  {names:/mown verge/i, grain:.14, relief:.12, clouds:.14, scale:1.11, seed:811},
]

function hash(x,y,seed) {
  const word=Math.imul(x^seed,374761393)+Math.imul(y^seed,668265263)
  return ((Math.imul(word^(word>>>13),1274126177)>>>0)/4294967295)*2-1
}
function noise(x,y,period,seed) {
  const u=x*period/size,v=y*period/size
  const i=Math.floor(u),j=Math.floor(v)
  const a=u-i,b=v-j
  const sx=a*a*(3-2*a),sy=b*b*(3-2*b)
  const at=(dx,dy)=>hash((i+dx)%period,(j+dy)%period,seed)
  const low=at(0,0)+(at(1,0)-at(0,0))*sx,high=at(0,1)+(at(1,1)-at(0,1))*sx
  return low+(high-low)*sy
}

function texture(pixels,kind,seed,color=false) {
  const result=new DataTexture(pixels,size,size)
  result.name=kind+'_'+seed
  result.wrapS=result.wrapT=RepeatWrapping
  result.generateMipmaps=true
  result.minFilter=LinearMipmapLinearFilter
  result.magFilter=LinearFilter
  if(color)result.colorSpace=SRGBColorSpace
  result.needsUpdate=true
  return result
}
function surface({grain,relief,clouds,seed}) {
  const heights=new Float32Array(size*size)
  const color=new Uint8ClampedArray(heights.length*4)
  const normal=new Uint8ClampedArray(color.length)
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const i=y*size+x
    const detail=noise(x,y,53,seed)+hash(x,y,seed+7)*.32
    const mottling=noise(x,y,7,seed+491)*.64+noise(x,y,17,seed+101)*.36
    const shade=Math.min(1,.87+detail*grain+mottling*clouds)
    const value=shade*255
    heights[i]=detail
    color.set([value,value,value,255],i*4)
  }
  const sample=(x,y)=>heights[((y+size)%size)*size+(x+size)%size]
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const dx=(sample(x-1,y)-sample(x+1,y))*relief
    const dy=(sample(x,y-1)-sample(x,y+1))*relief
    const scale=127/Math.hypot(dx,dy,1)
    normal.set([128+dx*scale,128+dy*scale,128+scale,255],(y*size+x)*4)
  }
  return {
    map:texture(new Uint8Array(color),'Mineral_color',seed,true),
    normalMap:texture(new Uint8Array(normal),'Mineral_normal',seed),
  }
}

function meterUV(geometry,scale) {
  const {position,normal}=geometry.attributes
  const uv=[]
  for(let i=0;i<position.count;i++){
    const x=Math.abs(normal.getX(i)),y=Math.abs(normal.getY(i)),z=Math.abs(normal.getZ(i))
    const u=x>y&&x>z?position.getZ(i):position.getX(i)
    const v=y>x&&y>z?position.getZ(i):position.getY(i)
    uv.push(u*scale,v*scale)
  }
  const copy=geometry.clone()
  copy.setAttribute('uv',new Float32BufferAttribute(uv,2))
  return copy
}

export function paintMineralSurfaces(model) {
  const painted=new Map()
  const byMaterial=new Map()
  const geometryByStyle=new Map()
  model.traverse(node=>{
    if(!node.isMesh)return
    const finish=node.material
    const style=materials.find(pattern=>pattern.names.test(finish.name))
    if(!style)return
    if(!painted.has(style))painted.set(style,surface(style))
    if(!byMaterial.has(finish)){
      byMaterial.set(finish,Object.assign(finish.clone(),painted.get(style)))
    }
    node.material=byMaterial.get(finish)
    if(!geometryByStyle.has(node.geometry))geometryByStyle.set(node.geometry,new Map())
    const variants=geometryByStyle.get(node.geometry)
    if(!variants.has(style.scale))variants.set(style.scale,meterUV(node.geometry,style.scale))
    node.geometry=variants.get(style.scale)
  })
  return model
}

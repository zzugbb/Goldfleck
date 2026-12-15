import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { readGlb } from './pack-glb.mjs'

// Count instances in the default scene, including EXT_mesh_gpu_instancing.
export function triangleCount(gltf) {
  const count = index => {
    const node = gltf.nodes[index]
    const attributes = node.extensions?.EXT_mesh_gpu_instancing?.attributes
    const instances = attributes ? gltf.accessors[Object.values(attributes)[0]].count : 1
    let triangles = 0
    for (const p of gltf.meshes[node.mesh]?.primitives ?? []) {
      const n = gltf.accessors[p.indices ?? p.attributes.POSITION].count
      const mode = p.mode ?? 4
      triangles += instances * (mode === 4 ? n / 3 : mode === 5 || mode === 6 ? Math.max(0, n - 2) : 0)
    }
    return triangles + (node.children ?? []).reduce((sum, child) => sum + count(child), 0)
  }
  return gltf.scenes[gltf.scene ?? 0].nodes.reduce((sum, node) => sum + count(node), 0)
}

export function fileAnchor(tag, source) {
  return tag.match(/\sid=["']([^"']+)["']/i)?.[1] ?? 'glb-' + source.slice(0, -4)
}

export function modelFiles(folder, watch = () => {}) {
  const page = join(folder, 'index.html')
  watch(page)
  const files = []
  for (const [, tag, body] of readFileSync(page, 'utf8').matchAll(/(<a\b[^>]*>)([\s\S]*?)<\/a\s*>/gi)) {
    if (!/\sdownload(?=[\s=>])/i.test(tag)) continue
    const href = tag.match(/\shref=["']\.\/([^"']+\.glb)["']/i)
    if (!href) continue
    const source = decodeURI(href[1])
    const name = tag.match(/\sdownload=["']([^"']+)["']/i)?.[1] || source
    const label = body.replace(/<span\b[\s\S]*?<\/span>/gi, '').replace(/<[^>]+>/g, '')
      .replace(/下载|GLB|↓|与动画/gi, '').trim()
    const terms = tag.match(/\sdata-terms=["']([^"']+)["']/)?.[1].split(/\s+/) ?? []
    const path = join(folder, source)
    watch(path)
    const bytes = readFileSync(path)
    const { gltf } = readGlb(bytes)
    files.push({ source, name, label, terms, anchor: fileAnchor(tag, source), bytes: bytes.length, animated: Boolean(gltf.animations?.length), triangles: triangleCount(gltf) })
  }
  return files
}

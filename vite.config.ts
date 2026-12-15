import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { basename, dirname, posix, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { fileAnchor, modelFiles } from './scripts/model-index.mjs'
import { workDates } from './scripts/work-dates.mjs'
import ts from 'typescript'
import { defineConfig, type HtmlTagDescriptor } from 'vite'

const root = dirname(fileURLToPath(import.meta.url))

// Read just the title for related links without bundling every design into each page.
function workField(path: string, key: string) {
  const source = ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest)
  let value = source.statements.find(ts.isExportAssignment)?.expression
  while (value && (ts.isSatisfiesExpression(value) || ts.isAsExpression(value) || ts.isParenthesizedExpression(value))) {
    value = value.expression
  }
  if (value && ts.isObjectLiteralExpression(value)) {
    for (const prop of value.properties) {
      if (ts.isPropertyAssignment(prop) && (ts.isIdentifier(prop.name) || ts.isStringLiteral(prop.name))
        && prop.name.text === key && ts.isStringLiteralLike(prop.initializer)) return prop.initializer.text
    }
  }
  if (key === 'title') throw new Error('请在默认导出的作品资料中填写字符串标题 ' + path)
  return ''
}

function pages(): Record<string, string> {
  const inputs: Record<string, string> = {
    main: resolve(root, 'index.html'),
  }
  const designsDir = resolve(root, 'designs')
  if (!existsSync(designsDir)) {
    return inputs
  }
  for (const name of readdirSync(designsDir)) {
    const html = resolve(designsDir, name, 'index.html')
    if (existsSync(html)) {
      inputs[`design-${name}`] = html
    } else if (existsSync(resolve(designsDir, name, 'design.ts'))) {
      throw new Error(`作品 designs/${name} 已登记，请补上同目录的 index.html`)
    }
  }
  return inputs
}

const site = new URL('https://' + (process.env.GITHUB_REPOSITORY_OWNER || 'zzugbb') + '.github.io/')
const escapeHtml = (value: string) => value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;')

export default defineConfig({
  plugins: [{
    name: 'gallery-page',
    configResolved(config) {
      site.pathname = config.base
    },
    resolveId(id) {
      if (id === 'virtual:work-dates' || id === 'virtual:model-files' || id === 'virtual:work-titles') return '\0' + id
    },
    load(id) {
      if (id === '\0virtual:work-dates') return 'export default ' + JSON.stringify(workDates(root))
      if (id !== '\0virtual:model-files' && id !== '\0virtual:work-titles') return
      const records: Record<string, unknown> = {}
      const folder = resolve(root, 'designs')
      for (const key of readdirSync(folder)) {
        const meta = resolve(folder, key, 'design.ts')
        if (!existsSync(meta)) continue
        if (id === '\0virtual:model-files') {
          const files = modelFiles(dirname(meta), (path: string) => this.addWatchFile(path))
          if (files.length) records[key] = files
        } else {
          this.addWatchFile(meta)
          records[key] = workField(meta, 'title')
        }
      }
      return 'export default ' + JSON.stringify(records)
    },
    transformIndexHtml: {
      order: 'pre',
      handler(html, { filename }) {
        let page = html.replace(/<link\s+rel="icon"\s+href="data:,"\s*\/?>/i, '')
        const tags: HtmlTagDescriptor[] = []
        if (!/<link\b[^>]*\brel=["'](?:shortcut )?icon["']/i.test(page)) {
          tags.push({
            tag: 'link',
            attrs: { rel: 'icon', type: 'image/svg+xml', href: '/goldfleck.svg' },
            injectTo: 'head',
          })
        }
        if (dirname(dirname(filename)) !== resolve(root, 'designs')) return { html: page, tags }
        const navigation = {
          tag: 'script',
          attrs: { type: 'module', src: '/src/gallery/return-link.ts' },
          injectTo: 'body' as const,
        }
        const navigationStyle = {
          tag: 'link',
          attrs: { rel: 'stylesheet', href: '/src/gallery/return-link.css' },
          injectTo: 'head' as const,
        }
        tags.push(navigationStyle, navigation)
        const meta = resolve(dirname(filename), 'design.ts')
        if (!existsSync(meta)) return { html: page, tags }
        const id = basename(dirname(filename))
        if (!/<meta\b[^>]*name=["']description["']/i.test(page)) {
          const content = workField(meta, 'caption') || workField(meta, 'scene')
          tags.push({ tag: 'meta', attrs: { name: 'description', content: escapeHtml(content) }, injectTo: 'head' })
        }
        page = page.replace(/<a\b[^>]*>/gi, tag => {
          const source = tag.match(/\shref=["']\.\/([^"']+\.glb)["']/i)?.[1]
          if (!source || !/\sdownload(?=[\s=>])/i.test(tag)) return tag
          const anchor = /\sid=/.test(tag) ? '' : ' id="' + escapeHtml(fileAnchor(tag, decodeURI(source))) + '"'
          return tag.replace(/^<a\b/i, '<a data-model' + anchor)
        })
        tags.push({
          tag: 'script',
          attrs: { type: 'module' },
          children: `import work from './design.ts?detail'
import { showWorkTags } from '/src/gallery/work-tags.ts'
showWorkTags(work, ${JSON.stringify(id)})`,
          injectTo: 'body',
        })
        return { html: page, tags }
      },
    },
    generateBundle: {
      order: 'post',
      handler(_options, bundle) {
        const models = new Map<string, string>()
        for (const file of Object.values(bundle)) {
          if (file.type !== 'asset' || !file.fileName.endsWith('.glb')) continue
          for (const original of file.originalFileNames) models.set(original, file.fileName)
        }

        const covers = new Map<string, string>()
        for (const asset of Object.values(bundle)) {
          if (asset.type !== 'asset') continue
          for (const path of asset.originalFileNames) {
            if (path.endsWith('/cover.jpg')) covers.set(posix.dirname(path), asset.fileName)
          }
        }
        const overview = this.emitFile({ type: 'asset', name: 'overview.jpg', source: readFileSync(resolve(root, 'docs/assets/overview.jpg')) })
        const urls: string[] = []
        for (const file of Object.values(bundle)) {
          if (file.type !== 'asset' || typeof file.source !== 'string' || !file.fileName.endsWith('index.html')) continue
          const folder = posix.dirname(file.fileName)
          const url = new URL(file.fileName.replace(/index\.html$/, ''), site).href
          const title = file.source.match(/<title>(.*?)<\/title>/is)?.[1] ?? '碎金'
          const description = file.source.match(/<meta\s+name="description"\s+content="([^"]+)"/i)?.[1] ?? ''
          const image = new URL(covers.get(folder) ?? this.getFileName(overview), site).href
          const properties = { title, description, type: 'website', url, image, site_name: '碎金 Goldfleck' }
          const tags = Object.entries(properties).map(([key, value]) =>
            '<meta property="og:' + key + '" content="' + value.replaceAll('"', '&quot;') + '">')
          tags.push('<meta name="twitter:card" content="summary_large_image">', '<link rel="canonical" href="' + url + '">')
          file.source = file.source.replace('</head>', () => tags.join('\n    ') + '\n  </head>')
          urls.push(url)
        }
        this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source:
          '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
          urls.sort().map(url => '  <url><loc>' + url + '</loc></url>').join('\n') + '\n</urlset>\n' })
        this.emitFile({ type: 'asset', fileName: '404.html', source: `<!doctype html>
<html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>未找到作品 · 碎金</title>
<style>body{background:#f8f6f0;color:#201f1b;margin:16vh auto;padding:20px;max-width:34em}a{color:inherit}h1{border-top:1px solid;padding-top:28px}input,button{font:inherit;padding:10px;border:1px solid;max-width:60%}button{background:#201f1b;color:white}</style>
<a href="${site.pathname}">← 碎金 <i>Goldfleck</i></a><h1>没有找到这件作品</h1><p>链接可能已更改。回到目录，或用作品名、型号重新查找。</p>
<form action="${site.pathname}"><input type="search" name="q" aria-label="搜索作品" placeholder="搜索作品或型号"><button>搜索</button></form></html>` })

        // Vite processes GLB URLs in modules, but leaves native download links in HTML alone.
        for (const html of Object.values(bundle)) {
          if (html.type !== 'asset' || typeof html.source !== 'string' || !/^designs\/[^/]+\/index\.html$/.test(html.fileName)) continue
          const folder = posix.dirname(html.fileName)
          html.source = html.source.replace(/<a\b[^>]*>/gi, tag => {
            if (!/\sdownload(?=[\s=>])/i.test(tag)) return tag
            const href = tag.match(/\bhref=(["'])(\.\/[^"']+\.glb)\1/i)
            if (!href) return tag
            const original = posix.join(folder, decodeURI(href[2]))
            let model = models.get(original)
            if (!model) {
              const reference = this.emitFile({
                type: 'asset',
                name: posix.basename(original),
                originalFileName: original,
                source: readFileSync(resolve(root, original)),
              })
              model = this.getFileName(reference)
              models.set(original, model)
            }
            return tag.replace(href[0], 'href="' + posix.relative(folder, model) + '"')
          })
        }
      },
    },
  }],
  build: {
    rollupOptions: {
      input: pages(),
      output: {
        manualChunks(id) {
          if (id.includes('/node_modules/three/build/three.core.js')) return 'three-core'
          if (id.includes('/node_modules/three/build/three.module.js')) return 'three-webgl'
        },
      },
    },
  },
})

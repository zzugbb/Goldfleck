import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, posix, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { modelFiles } from './scripts/model-index.mjs'
import { workDates } from './scripts/work-dates.mjs'
import ts from 'typescript'
import { defineConfig, type HtmlTagDescriptor } from 'vite'

const root = dirname(fileURLToPath(import.meta.url))

// Read just the title for related links without bundling every design into each page.
function workTitle(path: string) {
  const source = ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest)
  let value = source.statements.find(ts.isExportAssignment)?.expression
  while (value && (ts.isSatisfiesExpression(value) || ts.isAsExpression(value) || ts.isParenthesizedExpression(value))) {
    value = value.expression
  }
  if (value && ts.isObjectLiteralExpression(value)) {
    for (const prop of value.properties) {
      if (ts.isPropertyAssignment(prop) && (ts.isIdentifier(prop.name) || ts.isStringLiteral(prop.name))
        && prop.name.text === 'title' && ts.isStringLiteralLike(prop.initializer)) return prop.initializer.text
    }
  }
  throw new Error('请在默认导出的作品资料中填写字符串标题 ' + path)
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

export default defineConfig({
  plugins: [{
    name: 'gallery-page',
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
          records[key] = workTitle(meta)
        }
      }
      return 'export default ' + JSON.stringify(records)
    },
    transformIndexHtml: {
      order: 'pre',
      handler(html, { filename }) {
        const page = html.replace(/<link\s+rel="icon"\s+href="data:,"\s*\/?>/i, '')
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
        if (!existsSync(resolve(dirname(filename), 'design.ts'))) return { html: page, tags }
        tags.push({
          tag: 'script',
          attrs: { type: 'module' },
          children: `import work from './design.ts?detail'
import { showWorkTags } from '/src/gallery/work-tags.ts'
showWorkTags(work)`,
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

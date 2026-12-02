import { existsSync, readdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

const root = dirname(fileURLToPath(import.meta.url))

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
    name: 'work-gallery-link',
    transformIndexHtml: {
      order: 'pre',
      handler(_html, { filename }) {
        if (dirname(dirname(filename)) !== resolve(root, 'designs')) return
        return [{
          tag: 'script',
          attrs: { type: 'module', src: '/src/gallery/return-link.ts' },
          injectTo: 'body',
        }]
      },
    },
  }],
  build: {
    rollupOptions: {
      input: pages(),
    },
  },
})

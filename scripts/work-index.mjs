// Update just the table in the existing guide. Keep instructions and work notes hand-written.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { categories, topologyScenes } from '../designs/types.ts'

const root = new URL('../designs/', import.meta.url)
const groups = Object.keys(categories).flatMap(key => key === 'topology-digital-twins'
  ? Object.entries(topologyScenes) : [[key, categories[key].label]])
const works = []
for (const id of readdirSync(root)) {
  const path = new URL(id + '/design.ts', root)
  if (existsSync(path)) works.push({ id, ...(await import(path)).default })
}
const rows = ['| 场景 | 作品说明 |', '| --- | --- |']
for (const [key, label] of groups) {
  const links = works.filter(work => (work.topologyScene ?? work.category) === key)
    .map(work => '[' + work.title + '](' + work.id + '/README.md)')
  if (links.length) rows.push('| ' + label + ' | ' + links.join(' · ') + ' |')
}
const guide = new URL('README.md', root)
const current = readFileSync(guide, 'utf8')
const start = current.indexOf('| 场景 |')
const end = current.indexOf('## 收录作品')
if (start < 0 || end <= start) throw new Error('作品指南中缺少索引位置')
const next = current.slice(0, start) + rows.join('\n') + '\n\n' + current.slice(end)
if (next !== current) {
  if (process.argv.includes('--check')) throw new Error('请运行 npm run index 更新作品索引')
  writeFileSync(guide, next)
}

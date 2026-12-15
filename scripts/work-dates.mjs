import { execFileSync } from 'node:child_process'

// One history walk for the whole gallery. Ignore catalog edits, documentation,
// cover previews and build/test scripts, which don't change the work itself.
export function datesFromLog(log) {
  const dates = Object.create(null)
  for (const commit of log.split(/^@/m)) {
    if (!commit) continue
    const [stamp, ...paths] = commit.trim().split('\n')
    const time = Number(stamp) * 1000
    const changes = []
    for (const line of paths) {
      const match = line.match(/^([AMD])\tdesigns\/([^/]+)\/(.+)$/)
      if (!match) continue
      const [, status, id, file] = match
      if (file === 'design.ts') {
        if (status === 'A') (dates[id] ??= {}).added = time
      } else if (!/^cover(-small)?\./.test(file) && /\.(html|css|ts|js|glb|bin|json|jpg|png|webp|svg|wasm|mp3|ogg|wav)$/.test(file)) {
        changes.push({ id, file })
      }
    }
    // Shared navigation updates touched the HTML/CSS of many works at once.
    if (new Set(changes.map(c => c.id)).size > 1 && changes.every(c => /\.(html|css)$/.test(c.file))) continue
    for (const { id } of changes) {
      const work = dates[id] ??= {}
      work.updated = Math.max(work.updated ?? 0, time)
    }
  }
  for (const work of Object.values(dates)) {
    work.updated = Math.max(work.added ?? 0, work.updated ?? 0)
  }
  return dates
}

export function workDates(cwd) {
  const git = (...args) => execFileSync('git', args, {
    cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 16 * 1024 * 1024,
  })
  try {
    if (git('rev-parse', '--is-shallow-repository').trim() === 'false') {
      return datesFromLog(git('log', '--format=@%at', '--no-renames', '--name-status', '--', 'designs/'))
    }
  } catch (error) {
    if (error.code !== 'ENOENT' && error.status !== 128) throw error
  }
  console.warn('缺少完整 Git 历史，目录将隐藏时间排序。')
  return {}
}

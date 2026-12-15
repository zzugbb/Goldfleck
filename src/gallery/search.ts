import { categories, interactionPatterns, kindLabels, modelAssetLabel, styleFamilies, topologyScenes, type DesignMeta } from '../../designs/types.ts'

export function normalize(text: string) {
  return text.normalize('NFKC').toLowerCase().trim().replace(/\s+/g, ' ')
    // QF-25, QF 25 and QF25 refer to the same circuit.
    .replace(/([a-z])[-‐‑–](?=\d)/g, '$1')
    .replace(/([a-z]) (?=\d+\b)/g, '$1')
}

// Short equipment codes must not match inside English words (UPS in Upstream, AC in Rack).
function contains(value: string, term: string) {
  if (!value.includes(term)) return false
  return !/^[a-z]{1,3}$/.test(term) || value.split(/[^a-z]+/).includes(term)
}

// Match Chinese compounds against terms already present on the same work.
// Requiring at least two characters per part avoids matching isolated characters.
function matchesCompound(word: string, fields: string[]) {
  if (word.length < 4 || !/^\p{Script=Han}+$/u.test(word)) return false
  const ends = new Set([0])
  for (let start = 0; start < word.length - 1; start++) {
    if (!ends.has(start)) continue
    for (let end = start + 2; end <= word.length; end++) {
      const part = word.slice(start, end)
      if (!fields.some(field => field.includes(part))) break
      ends.add(end)
    }
  }
  return ends.has(word.length)
}

export function filenameQuery(query: string) {
  return query.trim().toLowerCase().split(/\s+/).find(word => word.endsWith('.glb')) ?? ''
}

const aliases = new Map([
  ['3d', 'glb'], ['三维', 'glb'], ['gltf', 'glb'],
  ['不间断电源', 'ups'], ['暖通空调', '暖通'], ['配电盘', '配电柜'],
  ['空调器', '空调'], ['冷却液分配单元', 'cdu'], ['数据中心机房', '机房'],
])

export function buildSearch<T extends DesignMeta & { id: string; files?: { source: string; name: string; label: string; terms: string[]; animated: boolean }[] }>(ordered: T[]) {
  const index = ordered.map(work => {
    const category = categories[work.category]
    const labels = [
      kindLabels[work.kind],
      ...(work.modelAsset ? [modelAssetLabel, '可下载模型', '模型下载'] : []),
      ...(work.files?.some(file => file.animated) ? ['含动画'] : []),
      ...(work.files?.some(file => !file.animated) ? ['静态模型'] : []),
      ...(work.topologyScene ? [topologyScenes[work.topologyScene]] : []),
      ...(work.styleFamilies ?? []).map(key => styleFamilies[key].label),
      ...(work.interactionPatterns ?? []).map(key => interactionPatterns[key]),
      ...(work.styles ?? []),
    ]
    const fields = [
      [work.title, work.englishTitle ?? ''].filter(Boolean).map(normalize),
      [normalize(work.scene)],
      [work.id, ...(work.keywords ?? [])].map(normalize),
      labels.map(normalize),
      [work.caption, work.modelAsset?.contents, ...(work.files ?? []).flatMap(file => [file.label, ...file.terms])].flatMap(value => value ? [normalize(value)] : []),
    ]
    return {
      work, fields, searchable: fields.flat(),
      filenames: new Set(work.files?.flatMap(file => [file.name.toLowerCase(), file.source.toLowerCase()])),
      groups: [
        category.label,
        ...(work.files ?? []).flatMap(file => [file.name.slice(0, -4), file.source.slice(0, -4)]),
        ...('keywords' in category ? category.keywords : []),
        ...(work.files?.some(file => file.animated) ? ['含动画'] : []),
      ...(work.files?.some(file => !file.animated) ? ['静态模型'] : []),
      ...(work.topologyScene ? [work.topologyScene] : []),
      ].map(normalize),
    }
  })

  return (query: string) => {
    const filename = filenameQuery(query)
    const term = normalize(filename ? query.toLowerCase().replace(filename, '') : query)
    if (filename && !term) return index.filter(item => item.filenames.has(filename)).map(item => item.work)
    if (!term) return ordered
    const words = term
      .replace(/(?:3d|三维|glb) ?模型/g, ' glb ')
      .replace(/digital twin/g, '数字孪生')
      .replace(/数字孪生(?=\p{Script=Han})/gu, '数字孪生 ')
      .replace(/(\p{Script=Han})(?=[a-z0-9])/gu, '$1 ')
      .replace(/([a-z0-9])(?=\p{Script=Han})/gu, '$1 ')
      .replace(/(\d)(?=[a-z]+\d)/g, '$1 ')
      .trim().split(/\s+/).map(word => aliases.get(word) ?? word)
    const results = []
    for (const { work, groups, fields, searchable, filenames } of index) {
      if (filename && !filenames.has(filename)) continue
      const fieldScore = (text: string) => {
        const field = fields.findIndex(values => values.some(value => contains(value, text)))
        return field >= 0 ? (6 - field) * 10 + (fields[field].includes(text) ? 5 : 0) : 0
      }
      const phrase = fieldScore(term)
      if (phrase || groups.includes(term)) {
        results.push({ work, phrase, words: 0 })
        continue
      }
      const scores = words.map(word => fieldScore(word)
        || (words.length > 1 && groups.includes(word) ? 1 : 0)
        || (matchesCompound(word, searchable) ? 1 : 0))
      if (scores.every(score => score > 0)) {
        results.push({ work, phrase: 0, words: scores.reduce((sum, score) => sum + score, 0) })
      }
    }
    results.sort((a, b) => b.phrase - a.phrase || b.words - a.words)
    return results.map(result => result.work)
  }
}

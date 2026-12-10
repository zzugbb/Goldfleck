import { categories, interactionPatterns, kindLabels, modelAssetLabel, styleFamilies, topologyScenes, type DesignMeta } from '../../designs/types.ts'

export function normalize(text: string) {
  return text.normalize('NFKC').toLowerCase().trim().replace(/\s+/g, ' ')
}

// Match Chinese compounds against terms already present on the same work.
// Requiring at least two characters per part avoids matching isolated characters.
function matchesCompound(word: string, fields: string[]) {
  if (word.length < 4 || !/^\p{Script=Han}+$/u.test(word)) return false
  const ends = new Set([0])
  for (let start = 0; start < word.length - 1; start++) {
    if (!ends.has(start)) continue
    for (let end = start + 2; end <= word.length; end++) {
      if (fields.some(field => field.includes(word.slice(start, end)))) ends.add(end)
    }
  }
  return ends.has(word.length)
}

export function buildSearch<T extends DesignMeta & { id: string }>(ordered: T[]) {
  const index = ordered.map(work => {
    const category = categories[work.category]
    const labels = [
      kindLabels[work.kind],
      ...(work.modelAsset ? [modelAssetLabel] : []),
      ...(work.topologyScene ? [topologyScenes[work.topologyScene]] : []),
      ...(work.styleFamilies ?? []).map(key => styleFamilies[key].label),
      ...(work.interactionPatterns ?? []).map(key => interactionPatterns[key]),
      ...(work.styles ?? []),
    ]
    return {
      work,
      groups: [category.label, ...('keywords' in category ? category.keywords : [])].map(normalize),
      fields: [
        [work.title, work.englishTitle ?? ''].filter(Boolean).map(normalize),
        [work.scene].map(normalize),
        [work.id, ...(work.keywords ?? [])].map(normalize),
        labels.map(normalize),
        work.caption ? [normalize(work.caption)] : [],
      ],
    }
  })

  return (query: string) => {
    const term = normalize(query)
    if (!term) return ordered
    const words = term
      .replace(/(\p{Script=Han})(?=[a-z0-9])/gu, '$1 ')
      .replace(/([a-z0-9])(?=\p{Script=Han})/gu, '$1 ')
      .split(' ')
    const results = []
    for (const { work, groups, fields } of index) {
      const fieldScore = (text: string) => {
        const field = fields.findIndex(values => values.some(value => value.includes(text)))
        return field >= 0 ? (6 - field) * 10 + (fields[field].includes(text) ? 5 : 0) : 0
      }
      const phrase = fieldScore(term)
      if (phrase || groups.includes(term)) {
        results.push({ work, phrase, words: 0 })
        continue
      }
      const searchable = fields.flat()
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
